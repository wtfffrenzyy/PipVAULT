/**
 * PipVAULT API Client
 * Sends typed REST requests to /api/* with Google OAuth Bearer Token, User ID, and Spreadsheet ID headers.
 */

import { Trade, Account, Setup, PsychologyLog, JournalEntry, Goal, TradingPlan } from '../types';
import { getGoogleAccessToken } from './googleAuth';
import { auth } from './firebase';

function getAuthHeaders(spreadsheetId?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getGoogleAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (spreadsheetId) {
    headers['x-spreadsheet-id'] = spreadsheetId;
  }
  const uid = auth.currentUser?.uid;
  if (uid) {
    headers['x-user-id'] = uid;
  }
  return headers;
}

function handleAuthError(res: Response) {
  if (res.status === 401) {
    const url = res.url || '';
    // Only dispatch reconnect notification for explicit cloud sync and workspace initialization operations
    if (url.includes('/api/sync/') || url.includes('/api/drive/init-workspace') || url.includes('/api/sheets/all-data')) {
      const reason = 'Google authentication session expired (HTTP 401)';
      window.dispatchEvent(
        new CustomEvent('pipvault:reauth-required', {
          detail: { status: res.status, reason, url: res.url },
        })
      );
    }
  }
}

export interface WorkspaceInitResult {
  rootFolderId: string;
  screenshotsFolderId: string;
  backupsFolderId: string;
  exportsFolderId: string;
  reportsFolderId: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  cleanedDuplicatesCount: number;
}

