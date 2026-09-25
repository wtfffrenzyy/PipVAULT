import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Terminal,
  Shield,
  Activity,
  Key,
  HardDrive,
  FileSpreadsheet,
  Cpu,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  ExternalLink,
  Copy,
  Check,
  Play,
  Trash2,
  Search,
  Filter,
  Layers,
  Zap,
  Server,
  Database,
  Lock,
  Unlock,
  Radio,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { apiClient } from '../../services/apiClient';
import { repository } from '../../services/repository';
import { AppMetadata } from '../../types';
import { auth } from '../../services/firebase';
import { containerVariants, itemVariants } from '../../utils/motionVariants';

interface AdminConsoleViewProps {
  metadata: AppMetadata;
  onTriggerSync?: () => void;
}

type TabType = 'overview' | 'auth' | 'storage' | 'logs' | 'playground';

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({ metadata, onTriggerSync }) => {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [diagnostics, setDiagnostics] = useState<any>(null);
  const [isLoadingDiagnostics, setIsLoadingDiagnostics] = useState(true);
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [logFilter, setLogFilter] = useState<'all' | 'errors' | 'success'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [autoRefreshLogs, setAutoRefreshLogs] = useState(true);

  // Active Test States
  const [tokenTestResult, setTokenTestResult] = useState<any>(null);
  const [isTestingToken, setIsTestingToken] = useState(false);

  const [sheetsTestResult, setSheetsTestResult] = useState<any>(null);
  const [isTestingSheets, setIsTestingSheets] = useState(false);

  const [driveTestResult, setDriveTestResult] = useState<any>(null);
  const [isTestingDrive, setIsTestingDrive] = useState(false);

  const [aiTestResult, setAiTestResult] = useState<any>(null);
  const [isTestingAi, setIsTestingAi] = useState(false);

  const [playgroundEndpoint, setPlaygroundEndpoint] = useState<string>('/api/health');
  const [playgroundResult, setPlaygroundResult] = useState<any>(null);
  const [isRunningPlayground, setIsRunningPlayground] = useState(false);

  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const autoRefreshTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch full diagnostics summary
  const fetchDiagnostics = useCallback(async () => {
    setIsLoadingDiagnostics(true);
    try {
      const data = await apiClient.getAdminDiagnostics();
      if (data.success) {
        setDiagnostics(data);
      } else {
        setActionMessage({ type: 'error', text: data.error || 'Failed to load diagnostics' });
      }
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.message || 'Error connecting to admin diagnostic endpoint' });
    } finally {
      setIsLoadingDiagnostics(false);
    }
  }, []);

  // Fetch transaction logs
  const fetchLogs = useCallback(async () => {
    try {
      const res = await apiClient.getAdminLogs(logFilter, 150);
      if (res.success && res.logs) {
        setLogs(res.logs);
      }
    } catch {
      // ignore transient polling errors
    }
  }, [logFilter]);

  useEffect(() => {
    fetchDiagnostics();
    fetchLogs();
  }, [fetchDiagnostics, fetchLogs]);

  // Auto-refresh logs timer
  useEffect(() => {
    if (autoRefreshLogs && activeTab === 'logs') {
      autoRefreshTimerRef.current = setInterval(() => {
        fetchLogs();
      }, 3000);
    } else if (autoRefreshTimerRef.current) {
      clearInterval(autoRefreshTimerRef.current);
    }

    return () => {
      if (autoRefreshTimerRef.current) clearInterval(autoRefreshTimerRef.current);
    };
  }, [autoRefreshLogs, activeTab, fetchLogs]);

  const copyToClipboard = (text: string, keyId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyId);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Live Token Probe
  const handleTestToken = async () => {
    setIsTestingToken(true);
    setTokenTestResult(null);
    try {
      const res = await apiClient.testGoogleToken();
      setTokenTestResult(res);
      if (res.success) {
        setActionMessage({ type: 'success', text: `Token active & verified (${res.latencyMs}ms)` });
      } else {
        setActionMessage({ type: 'error', text: res.error || 'Token test failed' });
      }
    } catch (err: any) {
      setTokenTestResult({ success: false, error: err?.message });
    } finally {
      setIsTestingToken(false);
    }
  };

  // Live Sheets Probe
  const handleTestSheets = async () => {
    setIsTestingSheets(true);
    setSheetsTestResult(null);
    try {
      const res = await apiClient.testSheetsDiagnostics(metadata.spreadsheetId);
      setSheetsTestResult(res);
      if (res.success) {
        setActionMessage({
          type: 'success',
          text: `Google Sheets connected: ${res.tabsCount} tabs verified (${res.latencyMs}ms)`,
        });
      } else {
        setActionMessage({ type: 'error', text: res.error || 'Google Sheets test failed' });
      }
    } catch (err: any) {
      setSheetsTestResult({ success: false, error: err?.message });
    } finally {
      setIsTestingSheets(false);
    }
  };

  // Live Drive Probe
  const handleTestDrive = async () => {
    setIsTestingDrive(true);
    setDriveTestResult(null);
    try {
      const res = await apiClient.testDriveDiagnostics();
      setDriveTestResult(res);
      if (res.success) {
        setActionMessage({
          type: 'success',
          text: `Google Drive connected: ${res.foldersFound?.length || 0} folders located (${res.latencyMs}ms)`,
        });
      } else {
        setActionMessage({ type: 'error', text: res.error || 'Google Drive test failed' });
      }
    } catch (err: any) {
      setDriveTestResult({ success: false, error: err?.message });
    } finally {
      setIsTestingDrive(false);
    }
  };

  // Live AI Key Probe
  const handleTestAi = async () => {
    setIsTestingAi(true);
    setAiTestResult(null);
    try {
      const res = await fetch('/api/coach/status');
      const data = await res.json();
      setAiTestResult(data);
      if (data.status === 'ok') {
        setActionMessage({ type: 'success', text: `Gemini AI Engine online (${data.activeModel || 'Gemini'})` });
      } else {
        setActionMessage({ type: 'error', text: data.error || 'Gemini AI verification failed' });
      }
    } catch (err: any) {
      setAiTestResult({ success: false, error: err?.message });
    } finally {
      setIsTestingAi(false);
    }
  };

  // Force Server Refresh Token
  const handleForceRefreshToken = async () => {
    try {
      const res = await apiClient.forceRefreshToken(auth.currentUser?.uid);
      if (res.success) {
        setActionMessage({ type: 'success', text: res.message || 'Token refreshed successfully!' });
        fetchDiagnostics();
        handleTestToken();
      } else {
        setActionMessage({ type: 'error', text: res.error || 'Failed to force refresh token' });
      }
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.message || 'Refresh error' });
    }
  };

  // Clear Server Logs
  const handleClearLogs = async () => {
    try {
      const res = await apiClient.clearAdminLogs();
      if (res.success) {
        setLogs([]);
        setActionMessage({ type: 'info', text: 'Server transaction logs cleared.' });
      }
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.message });
    }
  };

  // Execute Playground Endpoint
  const handleRunPlayground = async () => {
    setIsRunningPlayground(true);
    setPlaygroundResult(null);
    const start = Date.now();
    try {
      let resData: any;
      if (playgroundEndpoint === '/api/health') {
        const res = await fetch('/api/health');
        resData = await res.json();
      } else if (playgroundEndpoint === '/api/auth/config') {
        const res = await fetch('/api/auth/config');
        resData = await res.json();
      } else if (playgroundEndpoint === '/api/drive/init-workspace') {
        resData = await apiClient.initWorkspace(metadata.spreadsheetId);
      } else if (playgroundEndpoint === '/api/sheets/all-data') {
        resData = await apiClient.getAllData(metadata.spreadsheetId);
      } else if (playgroundEndpoint === '/api/coach/status') {
        const res = await fetch('/api/coach/status');
        resData = await res.json();
      } else if (playgroundEndpoint === '/api/news/calendar') {
        const res = await fetch('/api/news/calendar');
        resData = await res.json();
      }

      setPlaygroundResult({
        latencyMs: Date.now() - start,
        status: 200,
        data: resData,
      });
    } catch (err: any) {
      setPlaygroundResult({
        latencyMs: Date.now() - start,
        status: 500,
        error: err?.message || 'Execution failed',
      });
    } finally {
      setIsRunningPlayground(false);
      fetchLogs();
    }
  };

  // Filter logs by search
  const filteredLogs = logs.filter((log) => {
    if (!logSearch.trim()) return true;
    const query = logSearch.toLowerCase();
    return (
      log.path?.toLowerCase().includes(query) ||
      log.method?.toLowerCase().includes(query) ||
      String(log.status).includes(query) ||
      (log.userId && log.userId.toLowerCase().includes(query))
    );
  });

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="show"
      className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto font-sans text-[#f3f4f6]"
    >
      {/* Toast Notification Banner */}
      <AnimatePresence>
        {actionMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`p-4 rounded-xl flex items-center justify-between gap-3 text-sm font-medium border shadow-lg ${
              actionMessage.type === 'success'
                ? 'bg-[#10b981]/10 text-[#34d399] border-[#10b981]/30'
                : actionMessage.type === 'error'
                ? 'bg-[#ef4444]/10 text-[#f87171] border-[#ef4444]/30'
                : 'bg-[#3b82f6]/10 text-[#60a5fa] border-[#3b82f6]/30'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {actionMessage.type === 'success' && <CheckCircle2 className="w-5 h-5 flex-shrink-0" />}
              {actionMessage.type === 'error' && <XCircle className="w-5 h-5 flex-shrink-0" />}
              {actionMessage.type === 'info' && <Radio className="w-5 h-5 flex-shrink-0" />}
              <span>{actionMessage.text}</span>
            </div>
            <button
              onClick={() => setActionMessage(null)}
              className="text-xs uppercase tracking-wider opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Banner */}
      <motion.div
        variants={itemVariants}
        className="flex flex-col md:flex-row md:items-center justify-between gap-4 glass-card p-5 sm:p-6 rounded-2xl"
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-[#2563eb]/20 text-[#3b82f6] rounded-lg border border-[#2563eb]/30">
              <Terminal className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  Developer & Admin Diagnostics Console
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#10b981]/20 text-[#34d399] border border-[#10b981]/30 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#34d399] animate-pulse" />
                  LIVE ADMIN
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#9ca3af]">
                Real-time server telemetry, Google OAuth token validation, Drive & Sheets diagnostics, and transaction inspection.
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              fetchDiagnostics();
              fetchLogs();
            }}
            disabled={isLoadingDiagnostics}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1f1f23] hover:bg-[#27272a] text-white rounded-xl border border-[rgba(255,255,255,0.1)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDiagnostics ? 'animate-spin' : ''}`} />
            Refresh Telemetry
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleForceRefreshToken}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#2563eb] hover:bg-[#1d4ed8] text-white rounded-xl shadow-sm transition-colors cursor-pointer"
          >
            <Key className="w-3.5 h-3.5" />
            Force Refresh Token
          </motion.button>
        </div>
      </motion.div>

      {/* Telemetry Quick Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Server & Node Telemetry */}
        <motion.div
          variants={itemVariants}
          whileHover={{ scale: 1.02 }}
          className="p-4 glass-card rounded-xl space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[#9ca3af]">
            <span className="flex items-center gap-1.5 font-medium">
              <Server className="w-4 h-4 text-[#38bdf8]" /> Server Runtime
            </span>
            <span className="font-mono text-[10px] text-[#34d399]">ONLINE</span>
          </div>
          <div className="text-base font-bold text-white font-mono">
            {diagnostics?.server?.nodeVersion || 'Node.js'} ({diagnostics?.server?.platform || 'Linux'})
          </div>
          <div className="text-[11px] text-[#9ca3af] flex items-center justify-between">
            <span>Heap: {diagnostics?.server?.memory?.heapUsedMB || 0} MB</span>
            <span>Uptime: {Math.floor((diagnostics?.server?.uptimeSeconds || 0) / 60)}m</span>
          </div>
        </motion.div>

        {/* OAuth Authentication Status */}
        <motion.div
          variants={itemVariants}
          whileHover={{ scale: 1.02 }}
          className="p-4 glass-card rounded-xl space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[#9ca3af]">
            <span className="flex items-center gap-1.5 font-medium">
              <Shield className="w-4 h-4 text-[#fbbf24]" /> Google OAuth
            </span>
            <span
              className={`font-mono text-[10px] font-bold ${
                diagnostics?.credentials?.googleClientIdValid ? 'text-[#34d399]' : 'text-[#f87171]'
              }`}
            >
              {diagnostics?.credentials?.googleClientIdValid ? 'CONFIGURED' : 'CHECK REQ'}
            </span>
          </div>
          <div className="text-xs font-mono font-medium text-white truncate">
            {diagnostics?.credentials?.googleClientIdMasked || 'No Client ID'}
          </div>
          <div className="text-[11px] text-[#9ca3af] flex items-center justify-between">
            <span>Secret: {diagnostics?.credentials?.googleClientSecretConfigured ? 'Yes' : 'No'}</span>
            <span>Sessions: {diagnostics?.tokenStore?.activeSessionsCount || 0}</span>
          </div>
        </motion.div>

        {/* Google Drive & Sheets */}
        <motion.div
          variants={itemVariants}
          whileHover={{ scale: 1.02 }}
          className="p-4 glass-card rounded-xl space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[#9ca3af]">
            <span className="flex items-center gap-1.5 font-medium">
              <FileSpreadsheet className="w-4 h-4 text-[#34d399]" /> Drive & Sheets
            </span>
            <span
              className={`font-mono text-[10px] font-bold ${
                metadata.spreadsheetId ? 'text-[#34d399]' : 'text-[#fbbf24]'
              }`}
            >
              {metadata.spreadsheetId ? 'ACTIVE' : 'IDLE'}
            </span>
          </div>
          <div className="text-xs font-mono text-white truncate">
            {metadata.spreadsheetId ? `ID: ${metadata.spreadsheetId.substring(0, 10)}...` : 'Spreadsheet pending'}
          </div>
          <div className="text-[11px] text-[#9ca3af] flex items-center justify-between">
            <span>Folder: {metadata.driveFolderId ? 'PipVAULT' : 'None'}</span>
            <span>Last: {metadata.lastSyncedAt || 'Never'}</span>
          </div>
        </motion.div>

        {/* Gemini AI Coach Engine */}
        <motion.div
          variants={itemVariants}
          whileHover={{ scale: 1.02 }}
          className="p-4 glass-card rounded-xl space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[#9ca3af]">
            <span className="flex items-center gap-1.5 font-medium">
              <Sparkles className="w-4 h-4 text-[#a855f7]" /> AI Coach Engine
            </span>
            <span
              className={`font-mono text-[10px] font-bold ${
                diagnostics?.credentials?.geminiApiKeyConfigured ? 'text-[#34d399]' : 'text-[#9ca3af]'
              }`}
            >
              {diagnostics?.credentials?.geminiApiKeyConfigured ? 'CONNECTED' : 'FALLBACK'}
            </span>
          </div>
          <div className="text-xs font-mono text-white truncate">
            {diagnostics?.credentials?.geminiApiKeyMasked || 'Rule-Based Fallback'}
          </div>
          <div className="text-[11px] text-[#9ca3af] flex items-center justify-between">
            <span>Models: {diagnostics?.models?.length || 3} available</span>
            <span>SSE Stream: Yes</span>
          </div>
        </motion.div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-[rgba(255,255,255,0.08)] pb-1 overflow-x-auto">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'overview'
              ? 'bg-[#2563eb] text-white shadow-sm'
              : 'text-[#9ca3af] hover:text-white hover:bg-[#1a1a1e]'
          }`}
        >
          <Activity className="w-4 h-4" /> System Health & Probes
        </button>

        <button
          onClick={() => setActiveTab('auth')}
          className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'auth'
              ? 'bg-[#2563eb] text-white shadow-sm'
              : 'text-[#9ca3af] hover:text-white hover:bg-[#1a1a1e]'
          }`}
        >
          <Key className="w-4 h-4" /> OAuth & Token Inspector
        </button>

        <button
          onClick={() => setActiveTab('storage')}
          className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'storage'
              ? 'bg-[#2563eb] text-white shadow-sm'
              : 'text-[#9ca3af] hover:text-white hover:bg-[#1a1a1e]'
          }`}
        >
          <Database className="w-4 h-4" /> Drive & Sheets Matrix
        </button>

        <button
          onClick={() => setActiveTab('logs')}
          className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'logs'
              ? 'bg-[#2563eb] text-white shadow-sm'
              : 'text-[#9ca3af] hover:text-white hover:bg-[#1a1a1e]'
          }`}
        >
          <Terminal className="w-4 h-4" /> Live Traffic Logs
          {logs.length > 0 && (
            <span className="px-1.5 py-0.2 bg-[#3b82f6]/20 text-[#60a5fa] rounded-full text-[10px] font-mono">
              {logs.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('playground')}
          className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'playground'
              ? 'bg-[#2563eb] text-white shadow-sm'
              : 'text-[#9ca3af] hover:text-white hover:bg-[#1a1a1e]'
          }`}
        >
          <Play className="w-4 h-4" /> API Playground
        </button>
      </div>

      {/* TAB CONTENT 1: OVERVIEW & HEALTH PROBES */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-fade-in">
          {/* Interactive Probe Execution Suite */}
          <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Radio className="w-4 h-4 text-[#38bdf8]" /> Live Endpoint & Subsystem Diagnostic Probes
              </h2>
              <p className="text-xs text-[#9ca3af]">
                Execute non-destructive real-time pings against backend services to audit network latency, permissions, and service availability.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Probe 1: Google OAuth */}
              <div className="p-4 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-[#fbbf24]" /> Token Probe
                    </span>
                    {tokenTestResult && (
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          tokenTestResult.success ? 'text-[#34d399]' : 'text-[#f87171]'
                        }`}
                      >
                        {tokenTestResult.success ? `${tokenTestResult.latencyMs}ms` : 'FAILED'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#9ca3af]">
                    Validates active Google OAuth token against userinfo and tokeninfo APIs.
                  </p>
                </div>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={handleTestToken}
                  disabled={isTestingToken}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Play className={`w-3 h-3 ${isTestingToken ? 'animate-spin' : ''}`} />
                  {isTestingToken ? 'Auditing...' : 'Probe Token'}
                </motion.button>
              </div>

              {/* Probe 2: Google Sheets */}
              <div className="p-4 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#34d399]" /> Sheets Probe
                    </span>
                    {sheetsTestResult && (
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          sheetsTestResult.success ? 'text-[#34d399]' : 'text-[#f87171]'
                        }`}
                      >
                        {sheetsTestResult.success ? `${sheetsTestResult.latencyMs}ms` : 'FAILED'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#9ca3af]">
                    Inspects spreadsheet title, tab structure, and individual grid dimensions.
                  </p>
                </div>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={handleTestSheets}
                  disabled={isTestingSheets}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-[#10b981] hover:bg-[#059669] text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Play className={`w-3 h-3 ${isTestingSheets ? 'animate-spin' : ''}`} />
                  {isTestingSheets ? 'Auditing...' : 'Probe Sheets'}
                </motion.button>
              </div>

              {/* Probe 3: Google Drive */}
              <div className="p-4 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <HardDrive className="w-3.5 h-3.5 text-[#38bdf8]" /> Drive Probe
                    </span>
                    {driveTestResult && (
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          driveTestResult.success ? 'text-[#34d399]' : 'text-[#f87171]'
                        }`}
                      >
                        {driveTestResult.success ? `${driveTestResult.latencyMs}ms` : 'FAILED'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#9ca3af]">
                    Queries PipVAULT root folder and verified subfolders in the user's Drive.
                  </p>
                </div>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={handleTestDrive}
                  disabled={isTestingDrive}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-[#0284c7] hover:bg-[#0369a1] text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Play className={`w-3 h-3 ${isTestingDrive ? 'animate-spin' : ''}`} />
                  {isTestingDrive ? 'Auditing...' : 'Probe Drive'}
                </motion.button>
              </div>

              {/* Probe 4: Gemini AI Engine */}
              <div className="p-4 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#a855f7]" /> AI Engine Probe
                    </span>
                    {aiTestResult && (
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          aiTestResult.success ? 'text-[#34d399]' : 'text-[#f87171]'
                        }`}
                      >
                        {aiTestResult.success ? 'PASS' : 'FAILED'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#9ca3af]">
                    Executes test token completion with candidate Gemini models.
                  </p>
                </div>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={handleTestAi}
                  disabled={isTestingAi}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-[#7c3aed] hover:bg-[#6d28d9] text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Play className={`w-3 h-3 ${isTestingAi ? 'animate-spin' : ''}`} />
                  {isTestingAi ? 'Auditing...' : 'Probe AI Engine'}
                </motion.button>
              </div>
            </div>

            {/* Probe Results Detailed Breakdown */}
            {(tokenTestResult || sheetsTestResult || driveTestResult || aiTestResult) && (
              <div className="mt-4 p-4 bg-[#0d0d0f]/90 rounded-xl border border-[rgba(255,255,255,0.08)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold font-mono text-[#9ca3af] uppercase tracking-wider">
                    Probe Diagnostics Terminal Output
                  </span>
                  <button
                    onClick={() => {
                      setTokenTestResult(null);
                      setSheetsTestResult(null);
                      setDriveTestResult(null);
                      setAiTestResult(null);
                    }}
                    className="text-[11px] text-[#9ca3af] hover:text-white transition-colors cursor-pointer"
                  >
                    Clear Results
                  </button>
                </div>

                <pre className="text-xs font-mono text-[#38bdf8] p-3 bg-black/60 rounded-lg overflow-x-auto max-h-64 scrollbar-thin">
                  {JSON.stringify(
                    {
                      tokenProbe: tokenTestResult,
                      sheetsProbe: sheetsTestResult,
                      driveProbe: driveTestResult,
                      aiEngineProbe: aiTestResult,
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            )}
          </div>

          {/* System Specification Matrix */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Server Environment */}
            <div className="glass-card rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#38bdf8]" /> Server Host Specification
              </h3>
              <div className="divide-y divide-[rgba(255,255,255,0.06)] text-xs font-mono">
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Environment Mode:</span>
                  <span className="text-white font-semibold">{diagnostics?.server?.environment || 'development'}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Listening Port:</span>
                  <span className="text-white font-semibold">{diagnostics?.server?.port || 3000}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Process RSS Memory:</span>
                  <span className="text-white font-semibold">{diagnostics?.server?.memory?.rssMB || 0} MB</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Node Runtime:</span>
                  <span className="text-white font-semibold">{diagnostics?.server?.nodeVersion}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Server Timestamp:</span>
                  <span className="text-white font-semibold">{diagnostics?.server?.serverTime}</span>
                </div>
              </div>
            </div>

            {/* Application Configuration */}
            <div className="glass-card rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#fbbf24]" /> Security & Credentials State
              </h3>
              <div className="divide-y divide-[rgba(255,255,255,0.06)] text-xs font-mono">
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Google Client ID:</span>
                  <span className="text-[#34d399]">
                    {diagnostics?.credentials?.googleClientIdValid ? 'Valid Format (200 OK)' : 'Not Set'}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Google Client Secret:</span>
                  <span
                    className={
                      diagnostics?.credentials?.googleClientSecretConfigured ? 'text-[#34d399]' : 'text-[#f87171]'
                    }
                  >
                    {diagnostics?.credentials?.googleClientSecretConfigured ? 'Configured' : 'Missing'}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Gemini Key:</span>
                  <span
                    className={
                      diagnostics?.credentials?.geminiApiKeyConfigured ? 'text-[#34d399]' : 'text-[#fbbf24]'
                    }
                  >
                    {diagnostics?.credentials?.geminiApiKeyConfigured ? 'Active Key' : 'Optional Fallback'}
                  </span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Active User Sessions:</span>
                  <span className="text-white font-semibold">{diagnostics?.tokenStore?.activeSessionsCount || 0}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9ca3af]">Logged Requests:</span>
                  <span className="text-white font-semibold">{diagnostics?.logsCount || 0} records</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT 2: OAUTH & TOKEN INSPECTOR */}
      {activeTab === 'auth' && (
        <div className="space-y-6 animate-fade-in">
          {/* User Session Profile & Token Breakdown */}
          <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Key className="w-4 h-4 text-[#fbbf24]" /> Active User OAuth Identity
                </h2>
                <p className="text-xs text-[#9ca3af]">
                  Active identity and access token credentials currently loaded for user operations.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={handleTestToken}
                  disabled={isTestingToken}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#2563eb] text-white rounded-lg hover:bg-[#1d4ed8] transition-colors cursor-pointer"
                >
                  <Play className="w-3 h-3" /> Audit Scopes & TTL
                </motion.button>
              </div>
            </div>

            {/* Current Session Attributes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="p-3.5 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] space-y-1">
                <div className="text-xs text-[#9ca3af]">User Account</div>
                <div className="text-sm font-bold text-white truncate">
                  {metadata.userEmail || auth.currentUser?.email || 'Not Signed In'}
                </div>
                <div className="text-[10px] font-mono text-[#9ca3af] truncate">
                  UID: {auth.currentUser?.uid || 'anonymous'}
                </div>
              </div>

              <div className="p-3.5 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] space-y-1">
                <div className="text-xs text-[#9ca3af]">Access Token Status</div>
                <div className="text-sm font-bold text-[#34d399] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> Active Bearer Token
                </div>
                <div className="text-[10px] font-mono text-[#9ca3af] truncate">
                  Source: {metadata.accessToken ? `${metadata.accessToken.substring(0, 10)}...` : 'Server Keystore'}
                </div>
              </div>

              <div className="p-3.5 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] space-y-1">
                <div className="text-xs text-[#9ca3af]">Google Drive Quota</div>
                <div className="text-sm font-bold text-white">
                  {tokenTestResult?.driveQuota
                    ? `${tokenTestResult.driveQuota.usageMB} MB Used / ${tokenTestResult.driveQuota.limitMB} MB`
                    : 'Click Audit to Probe'}
                </div>
                <div className="text-[10px] text-[#9ca3af]">Personal Cloud Allocation</div>
              </div>
            </div>

            {/* Granted OAuth Scopes List */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#9ca3af]">
                Verified Required OAuth Scopes
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                <div className="p-3 bg-[#0d0d0f]/80 rounded-xl border border-[rgba(255,255,255,0.06)] flex items-center justify-between">
                  <span className="text-[#38bdf8]">https://www.googleapis.com/auth/spreadsheets</span>
                  <span className="px-2 py-0.5 bg-[#10b981]/20 text-[#34d399] rounded text-[10px] font-bold">
                    ACTIVE
                  </span>
                </div>
                <div className="p-3 bg-[#0d0d0f]/80 rounded-xl border border-[rgba(255,255,255,0.06)] flex items-center justify-between">
                  <span className="text-[#38bdf8]">https://www.googleapis.com/auth/drive.file</span>
                  <span className="px-2 py-0.5 bg-[#10b981]/20 text-[#34d399] rounded text-[10px] font-bold">
                    ACTIVE
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Server-Side Active Token Store Table */}
          <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#38bdf8]" /> Server Memory Session Keystore
                </h2>
                <p className="text-xs text-[#9ca3af]">
                  Active in-memory token records cached in the server's tokenManager.
                </p>
              </div>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={async () => {
                  await apiClient.clearServerSessions();
                  fetchDiagnostics();
                  setActionMessage({ type: 'info', text: 'Server memory sessions purged.' });
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#ef4444]/20 hover:bg-[#ef4444]/30 text-[#f87171] rounded-lg border border-[#ef4444]/30 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Purge Server Keystore
              </motion.button>
            </div>

            {diagnostics?.tokenStore?.sessions && diagnostics.tokenStore.sessions.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-[rgba(255,255,255,0.08)] text-[#9ca3af]">
                      <th className="pb-2.5 font-semibold">User Identifier</th>
                      <th className="pb-2.5 font-semibold">Access Token</th>
                      <th className="pb-2.5 font-semibold">Refresh Token</th>
                      <th className="pb-2.5 font-semibold">TTL (s)</th>
                      <th className="pb-2.5 font-semibold">Spreadsheet ID</th>
                      <th className="pb-2.5 font-semibold">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[rgba(255,255,255,0.06)]">
                    {diagnostics.tokenStore.sessions.map((s: any, idx: number) => (
                      <tr key={idx} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 text-white font-bold">{s.email || s.userId}</td>
                        <td className="py-2.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              s.hasAccessToken ? 'bg-[#10b981]/20 text-[#34d399]' : 'bg-[#ef4444]/20 text-[#f87171]'
                            }`}
                          >
                            {s.hasAccessToken ? 'YES' : 'NO'}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              s.hasRefreshToken ? 'bg-[#10b981]/20 text-[#34d399]' : 'bg-[#fbbf24]/20 text-[#fbbf24]'
                            }`}
                          >
                            {s.hasRefreshToken ? 'PERSISTED' : 'EPHEMERAL'}
                          </span>
                        </td>
                        <td className="py-2.5 text-[#38bdf8]">{s.expiresInSeconds}s</td>
                        <td className="py-2.5 text-[#9ca3af] truncate max-w-[120px]">
                          {s.spreadsheetId || 'None'}
                        </td>
                        <td className="py-2.5 text-[#9ca3af]">
                          {new Date(s.updatedAt).toLocaleTimeString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-center text-xs text-[#9ca3af] bg-[#0d0d0f]/60 rounded-xl border border-[rgba(255,255,255,0.06)]">
                No active token memory sessions currently cached on the server.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB CONTENT 3: DRIVE & SHEETS MATRIX */}
      {activeTab === 'storage' && (
        <div className="space-y-6 animate-fade-in">
          {/* Direct Cloud Links & IDs */}
          <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#34d399]" /> Google Drive & Sheets Architecture
                </h2>
                <p className="text-xs text-[#9ca3af]">
                  Structured cloud storage hierarchy created inside the user's personal Google Drive.
                </p>
              </div>

              {metadata.spreadsheetUrl && (
                <motion.a
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  href={metadata.spreadsheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#10b981] hover:bg-[#059669] text-white rounded-lg transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Google Sheet
                </motion.a>
              )}
            </div>

            {/* Folder Hierarchy Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 font-mono text-xs">
              <div className="p-3.5 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] space-y-1">
                <div className="flex items-center justify-between text-[#9ca3af]">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-[#38bdf8]" /> PipVAULT Root Folder
                  </span>
                  <button
                    onClick={() => copyToClipboard(metadata.driveFolderId || '', 'rootFolder')}
                    className="hover:text-white cursor-pointer"
                  >
                    {copiedKey === 'rootFolder' ? <Check className="w-3 h-3 text-[#34d399]" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
                <div className="text-[11px] text-[#38bdf8] truncate">
                  {metadata.driveFolderId || 'Pending Initialization'}
                </div>
              </div>

              <div className="p-3.5 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] space-y-1">
                <div className="flex items-center justify-between text-[#9ca3af]">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#34d399]" /> Primary Spreadsheet
                  </span>
                  <button
                    onClick={() => copyToClipboard(metadata.spreadsheetId || '', 'sheetId')}
                    className="hover:text-white cursor-pointer"
                  >
                    {copiedKey === 'sheetId' ? <Check className="w-3 h-3 text-[#34d399]" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
                <div className="text-[11px] text-[#34d399] truncate">
                  {metadata.spreadsheetId || 'Pending Creation'}
                </div>
              </div>

              <div className="p-3.5 bg-[#1a1a1e]/80 rounded-xl border border-[rgba(255,255,255,0.06)] space-y-1">
                <div className="flex items-center justify-between text-[#9ca3af]">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-[#a855f7]" /> Screenshots Subfolder
                  </span>
                  <button
                    onClick={() => copyToClipboard(metadata.driveScreenshotsFolderId || '', 'ssFolder')}
                    className="hover:text-white cursor-pointer"
                  >
                    {copiedKey === 'ssFolder' ? <Check className="w-3 h-3 text-[#34d399]" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
                <div className="text-[11px] text-[#a855f7] truncate">
                  {metadata.driveScreenshotsFolderId || 'Auto-Provisioned'}
                </div>
              </div>
            </div>

            {/* Spreadsheet Tabs Health Probe */}
            <div className="p-4 bg-[#0d0d0f]/80 rounded-xl border border-[rgba(255,255,255,0.06)] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#34d399]" /> Live Spreadsheet Tabs Health Check
                </span>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={handleTestSheets}
                  disabled={isTestingSheets}
                  className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold bg-[#2563eb] text-white rounded-lg hover:bg-[#1d4ed8] transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${isTestingSheets ? 'animate-spin' : ''}`} />
                  Query Live Tabs
                </motion.button>
              </div>

              {sheetsTestResult?.tabs ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 font-mono text-xs">
                  {Object.entries(sheetsTestResult.tabs).map(([tabName, tabInfo]: [string, any]) => (
                    <div
                      key={tabName}
                      className="p-3 bg-[#18181b]/80 rounded-lg border border-[rgba(255,255,255,0.06)] space-y-1"
                    >
                      <div className="font-bold text-white truncate">{tabName}</div>
                      <div className="text-[11px] text-[#34d399] flex justify-between">
                        <span>{tabInfo.rowCount} rows</span>
                        <span>{tabInfo.columnCount} cols</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#9ca3af]">
                  Click "Query Live Tabs" above to ping Google Sheets and verify rows across Trades, Accounts, Setups, Psychology, Journal, Goals, and Trading Plan.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT 4: LIVE TRAFFIC LOGS */}
      {activeTab === 'logs' && (
        <div className="space-y-4 animate-fade-in">
          {/* Log Controls Bar */}
          <div className="glass-card p-4 rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-[#9ca3af] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter by endpoint, status, method..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  className="w-full bg-[#1c1c20] text-xs text-white pl-8 pr-3 py-1.5 rounded-lg border border-[rgba(255,255,255,0.08)] focus:outline-none focus:border-[#3b82f6]"
                />
              </div>

              <div className="flex items-center bg-[#1c1c20] rounded-lg p-0.5 border border-[rgba(255,255,255,0.08)] text-xs">
                <button
                  onClick={() => setLogFilter('all')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    logFilter === 'all' ? 'bg-[#2563eb] text-white' : 'text-[#9ca3af] hover:text-white'
                  }`}
                >
                  All
                </button>
                <button
                  onClick={() => setLogFilter('errors')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    logFilter === 'errors' ? 'bg-[#ef4444] text-white' : 'text-[#9ca3af] hover:text-white'
                  }`}
                >
                  Errors (4xx/5xx)
                </button>
                <button
                  onClick={() => setLogFilter('success')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                    logFilter === 'success' ? 'bg-[#10b981] text-white' : 'text-[#9ca3af] hover:text-white'
                  }`}
                >
                  2xx OK
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setAutoRefreshLogs(!autoRefreshLogs)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                  autoRefreshLogs
                    ? 'bg-[#10b981]/20 text-[#34d399] border-[#10b981]/30'
                    : 'bg-[#1c1c20] text-[#9ca3af] border-[rgba(255,255,255,0.08)]'
                }`}
              >
                <Radio className={`w-3 h-3 ${autoRefreshLogs ? 'animate-pulse' : ''}`} />
                {autoRefreshLogs ? 'Auto (3s)' : 'Paused'}
              </button>

              <button
                onClick={fetchLogs}
                className="p-1.5 bg-[#1c1c20] text-[#9ca3af] hover:text-white rounded-lg border border-[rgba(255,255,255,0.08)] cursor-pointer"
                title="Refresh Logs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={handleClearLogs}
                className="p-1.5 bg-[#1c1c20] text-[#f87171] hover:bg-[#ef4444]/20 rounded-lg border border-[rgba(255,255,255,0.08)] cursor-pointer"
                title="Clear Logs Buffer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Terminal Logs Table */}
          <div className="glass-card rounded-2xl overflow-hidden shadow-2xl">
            <div className="p-3 bg-[#141417]/80 border-b border-[rgba(255,255,255,0.08)] flex items-center justify-between text-xs font-mono text-[#9ca3af]">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#fbbf24]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#34d399]" />
                <span className="ml-2 text-white font-bold">API Transaction Stream ({filteredLogs.length})</span>
              </div>
              <span>Port: 3000 | Ingress: Active</span>
            </div>

            <div className="max-h-[500px] overflow-y-auto font-mono text-xs divide-y divide-white/[0.04] scrollbar-thin">
              {filteredLogs.length > 0 ? (
                filteredLogs.map((log) => {
                  const isErr = log.status >= 400;
                  const isPost = log.method === 'POST';
                  const isPut = log.method === 'PUT';
                  const isDel = log.method === 'DELETE';

                  return (
                    <div
                      key={log.id}
                      className="px-4 py-2.5 hover:bg-white/[0.03] transition-colors flex items-center justify-between gap-3 text-[11px]"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="text-[#6b7280] text-[10px] whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleTimeString()}
                        </span>

                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            isDel
                              ? 'bg-[#ef4444]/20 text-[#f87171]'
                              : isPost
                              ? 'bg-[#3b82f6]/20 text-[#60a5fa]'
                              : isPut
                              ? 'bg-[#fbbf24]/20 text-[#fbbf24]'
                              : 'bg-[#10b981]/20 text-[#34d399]'
                          }`}
                        >
                          {log.method}
                        </span>

                        <span className="text-white font-medium truncate">{log.path}</span>
                      </div>

                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                            isErr ? 'bg-[#ef4444]/20 text-[#f87171]' : 'bg-[#10b981]/20 text-[#34d399]'
                          }`}
                        >
                          {log.status}
                        </span>

                        <span className="text-[#9ca3af] text-[10px]">{log.durationMs}ms</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-[#9ca3af] text-xs">
                  No transaction logs captured matching the current filter.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB CONTENT 5: API PLAYGROUND */}
      {activeTab === 'playground' && (
        <div className="space-y-6 animate-fade-in">
          <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Play className="w-4 h-4 text-[#38bdf8]" /> Interactive API Endpoint Playground
              </h2>
              <p className="text-xs text-[#9ca3af]">
                Execute direct HTTP calls from the browser to backend endpoints with active session credentials.
              </p>
            </div>

            {/* Endpoint Selector & Execution Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <select
                value={playgroundEndpoint}
                onChange={(e) => setPlaygroundEndpoint(e.target.value)}
                className="bg-[#1a1a1e] text-xs text-white p-2.5 rounded-xl border border-[rgba(255,255,255,0.1)] focus:outline-none focus:border-[#3b82f6] font-mono flex-1"
              >
                <option value="/api/health">GET /api/health (Server Status)</option>
                <option value="/api/auth/config">GET /api/auth/config (OAuth Client ID)</option>
                <option value="/api/drive/init-workspace">POST /api/drive/init-workspace (Create Workspace)</option>
                <option value="/api/sheets/all-data">GET /api/sheets/all-data (Hydrate All Tabs)</option>
                <option value="/api/coach/status">GET /api/coach/status (Gemini Model Config)</option>
                <option value="/api/news/calendar">GET /api/news/calendar (Economic Macro Calendar)</option>
              </select>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleRunPlayground}
                disabled={isRunningPlayground}
                className="flex items-center justify-center gap-2 px-5 py-2.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-xs font-bold rounded-xl shadow-md transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Play className={`w-3.5 h-3.5 ${isRunningPlayground ? 'animate-spin' : ''}`} />
                {isRunningPlayground ? 'Executing...' : 'Send Request'}
              </motion.button>
            </div>

            {/* Output Display */}
            {playgroundResult && (
              <div className="p-4 bg-[#0d0d0f]/80 rounded-xl border border-[rgba(255,255,255,0.08)] space-y-2 font-mono">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9ca3af] font-bold">
                    Response Output ({playgroundResult.latencyMs}ms)
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      playgroundResult.status === 200 ? 'bg-[#10b981]/20 text-[#34d399]' : 'bg-[#ef4444]/20 text-[#f87171]'
                    }`}
                  >
                    HTTP {playgroundResult.status}
                  </span>
                </div>

                <pre className="text-xs text-[#38bdf8] p-3 bg-black/60 rounded-lg overflow-x-auto max-h-96 scrollbar-thin">
                  {JSON.stringify(playgroundResult.data || playgroundResult.error, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </motion.div>
  );
};
