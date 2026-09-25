import React, { useState } from 'react';
import {
  RefreshCw,
  AlertCircle,
  HardDrive,
  FileSpreadsheet,
  ShieldCheck,
  TrendingUp,
  BrainCircuit,
  Layers,
  Sparkles,
  Lock,
  ArrowRight,
  Activity,
  CheckCircle2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { LiquidGlassBackground } from './LiquidGlassBackground';

interface LoginGateProps {
  onSignInWithGoogle: () => Promise<boolean>;
  onExploreAsGuest?: () => void;
}

export const LoginGate: React.FC<LoginGateProps> = ({
  onSignInWithGoogle,
  onExploreAsGuest,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      const success = await onSignInWithGoogle();
      if (!success) {
        setErrorMsg('Sign-in popup was closed before completion. Please click below to try again.');
        setLoading(false);
      }
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string };
      const code = errorObj?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Sign-in popup was closed. Click below to try again.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Popup was blocked by your browser. Please allow popups for this site and try again.');
      } else {
        setErrorMsg(errorObj?.message || 'Failed to sign in with Google.');
      }
      setLoading(false);
    }
  };

  const tickerItems = [
    { symbol: 'EUR/USD', price: '1.08450', change: '+0.32%', up: true },
    { symbol: 'XAU/USD', price: '2,492.60', change: '+0.88%', up: true },
    { symbol: 'GBP/USD', price: '1.31820', change: '-0.14%', up: false },
    { symbol: 'USD/JPY', price: '144.65', change: '-0.45%', up: false },
    { symbol: 'NAS100', price: '19,840.5', change: '+1.15%', up: true },
    { symbol: 'BTC/USD', price: '64,250.0', change: '+2.40%', up: true },
  ];

  return (
    <div className="min-h-screen text-[#f5f5f5] flex flex-col justify-between font-sans relative overflow-x-hidden selection:bg-neutral-700 selection:text-white">
      {/* Animated Liquid Refraction Background Mesh */}
      <LiquidGlassBackground theme="dark" />

      {/* Top Header Navigation Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-8 py-6 flex items-center justify-between border-b border-[rgba(255,255,255,0.06)]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-neutral-800 to-neutral-700 border border-[rgba(255,255,255,0.15)] flex items-center justify-center shadow-lg shadow-black/40">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-white">PipVAULT</span>
            <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 uppercase tracking-wider">
              Cloud DB v5
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 text-xs text-neutral-400 bg-neutral-900/80 px-3 py-1.5 rounded-xl border border-[rgba(255,255,255,0.08)]">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Google Drive Ready</span>
          </div>
        </div>
      </header>

      {/* Hero & Login Section */}
      <main className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-8 py-8 sm:py-12 flex-1 flex flex-col lg:flex-row items-center justify-center gap-12 lg:gap-16">
        {/* Left Column: Product Value & Capabilities */}
        <div className="flex-1 max-w-2xl text-left space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-neutral-900/90 border border-[rgba(255,255,255,0.12)] text-xs font-medium text-neutral-300">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Institutional-Grade Forex, Futures & CFD Journal</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.12]">
            Master Your Edge With{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400">
              Private Cloud Sync
            </span>
          </h1>

          <p className="text-base sm:text-lg text-neutral-400 leading-relaxed max-w-xl">
            Log your executions, track prop firm evaluations, analyze psychological discipline, and sync everything directly to your private <strong className="text-neutral-200">Google Drive</strong> in real-time.
          </p>

          {/* Feature Grid Pills */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
            <div className="p-4 rounded-2xl bg-neutral-900/60 border border-[rgba(255,255,255,0.07)] hover:border-neutral-700 transition-all flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20 shrink-0">
                <HardDrive className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">Google Drive Database</h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Stores <code className="text-neutral-300 font-mono text-[11px]">PipVAULT/pipvault_database.json</code> with automated backups.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-900/60 border border-[rgba(255,255,255,0.07)] hover:border-neutral-700 transition-all flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">Live Sheets Mirroring</h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Chronological multi-tab ledger with full formula calculations and CSV exports.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-900/60 border border-[rgba(255,255,255,0.07)] hover:border-neutral-700 transition-all flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">Prop Firm Matrix</h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Track 2-Phase evaluations, drawdown limits, profit targets, and funded accounts.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-900/60 border border-[rgba(255,255,255,0.07)] hover:border-neutral-700 transition-all flex items-start gap-3.5">
              <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20 shrink-0">
                <BrainCircuit className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">AI Coach & Mindset</h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Instant trade audits, psychological tagging, and emotional discipline review.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: High-Impact Auth Terminal Card */}
        <div className="w-full max-w-md">
          <div className="relative bg-[#141416] border border-[rgba(255,255,255,0.12)] rounded-3xl p-8 sm:p-10 shadow-2xl shadow-black/80 backdrop-blur-xl flex flex-col space-y-6">
            <div className="text-center space-y-2">
              <div className="inline-flex p-3 rounded-2xl bg-neutral-900 border border-neutral-700/60 text-emerald-400 shadow-inner mb-1">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-white">Access Your Vault</h2>
              <p className="text-xs sm:text-sm text-neutral-400">
                Sign in with Google to sync your trades across devices with private cloud storage.
              </p>
            </div>

            {/* Error Alert Display */}
            {errorMsg && (
              <div className="w-full p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-start gap-3 text-left">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="font-semibold">Authentication Notice</p>
                  <p className="mt-0.5 text-rose-300/90">{errorMsg}</p>
                </div>
              </div>
            )}

            {/* Google Sign-In Button */}
            <div className="space-y-3 pt-2">
              <button
                type="button"
                id="google-signin-main-button"
                disabled={loading}
                onClick={handleSignIn}
                className="w-full h-14 rounded-2xl bg-white hover:bg-neutral-100 active:scale-[0.98] text-[#0a0a0b] font-bold text-sm sm:text-base flex items-center justify-center gap-3.5 transition-all shadow-lg shadow-white/10 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer group"
              >
                {loading ? (
                  <div className="flex items-center gap-3 text-[#0a0a0b]">
                    <RefreshCw className="w-5 h-5 animate-spin text-[#0a0a0b]" />
                    <span className="font-bold">Opening Secure Sign-In...</span>
                  </div>
                ) : (
                  <>
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                      />
                    </svg>
                    <span>Continue with Google</span>
                    <ArrowRight className="w-4 h-4 ml-1 opacity-60 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>

              {onExploreAsGuest && (
                <button
                  type="button"
                  onClick={onExploreAsGuest}
                  className="w-full py-2.5 text-xs text-neutral-400 hover:text-neutral-200 transition-colors font-medium cursor-pointer"
                >
                  Explore in offline preview mode
                </button>
              )}
            </div>

            {/* Privacy & Trust Assurances */}
            <div className="pt-4 border-t border-[rgba(255,255,255,0.07)] space-y-2 text-[11px] text-neutral-400 text-left">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Isolated in your personal Google Drive folder (<code className="text-neutral-300">PipVAULT/</code>)</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Automatic session caching & persistent sign-in on refresh</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Zero vendor lock-in — export anytime to JSON, CSV & Sheets</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Live Market Ribbon */}
      <footer className="relative z-10 w-full border-t border-[rgba(255,255,255,0.08)] bg-neutral-950/80 backdrop-blur-md py-3 overflow-hidden">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-neutral-400 shrink-0 mr-4 font-mono text-[11px]">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">LIVE WATCHLIST:</span>
          </div>

          <div className="flex items-center gap-6 overflow-x-auto no-scrollbar py-0.5">
            {tickerItems.map((item) => (
              <div key={item.symbol} className="flex items-center gap-2 shrink-0 font-mono text-xs">
                <span className="text-neutral-300 font-semibold">{item.symbol}</span>
                <span className="text-white">{item.price}</span>
                <span className={item.up ? 'text-emerald-400' : 'text-rose-400'}>{item.change}</span>
              </div>
            ))}
          </div>

          <div className="hidden md:block text-[11px] text-neutral-500 shrink-0 ml-4 font-sans">
            PipVAULT Institutional © 2026
          </div>
        </div>
      </footer>
    </div>
  );
};
