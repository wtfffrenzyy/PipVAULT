import React, { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, Check, Copy } from 'lucide-react';
import {
  CRYPTO_NETWORKS,
  buildCryptoVerificationMessage,
  findCryptoNetwork,
  type CryptoNetworkId,
} from '../config/cryptoPayments';

interface CryptoPaymentPanelProps {
  selectedNetworkId: CryptoNetworkId;
  onSelectNetwork: (networkId: CryptoNetworkId) => void;
  amountUsd: number;
  accountEmail: string;
  isZeroTotal: boolean;
}

type CopyTarget = 'amount' | 'address' | 'message' | null;

async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea fallback
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const CryptoPaymentPanel: React.FC<CryptoPaymentPanelProps> = ({
  selectedNetworkId,
  onSelectNetwork,
  amountUsd,
  accountEmail,
  isZeroTotal,
}) => {
  const [copiedTarget, setCopiedTarget] = useState<CopyTarget>(null);
  const resetTimerRef = useRef<number | null>(null);

  const selectedNetwork = useMemo(
    () => findCryptoNetwork(selectedNetworkId),
    [selectedNetworkId]
  );

  const formattedAmount = amountUsd.toFixed(2);

  const verificationMessage = useMemo(
    () =>
      buildCryptoVerificationMessage({
        email: accountEmail,
        amountUsd,
        networkLabel: selectedNetwork.label,
        address: selectedNetwork.address,
      }),
    [accountEmail, amountUsd, selectedNetwork.address, selectedNetwork.label]
  );

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (target: Exclude<CopyTarget, null>, value: string) => {
    const ok = await copyTextSafely(value);
    if (!ok) return;
    setCopiedTarget(target);
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      setCopiedTarget(null);
    }, 2000);
  };

  return (
    <div
      data-testid="crypto-payment-panel"
      className="mt-4 rounded-2xl bg-[#07100c] border border-white/[0.1] p-4 sm:p-5 space-y-4 min-w-0 max-w-full"
    >
      {/* Network Tabs (3 pills, wrap cleanly on 375px) */}
      <div>
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#8aa095] mb-2">
          Select USDT Network
        </p>
        <div
          role="tablist"
          aria-label="USDT network"
          className="flex flex-wrap gap-2"
        >
          {CRYPTO_NETWORKS.map((net) => {
            const isSelected = net.id === selectedNetwork.id;
            return (
              <button
                key={net.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`crypto-network-tab-${net.id}`}
                onClick={() => onSelectNetwork(net.id)}
                className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#112a1e] text-[#86f0be] border-[#4fd37e]/60'
                    : 'bg-[#040a07] text-[#8aa095] border-white/[0.12] hover:text-[#eef6f1] hover:border-white/[0.24]'
                }`}
              >
                {net.label}
              </button>
            );
          })}
        </div>
      </div>

      {isZeroTotal ? (
        <div
          data-testid="crypto-zero-total-notice"
          className="rounded-xl bg-[#112a1e] border border-[#4fd37e]/40 p-3.5 text-[13px] font-medium text-[#86f0be]"
        >
          No transfer required — use card checkout for 100% codes
        </div>
      ) : (
        <>
          {/* Exact Amount Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl bg-[#040a07] border border-white/[0.1] px-3.5 py-2.5">
            <div className="text-[13px] text-[#cbd5e1] min-w-0">
              <span>Send exact amount: </span>
              <span
                data-testid="crypto-exact-amount"
                className="font-mono font-bold text-[#eef6f1] tabular-nums"
              >
                ${formattedAmount} USDT
              </span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy('amount', formattedAmount)}
              data-testid="crypto-copy-amount"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0d1813] hover:bg-[#112a1e] text-[#eef6f1] border border-white/[0.14] text-[11.5px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              {copiedTarget === 'amount' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#4fd37e]" aria-hidden="true" />
                  <span className="text-[#86f0be]">Copied ✓</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#8aa095]" aria-hidden="true" />
                  <span>Copy Amount</span>
                </>
              )}
            </button>
          </div>

          {/* Local Scannable QR Code + Full Wallet Address */}
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 min-w-0">
            <div
              className="shrink-0 inline-flex items-center justify-center rounded-[12px] bg-white p-3"
              aria-label={`QR code for ${selectedNetwork.label} USDT address`}
            >
              <QRCodeSVG
                value={selectedNetwork.address}
                size={168}
                level="M"
                includeMargin={false}
              />
            </div>

            <div className="flex-1 w-full min-w-0 space-y-2.5">
              <div>
                <p className="text-[11.5px] font-medium text-[#8aa095] mb-1">
                  {selectedNetwork.label} USDT Address
                </p>
                <div className="rounded-xl bg-[#040a07] border border-white/[0.12] px-3 py-2.5">
                  <p
                    data-testid="crypto-wallet-address"
                    className="font-mono text-[12.5px] leading-relaxed text-[#eef6f1] break-all select-all"
                  >
                    {selectedNetwork.address}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleCopy('address', selectedNetwork.address)}
                data-testid="crypto-copy-address"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#112a1e] hover:bg-[#173a29] text-[#eef6f1] border border-[#4fd37e]/45 text-[12.5px] font-semibold transition-colors cursor-pointer"
              >
                {copiedTarget === 'address' ? (
                  <>
                    <Check className="w-4 h-4 text-[#4fd37e]" aria-hidden="true" />
                    <span className="text-[#86f0be]">Copied ✓</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#4fd37e]" aria-hidden="true" />
                    <span>Copy Address</span>
                  </>
                )}
              </button>

              {selectedNetwork.sharedAddressNote && (
                <p className="text-[11.5px] leading-relaxed text-[#8aa095]">
                  {selectedNetwork.sharedAddressNote}
                </p>
              )}
            </div>
          </div>

          {/* Network Safety Warning */}
          <div
            role="note"
            data-testid="crypto-network-warning"
            className="flex items-start gap-2.5 rounded-xl bg-amber-500/[0.08] border border-amber-400/30 p-3 text-[12px] leading-relaxed text-amber-200/95"
          >
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{selectedNetwork.warning}</span>
          </div>

          {/* 3-Step Verification Instructions */}
          <div className="rounded-xl bg-[#040a07] border border-white/[0.08] p-3.5 space-y-2">
            <p className="text-[12px] font-semibold text-[#eef6f1]">
              How to verify &amp; activate Pro
            </p>
            <ol className="list-decimal list-inside space-y-1.5 text-[12px] leading-relaxed text-[#cbd5e1]">
              <li>
                Send <span className="font-mono text-[#eef6f1]">${formattedAmount} USDT</span> on{' '}
                <span className="text-[#eef6f1] font-medium">{selectedNetwork.label}</span> to the
                address above.
              </li>
              <li>
                Screenshot the completed transaction showing the TxID / Hash, amount, and network.
              </li>
              <li>
                Send the screenshot + your PipVault email to our team on Telegram or Discord — Pro
                is activated manually once verified on-chain.
              </li>
            </ol>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => void handleCopy('message', verificationMessage)}
                data-testid="crypto-copy-verification-message"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#0d1813] hover:bg-[#112a1e] text-[#eef6f1] border border-white/[0.14] text-[12px] font-semibold transition-colors cursor-pointer"
              >
                {copiedTarget === 'message' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#4fd37e]" aria-hidden="true" />
                    <span className="text-[#86f0be]">Copied ✓</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#4fd37e]" aria-hidden="true" />
                    <span>Copy Verification Message</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
