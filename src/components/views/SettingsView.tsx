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
  HardDrive,
  Database,
  Cloud,
  Download,
  Upload,
  Layers,
  FileText,
  FolderOpen,
  Sun,
  Moon,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AppMetadata } from '../../types';
import { geminiKeyService } from '../../services/geminiKey';
import { repository } from '../../services/repository';

interface SettingsViewProps {
  metadata: AppMetadata;
  onUpdateProfile: (userName: string, userAvatar: string) => void;
  onExportData?: () => void;
  onImportData?: (jsonStr: string) => boolean;
  onResetData?: () => void;
  onTriggerSync?: () => Promise<{ success: boolean; message: string }> | void;
  onOpenAuthModal?: () => void;
  theme?: 'dark' | 'light';
  setTheme?: (theme: 'dark' | 'light') => void;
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
  onExportData,
  onImportData,
  onTriggerSync,
  onOpenAuthModal,
  theme = 'dark',
  setTheme,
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

  // Sync state
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ success: boolean; message: string } | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isDriveExporting, setIsDriveExporting] = useState(false);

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

  const handleManualSync = async () => {
    if (!metadata.isLoggedIn && onOpenAuthModal) {
      onOpenAuthModal();
      return;
    }
    setIsSyncing(true);
    setSyncFeedback(null);
    try {
      if (onTriggerSync) {
        const res = await onTriggerSync();
        if (res) {
          setSyncFeedback(res);
        }
      } else {
        const res = await repository.syncNow();
        setSyncFeedback(res);
      }
    } catch (e: any) {
      setSyncFeedback({ success: false, message: e?.message || 'Sync failed.' });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleBackupToDrive = async () => {
    if (!metadata.isLoggedIn && onOpenAuthModal) {
      onOpenAuthModal();
      return;
    }
    setIsBackingUp(true);
    setSyncFeedback(null);
    try {
      const res = await repository.backupToGoogleDrive();
      setSyncFeedback(res);
    } catch (e: any) {
      setSyncFeedback({ success: false, message: e?.message || 'Drive backup failed.' });
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleExportToDrive = async () => {
    if (!metadata.isLoggedIn && onOpenAuthModal) {
      onOpenAuthModal();
      return;
    }
    setIsDriveExporting(true);
    setSyncFeedback(null);
    try {
      const res = await repository.exportToGoogleDrive();
      setSyncFeedback(res);
    } catch (e: any) {
      setSyncFeedback({ success: false, message: e?.message || 'Drive export failed.' });
    } finally {
      setIsDriveExporting(false);
    }
  };

  const handleRestoreFromDrive = async () => {
    if (!metadata.isLoggedIn && onOpenAuthModal) {
      onOpenAuthModal();
      return;
    }
    if (!window.confirm('Restore latest data from Google Sheet & Google Drive? Current unsaved local changes will be replaced.')) {
      return;
    }
    setIsRestoring(true);
    setSyncFeedback(null);
    try {
      const ok = await repository.restoreFromGoogleDrive();
      if (ok) {
        setSyncFeedback({
          success: true,
          message: 'Successfully restored all trades, accounts, setups, and psychology journals from Google Drive & Sheets!',
        });
      } else {
        setSyncFeedback({
          success: false,
          message: 'Could not restore database file from Google Drive. Please ensure Drive is connected.',
        });
      }
    } catch (e: any) {
      setSyncFeedback({ success: false, message: e?.message || 'Restore error occurred.' });
    } finally {
      setIsRestoring(false);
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

  const handleJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        if (text && onImportData) {
          const ok = onImportData(text);
          if (ok) {
            setSyncFeedback({ success: true, message: 'JSON database imported successfully!' });
          } else {
            setSyncFeedback({ success: false, message: 'Invalid JSON database file.' });
          }
        }
      };
      reader.readAsText(file);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="p-3.5 sm:p-6 space-y-5 sm:space-y-6 max-w-7xl mx-auto font-sans text-[#f5f5f5]"
    >
      {/* Header Banner */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="glass-card rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative overflow-hidden"
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#1f1f23] text-[#9ca3af] border border-[rgba(255,255,255,0.08)]">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-xl font-bold text-white flex items-center gap-2">
              <span>Settings & Cloud Preferences</span>
            </h2>
            <p className="text-xs text-[#9ca3af] mt-0.5">
              Manage your Google Drive database sync, appearance theme, trader identity, and AI Coach Gemini credentials
            </p>
          </div>
        </div>
      </motion.div>

      {/* Appearance & Theme Selector */}
      {setTheme && (
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.2 }}
          className="glass-card rounded-2xl p-4 sm:p-6 space-y-4 shadow-xl relative overflow-hidden"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[rgba(255,255,255,0.08)] pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.08)]">
                {theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider">
                  Appearance & Theme
                </h3>
                <p className="text-xs text-[#9ca3af]">
                  Select your preferred interface lighting mode
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-4 rounded-xl border flex items-center gap-3.5 transition-all text-left cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#1f1f23] border-[#3b82f6] ring-1 ring-[#3b82f6]'
                  : 'bg-[#131315] border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.2)]'
              }`}
            >
              <div className="p-2.5 rounded-lg bg-[#0a0a0b] text-[#f5f5f5] border border-[rgba(255,255,255,0.08)]">
                <Moon className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">Dark Mode</span>
                  {theme === 'dark' && <CheckCircle2 className="w-4 h-4 text-[#3b82f6]" />}
                </div>
                <p className="text-xs text-[#9ca3af] mt-0.5">
                  Pro terminal midnight palette for low-light trading sessions
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`p-4 rounded-xl border flex items-center gap-3.5 transition-all text-left cursor-pointer ${
                theme === 'light'
                  ? 'bg-[#1f1f23] border-[#3b82f6] ring-1 ring-[#3b82f6]'
                  : 'bg-[#131315] border-[rgba(255,255,255,0.08)] hover:border-[rgba(255,255,255,0.2)]'
              }`}
            >
              <div className="p-2.5 rounded-lg bg-[#ffffff] text-[#0f172a] border border-[#e2e8f0]">
                <Sun className="w-5 h-5 text-amber-500" />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">Light Mode</span>
                  {theme === 'light' && <CheckCircle2 className="w-4 h-4 text-[#3b82f6]" />}
                </div>
                <p className="text-xs text-[#9ca3af] mt-0.5">
                  Crisp, high-contrast light slate canvas for bright daytime review
                </p>
              </div>
            </button>
          </div>
        </motion.div>
      )}

      {/* Google Drive Cloud Database & Real-Time Sync Section */}
      <motion.div
        whileHover={{ y: -2 }}
        transition={{ duration: 0.2 }}
        className="glass-card rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xl relative overflow-hidden"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[rgba(255,255,255,0.08)] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.08)]">
              <HardDrive className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <span>Google Drive Cloud Database</span>
                {metadata.isLoggedIn ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#22c55e]/15 text-[#22c55e] border border-[#22c55e]/20 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e] animate-pulse" />
                    Auto-Sync (On Every Entry)
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#f59e0b]/15 text-[#f59e0b] border border-[#f59e0b]/20">
                    Local Mode
                  </span>
                )}
              </h3>
              <p className="text-xs text-[#9ca3af]">
                Primary database stored securely in your Google Drive (<code className="text-white font-mono">pipvault_database.json</code>) with sequential sync
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {metadata.syncSequence && metadata.syncSequence > 0 && (
              <span className="text-[11px] font-mono font-semibold px-2.5 py-1 rounded-lg bg-[#1f1f23] text-[#9ca3af] border border-[rgba(255,255,255,0.08)]">
                Seq #{metadata.syncSequence}
              </span>
            )}
            {metadata.lastSyncedAt && (
              <span className="text-[11px] text-[#9ca3af]">
                Last synced at <span className="text-white font-medium">{metadata.lastSyncedAt}</span>
              </span>
            )}
          </div>
        </div>

        {/* Sync Feedback Message */}
        <AnimatePresence>
          {syncFeedback && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                syncFeedback.success
                  ? 'bg-[#22c55e]/10 border-[#22c55e]/30 text-[#22c55e]'
                  : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#ef4444]'
              }`}
            >
              {syncFeedback.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#22c55e]" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#ef4444]" />
              )}
              <span className="leading-relaxed">{syncFeedback.message}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Cloud Architecture Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 bg-[#1f1f23] rounded-xl border border-[rgba(255,255,255,0.08)] space-y-1">
            <div className="flex items-center justify-between text-xs text-[#9ca3af]">
              <span className="font-semibold flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-white" /> Cloud Backend
              </span>
              <span className="font-mono text-[10px] text-[#22c55e]">CONNECTED</span>
            </div>
            <div className="text-xs font-bold text-white truncate">
              Google Drive & Sheets
            </div>
            <div className="text-[10px] text-[#9ca3af]">
              Real-time multi-tab spreadsheet database
            </div>
          </div>

          <div className="p-3.5 bg-[#1f1f23] rounded-xl border border-[rgba(255,255,255,0.08)] space-y-1">
            <div className="flex items-center justify-between text-xs text-[#9ca3af]">
              <span className="font-semibold flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-white" /> Drive Directory
              </span>
              {metadata.driveFolderId && (
                <a
                  href={`https://drive.google.com/drive/folders/${metadata.driveFolderId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white hover:underline text-[11px] inline-flex items-center gap-1"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3 text-[#9ca3af]" />
                </a>
              )}
            </div>
            <div className="text-xs font-bold text-white truncate">PipVAULT /</div>
            <div className="text-[10px] text-[#9ca3af]">Contains Screenshots/ & Backups/</div>
          </div>

          <div className="p-3.5 bg-[#1f1f23] rounded-xl border border-[rgba(255,255,255,0.08)] space-y-1">
            <div className="flex items-center justify-between text-xs text-[#9ca3af]">
              <span className="font-semibold flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-white" /> Google Sheets
              </span>
              {metadata.spreadsheetUrl && (
                <a
                  href={metadata.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white hover:underline text-[11px] inline-flex items-center gap-1"
                >
                  <span>View</span>
                  <ExternalLink className="w-3 h-3 text-[#9ca3af]" />
                </a>
              )}
            </div>
            <div className="text-xs font-bold text-white truncate">PipVAULT Trading Database</div>
            <div className="text-[10px] text-[#9ca3af]">Multi-tab real-time spreadsheet</div>
          </div>
        </div>

        {/* Database Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="py-2.5 px-3.5 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Syncing with Backend & Cloud...' : 'Manual Sync (Backend & Cloud)'}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleBackupToDrive}
            disabled={isBackingUp}
            className="py-2.5 px-3.5 rounded-xl bg-[#1f1f23] hover:bg-[#27272a] border border-[rgba(255,255,255,0.08)] text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <HardDrive className={`w-3.5 h-3.5 text-[#9ca3af] ${isBackingUp ? 'animate-spin' : ''}`} />
            <span>{isBackingUp ? 'Backing up...' : 'Backup to Drive (Backups/)'}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleRestoreFromDrive}
            disabled={isRestoring}
            className="py-2.5 px-3.5 rounded-xl bg-[#1f1f23] hover:bg-[#27272a] border border-[rgba(255,255,255,0.08)] text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Cloud className={`w-3.5 h-3.5 text-[#9ca3af] ${isRestoring ? 'animate-spin' : ''}`} />
            <span>{isRestoring ? 'Restoring...' : 'Restore from Cloud'}</span>
          </motion.button>

          {onExportData && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={onExportData}
              className="py-2.5 px-3.5 rounded-xl bg-[#1f1f23] hover:bg-[#27272a] border border-[rgba(255,255,255,0.08)] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#9ca3af]" />
              <span>Export Local JSON</span>
            </motion.button>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={handleExportToDrive}
            disabled={isDriveExporting}
            className="py-2.5 px-3.5 rounded-xl bg-[#1f1f23] hover:bg-[#27272a] border border-[rgba(255,255,255,0.08)] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Layers className="w-3.5 h-3.5 text-[#9ca3af]" />
            <span>{isDriveExporting ? 'Exporting...' : 'Export to Drive (Exports/)'}</span>
          </motion.button>

          {onImportData && (
            <label className="py-2.5 px-3.5 rounded-xl bg-[#1f1f23] hover:bg-[#27272a] border border-[rgba(255,255,255,0.08)] text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#9ca3af]" />
              <span>Import JSON File</span>
              <input type="file" accept=".json" onChange={handleJsonImport} className="hidden" />
            </label>
          )}
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        {/* Gemini API Key Configuration Card */}
        <motion.div
          whileHover={{ y: -2 }}
          transition={{ duration: 0.2 }}
          className="glass-card rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xl relative overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] pb-4">
            <div className="flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-[#1f1f23] text-[#9ca3af]">
                <Key className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider">
                  AI Coach & Gemini API Key
                </h3>
                <span className="text-[11px] text-[#9ca3af]">
                  Configure your personal Google Gemini API Key
                </span>
              </div>
            </div>
            {hasCustomKey ? (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#22c55e]/15 text-[#22c55e] border border-[#22c55e]/20 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Active Key
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#1f1f23] text-white border border-[rgba(255,255,255,0.08)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#9ca3af]" /> Built-in Mode
              </span>
            )}
          </div>

          <div className="space-y-4 text-xs">
            <p className="text-[#9ca3af] leading-relaxed">
              Add your own Google Gemini API key to power real-time streaming trade critiques, multi-turn coach dialogues, and pattern audits directly with Google AI.
            </p>

            {/* API Key Input Field */}
            <div className="space-y-1.5">
              <label className="text-[#9ca3af] font-semibold block flex items-center justify-between">
                <span>Gemini API Key</span>
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white hover:underline font-medium inline-flex items-center gap-1 text-[11px]"
                >
                  <span>Get Free Key at Google AI Studio</span>
                  <ExternalLink className="w-3 h-3 text-[#9ca3af]" />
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
                  className="w-full bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl px-3.5 py-2.5 pr-10 text-white focus:outline-none focus:border-[rgba(255,255,255,0.15)] font-mono text-xs transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey(!showApiKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9ca3af] hover:text-white transition-colors"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Model Selection */}
            <div className="space-y-1.5">
              <label className="text-[#9ca3af] font-semibold block flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#9ca3af]" />
                <span>Preferred Gemini Model</span>
              </label>
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.15)] text-xs font-medium"
              >
                <option value="gemini-3.5-flash">Gemini 3.5 Flash (Recommended - High Speed, Multimodal & Google Search)</option>
                <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Ultra Low Latency & High Speed)</option>
                <option value="gemini-2.5-flash">Gemini 2.5 Flash (Balanced Reasoning & Journal Auditing)</option>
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
                      ? 'bg-[#22c55e]/10 border-[#22c55e]/30 text-[#22c55e]'
                      : 'bg-[#ef4444]/10 border-[#ef4444]/30 text-[#ef4444]'
                  }`}
                >
                  {verificationResult.success ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#22c55e]" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#ef4444]" />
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
                className="py-2.5 px-4 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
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
                className="py-2.5 px-4 rounded-xl bg-[#1f1f23] hover:bg-[#27272a] border border-[rgba(255,255,255,0.08)] text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#9ca3af] ${isVerifying ? 'animate-spin' : ''}`} />
                <span>{isVerifying ? 'Testing Connection...' : 'Test Connection'}</span>
              </motion.button>
            </div>

            {hasCustomKey && (
              <div className="pt-1 text-right">
                <button
                  type="button"
                  onClick={handleClearApiKey}
                  className="text-xs text-[#ef4444] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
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
          className="glass-card rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] pb-4">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[#9ca3af]" />
              <h3 className="text-xs sm:text-sm font-bold text-white uppercase tracking-wider">
                Trader Profile
              </h3>
            </div>
            {isSaved && (
              <motion.span
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="text-xs text-[#22c55e] font-bold flex items-center gap-1"
              >
                <Check className="w-4 h-4" /> Saved
              </motion.span>
            )}
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4 text-xs">
            {/* Current Avatar Preview */}
            <div className="flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 bg-[#1f1f23] rounded-xl border border-[rgba(255,255,255,0.08)]">
              <img
                src={userAvatar}
                alt="Avatar Preview"
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border border-[rgba(255,255,255,0.15)] shadow-md flex-shrink-0"
              />
              <div className="space-y-1 min-w-0 flex-1">
                <div className="font-bold text-white text-sm truncate">
                  {userName || 'Trader'}
                </div>
                <div className="text-[11px] text-[#9ca3af]">
                  Select preset avatar below or upload image photo.
                </div>
              </div>
            </div>

            {/* Name Input */}
            <div>
              <label className="text-[#9ca3af] font-semibold block mb-1">
                Trader Display Name
              </label>
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="e.g. Alex Rivers"
                className="w-full bg-[#1f1f23] border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[rgba(255,255,255,0.15)] text-xs font-semibold"
              />
            </div>

            {/* Preset Avatars Selection */}
            <div>
              <label className="text-[#9ca3af] font-semibold block mb-2">Preset Avatars</label>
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
                        ? 'border-white scale-110 shadow-md'
                        : 'border-transparent hover:border-[rgba(255,255,255,0.3)]'
                    }`}
                  >
                    <img src={url} alt={`Avatar ${idx}`} className="w-full h-full object-cover" />
                  </motion.button>
                ))}
              </div>
            </div>

            {/* Upload Image Photo */}
            <div className="pt-1">
              <label className="text-[#9ca3af] font-semibold block mb-1">Upload Photo</label>
              <label className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-[#1f1f23] hover:bg-[#27272a] border border-[rgba(255,255,255,0.08)] rounded-xl cursor-pointer text-[#9ca3af] hover:text-white font-medium transition-colors">
                <Camera className="w-3.5 h-3.5 text-[#9ca3af]" />
                <span>Choose Image File</span>
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#e5e5e5] hover:bg-white text-[#0a0a0b] font-semibold text-xs shadow-sm transition-all mt-2 cursor-pointer"
            >
              Save Profile Changes
            </motion.button>
          </form>
        </motion.div>
      </div>
    </motion.div>
  );
};


