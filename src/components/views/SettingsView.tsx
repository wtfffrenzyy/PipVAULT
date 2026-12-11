import React, { useState, useEffect } from 'react';
import {
  User,
  Camera,
  Check,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  Database,
  Download,
  Upload,
  FileSpreadsheet,
  Sun,
  Moon,
  Trash2,
  AlertTriangle,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AppMetadata, Trade, Account } from '../../types';
import { repository } from '../../services/repository';
import { exportTradesToExcel } from '../../utils/excelExport';
import { SpotlightCard } from '../SpotlightCard';
import { DeleteAccountModal } from '../DeleteAccountModal';
import { containerVariants, itemVariants, EASE_OBSIDIAN } from '../../utils/motionVariants';

interface SettingsViewProps {
  metadata: AppMetadata;
  trades?: Trade[];
  account?: Account | null;
  onUpdateProfile: (userName: string, userAvatar: string) => void;
  onExportData?: () => void;
  onExportTradesCsv?: () => Promise<void> | void;
  onImportData?: (jsonStr: string) => boolean;
  onResetData?: () => void;
  onTriggerSync?: () => Promise<{ success: boolean; message: string }> | void;
  onForceFreshSync?: () => Promise<{ success: boolean; message: string } | void> | void;
  onOpenAuthModal?: () => void;
  onScheduleAccountDeletion?: () => Promise<{ success: boolean; message?: string }>;
  onNavigateLegal?: (path: '/privacy' | '/terms') => void;
  theme?: 'dark' | 'light';
  setTheme?: (theme: 'dark' | 'light') => void;
}

