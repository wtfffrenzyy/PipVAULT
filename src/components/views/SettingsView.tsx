import React, { useState, useEffect } from 'react';
import {
  Settings,
  User,
  Camera,
  Check,
  RefreshCw,
  ExternalLink,
  Key,
  Eye,
  EyeOff,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Cpu,
  Trash2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AppMetadata } from '../../types';
import { geminiKeyService } from '../../services/geminiKey';

interface SettingsViewProps {
  metadata: AppMetadata;
  onUpdateProfile: (userName: string, userAvatar: string) => void;
  onExportData?: () => void;
  onImportData?: (jsonStr: string) => boolean;
  onResetData?: () => void;
  onTriggerSync?: () => Promise<{ success: boolean; message: string }> | void;
  onOpenAuthModal?: () => void;
}

const PRESET_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  metadata,
  onUpdateProfile,
}) => {
  const [userName, setUserName] = useState(metadata.userName || 'Alex Rivers');
  const [userAvatar, setUserAvatar] = useState(metadata.userAvatar || PRESET_AVATARS[0]);
  const [isSaved, setIsSaved] = useState(false);

  // Gemini API Key State
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [selectedModel, setSelectedModel] = useState(() => geminiKeyService.getPreferredModel() || 'gemini-3.1-flash-lite');
  const [isKeySaved, setIsKeySaved] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [hasCustomKey, setHasCustomKey] = useState(false);

  useEffect(() => {
    const existingKey = geminiKeyService.getKey();
    setApiKeyInput(existingKey);
    setHasCustomKey(Boolean(existingKey));
    setSelectedModel(geminiKeyService.getPreferredModel());
  }, []);

  const handleSaveApiKey = () => {
    geminiKeyService.setKey(apiKeyInput);
    geminiKeyService.setPreferredModel(selectedModel);
    setHasCustomKey(Boolean(apiKeyInput.trim()));
    setIsKeySaved(true);
    setTimeout(() => setIsKeySaved(false), 2500);
  };

  const handleClearApiKey = () => {
    geminiKeyService.clearKey();
    setApiKeyInput('');
    setHasCustomKey(false);
    setVerificationResult(null);
  };

  const handleVerifyApiKey = async () => {
    setIsVerifying(true);
    setVerificationResult(null);
    try {
      const res = await geminiKeyService.verifyKey(apiKeyInput);
      if (res.success) {
        setVerificationResult({
          success: true,
          message: res.message || `API key verified and connected successfully! (${res.model || selectedModel})`,
        });
      } else {
        setVerificationResult({
          success: false,
          message: res.error || 'Verification failed. Please check that the key is valid.',
        });
      }
    } catch (err: any) {
      setVerificationResult({
        success: false,
        message: err?.message || 'Network error verifying API key.',
      });
    } finally {
      setIsVerifying(false);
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
          const url = event.target.result as string;
          setUserAvatar(url);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="p-3.5 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl mx-auto font-sans text-slate-800 dark:text-slate-200"
    >
      {/* Header Banner */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative overflow-hidden"
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>Settings & Preferences</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Manage your trader profile identity and AI coach Gemini credentials
            </p>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        {/* Gemini API Key Configuration Card */}
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.2 }}
          className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xl relative overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#232a3c] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Key className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  AI Coach & Gemini API Key
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Configure your personal Google Gemini API Key
                </span>
              </div>
            </div>
            {hasCustomKey ? (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Active Key
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Built-in Mode
              </span>
            )}
          </div>

          <div className="space-y-4 text-xs">
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Add your own Google Gemini API key to power real-time streaming trade critiques, multi-turn coach dialogues, and pattern audits directly with Google AI.
            </p>

            {/* API Key Input Field */}
            <div className="space-y-1.5">
              <label className="text-slate-700 dark:text-slate-300 font-bold block flex items-center justify-between">
                <span>Gemini API Key</span>
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium inline-flex items-center gap-1 text-[11px]"
                >
                  <span>Get Free Key at Google AI Studio</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </label>
              <div className="relative">
                <input
                  type={showApiKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => {
                    setApiKeyInput(e.target.value);
                    setVerificationResult(null);
                  }}
                  placeholder="Paste your Gemini API key (e.g. AIzaSy...)"
                  className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3.5 py-2.5 pr-10 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 font-mono text-xs transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Model Selection */}
            <div className="space-y-1.5">
              <label className="text-slate-700 dark:text-slate-300 font-bold block flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-indigo-500" />
                <span>Preferred Gemini Model</span>
              </label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 text-xs font-semibold"
              >
                <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Recommended - Ultra Low Latency & High Throughput)</option>
                <option value="gemini-3.6-flash">Gemini 3.6 Flash (Production Ready & Reliable)</option>
                <option value="gemini-flash-latest">Gemini Flash Latest (Fast & Adaptive)</option>
                <option value="gemini-3.7-flash">Gemini 3.7 Flash (Deep Reasoning)</option>
              </select>
            </div>

            {/* Verification Result Message */}
            <AnimatePresence>
              {verificationResult && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                    verificationResult.success
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {verificationResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-500" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                  )}
                  <span className="leading-relaxed">{verificationResult.message}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={handleSaveApiKey}
                className="py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-2"
              >
                {isKeySaved ? <Check className="w-4 h-4" /> : <Key className="w-4 h-4" />}
                <span>{isKeySaved ? 'API Key Saved!' : 'Save Key'}</span>
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={handleVerifyApiKey}
                disabled={isVerifying || !apiKeyInput.trim()}
                className="py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-[#181d2a] hover:bg-slate-200 dark:hover:bg-[#202738] border border-slate-200 dark:border-[#262c3e] text-slate-800 dark:text-slate-200 font-bold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-indigo-500 ${isVerifying ? 'animate-spin' : ''}`} />
                <span>{isVerifying ? 'Testing Connection...' : 'Test Connection'}</span>
              </motion.button>
            </div>

            {hasCustomKey && (
              <div className="pt-1 text-right">
                <button
                  type="button"
                  onClick={handleClearApiKey}
                  className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-semibold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove Custom API Key</span>
                </button>
              </div>
            )}
          </div>
        </motion.div>

        {/* Profile Settings Card */}
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.2 }}
          className="bg-white dark:bg-[#141822] border border-slate-200 dark:border-[#232a3c] rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#232a3c] pb-4">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Trader Profile
              </h3>
            </div>
            {isSaved && (
              <motion.span
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="text-xs text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1"
              >
                <Check className="w-4 h-4" /> Saved
              </motion.span>
            )}
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4 text-xs">
            {/* Current Avatar Preview */}
            <div className="flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 bg-slate-50 dark:bg-[#181d2a] rounded-xl border border-slate-200 dark:border-[#262c3e]">
              <img
                src={userAvatar}
                alt="Avatar Preview"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-indigo-500/50 shadow-md flex-shrink-0"
              />
              <div className="space-y-1 min-w-0 flex-1">
                <div className="font-bold text-slate-900 dark:text-white text-sm truncate">
                  {userName || 'Trader'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select preset avatar below or upload image photo.
                </div>
              </div>
            </div>

            {/* Name Input */}
            <div>
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">
                Trader Display Name
              </label>
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="e.g. Alex Rivers"
                className="w-full bg-slate-50 dark:bg-[#181d2a] border border-slate-200 dark:border-[#262c3e] rounded-xl px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 text-xs font-semibold"
              />
            </div>

            {/* Preset Avatars Selection */}
            <div>
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-2">Preset Avatars</label>
              <div className="flex flex-wrap gap-2">
                {PRESET_AVATARS.map((url, idx) => (
                  <motion.button
                    key={idx}
                    whileHover={{ scale: 1.12 }}
                    whileTap={{ scale: 0.92 }}
                    type="button"
                    onClick={() => setUserAvatar(url)}
                    className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden border-2 transition-all ${
                      userAvatar === url
                        ? 'border-indigo-600 scale-110 shadow-md shadow-indigo-600/30'
                        : 'border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    <img src={url} alt={`Avatar ${idx}`} className="w-full h-full object-cover" />
                  </motion.button>
                ))}
              </div>
            </div>

            {/* Upload Image Photo */}
            <div className="pt-1">
              <label className="text-slate-600 dark:text-slate-400 font-semibold block mb-1">Upload Photo</label>
              <label className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-slate-100 dark:bg-[#181d2a] hover:bg-slate-200 dark:hover:bg-[#202738] border border-slate-200 dark:border-[#262c3e] rounded-xl cursor-pointer text-slate-700 dark:text-slate-300 font-medium transition-colors">
                <Camera className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Choose Image File</span>
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-md shadow-indigo-600/20 transition-all mt-2"
            >
              Save Profile Changes
            </motion.button>
          </form>
        </motion.div>
      </div>
    </motion.div>
  );
};