export const apiClient = {
  // --- Get OAuth Client ID configuration from server ---
  async fetchAuthConfig(): Promise<{ clientId: string; isValid: boolean }> {
    try {
      const res = await fetch('/api/auth/config');
      if (!res.ok) return { clientId: '', isValid: false };
      return await res.json();
    } catch {
      return { clientId: '', isValid: false };
    }
  },

  // --- Exchange OAuth authorization code for fresh tokens with offline refresh_token ---
  async exchangeAuthCode(payload: {
    code: string;
    userId: string;
    email?: string;
    spreadsheetId?: string;
    driveFolderId?: string;
  }): Promise<{ success: boolean; accessToken?: string; expiresIn?: number; hasRefreshToken?: boolean; error?: string }> {
    try {
      const res = await fetch('/api/auth/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to exchange authorization code' };
      }
      return {
        success: true,
        accessToken: data.accessToken,
        expiresIn: data.expiresIn,
        hasRefreshToken: Boolean(data.hasRefreshToken),
      };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error exchanging auth code' };
    }
  },

  // --- Register or update active OAuth token session on server ---
  async registerSession(payload: {
    userId: string;
    accessToken?: string;
    refreshToken?: string;
    spreadsheetId?: string;
    driveFolderId?: string;
    email?: string;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: getAuthHeaders(payload.spreadsheetId),
        body: JSON.stringify(payload),
      });
      handleAuthError(res);
      const data = await res.json();
      return { success: res.ok && Boolean(data.success), error: data.error };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error registering session' };
    }
  },

  // --- Workspace Initialization & Duplicate Cleanup ---
  async initWorkspace(spreadsheetId?: string): Promise<{ success: boolean; workspace?: WorkspaceInitResult; error?: string }> {
    try {
      const res = await fetch('/api/drive/init-workspace', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to initialize Drive workspace' };
      }
      return { success: true, workspace: data.workspace };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error initializing workspace' };
    }
  },

  // --- Batch Get All Spreadsheet Data in 1 Request ---
  async getAllData(spreadsheetId?: string): Promise<{
    success: boolean;
    data?: {
      trades: Trade[];
      accounts: Account[];
      setups: Setup[];
      psychLogs: PsychologyLog[];
      journals: JournalEntry[];
      goals: Goal[];
      plan: TradingPlan | null;
    };
    error?: string;
  }> {
    try {
      const res = await fetch('/api/sheets/all-data', {
        headers: getAuthHeaders(spreadsheetId),
      });
      handleAuthError(res);
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to batch fetch spreadsheet data' };
      }
      return { success: true, data: json.data };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error loading spreadsheet data' };
    }
  },

  // --- Drive File Uploads ---
  async uploadScreenshot(
    tradeId: string,
    base64Url: string,
    tag?: string,
    filename?: string,
    spreadsheetId?: string
  ): Promise<{ success: boolean; driveFileId?: string; driveUrl?: string; fileName?: string; error?: string }> {
    try {
      const res = await fetch('/api/drive/upload-screenshot', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ tradeId, base64Url, tag, filename, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to upload screenshot' };
      }
      return { success: true, driveFileId: data.driveFileId, driveUrl: data.driveUrl, fileName: data.fileName };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error uploading screenshot' };
    }
  },

  async saveBackup(
    data: any,
    filename?: string,
    spreadsheetId?: string
  ): Promise<{ success: boolean; driveFileId?: string; driveUrl?: string; fileName?: string; error?: string }> {
    try {
      const res = await fetch('/api/drive/backup', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ data, filename, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to save backup to Drive' };
      }
      return { success: true, driveFileId: json.driveFileId, driveUrl: json.driveUrl, fileName: json.fileName };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error saving backup' };
    }
  },

  async saveExport(
    content: string,
    mimeType = 'text/csv',
    filename?: string,
    spreadsheetId?: string
  ): Promise<{ success: boolean; driveFileId?: string; driveUrl?: string; fileName?: string; error?: string }> {
    try {
      const res = await fetch('/api/drive/save-export', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ content, mimeType, filename, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to save export to Drive' };
      }
      return { success: true, driveFileId: json.driveFileId, driveUrl: json.driveUrl, fileName: json.fileName };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error saving export' };
    }
  },

  async saveReport(
    content: string,
    mimeType = 'application/json',
    filename?: string,
    spreadsheetId?: string
  ): Promise<{ success: boolean; driveFileId?: string; driveUrl?: string; fileName?: string; error?: string }> {
    try {
      const res = await fetch('/api/drive/save-report', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ content, mimeType, filename, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to save report to Drive' };
      }
      return { success: true, driveFileId: json.driveFileId, driveUrl: json.driveUrl, fileName: json.fileName };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error saving report' };
    }
  },

  // --- Trades CRUD ---
  async getTrades(spreadsheetId?: string): Promise<Trade[]> {
    try {
      const res = await fetch('/api/trades', {
        headers: getAuthHeaders(spreadsheetId),
      });
      handleAuthError(res);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.trades) ? data.trades : [];
    } catch (err) {
      console.warn('API getTrades failed:', err);
      return [];
    }
  },

  async createTrade(trade: Trade, spreadsheetId?: string): Promise<{ success: boolean; trade?: Trade; error?: string }> {
    try {
      const res = await fetch('/api/trades', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ trade, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to save trade to backend' };
      }
      return { success: true, trade: data.trade || trade };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error saving trade' };
    }
  },

  async updateTrade(trade: Trade, spreadsheetId?: string): Promise<{ success: boolean; trade?: Trade; error?: string }> {
    try {
      const res = await fetch(`/api/trades/${encodeURIComponent(trade.id)}`, {
        method: 'PUT',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ trade, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to update trade' };
      }
      return { success: true, trade: data.trade || trade };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error updating trade' };
    }
  },

  async deleteTrade(id: string, spreadsheetId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/trades/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to delete trade' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error deleting trade' };
    }
  },

  async bulkDeleteTrades(ids: string[], spreadsheetId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/trades/bulk-delete', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ ids, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to bulk delete trades' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error bulk deleting trades' };
    }
  },

  // --- Accounts CRUD ---
  async getAccounts(spreadsheetId?: string): Promise<Account[]> {
    try {
      const res = await fetch('/api/accounts', {
        headers: getAuthHeaders(spreadsheetId),
      });
      handleAuthError(res);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.accounts) ? data.accounts : [];
    } catch (err) {
      console.warn('API getAccounts failed:', err);
      return [];
    }
  },

  async createAccount(account: Account, spreadsheetId?: string): Promise<{ success: boolean; account?: Account; error?: string }> {
    try {
      const res = await fetch('/api/accounts', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ account, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to create account' };
      }
      return { success: true, account: data.account || account };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error creating account' };
    }
  },

  async updateAccount(account: Account, spreadsheetId?: string): Promise<{ success: boolean; account?: Account; error?: string }> {
    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(account.id)}`, {
        method: 'PUT',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ account, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to update account' };
      }
      return { success: true, account: data.account || account };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error updating account' };
    }
  },

  async deleteAccount(id: string, spreadsheetId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to delete account' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error deleting account' };
    }
  },

  // --- Setups CRUD ---
  async getSetups(spreadsheetId?: string): Promise<Setup[]> {
    try {
      const res = await fetch('/api/setups', {
        headers: getAuthHeaders(spreadsheetId),
      });
      handleAuthError(res);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.setups) ? data.setups : [];
    } catch (err) {
      return [];
    }
  },

  async createSetup(setup: Setup, spreadsheetId?: string): Promise<{ success: boolean; setup?: Setup; error?: string }> {
    try {
      const res = await fetch('/api/setups', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ setup, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to save setup' };
      }
      return { success: true, setup: data.setup || setup };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error saving setup' };
    }
  },

  async updateSetup(setup: Setup, spreadsheetId?: string): Promise<{ success: boolean; setup?: Setup; error?: string }> {
    try {
      const res = await fetch(`/api/setups/${encodeURIComponent(setup.id)}`, {
        method: 'PUT',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ setup, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to update setup' };
      }
      return { success: true, setup: data.setup || setup };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error updating setup' };
    }
  },

  async deleteSetup(id: string, spreadsheetId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/setups/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to delete setup' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error deleting setup' };
    }
  },

  // --- Psychology CRUD ---
  async getPsychology(spreadsheetId?: string): Promise<PsychologyLog[]> {
    try {
      const res = await fetch('/api/psychology', {
        headers: getAuthHeaders(spreadsheetId),
      });
      handleAuthError(res);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.psychLogs) ? data.psychLogs : [];
    } catch (err) {
      return [];
    }
  },

  async createPsychologyLog(log: PsychologyLog, spreadsheetId?: string): Promise<{ success: boolean; log?: PsychologyLog; error?: string }> {
    try {
      const res = await fetch('/api/psychology', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ log, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to save psychology log' };
      }
      return { success: true, log: data.log || log };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error saving psychology log' };
    }
  },

  async deletePsychologyLog(id: string, spreadsheetId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/psychology/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to delete psychology log' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error deleting psychology log' };
    }
  },

  // --- Trading Plan CRUD ---
  async getTradingPlan(spreadsheetId?: string): Promise<TradingPlan | null> {
    try {
      const res = await fetch('/api/trading-plan', {
        headers: getAuthHeaders(spreadsheetId),
      });
      handleAuthError(res);
      if (!res.ok) return null;
      const data = await res.json();
      return data.plan || null;
    } catch (err) {
      return null;
    }
  },

  async saveTradingPlan(plan: TradingPlan, spreadsheetId?: string): Promise<{ success: boolean; plan?: TradingPlan; error?: string }> {
    try {
      const res = await fetch('/api/trading-plan', {
        method: 'PUT',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ plan, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to save trading plan' };
      }
      return { success: true, plan: data.plan || plan };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error saving trading plan' };
    }
  },

  // --- Goals CRUD ---
  async getGoals(spreadsheetId?: string): Promise<Goal[]> {
    try {
      const res = await fetch('/api/goals', {
        headers: getAuthHeaders(spreadsheetId),
      });
      handleAuthError(res);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.goals) ? data.goals : [];
    } catch (err) {
      return [];
    }
  },

  async createGoal(goal: Goal, spreadsheetId?: string): Promise<{ success: boolean; goal?: Goal; error?: string }> {
    try {
      const res = await fetch('/api/goals', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ goal, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to save goal' };
      }
      return { success: true, goal: data.goal || goal };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error saving goal' };
    }
  },

  async updateGoal(goal: Goal, spreadsheetId?: string): Promise<{ success: boolean; goal?: Goal; error?: string }> {
    try {
      const res = await fetch(`/api/goals/${encodeURIComponent(goal.id)}`, {
        method: 'PUT',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ goal, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to update goal' };
      }
      return { success: true, goal: data.goal || goal };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error updating goal' };
    }
  },

  async deleteGoal(id: string, spreadsheetId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/goals/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to delete goal' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error deleting goal' };
    }
  },

  // --- Journal Entries CRUD ---
  async getJournal(spreadsheetId?: string): Promise<JournalEntry[]> {
    try {
      const res = await fetch('/api/journal', {
        headers: getAuthHeaders(spreadsheetId),
      });
      handleAuthError(res);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.journals) ? data.journals : [];
    } catch (err) {
      return [];
    }
  },

  async createJournalEntry(entry: JournalEntry, spreadsheetId?: string): Promise<{ success: boolean; entry?: JournalEntry; error?: string }> {
    try {
      const res = await fetch('/api/journal', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ entry, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok && !data.offline) {
        return { success: false, error: data.error || 'Failed to save journal entry' };
      }
      return { success: true, entry: data.entry || entry };
    } catch (err: any) {
      return { success: true, entry, error: err?.message };
    }
  },

  async updateJournalEntry(entry: JournalEntry, spreadsheetId?: string): Promise<{ success: boolean; entry?: JournalEntry; error?: string }> {
    try {
      const res = await fetch(`/api/journal/${encodeURIComponent(entry.id)}`, {
        method: 'PUT',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ entry, spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok && !data.offline) {
        return { success: false, error: data.error || 'Failed to update journal entry' };
      }
      return { success: true, entry: data.entry || entry };
    } catch (err: any) {
      return { success: true, entry, error: err?.message };
    }
  },

  async deleteJournalEntry(id: string, spreadsheetId?: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/journal/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ spreadsheetId, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, error: data.error || 'Failed to delete journal entry' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error deleting journal entry' };
    }
  },

  // --- Full Sheets Reconciliation Sync ---
  async reconcileSync(payload: {
    spreadsheetId?: string;
    trades: Trade[];
    accounts: Account[];
    setups: Setup[];
    psychLogs: PsychologyLog[];
    journals: JournalEntry[];
    goals: Goal[];
    plan: TradingPlan;
  }): Promise<{ success: boolean; message: string }> {
    const token = getGoogleAccessToken();
    if (!token && !auth.currentUser?.uid) {
      return { success: false, message: 'Google account not connected' };
    }
    if (!payload.spreadsheetId) {
      return { success: false, message: 'No spreadsheet ID configured' };
    }
    try {
      const res = await fetch('/api/sync/reconcile', {
        method: 'POST',
        headers: getAuthHeaders(payload.spreadsheetId),
        body: JSON.stringify({ ...payload, userId: auth.currentUser?.uid }),
      });
      handleAuthError(res);
      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.error || 'Sheets sync failed' };
      }
      return { success: true, message: data.message || 'Sheets synced successfully' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Network error during sheets sync' };
    }
  },

  // --- Admin & Diagnostics Console API Methods ---
  async getAdminDiagnostics(): Promise<{
    success: boolean;
    server?: any;
    credentials?: any;
    tokenStore?: any;
    logsCount?: number;
    models?: string[];
    error?: string;
  }> {
    try {
      const res = await fetch('/api/admin/diagnostics', {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to fetch admin diagnostics' };
    }
  },

  async getAdminLogs(level: 'all' | 'errors' | 'success' = 'all', limit = 100): Promise<{
    success: boolean;
    total?: number;
    logs?: Array<{
      id: string;
      timestamp: string;
      method: string;
      path: string;
      status: number;
      durationMs: number;
      userId?: string;
      userAgent?: string;
      error?: string;
    }>;
    error?: string;
  }> {
    try {
      const res = await fetch(`/api/admin/logs?level=${level}&limit=${limit}`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to fetch server logs' };
    }
  },

  async clearAdminLogs(): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await fetch('/api/admin/clear-logs', {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to clear logs' };
    }
  },

  async testGoogleToken(): Promise<{
    success: boolean;
    latencyMs?: number;
    user?: any;
    tokenInfo?: any;
    driveQuota?: any;
    tokenSource?: string;
    error?: string;
  }> {
    try {
      const res = await fetch('/api/admin/test-google-token', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId: auth.currentUser?.uid }),
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err?.message || 'Token test request failed' };
    }
  },

  async testSheetsDiagnostics(spreadsheetId?: string): Promise<{
    success: boolean;
    latencyMs?: number;
    spreadsheetId?: string;
    spreadsheetTitle?: string;
    spreadsheetUrl?: string;
    tabs?: Record<string, { sheetId: number; title: string; rowCount: number; columnCount: number }>;
    tabsCount?: number;
    error?: string;
  }> {
    try {
      const res = await fetch('/api/admin/test-sheets', {
        method: 'POST',
        headers: getAuthHeaders(spreadsheetId),
        body: JSON.stringify({ spreadsheetId, userId: auth.currentUser?.uid }),
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err?.message || 'Sheets test request failed' };
    }
  },

  async testDriveDiagnostics(): Promise<{
    success: boolean;
    latencyMs?: number;
    foldersFound?: any[];
    cachedWorkspace?: any;
    error?: string;
  }> {
    try {
      const res = await fetch('/api/admin/test-drive', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId: auth.currentUser?.uid }),
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err?.message || 'Drive probe request failed' };
    }
  },

  async forceRefreshToken(userId?: string): Promise<{
    success: boolean;
    message?: string;
    accessTokenMasked?: string;
    spreadsheetId?: string;
    error?: string;
  }> {
    try {
      const res = await fetch('/api/admin/force-refresh-token', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId: userId || auth.currentUser?.uid }),
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err?.message || 'Force refresh request failed' };
    }
  },

  async clearServerSessions(): Promise<{ success: boolean; clearedCount?: number; message?: string; error?: string }> {
    try {
      const res = await fetch('/api/admin/clear-sessions', {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return { success: false, error: err?.message || 'Clear sessions request failed' };
    }
  },
};