const makeMonogramAvatar = (initials: string, bg: string, fg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="44" font-weight="700" fill="${fg}">${initials}</text></svg>`
  )}`;

const PRESET_AVATARS = [
  makeMonogramAvatar('PV', '#0d1016', '#34d399'),
  makeMonogramAvatar('TR', '#111827', '#f8fafc'),
  makeMonogramAvatar('FX', '#064e3b', '#6ee7b7'),
  makeMonogramAvatar('NQ', '#1e293b', '#e2e8f0'),
  makeMonogramAvatar('AU', '#1c1917', '#fbbf24'),
  makeMonogramAvatar('ES', '#0f172a', '#38bdf8'),
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  metadata,
  trades,
  account,
  onUpdateProfile,
  onExportData,
  onExportTradesCsv,
  onImportData,
  onTriggerSync,
  onForceFreshSync,
  onOpenAuthModal,
  onScheduleAccountDeletion,
  onNavigateLegal,
  theme = 'dark',
  setTheme,
}) => {
  const [userName, setUserName] = useState(metadata.userName || 'Trader');
  const [userAvatar, setUserAvatar] = useState(metadata.userAvatar || PRESET_AVATARS[0]);
  const [isSaved, setIsSaved] = useState(false);

  const [isSyncing, setIsSyncing] = useState(false);
  const [isFreshSyncing, setIsFreshSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ success: boolean; message: string } | null>(null);
  const [isCsvExporting, setIsCsvExporting] = useState(false);
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);

  const isCloudSignedIn = Boolean(metadata.isLoggedIn && !metadata.isGuest);

  useEffect(() => {
    setUserName(metadata.userName || 'Trader');
    setUserAvatar(metadata.userAvatar || PRESET_AVATARS[0]);
  }, [metadata.uid, metadata.userName, metadata.userAvatar]);

  const currentTrades = trades || repository.getTrades();

  const handleExportTradesExcel = async () => {
    if (isCsvExporting) return;
    setIsCsvExporting(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (onExportTradesCsv) {
        await onExportTradesCsv();
      } else {
        const res = await exportTradesToExcel({
          trades: currentTrades,
          account: account || repository.getActiveAccount(),
          traderName: metadata.userName || 'PipVault Trader',
        });
        setSyncFeedback({
          success: true,
          message: `Exported ${res.count} trade${res.count === 1 ? '' : 's'} to Excel (${res.filename}).`,
        });
      }
    } catch (e: unknown) {
      const err = e as { message?: string };
      setSyncFeedback({
        success: false,
        message: err?.message || 'Failed to export trades to Excel.',
      });
    } finally {
      setIsCsvExporting(false);
    }
  };

  const handleManualSync = async () => {
    if (!isCloudSignedIn && onOpenAuthModal) {
      onOpenAuthModal();
      return;
    }
    setIsSyncing(true);
    setSyncFeedback(null);
    try {
      if (onTriggerSync) {
        const res = await onTriggerSync();
        if (res) setSyncFeedback(res);
      } else {
        const res = await repository.syncNow();
        setSyncFeedback(res);
      }
    } catch (e: unknown) {
      const err = e as { message?: string };
      setSyncFeedback({ success: false, message: err?.message || 'Sync failed.' });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleForceFreshSyncClick = async () => {
    if (!isCloudSignedIn && onOpenAuthModal) {
      onOpenAuthModal();
      return;
    }
    setIsFreshSyncing(true);
    setSyncFeedback(null);
    try {
      const res = onForceFreshSync ? await onForceFreshSync() : await repository.forceFreshSync();
      if (res) {
        setSyncFeedback(res);
      }
    } catch (e: unknown) {
      const err = e as { message?: string };
      setSyncFeedback({ success: false, message: err?.message || 'Fresh sync failed.' });
    } finally {
      setIsFreshSyncing(false);
    }
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(userName.trim() || 'Trader', userAvatar);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setUserAvatar(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        if (text && onImportData) {
          const ok = onImportData(text);
          setSyncFeedback(
            ok
              ? { success: true, message: 'JSON workspace backup imported successfully.' }
              : { success: false, message: 'Invalid JSON backup file.' }
          );
        }
      };
      reader.readAsText(file);
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-4 sm:p-6 lg:p-7 space-y-5 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f7fa]"
    >
      {/* Header Banner */}
      <SpotlightCard variants={itemVariants} className="rounded-2xl p-5 sm:p-6">
        <div className="relative z-10">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
            Settings &amp; Preferences
          </h2>
          <p className="text-xs sm:text-sm text-[#94a3b8] mt-1">
            Manage interface lighting, Cloud Firestore sync, portable backups, and trader profile.
          </p>
        </div>
      </SpotlightCard>

      {/* Appearance & Theme */}
      {setTheme && (
        <SpotlightCard variants={itemVariants} className="rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="relative z-10 border-b border-white/[0.07] pb-4">
            <h3 className="font-display text-base font-semibold text-white">Appearance</h3>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              Choose your preferred workspace lighting mode.
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <motion.button
              whileTap={{ scale: 0.99 }}
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-4 rounded-2xl border flex items-start gap-3.5 transition-all text-left cursor-pointer ${
                theme === 'dark'
                  ? 'bg-emerald-500/[0.07] border-emerald-400/50 ring-1 ring-emerald-400/25'
                  : 'bg-white/[0.025] border-white/[0.05] hover:bg-white/[0.04] hover:border-emerald-500/25'
              }`}
            >
              <Moon className={`w-4 h-4 mt-0.5 shrink-0 ${theme === 'dark' ? 'text-emerald-400' : 'text-[#8B989E]'}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F8FAFC]">Obsidian Dark</span>
                  {theme === 'dark' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                </div>
                <p className="text-xs text-[#8B989E] mt-0.5">
                  Deep obsidian canvas tuned for focused low-light trading sessions.
                </p>
              </div>
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.99 }}
              type="button"
              onClick={() => setTheme('light')}
              className={`p-4 rounded-2xl border flex items-start gap-3.5 transition-all text-left cursor-pointer ${
                theme === 'light'
                  ? 'bg-emerald-500/[0.07] border-emerald-400/50 ring-1 ring-emerald-400/25'
                  : 'bg-white/[0.025] border-white/[0.05] hover:bg-white/[0.04] hover:border-emerald-500/25'
              }`}
            >
              <Sun className={`w-4 h-4 mt-0.5 shrink-0 ${theme === 'light' ? 'text-emerald-400' : 'text-[#8B989E]'}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F8FAFC]">Alabaster Light</span>
                  {theme === 'light' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                </div>
                <p className="text-xs text-[#8B989E] mt-0.5">
                  Clean high-contrast light editorial canvas for daytime review.
                </p>
              </div>
            </motion.button>
          </div>
        </SpotlightCard>
      )}

      {/* Cloud Firestore Sync */}
      <SpotlightCard variants={itemVariants} className="rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="font-display text-base font-semibold text-white">Cloud Firestore Sync</h3>
              <span className="text-[#475569]" aria-hidden="true">·</span>
              <span
                className={`text-xs font-mono font-semibold ${
                  isCloudSignedIn ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {isCloudSignedIn ? 'Connected' : metadata.isGuest ? 'Guest Mode (Local)' : 'Local Only'}
              </span>
            </div>
            <p className="text-xs text-[#94a3b8] mt-0.5">
              Private user-isolated Cloud Firestore workspace with instant local-first persistence.
            </p>
          </div>

          {metadata.lastSyncedAt && (
            <div className="text-xs text-[#94a3b8] font-mono tabular-nums shrink-0">
              Last synced {metadata.lastSyncedAt}
            </div>
          )}
        </div>

        <AnimatePresence>
          {syncFeedback && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_OBSIDIAN }}
              className={`relative z-10 p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                syncFeedback.success
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/25 text-red-300'
              }`}
            >
              {syncFeedback.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              )}
              <span className="leading-relaxed">{syncFeedback.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Hairline Status Grid (No nested cards) */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-6 py-1">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-[#94a3b8]">
              <span className="font-medium inline-flex items-center gap-1.5 text-white">
                <Database className="w-3.5 h-3.5 text-emerald-400" /> Cloud Workspace
              </span>
              <span className={`font-mono text-[11px] ${isCloudSignedIn ? 'text-emerald-400' : 'text-amber-400'}`}>
                {isCloudSignedIn ? 'Active' : metadata.isGuest ? 'Guest Mode' : 'Signed out'}
              </span>
            </div>
            <p className="text-xs text-[#94a3b8]">
              Automatic multi-device sync for trades, setups, accounts, and mindset logs.
            </p>
          </div>

          <div className="space-y-1 sm:border-l sm:border-white/[0.07] sm:pl-6">
            <div className="flex items-center justify-between gap-2 text-xs text-[#94a3b8]">
              <span className="font-medium inline-flex items-center gap-1.5 text-white">
                <HardDrive className="w-3.5 h-3.5 text-emerald-400" /> Local Cache
              </span>
              {isCloudSignedIn ? (
                <button
                  type="button"
                  onClick={handleForceFreshSyncClick}
                  disabled={isFreshSyncing || isSyncing}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] hover:border-emerald-500/30 text-[11px] font-semibold text-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className={`w-3 h-3 text-emerald-400 ${isFreshSyncing ? 'animate-spin' : ''}`} />
                  <span>{isFreshSyncing ? 'Refreshing...' : 'Force Fresh Sync'}</span>
                </button>
              ) : (
                <span className="font-mono text-[11px] text-emerald-400">Active</span>
              )}
            </div>
            <p className="text-xs text-[#94a3b8]">
              Instant local writes with background cloud reconciliation.
            </p>
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/[0.07]">
          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="py-2.5 px-4 rounded-xl btn-primary-obsidian text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Now to Cloud'}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleExportTradesExcel}
            disabled={isCsvExporting}
            className="py-2.5 px-4 rounded-xl bg-white/[0.025] hover:bg-white/[0.05] border border-white/[0.05] hover:border-emerald-500/25 text-[#F8FAFC] font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 disabled:cursor-wait"
          >
            {isCsvExporting ? (
              <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span>{isCsvExporting ? 'Exporting...' : `Export Excel (${currentTrades.length})`}</span>
          </motion.button>

          <div className="flex items-center gap-2">
            {onExportData && (
              <motion.button
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={onExportData}
                className="flex-1 py-2.5 px-3 rounded-xl bg-white/[0.025] hover:bg-white/[0.05] border border-white/[0.05] hover:border-emerald-500/25 text-[#F8FAFC] font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#8B989E]" />
                <span>JSON</span>
              </motion.button>
            )}
            {onImportData && (
              <label className="flex-1 py-2.5 px-3 rounded-xl bg-white/[0.025] hover:bg-white/[0.05] border border-white/[0.05] hover:border-emerald-500/25 text-[#F8FAFC] font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5 text-[#8B989E]" />
                <span>Import</span>
                <input type="file" accept=".json" onChange={handleJsonImport} className="hidden" />
              </label>
            )}
          </div>
        </div>
      </SpotlightCard>

      {/* Trader Profile */}
      <SpotlightCard variants={itemVariants} className="rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="relative z-10 flex items-center justify-between border-b border-white/[0.07] pb-4">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-white">Trader Profile</h3>
          </div>
          {isSaved && (
            <motion.span
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="text-xs text-emerald-400 font-semibold flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Saved
            </motion.span>
          )}
        </div>

        <form onSubmit={handleProfileSave} className="relative z-10 space-y-5 text-xs">
          <div className="flex items-center gap-4">
            <img
              src={userAvatar}
              alt="Trader Avatar"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-white/[0.14] flex-shrink-0"
            />
            <div className="space-y-0.5 min-w-0 flex-1">
              <div className="font-display font-semibold text-white text-base truncate">
                {userName || 'Trader'}
              </div>
              <div className="text-xs text-[#94a3b8]">
                Select a monogram preset below or upload a custom photo.
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="text-[#8B989E] font-medium block mb-1.5">Display Name</label>
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="e.g. Alex Rivers"
                className="w-full bg-white/[0.025] border border-white/[0.05] rounded-xl px-3.5 py-2.5 text-[#F8FAFC] focus:outline-none focus:border-emerald-400/50 text-xs font-medium transition-colors"
              />
            </div>

            <div>
              <label className="text-[#8B989E] font-medium block mb-1.5">Upload Custom Photo</label>
              <label className="w-full flex items-center justify-center gap-2 py-2.5 px-3.5 bg-white/[0.025] hover:bg-white/[0.05] border border-white/[0.05] hover:border-emerald-500/25 rounded-xl cursor-pointer text-[#cbd5e1] hover:text-[#F8FAFC] font-medium transition-colors">
                <Camera className="w-3.5 h-3.5 text-[#8B989E]" />
                <span>Choose Image File</span>
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div>
            <label className="text-[#94a3b8] font-medium block mb-2">Monogram Presets</label>
            <div className="flex flex-wrap gap-2.5">
              {PRESET_AVATARS.map((url, idx) => (
                <motion.button
                  key={idx}
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => setUserAvatar(url)}
                  className={`relative w-10 h-10 rounded-full overflow-hidden border-2 transition-all cursor-pointer ${
                    userAvatar === url
                      ? 'border-emerald-400 scale-105'
                      : 'border-white/[0.08] hover:border-white/30'
                  }`}
                >
                  <img src={url} alt={`Monogram ${idx + 1}`} className="w-full h-full object-cover" />
                </motion.button>
              ))}
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="submit"
              className="px-6 py-2.5 rounded-xl btn-primary-obsidian text-xs cursor-pointer"
            >
              Save Profile Changes
            </motion.button>
          </div>
        </form>
      </SpotlightCard>

      {/* Account & Data Management ("Danger Zone") */}
      <motion.section
        variants={itemVariants}
        aria-labelledby="danger-zone-heading"
        className="rounded-2xl p-5 sm:p-6 space-y-4"
        style={
          theme === 'dark'
            ? {
                background: 'rgba(12, 16, 17, 0.40)',
                backdropFilter: 'blur(20px) saturate(130%)',
                WebkitBackdropFilter: 'blur(20px) saturate(130%)',
                border: '1px solid rgba(239, 68, 68, 0.24)',
                boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.05)',
              }
            : {
                background: 'rgba(255, 255, 255, 0.84)',
                backdropFilter: 'blur(16px) saturate(130%)',
                WebkitBackdropFilter: 'blur(16px) saturate(130%)',
                border: '1px solid rgba(220, 38, 38, 0.24)',
                boxShadow:
                  'inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 4px 20px rgba(15, 23, 42, 0.04)',
              }
        }
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-red-400/90">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Account &amp; Data Management</span>
            </div>
            <h3
              id="danger-zone-heading"
              className="font-display text-base font-semibold text-[#F8FAFC]"
            >
              Delete Account &amp; Data
            </h3>
            <p className="text-xs text-[#94a3b8] leading-relaxed">
              Schedule permanent deletion of your PipVault account and all associated data (trades,
              accounts, equity history, playbooks, notes, and preferences). If you do not log back
              in within 7 days, your data will be completely and permanently erased from the
              database.
            </p>
          </div>

          <div className="shrink-0 flex sm:justify-end">
            <motion.button
              type="button"
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setIsDeleteAccountModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap bg-[#FEF2F2] hover:bg-red-100/80 dark:bg-[rgba(239,68,68,0.14)] dark:hover:bg-[rgba(239,68,68,0.24)] border border-red-500/30 dark:border-[rgba(239,68,68,0.35)] hover:border-red-500/50 dark:hover:border-[rgba(239,68,68,0.55)] text-[#DC2626] hover:text-[#B91C1C] dark:text-[#FCA5A5] dark:hover:text-[#FEE2E2]"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Delete My Account</span>
            </motion.button>
          </div>
        </div>
      </motion.section>

      {/* Strict 2-Step Account Deletion Confirmation Modal */}
      <DeleteAccountModal
        isOpen={isDeleteAccountModalOpen}
        onClose={() => setIsDeleteAccountModalOpen(false)}
        onConfirmDelete={async () => {
          const result = onScheduleAccountDeletion
            ? await onScheduleAccountDeletion()
            : await repository.scheduleAccountDeletion();
          if (result.success) {
            setIsDeleteAccountModalOpen(false);
          }
          return result;
        }}
      />

      {/* Legal & Compliance Footer */}
      <motion.footer
        variants={itemVariants}
        className="pt-2 pb-4 border-t border-white/[0.07] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#8B989E]"
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-[#CBD5E1]">PipVault</span>
          <span className="opacity-40" aria-hidden="true">·</span>
          <span className="font-mono text-[11px]">pipvault.com</span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <a
            href="/privacy"
            onClick={(e) => {
              if (!onNavigateLegal || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                return;
              }
              e.preventDefault();
              onNavigateLegal('/privacy');
            }}
            className="hover:text-emerald-400 transition-colors"
          >
            Privacy Policy
          </a>
          <span className="opacity-35" aria-hidden="true">·</span>
          <a
            href="/terms"
            onClick={(e) => {
              if (!onNavigateLegal || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                return;
              }
              e.preventDefault();
              onNavigateLegal('/terms');
            }}
            className="hover:text-emerald-400 transition-colors"
          >
            Terms &amp; Conditions
          </a>
        </div>
      </motion.footer>
    </motion.div>
  );
};
