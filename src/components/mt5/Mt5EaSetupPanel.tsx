import React, { useState, useEffect, useCallback } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Unplug,
  AlertTriangle,
  Monitor,
  Loader2,
  Radio,
} from 'lucide-react';
import type { Account } from '../../types';
import { auth } from '../../services/firebase';
import { isAccountReadOnly } from '../../utils/accountHelpers';
import { ProLockOverlay } from '../ProLockOverlay';

interface Mt5EaSetupPanelProps {
  accounts: Account[];
  activeAccount: Account | null;
  theme?: 'dark' | 'light';
  isCloudSignedIn?: boolean;
  isPro?: boolean;
  onNavigateCheckout?: () => void;
}

interface Mt5StatusPayload {
  ok: boolean;
  accountId: string;
  accountLocked?: boolean;
  hasKey: boolean;
  connected: boolean;
  waitingForPing: boolean;
  tokenPreview: string | null;
  keyCreatedAt: string | null;
  lastPingAt: string | null;
  lastSyncedAt: string | null;
  syncedTradesCount: number;
  mt5AccountNumber: string | null;
  broker: string | null;
  server: string | null;
}

const API_BASE_URL = 'https://pipvaultjournal.com';
const EA_DOWNLOAD_PATH = '/downloads/PipVault_MT5_Sync.mq5';
const getConnectedCacheKey = (accountId: string) => `pv_mt5_connected_${accountId}`;

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export const Mt5EaSetupPanel: React.FC<Mt5EaSetupPanelProps> = ({
  accounts,
  activeAccount,
  theme = 'dark',
  isCloudSignedIn = false,
  isPro = false,
  onNavigateCheckout,
}) => {
  const isLight = theme === 'light';
  const validAccounts = accounts.filter((a) => a && a.id && a.id !== 'no_account');

  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    () => activeAccount?.id || validAccounts[0]?.id || ''
  );
  const [status, setStatus] = useState<Mt5StatusPayload | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(false);
  const [generatingKey, setGeneratingKey] = useState<boolean>(false);
  const [revoking, setRevoking] = useState<boolean>(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState<boolean>(false);
  const [issuedKeyOnce, setIssuedKeyOnce] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'key' | 'url' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (activeAccount?.id && !selectedAccountId) {
      setSelectedAccountId(activeAccount.id);
    } else if (
      selectedAccountId &&
      validAccounts.length > 0 &&
      !validAccounts.some((a) => a.id === selectedAccountId)
    ) {
      setSelectedAccountId(activeAccount?.id || validAccounts[0].id);
    }
  }, [activeAccount?.id, selectedAccountId, validAccounts]);

  const selectedAccount =
    validAccounts.find((a) => a.id === selectedAccountId) || activeAccount || null;
  const isAccountLocked = Boolean(
    isAccountReadOnly(selectedAccount) || status?.accountLocked
  );

  const getIdToken = useCallback(async (): Promise<string | null> => {
    const user = auth?.currentUser;
    if (!user) return null;
    try {
      return await user.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const syncLocalConnectedCache = useCallback((accountId: string, connected: boolean) => {
    if (!accountId) return;
    try {
      if (connected) {
        window.localStorage.setItem(getConnectedCacheKey(accountId), '1');
      } else {
        window.localStorage.removeItem(getConnectedCacheKey(accountId));
      }
    } catch {
      // Ignore storage failures
    }
  }, []);

  const fetchStatus = useCallback(
    async (accountId: string) => {
      if (!accountId || !isCloudSignedIn) {
        setStatus(null);
        return;
      }
      setLoadingStatus(true);
      setErrorMsg(null);
      try {
        const token = await getIdToken();
        if (!token) {
          setStatus(null);
          return;
        }
        const resp = await fetch(
          `/api/mt5/status?accountId=${encodeURIComponent(accountId)}`,
          {
            method: 'GET',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          setErrorMsg(data?.error || 'Could not load MT5 connection status.');
          return;
        }
        setStatus(data as Mt5StatusPayload);
        syncLocalConnectedCache(accountId, Boolean(data?.connected));
      } catch {
        setErrorMsg('Network error while checking MT5 status. Please try again.');
      } finally {
        setLoadingStatus(false);
      }
    },
    [getIdToken, isCloudSignedIn, syncLocalConnectedCache]
  );

  useEffect(() => {
    setIssuedKeyOnce(null);
    setConfirmDisconnect(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    if (selectedAccountId && isCloudSignedIn) {
      void fetchStatus(selectedAccountId);
    } else {
      setStatus(null);
    }
  }, [selectedAccountId, isCloudSignedIn, fetchStatus]);

  const handleGenerateKey = async () => {
    if (!selectedAccountId || isAccountLocked) return;
    setGeneratingKey(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setConfirmDisconnect(false);
    try {
      const token = await getIdToken();
      if (!token) {
        setErrorMsg('Please sign in to your PipVault cloud account to generate a Sync Key.');
        return;
      }
      const resp = await fetch('/api/mt5/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          accountId: selectedAccountId,
          label: selectedAccount?.name || 'MT5 Desktop EA',
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.apiKey) {
        setErrorMsg(data?.error || 'Could not generate MT5 Sync Key.');
        return;
      }
      setIssuedKeyOnce(String(data.apiKey));
      syncLocalConnectedCache(selectedAccountId, false);
      setSuccessMsg(
        'Sync Key generated. Copy it now and paste it into your MT5 EA inputs — it is shown only once.'
      );
      await fetchStatus(selectedAccountId);
    } catch {
      setErrorMsg('Network error while generating Sync Key.');
    } finally {
      setGeneratingKey(false);
    }
  };

  const handleRevokeKey = async () => {
    if (!selectedAccountId) return;
    setRevoking(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const token = await getIdToken();
      if (!token) {
        setErrorMsg('Please sign in to revoke your MT5 Sync Key.');
        return;
      }
      const resp = await fetch(
        `/api/mt5/token?accountId=${encodeURIComponent(selectedAccountId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(data?.error || 'Failed to revoke MT5 Sync Key.');
        return;
      }
      setIssuedKeyOnce(null);
      setConfirmDisconnect(false);
      syncLocalConnectedCache(selectedAccountId, false);
      setSuccessMsg('MT5 Sync Key revoked. Existing synced trades remain safely in your journal.');
      await fetchStatus(selectedAccountId);
    } catch {
      setErrorMsg('Network error while disconnecting MT5.');
    } finally {
      setRevoking(false);
    }
  };

  const handleCopy = async (text: string, field: 'key' | 'url') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
    } catch {
      setErrorMsg('Could not copy automatically. Please select and copy manually.');
    }
  };

  // Explicit theme-scoped surfaces (solid opaque Light Mode, obsidian Dark Mode)
  const cardCls = isLight
    ? 'bg-white border border-slate-900/[0.14] text-[#0F172A] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)]'
    : 'bg-[#0d1813] border border-[rgba(79,211,126,0.2)] text-[#eef6f1]';

  const subCardCls = isLight
    ? 'bg-[#F8FAFC] border border-slate-900/[0.12] text-[#0F172A]'
    : 'bg-[#13231b] border border-[rgba(79,211,126,0.16)] text-[#eef6f1]';

  const btnSecondaryCls = isLight
    ? 'bg-white hover:bg-slate-50 text-[#0F172A] border border-slate-900/[0.18] font-semibold'
    : 'bg-[#13231b] hover:bg-[#1a2f25] text-[#eef6f1] border border-[rgba(79,211,126,0.24)] font-semibold';

  const btnPrimaryCls = isLight
    ? 'bg-[#059669] hover:bg-[#047857] text-white border border-[#059669] font-semibold'
    : 'bg-[#4fd37e] hover:bg-[#3fc46e] text-[#06130c] border border-[#4fd37e] font-semibold';

  const btnDangerCls = isLight
    ? 'bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 font-semibold'
    : 'bg-[#211214] hover:bg-[#2d171a] text-rose-300 border border-rose-500/35 font-semibold';

  const mutedTextCls = isLight ? 'text-[#475569]' : 'text-[#8aa095]';

  const statusTone = status?.connected
    ? isLight
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : 'bg-[rgba(79,211,126,0.14)] text-[#4fd37e] border-[rgba(79,211,126,0.3)]'
    : status?.waitingForPing
    ? isLight
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
    : isLight
    ? 'bg-slate-100 text-slate-700 border-slate-200'
    : 'bg-white/[0.06] text-[#8aa095] border-white/[0.12]';

  const statusLabel = status?.connected
    ? 'Connected'
    : status?.waitingForPing
    ? 'Waiting for ping'
    : 'Not connected';

  const stepBadgeCls = isLight
    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
    : 'bg-[rgba(79,211,126,0.14)] text-[#4fd37e] border border-[rgba(79,211,126,0.28)]';

  return (
    <ProLockOverlay
      variant="inline"
      locked={!isPro}
      title="Unlock MT5 Desktop Auto-Sync"
      description="Automatically log closed MT5 desktop trades with Pro, Lifetime, or Elite. Free plans include manual MT5 Report File import."
      onUpgrade={onNavigateCheckout}
    >
    <section className={`pv-roundable-card rounded-2xl p-4 sm:p-5 space-y-4 min-w-0 ${cardCls}`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-500">
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span>Expert Advisor Auto-Sync</span>
          </div>
          <h2 className="text-[18px] sm:text-[20px] font-bold tracking-tight mt-0.5">
            MT5 Desktop Auto-Sync
          </h2>
          <p className={`text-[12.5px] leading-relaxed mt-1 ${mutedTextCls}`}>
            Read-only Expert Advisor that automatically logs closed MT5 trades into your selected
            PipVault account. Never opens, modifies, or closes orders.
          </p>
        </div>

        <span
          className={`self-start shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${statusTone}`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              status?.connected
                ? 'bg-emerald-500'
                : status?.waitingForPing
                ? 'bg-amber-500'
                : isLight
                ? 'bg-slate-400'
                : 'bg-[#8aa095]'
            }`}
          />
          {statusLabel}
        </span>
      </div>

      {/* Account Selector & Live Status Card */}
      <div className={`rounded-xl p-3.5 space-y-3 min-w-0 ${subCardCls}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="pv-mt5-account-select"
              className={`block text-[11px] font-semibold uppercase tracking-wider mb-1 ${mutedTextCls}`}
            >
              Target PipVault Account
            </label>
            {validAccounts.length > 0 ? (
              <select
                id="pv-mt5-account-select"
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className={`w-full max-w-full sm:max-w-[320px] min-h-[38px] px-3 rounded-lg text-[13px] font-semibold outline-none ${
                  isLight
                    ? 'bg-white text-[#0F172A] border border-slate-900/[0.18]'
                    : 'bg-[#0d1813] text-[#eef6f1] border border-[rgba(79,211,126,0.24)]'
                }`}
              >
                {validAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                    {isAccountReadOnly(acc) ? ' (Archived / Read-Only)' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <div className={`text-[12.5px] ${mutedTextCls}`}>
                Create a trading account first to connect MT5 Auto-Sync.
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => fetchStatus(selectedAccountId)}
              disabled={!isCloudSignedIn || !selectedAccountId || loadingStatus}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 rounded-lg text-[12px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${btnSecondaryCls}`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
              <span>Refresh Status</span>
            </button>

            {status?.hasKey && !confirmDisconnect && (
              <button
                type="button"
                onClick={() => setConfirmDisconnect(true)}
                disabled={revoking}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 rounded-lg text-[12px] cursor-pointer disabled:opacity-50 whitespace-nowrap ${btnDangerCls}`}
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Disconnect / Revoke</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Confirm Disconnect */}
        {confirmDisconnect && (
          <div
            className={`rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border ${
              isLight
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}
          >
            <div className="text-[12px] leading-snug">
              Revoke the active MT5 Sync Key for <strong>{selectedAccount?.name}</strong>? Your EA
              will stop syncing immediately. Existing trades are kept.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRevokeKey}
                disabled={revoking}
                className="inline-flex items-center justify-center gap-1.5 min-h-[34px] px-3 rounded-lg text-[12px] font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {revoking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>Confirm Revoke</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDisconnect(false)}
                disabled={revoking}
                className={`inline-flex items-center justify-center min-h-[34px] px-3 rounded-lg text-[12px] cursor-pointer whitespace-nowrap ${btnSecondaryCls}`}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Status Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          <div className="min-w-0">
            <div className={`text-[10.5px] uppercase tracking-wider font-semibold ${mutedTextCls}`}>
              Active Key
            </div>
            <div className="text-[12.5px] font-mono font-semibold mt-0.5 truncate">
              {status?.hasKey && status.tokenPreview
                ? `pv_mt5_••••${status.tokenPreview}`
                : 'None'}
            </div>
          </div>
          <div className="min-w-0">
            <div className={`text-[10.5px] uppercase tracking-wider font-semibold ${mutedTextCls}`}>
              Last Ping
            </div>
            <div className="text-[12.5px] font-mono font-semibold mt-0.5 truncate">
              {formatTimestamp(status?.lastPingAt)}
            </div>
          </div>
          <div className="min-w-0">
            <div className={`text-[10.5px] uppercase tracking-wider font-semibold ${mutedTextCls}`}>
              Last Sync
            </div>
            <div className="text-[12.5px] font-mono font-semibold mt-0.5 truncate">
              {formatTimestamp(status?.lastSyncedAt)}
            </div>
          </div>
          <div className="min-w-0">
            <div className={`text-[10.5px] uppercase tracking-wider font-semibold ${mutedTextCls}`}>
              Synced Trades
            </div>
            <div className="text-[12.5px] font-mono font-semibold mt-0.5 truncate">
              {status?.syncedTradesCount ?? 0}
              {status?.mt5AccountNumber ? ` · #${status.mt5AccountNumber}` : ''}
            </div>
          </div>
        </div>

        {(status?.broker || status?.server) && (
          <div className={`text-[11.5px] truncate ${mutedTextCls}`}>
            Terminal: {[status.broker, status.server].filter(Boolean).join(' · ')}
          </div>
        )}
      </div>

      {/* Sign-in or Locked Account Notices */}
      {!isCloudSignedIn && (
        <div
          className={`rounded-xl p-3 flex items-start gap-2.5 text-[12px] border ${
            isLight
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Sign in to your PipVault cloud account to generate a Sync Key and connect MT5 Desktop
            Auto-Sync.
          </span>
        </div>
      )}

      {isAccountLocked && (
        <div
          className={`rounded-xl p-3 flex items-start gap-2.5 text-[12px] border ${
            isLight
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            This account is archived or view-only. Select an active trading account to generate a
            Sync Key.
          </span>
        </div>
      )}

      {errorMsg && (
        <div
          className={`rounded-xl p-3 flex items-start gap-2 text-[12px] border ${
            isLight
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          className={`rounded-xl p-3 flex items-start gap-2 text-[12px] border ${
            isLight
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-[rgba(79,211,126,0.12)] border-[rgba(79,211,126,0.28)] text-[#4fd37e]'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* One-time Raw Key Box */}
      {issuedKeyOnce && (
        <div
          className={`rounded-xl p-3.5 space-y-2 border ${
            isLight
              ? 'bg-emerald-50 border-emerald-300 text-[#0F172A]'
              : 'bg-[#09150f] border-[rgba(79,211,126,0.45)] text-[#eef6f1]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[12px] font-bold">
              Your New MT5 Sync Key (Shown Once)
            </span>
            <button
              type="button"
              onClick={() => handleCopy(issuedKeyOnce, 'key')}
              className={`inline-flex items-center gap-1.5 min-h-[32px] px-3 rounded-lg text-[12px] cursor-pointer whitespace-nowrap ${btnPrimaryCls}`}
            >
              {copiedField === 'key' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Key</span>
                </>
              )}
            </button>
          </div>
          <code
            className={`block w-full rounded-lg px-3 py-2 text-[12px] font-mono break-all select-all ${
              isLight
                ? 'bg-white border border-emerald-200 text-[#0F172A]'
                : 'bg-[#0d1813] border border-[rgba(79,211,126,0.25)] text-[#4fd37e]'
            }`}
          >
            {issuedKeyOnce}
          </code>
          <p className={`text-[11px] leading-relaxed ${mutedTextCls}`}>
            Store this key privately inside your MT5 EA inputs. For your security, PipVault only
            stores a SHA-256 hash — if you lose this key, simply generate a new one to replace it.
          </p>
        </div>
      )}

      {/* Steps 1–5 */}
      <div className="space-y-2.5">
        {/* Step 1 */}
        <div className={`rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${subCardCls}`}>
          <div className="flex items-start gap-2.5 min-w-0">
            <span className={`w-6 h-6 rounded-md text-[11px] font-bold shrink-0 flex items-center justify-center ${stepBadgeCls}`}>
              1
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold">Download the Expert Advisor</div>
              <p className={`text-[12px] mt-0.5 leading-relaxed ${mutedTextCls}`}>
                Save <code className="font-mono text-[11.5px]">PipVault_MT5_Sync.mq5</code> to your
                computer. Strictly read-only journaling EA.
              </p>
            </div>
          </div>
          <a
            href={EA_DOWNLOAD_PATH}
            download="PipVault_MT5_Sync.mq5"
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-lg text-[12px] no-underline whitespace-nowrap ${btnPrimaryCls}`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download .mq5</span>
          </a>
        </div>

        {/* Step 2 */}
        <div className={`rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${subCardCls}`}>
          <div className="flex items-start gap-2.5 min-w-0">
            <span className={`w-6 h-6 rounded-md text-[11px] font-bold shrink-0 flex items-center justify-center ${stepBadgeCls}`}>
              2
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold">Generate &amp; Copy Sync Key</div>
              <p className={`text-[12px] mt-0.5 leading-relaxed ${mutedTextCls}`}>
                {status?.hasKey
                  ? 'A key is active for this account. Generating a new one revokes the previous key.'
                  : 'Create a dedicated pv_mt5_... key linked to the selected PipVault account.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleGenerateKey}
            disabled={!isCloudSignedIn || !selectedAccountId || isAccountLocked || generatingKey}
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-lg text-[12px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${btnSecondaryCls}`}
          >
            {generatingKey ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <KeyRound className="w-3.5 h-3.5" />
            )}
            <span>{status?.hasKey ? 'Regenerate Key' : 'Generate Sync Key'}</span>
          </button>
        </div>

        {/* Step 3 */}
        <div className={`rounded-xl p-3.5 space-y-2.5 ${subCardCls}`}>
          <div className="flex items-start gap-2.5 min-w-0">
            <span className={`w-6 h-6 rounded-md text-[11px] font-bold shrink-0 flex items-center justify-center ${stepBadgeCls}`}>
              3
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold">Allow WebRequest URL in MT5 Desktop</div>
              <p className={`text-[12px] mt-0.5 leading-relaxed ${mutedTextCls}`}>
                Go to <strong>Tools → Options → Expert Advisors</strong>, check{' '}
                <strong>Allow WebRequest for listed URL</strong>, and add:
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pl-0 sm:pl-8">
            <code
              className={`flex-1 min-w-0 rounded-lg px-3 py-2 text-[12px] font-mono truncate ${
                isLight
                  ? 'bg-white border border-slate-900/[0.14] text-[#0F172A]'
                  : 'bg-[#0d1813] border border-[rgba(79,211,126,0.2)] text-[#eef6f1]'
              }`}
            >
              {API_BASE_URL}
            </code>
            <button
              type="button"
              onClick={() => handleCopy(API_BASE_URL, 'url')}
              className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 rounded-lg text-[12px] cursor-pointer whitespace-nowrap ${btnSecondaryCls}`}
            >
              {copiedField === 'url' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied URL</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy URL</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Step 4 */}
        <div className={`rounded-xl p-3.5 flex items-start gap-2.5 ${subCardCls}`}>
          <span className={`w-6 h-6 rounded-md text-[11px] font-bold shrink-0 flex items-center justify-center ${stepBadgeCls}`}>
            4
          </span>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold">Install &amp; Compile in MetaEditor</div>
            <p className={`text-[12px] mt-0.5 leading-relaxed ${mutedTextCls}`}>
              In MT5 Desktop open <strong>File → Open Data Folder → MQL5 → Experts</strong>, paste{' '}
              <code className="font-mono text-[11.5px]">PipVault_MT5_Sync.mq5</code>, open it in{' '}
              <strong>MetaEditor</strong>, and press <strong>F7</strong> to compile (confirm 0
              errors).
            </p>
          </div>
        </div>

        {/* Step 5 */}
        <div className={`rounded-xl p-3.5 flex items-start gap-2.5 ${subCardCls}`}>
          <span className={`w-6 h-6 rounded-md text-[11px] font-bold shrink-0 flex items-center justify-center ${stepBadgeCls}`}>
            5
          </span>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold">Attach to Any Chart &amp; Enable Algo Trading</div>
            <p className={`text-[12px] mt-0.5 leading-relaxed ${mutedTextCls}`}>
              Right-click <strong>Expert Advisors → Refresh</strong> in the Navigator, drag{' '}
              <strong>PipVault_MT5_Sync</strong> onto any chart, paste your Sync Key into{' '}
              <code className="font-mono text-[11.5px]">ApiKey</code>, and click{' '}
              <strong>Algo Trading</strong> in the toolbar. Check the <strong>Experts</strong> tab
              for <code className="font-mono text-[11.5px]">Heartbeat OK</code>.
            </p>
          </div>
        </div>
      </div>

      {/* Desktop-Only Note */}
      <div
        className={`rounded-xl p-3 flex items-start gap-2.5 text-[11.5px] leading-relaxed border ${
          isLight
            ? 'bg-[#F8FAFC] border-slate-900/[0.12] text-[#475569]'
            : 'bg-[#101e17] border-[rgba(79,211,126,0.16)] text-[#8aa095]'
        }`}
      >
        <Monitor className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
        <span>
          <strong className={isLight ? 'text-[#0F172A]' : 'text-[#eef6f1]'}>
            Desktop-only EA note:
          </strong>{' '}
          Custom Expert Advisors run on <strong>MetaTrader 5 Desktop (Windows / macOS)</strong>.
          The mobile MT5 app does not support custom EAs, though once synced from desktop your
          trades automatically appear inside PipVault on mobile and web. For manual imports,
          use MT5 Report File (.html / .xlsx) below.
        </span>
      </div>
    </section>
    </ProLockOverlay>
  );
};
