import React, { useState } from 'react';
import { RefreshCw, AlertCircle, Sparkles, Zap } from 'lucide-react';
import { PipVaultLogo } from './PipVaultLogo';

interface LoginGateProps {
  onSignInWithGoogle: () => Promise<boolean>;
}

export const LoginGate: React.FC<LoginGateProps> = ({ onSignInWithGoogle }) => {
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

  return (
    <div className="min-h-screen bg-[#07090e] text-white flex flex-col items-center justify-center p-6 sm:p-8 font-sans relative overflow-hidden selection:bg-indigo-500 selection:text-white">
      {/* Dynamic Background Glows */}
      <div className="absolute w-[600px] h-[600px] bg-emerald-600/15 rounded-full blur-[140px] pointer-events-none -top-32 -left-32" />
      <div className="absolute w-[600px] h-[600px] bg-indigo-500/10 rounded-full blur-[150px] pointer-events-none -bottom-32 -right-32" />

      {/* Main Aesthetic Login Card */}
      <div className="w-full max-w-md bg-[#0e121d]/90 backdrop-blur-2xl border border-slate-800/90 rounded-[2.5rem] p-8 sm:p-12 shadow-2xl shadow-black/80 relative z-10 flex flex-col items-center text-center space-y-8">
        {/* Custom Clean Geometric Brand Logo */}
        <div className="flex flex-col items-center justify-center">
          <PipVaultLogo size="xl" showWordmark={false} animate />
        </div>

        {/* Bold Aesthetic Typography */}
        <div className="space-y-2">
          <div className="flex items-center justify-center gap-1.5">
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white font-sans">
              Pip
            </h1>
            <h1 className="text-3xl sm:text-4xl font-black tracking-wider bg-gradient-to-r from-emerald-400 via-teal-400 to-indigo-400 bg-clip-text text-transparent uppercase font-sans">
              VAULT
            </h1>
          </div>
          <p className="text-xs sm:text-sm font-semibold tracking-wider text-slate-400 uppercase">
            AI COACH • MISTAKE AUDITOR • PRO JOURNAL
          </p>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="w-full p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5 text-left animate-shake">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="flex-1 font-medium">{errorMsg}</span>
          </div>
        )}

        {/* Sign In Action Button */}
        <div className="w-full pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={handleSignIn}
            className="w-full h-14 rounded-2xl bg-white hover:bg-slate-100 active:scale-[0.98] text-slate-950 font-black text-sm sm:text-base flex items-center justify-center gap-3.5 transition-all shadow-xl shadow-white/10 hover:shadow-indigo-500/20 disabled:opacity-60 disabled:cursor-not-allowed group cursor-pointer"
          >
            {loading ? (
              <div className="flex items-center gap-2.5 text-slate-900">
                <RefreshCw className="w-5 h-5 animate-spin text-indigo-600" />
                <span className="text-sm font-bold">Connecting Account...</span>
              </div>
            ) : (
              <>
                {/* Official Multi-Color Google SVG */}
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
                <span className="tracking-tight">Continue with Google</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
