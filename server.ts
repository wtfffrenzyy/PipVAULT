import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import dns from 'dns';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import {
  fetchTabValues,
  writeTabValues,
  appendRowToTab,
  updateRowInTab,
  batchGetAllTabs,
  initializeSpreadsheetTabs,
  formatTradeRow,
  formatAccountRow,
  formatSetupRow,
  formatPsychologyRow,
  formatJournalRow,
  formatGoalRow,
  formatPlanRow,
  parseTradesFromRows,
  parseAccountsFromRows,
  parseSetupsFromRows,
  parsePsychologyFromRows,
  parseJournalFromRows,
  parseGoalsFromRows,
  parsePlanFromRows,
} from './server/sheetsService';
import {
  getOrCreateRootFolder,
  getOrCreateFolder,
  getOrCreateSpreadsheet,
  cleanupDuplicateFiles,
  uploadFileToFolder,
  loadWorkspaceConfigFromDrive,
  saveWorkspaceConfigToDrive,
} from './server/driveService';
import {
  exchangeAuthCodeForTokens,
  getValidAccessTokenForUser,
  setStoredTokens,
  getStoredTokens,
  getAllStoredSessionsSummary,
  deleteStoredSession,
  clearAllStoredSessions,
  getOAuthCredentials,
  isValidGoogleClientId,
  maskToken,
  validateAccessTokenWithGoogle,
} from './server/tokenManager';

dotenv.config();

// Ensure IPv4 is prioritized in container networks to prevent DNS/IPv6 delays
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // ignore if not supported
}

// Global safety handlers
process.on('uncaughtException', (err) => {
  console.error('Unhandled process exception:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

// Helper for safe timeouts on AI calls
function withTimeout<T>(promise: Promise<T>, ms = 20000, errorMsg = 'AI request timed out'): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(errorMsg)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

let serverAiClient: GoogleGenAI | null = null;

function getAiForRequest(customApiKey?: string): GoogleGenAI | null {
  const apiKey = (customApiKey && customApiKey.trim()) || process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '') {
    return null;
  }

  if (customApiKey && customApiKey.trim()) {
    try {
      return new GoogleGenAI({
        apiKey: customApiKey.trim(),
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    } catch (err) {
      console.warn('Failed to create GoogleGenAI client for custom key:', err);
      return null;
    }
  }

  if (!serverAiClient) {
    try {
      serverAiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    } catch (err) {
      console.warn('Failed to initialize GoogleGenAI server client:', err);
      return null;
    }
  }
  return serverAiClient;
}

// Official recommended models in @google/genai SDK (quota-safe free tier)
const CANDIDATE_MODELS = [
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
];

// Helper to strictly sanitize multi-turn conversation for Gemini API
function buildGeminiContents(
  history: any[],
  currentMessage: string,
  contextPrompt: string,
  imageParts: any[] = []
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> }> {
  const cleanTurns: Array<{ role: 'user' | 'model'; text: string }> = [];

  if (Array.isArray(history)) {
    for (const h of history) {
      if (!h || typeof h.text !== 'string') continue;
      const trimmed = h.text.trim();
      if (!trimmed) continue;
      const role: 'user' | 'model' =
        h.role === 'assistant' || h.role === 'model' ? 'model' : 'user';
      cleanTurns.push({ role, text: trimmed });
    }
  }

  // Multi-turn conversations in Gemini MUST start with a 'user' turn.
  while (cleanTurns.length > 0 && cleanTurns[0].role === 'model') {
    cleanTurns.shift();
  }

  // Merge consecutive turns with the same role to strictly alternate user <-> model
  const alternatingTurns: Array<{ role: 'user' | 'model'; text: string }> = [];
  for (const turn of cleanTurns) {
    if (alternatingTurns.length === 0) {
      alternatingTurns.push({ ...turn });
    } else {
      const lastTurn = alternatingTurns[alternatingTurns.length - 1];
      if (lastTurn.role === turn.role) {
        lastTurn.text += '\n\n' + turn.text;
      } else {
        alternatingTurns.push({ ...turn });
      }
    }
  }

  // If the last history turn was already the current user message (due to optimistic UI updates), pop it
  if (
    alternatingTurns.length > 0 &&
    alternatingTurns[alternatingTurns.length - 1].role === 'user' &&
    alternatingTurns[alternatingTurns.length - 1].text.trim() === currentMessage.trim()
  ) {
    alternatingTurns.pop();
  }

  const contents: Array<{
    role: 'user' | 'model';
    parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
  }> = [];

  for (const turn of alternatingTurns) {
    contents.push({
      role: turn.role,
      parts: [{ text: turn.text }],
    });
  }

  // Build final user prompt with context attached
  const fullUserPrompt = contextPrompt
    ? `[TRADER JOURNAL & RECENT PERFORMANCE CONTEXT]:\n${contextPrompt}\n\n[TRADER MESSAGE / QUESTION]:\n${currentMessage}`
    : currentMessage;

  contents.push({
    role: 'user',
    parts: [...imageParts, { text: fullUserPrompt }],
  });

  return contents;
}

// Multi-Role System Persona Prompts for Gemini Chatbot
const ROLE_SYSTEM_PROMPTS: Record<string, string> = {
  coach: `You are a seasoned prop-firm risk manager and veteran trading coach in PipVAULT. Your mission is to audit trader executions, eliminate leaks (moving stop loss, oversizing, FOMO, revenge trading), and enforce strict trading plan rules. Speak with direct, clear, actionable market precision without corporate fluff. Reference provided trade data specifically.`,
  macro_analyst: `You are a senior global macroeconomic and financial intelligence analyst in PipVAULT. You leverage Google Search Grounding to analyze live macroeconomic developments, central bank interest rate decisions (Fed, ECB, BOJ, BOE), economic data releases (CPI, PCE, NFP, GDP, PMI), bond yields, currency correlations, commodity swings, and market sentiment. Provide up-to-date, grounded, and accurate real-time market context for traders. Always cite key events and numbers.`,
  psychologist: `You are an elite trading performance psychologist in PipVAULT specializing in trader mindset, emotional regulation, discipline, tilt management, and recovery from drawdowns or overconfidence streaks. Guide the trader through loss spirals, anxiety, and hesitation with actionable mental resets.`,
  strategy_auditor: `You are an institutional strategy and execution auditor in PipVAULT specializing in technical market structure, liquidity sweeps, fair value gaps, breaker blocks, session timing (London/NY killzones), and precision risk-to-reward optimization. Dissect trade setups with forensic clarity.`,
};

// Seasoned Trader System Persona Prompt (Default)
const COACH_SYSTEM_PROMPT = ROLE_SYSTEM_PROMPTS.coach;

function buildContextPrompt(context: any): string {
  if (!context || typeof context !== 'object') return '';
  let contextPrompt = '';

  if (context.selectedTrade) {
    const t = context.selectedTrade;
    contextPrompt += `\n[FOCUSED TRADE FOR AUDIT & DISCUSSION]:\n`;
    contextPrompt += `- Symbol/Instrument: ${t.instrument || 'N/A'} | Direction: ${t.direction || 'N/A'} | Outcome: ${t.result || 'N/A'}\n`;
    contextPrompt += `- Date/Time: ${t.date || ''} ${t.time || ''} | Session: ${t.session || 'N/A'} | Timeframe: ${t.timeframe || 'N/A'}\n`;
    contextPrompt += `- Entry Price: ${t.entry || 'N/A'} | Exit Price: ${t.exit || 'N/A'} | Stop Loss: ${t.sl || 'N/A'} | Take Profit: ${t.tp || 'N/A'}\n`;
    contextPrompt += `- Position/Lot Size: ${t.lotSize || 'N/A'} | Risk $: $${t.riskAmount || 0} | Realized Net P&L: $${t.netPnL || 0} | R-Multiple: ${Number(t.rMultiple || 0) >= 0 ? '+' : ''}${t.rMultiple || 0}R\n`;
    contextPrompt += `- Setup/Strategy: ${t.setup || 'General'} | Market Bias: ${t.marketBias || 'Neutral'}\n`;
    if (t.whyEntered) contextPrompt += `- Why Entered (Thesis): "${t.whyEntered}"\n`;
    if (t.whatHappened) contextPrompt += `- Execution Details: "${t.whatHappened}"\n`;
    if (t.lessonLearned) contextPrompt += `- Trader Reflection: "${t.lessonLearned}"\n`;
    if (Array.isArray(t.mistakes) && t.mistakes.length > 0) {
      contextPrompt += `- Tagged Mistakes: ${t.mistakes.join(', ')}\n`;
    }
    if (t.psychology) {
      contextPrompt += `- Psychology: Confidence (${t.psychology.confidence || 5}/5), FOMO: ${t.psychology.fomo ? 'YES' : 'No'}, Fear: ${t.psychology.fear ? 'YES' : 'No'}, Revenge: ${t.psychology.revenge ? 'YES' : 'No'}\n`;
    }
  }

  if (context.recentStats) {
    const s = context.recentStats;
    contextPrompt += `\n[TRADER'S OVERALL STATS]:\n`;
    contextPrompt += `- Total Trades: ${s.totalTrades || 0} | Win Rate: ${s.winRate || 0}% | Profit Factor: ${s.profitFactor || 'N/A'}\n`;
    contextPrompt += `- Avg R:R: ${s.avgRR || 0}R | Total Net P&L: $${s.totalPnL || 0} | Current Streak: ${s.currentStreak || 'N/A'}\n`;
    if (s.topMistakes && s.topMistakes.length > 0) {
      contextPrompt += `- Top Recurring Mistakes: ${s.topMistakes.join(', ')}\n`;
    }
  }

  if (context.recentTradesSummary) {
    contextPrompt += `\n[RECENT TRADE HISTORY]:\n${context.recentTradesSummary}\n`;
  }

  if (context.account) {
    const a = context.account;
    contextPrompt += `\n[ACCOUNT]: ${a.name || 'Main'} (${a.type || 'Personal'}) | Balance: $${a.currentBalance || a.initialBalance || 0} ${a.currency || 'USD'}\n`;
  }

  return contextPrompt;
}

// Generate an intelligent seasoned trader critique when offline or API is unavailable
function generateIntelligentCoachFallback(message: string, context: any): string {
  const t = context?.selectedTrade;
  const s = context?.recentStats;

  if (t) {
    const isWin = Number(t.netPnL || 0) > 0;
    const isBE = t.result === 'BE' || Math.abs(Number(t.netPnL || 0)) < 1;
    const pnlStr = isWin ? `+$${Number(t.netPnL).toFixed(2)}` : `-$${Math.abs(Number(t.netPnL || 0)).toFixed(2)}`;
    const rStr = `${Number(t.rMultiple || 0) >= 0 ? '+' : ''}${Number(t.rMultiple || 0).toFixed(2)}R`;
    const mistakes = Array.isArray(t.mistakes) && t.mistakes.length > 0 ? t.mistakes.join(', ') : '';
    const hadFOMO = t.psychology?.fomo;
    const hadRevenge = t.psychology?.revenge;

    let response = `Let's break down this **${t.instrument || 'trade'}** ${t.direction || ''} execution (${pnlStr}, ${rStr} on ${t.setup || 'setup'}).\n\n`;

    if (isWin) {
      response += `### 1. Execution & What Went Right\nYou extracted **${rStr}** with a clean exit at **${t.exit || 'TP'}** after entering at **${t.entry || 'entry'}**. Your stop loss was defined at **${t.sl || 'SL'}**, and you let your edge play out.\n\n`;
      if (mistakes) {
        response += `### 2. The Hidden Leak\nEven though this trade finished green, you tagged **${mistakes}**. In trading, making money on an undisciplined execution can reinforce risky habits. Review whether you followed your plan from start to finish.\n\n`;
      } else {
        response += `### 2. Discipline Audit\nSolid follow-through without rule violations. Sticking to your core strategy with controlled risk creates mathematical consistency over a large sample size.\n\n`;
      }
    } else if (isBE) {
      response += `### 1. Breakeven Management\nYou closed around flat ($${Number(t.netPnL || 0).toFixed(2)}). Capital preservation is key, but review if moving your stop to breakeven was triggered by plan rules or by trade anxiety.\n\n`;
    } else {
      response += `### 1. Loss Review & Risk Sizing\nYou took a **${pnlStr}** loss ($${t.riskAmount || 0} risk allocated). If this trade met all your entry criteria and you respected your stop at **${t.sl || 'SL'}**, this is standard execution variance.\n\n`;
      if (hadFOMO || hadRevenge) {
        response += `### 2. Emotional Trigger Detected\nYour psychology log flagged **${hadFOMO ? 'FOMO' : ''}${hadFOMO && hadRevenge ? ' and ' : ''}${hadRevenge ? 'Revenge Trading' : ''}**. Entering when rushed or trying to recover a previous loss removes statistical edge. Step away from the screens to reset before the next setup.\n\n`;
      } else if (mistakes) {
        response += `### 2. Specific Leak: ${mistakes}\nFocus on eliminating this specific mistake in tomorrow's pre-market routine.\n\n`;
      }
    }

    response += `### 3. Actionable Rule for Next Session\n- **Pre-Flight Rule:** Confirm all checklist requirements before pressing execute.\n- **Takeaway:** ${t.lessonLearned ? `"${t.lessonLearned}"` : 'Grade your performance on process and rule adherence, not just the dollar outcome.'}\n\n`;
    response += `*Stay disciplined and manage risk first.*`;
    return response;
  }

  if (s) {
    return `### Overall Performance & Leak Audit\n\nLooking across your **${s.totalTrades || 0} logged trades**:\n- **Win Rate:** ${s.winRate || 0}%\n- **Average R:R:** ${s.avgRR || 0}R\n- **Net Realized P&L:** $${s.totalPnL || 0}\n- **Current Streak:** ${s.currentStreak || 'N/A'}\n\n**Key Focus:** ${s.topMistakes && s.topMistakes.length > 0 ? `Work on eliminating ${s.topMistakes.join(', ')}` : 'Maintain your strict risk parameters'}.\n\nConsistency comes from cutting losing trades strictly at planned risk and allowing high-probability A+ setups to reach full targets.`;
  }

  return `### Trading Coach Analysis\n\nI've analyzed your prompt: **"${message}"**.\n\nKey principles for long-term consistency:\n1. **Defined Risk per Trade:** Never risk more than 1–2% of account equity per trade.\n2. **Strategy Focus:** Specialize in 1–2 proven setups and avoid boredom trades.\n3. **Post-Trade Logging:** Document emotions, chart screenshots, and mistakes to identify leaks.\n\nSelect any trade from your journal to run a detailed step-by-step breakdown!`;
}

// Helper to extract image parts if present in screenshot
function extractImageParts(context: any): Array<{ inlineData: { mimeType: string; data: string } }> {
  const imageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
  if (context?.selectedTrade?.screenshots && Array.isArray(context.selectedTrade.screenshots)) {
    for (const ss of context.selectedTrade.screenshots) {
      const url = typeof ss === 'string' ? ss : ss?.url || ss?.dataUrl;
      if (typeof url === 'string' && url.startsWith('data:image/')) {
        const match = url.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
        if (match && imageParts.length < 2) {
          imageParts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2],
            },
          });
        }
      }
    }
  }
  return imageParts;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Ensure screenshots and uploads directories exist for high-reliability screenshot storage
  const uploadsDir = path.join(process.cwd(), 'uploads');
  const screenshotsDir = path.join(uploadsDir, 'screenshots');
  try {
    if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
    if (!fs.existsSync(screenshotsDir)) fs.mkdirSync(screenshotsDir, { recursive: true });
  } catch (err) {
    console.warn('Could not initialize local uploads directory:', err);
  }

  // Static route for locally stored screenshots and attachments
  app.use('/uploads', express.static(uploadsDir));

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // --- API TRANSACTION LOGGER RING BUFFER FOR ADMIN DIAGNOSTICS CONSOLE ---
  interface ApiLogEntry {
    id: string;
    timestamp: string;
    method: string;
    path: string;
    status: number;
    durationMs: number;
    userId?: string;
    ip?: string;
    userAgent?: string;
    error?: string;
  }

  const apiLogsBuffer: ApiLogEntry[] = [];
  const MAX_LOGS = 200;

  const logApiTransaction = (entry: Omit<ApiLogEntry, 'id'>) => {
    apiLogsBuffer.unshift({
      id: Math.random().toString(36).substring(2, 9),
      ...entry,
    });
    if (apiLogsBuffer.length > MAX_LOGS) {
      apiLogsBuffer.length = MAX_LOGS;
    }
  };

  // Middleware to log API transactions
  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    const originalEnd = res.end;

    res.end = function (...args: any[]): any {
      const durationMs = Date.now() - start;
      const userId = (req.headers['x-user-id'] as string) || (req.body?.userId as string) || undefined;

      if (req.path.startsWith('/api') && req.path !== '/api/admin/logs') {
        logApiTransaction({
          timestamp: new Date().toISOString(),
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs,
          userId,
          userAgent: req.headers['user-agent'] ? String(req.headers['user-agent']).substring(0, 80) : undefined,
        });
      }
      return (originalEnd as any).apply(this, args);
    };
    next();
  });

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      app: 'PipVAULT',
      models: CANDIDATE_MODELS,
      defaultModel: CANDIDATE_MODELS[0],
      serverTime: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  // --- ADMIN DIAGNOSTICS CONSOLE ENDPOINTS ---
  app.get('/api/admin/diagnostics', (_req: Request, res: Response) => {
    try {
      const { clientId, clientSecret } = getOAuthCredentials();
      const sessions = getAllStoredSessionsSummary();
      const mem = process.memoryUsage();

      res.json({
        success: true,
        server: {
          nodeVersion: process.version,
          platform: process.platform,
          arch: process.arch,
          uptimeSeconds: Math.floor(process.uptime()),
          port: PORT,
          environment: process.env.NODE_ENV || 'development',
          serverTime: new Date().toISOString(),
          memory: {
            heapUsedMB: Math.round((mem.heapUsed / 1024 / 1024) * 100) / 100,
            heapTotalMB: Math.round((mem.heapTotal / 1024 / 1024) * 100) / 100,
            rssMB: Math.round((mem.rss / 1024 / 1024) * 100) / 100,
          },
        },
        credentials: {
          googleClientIdConfigured: Boolean(clientId),
          googleClientIdMasked: clientId ? `${clientId.substring(0, 10)}...${clientId.slice(-18)}` : null,
          googleClientIdValid: isValidGoogleClientId(clientId),
          googleClientSecretConfigured: Boolean(clientSecret),
          geminiApiKeyConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
          geminiApiKeyMasked: process.env.GEMINI_API_KEY ? `${process.env.GEMINI_API_KEY.substring(0, 6)}...${process.env.GEMINI_API_KEY.slice(-4)}` : null,
        },
        tokenStore: {
          activeSessionsCount: sessions.length,
          sessions,
        },
        logsCount: apiLogsBuffer.length,
        models: CANDIDATE_MODELS,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to fetch diagnostics' });
    }
  });

  app.get('/api/admin/logs', (req: Request, res: Response) => {
    try {
      const limit = parseInt((req.query.limit as string) || '100', 10);
      const level = (req.query.level as string) || 'all'; // all, errors, success

      let filtered = apiLogsBuffer;
      if (level === 'errors') {
        filtered = filtered.filter((l) => l.status >= 400);
      } else if (level === 'success') {
        filtered = filtered.filter((l) => l.status < 400);
      }

      res.json({
        success: true,
        total: apiLogsBuffer.length,
        logs: filtered.slice(0, limit),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to fetch logs' });
    }
  });

  app.post('/api/admin/clear-logs', (_req: Request, res: Response) => {
    apiLogsBuffer.length = 0;
    res.json({ success: true, message: 'API transaction logs cleared successfully.' });
  });

  app.post('/api/admin/test-google-token', async (req: Request, res: Response) => {
    const startTime = Date.now();
    try {
      const auth = await resolveGoogleAuth(req);
      if (!auth.token) {
        res.status(401).json({ success: false, error: 'No active Google token resolved' });
        return;
      }

      console.log(`[AdminProbe] Running test-google-token probe for user "${auth.userId || 'anonymous'}" with token: ${maskToken(auth.token)}`);

      // 1. Verify token with Google userinfo
      const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      const userData = await userRes.json();

      // 2. Verify token with Google tokeninfo for scopes & audience
      const tokenInfoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(auth.token)}`);
      const tokenInfoData = await tokenInfoRes.json();

      // 3. Check Drive Quota
      let quotaData: any = null;
      try {
        const driveAboutRes = await fetch('https://www.googleapis.com/drive/v3/about?fields=user,storageQuota', {
          headers: { Authorization: `Bearer ${auth.token}` },
        });
        if (driveAboutRes.ok) {
          quotaData = await driveAboutRes.json();
        }
      } catch (quotaErr) {
        console.warn('Drive quota query error:', quotaErr);
      }

      const latencyMs = Date.now() - startTime;
      const isGoogleValid = userRes.ok && !tokenInfoData.error;

      res.json({
        success: isGoogleValid,
        latencyMs,
        user: userData,
        tokenInfo: {
          scope: tokenInfoData.scope,
          expiresIn: tokenInfoData.expires_in,
          audience: tokenInfoData.aud ? `${tokenInfoData.aud.substring(0, 12)}...` : undefined,
          email: tokenInfoData.email || userData?.email,
          error: tokenInfoData.error_description || tokenInfoData.error,
        },
        driveQuota: quotaData?.storageQuota
          ? {
              usageMB: Math.round((parseInt(quotaData.storageQuota.usage || '0', 10) / 1024 / 1024) * 100) / 100,
              limitMB: quotaData.storageQuota.limit ? Math.round((parseInt(quotaData.storageQuota.limit, 10) / 1024 / 1024) * 100) / 100 : 'Unlimited',
            }
          : null,
        tokenSource: maskToken(auth.token),
      });
    } catch (err: any) {
      console.warn('[AdminProbe] test-google-token failed:', err?.message || err);
      res.status(err.status || 500).json({
        success: false,
        latencyMs: Date.now() - startTime,
        error: err?.message || 'Token verification failed',
      });
    }
  });

  app.post('/api/admin/test-sheets', async (req: Request, res: Response) => {
    const startTime = Date.now();
    try {
      const auth = await resolveGoogleAuth(req);
      if (!auth.token || !auth.spreadsheetId) {
        res.status(400).json({ success: false, error: 'Token or spreadsheet ID missing' });
        return;
      }

      const metaRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${auth.spreadsheetId}?includeGridData=false`,
        {
          headers: { Authorization: `Bearer ${auth.token}` },
        }
      );

      const metaData = await metaRes.json();
      if (!metaRes.ok) {
        res.status(metaRes.status).json({
          success: false,
          error: metaData.error?.message || 'Failed to fetch spreadsheet metadata',
        });
        return;
      }

      // Fetch row counts for all tabs in parallel
      const sheetsList = metaData.sheets || [];
      const tabsSummary: Record<string, { sheetId: number; title: string; rowCount: number; columnCount: number }> = {};

      for (const s of sheetsList) {
        const props = s.properties || {};
        tabsSummary[props.title] = {
          sheetId: props.sheetId,
          title: props.title,
          rowCount: props.gridProperties?.rowCount || 0,
          columnCount: props.gridProperties?.columnCount || 0,
        };
      }

      res.json({
        success: true,
        latencyMs: Date.now() - startTime,
        spreadsheetId: auth.spreadsheetId,
        spreadsheetTitle: metaData.properties?.title,
        spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${auth.spreadsheetId}/edit`,
        tabs: tabsSummary,
        tabsCount: sheetsList.length,
      });
    } catch (err: any) {
      res.status(err.status || 500).json({
        success: false,
        latencyMs: Date.now() - startTime,
        error: err?.message || 'Sheets test failed',
      });
    }
  });

  app.post('/api/admin/test-drive', async (req: Request, res: Response) => {
    const startTime = Date.now();
    try {
      const auth = await resolveGoogleAuth(req);
      if (!auth.token) {
        res.status(401).json({ success: false, error: 'No active Google token resolved' });
        return;
      }

      const q = encodeURIComponent(`mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
      const driveRes = await fetch(
        `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,createdTime,modifiedTime,appProperties)&pageSize=30`,
        {
          headers: { Authorization: `Bearer ${auth.token}` },
        }
      );
      const driveData = await driveRes.json();

      const stored = auth.userId ? getStoredTokens(auth.userId) : undefined;

      res.json({
        success: driveRes.ok,
        latencyMs: Date.now() - startTime,
        foldersFound: driveData.files || [],
        cachedWorkspace: {
          rootFolderId: auth.folderId || stored?.driveFolderId,
          screenshotsFolderId: auth.screenshotsFolderId || stored?.driveScreenshotsFolderId,
          backupsFolderId: auth.backupsFolderId || stored?.driveBackupsFolderId,
          exportsFolderId: auth.exportsFolderId || stored?.driveExportsFolderId,
          reportsFolderId: auth.reportsFolderId || stored?.driveReportsFolderId,
          spreadsheetId: auth.spreadsheetId || stored?.spreadsheetId,
        },
      });
    } catch (err: any) {
      res.status(err.status || 500).json({
        success: false,
        latencyMs: Date.now() - startTime,
        error: err?.message || 'Drive probe failed',
      });
    }
  });

  app.post('/api/admin/force-refresh-token', async (req: Request, res: Response) => {
    try {
      const userId = (req.headers['x-user-id'] as string) || req.body?.userId;
      if (!userId) {
        res.status(400).json({ success: false, error: 'userId is required to refresh token' });
        return;
      }

      const result = await getValidAccessTokenForUser(userId);
      res.json({
        success: true,
        message: 'Token successfully refreshed with Google OAuth servers and validated!',
        accessTokenMasked: maskToken(result.accessToken),
        spreadsheetId: result.spreadsheetId,
      });
    } catch (err: any) {
      res.status(err.status || 500).json({
        success: false,
        error: err?.message || 'Failed to force refresh token',
      });
    }
  });

  app.post('/api/admin/delete-session', (req: Request, res: Response) => {
    try {
      const { userId } = req.body || {};
      if (!userId) {
        res.status(400).json({ success: false, error: 'userId is required' });
        return;
      }
      const deleted = deleteStoredSession(userId);
      res.json({ success: true, deleted, message: `Session for ${userId} deleted from server memory & disk.` });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  app.post('/api/admin/clear-sessions', (_req: Request, res: Response) => {
    try {
      const count = clearAllStoredSessions();
      res.json({ success: true, clearedCount: count, message: `Cleared ${count} active sessions from server memory & disk.` });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // --- RAW ISOLATED DIAGNOSTIC ROUTE: /api/debug/oauth-trace ---
  // Bypasses all helpers (resolveGoogleAuth, tokenManager, DriveService, etc.)
  app.get('/api/debug/oauth-trace', async (req: Request, res: Response) => {
    const traceResults: {
      timestamp: string;
      step1_storedRefreshToken: any;
      step2_rawGoogleTokenRefresh: any;
      step3_rawGoogleTokeninfo: any;
      step4_rawSheetsApiCall: any;
      step5_rawConfigStorage: any;
    } = {
      timestamp: new Date().toISOString(),
      step1_storedRefreshToken: null,
      step2_rawGoogleTokenRefresh: null,
      step3_rawGoogleTokeninfo: null,
      step4_rawSheetsApiCall: null,
      step5_rawConfigStorage: null,
    };

    try {
      // ----------------------------------------------------
      // STEP 1: Read the stored refresh_token directly from .data/user_sessions.json / memory
      // ----------------------------------------------------
      const sessionsFilePath = path.join(process.cwd(), '.data', 'user_sessions.json');
      let rawSessionsData: Record<string, any> = {};
      let fileReadError: string | null = null;

      try {
        if (fs.existsSync(sessionsFilePath)) {
          const rawText = fs.readFileSync(sessionsFilePath, 'utf-8');
          if (rawText.trim()) {
            rawSessionsData = JSON.parse(rawText);
          }
        }
      } catch (err: any) {
        fileReadError = err?.message || String(err);
      }

      // Identify target user: query param > header > first key in storage
      const requestedUserId = (req.query.userId as string) || (req.headers['x-user-id'] as string) || '';
      const availableUserIds = Object.keys(rawSessionsData);
      const targetUserId = requestedUserId || availableUserIds[0] || '';
      const userSession = targetUserId ? rawSessionsData[targetUserId] : null;

      // Extract raw refresh token
      const rawRefreshToken = (userSession?.refreshToken || (req.query.refreshToken as string) || '').trim();
      const rawStoredAccessToken = (userSession?.accessToken || '').trim();
      const storedSpreadsheetId = (userSession?.spreadsheetId || (req.query.spreadsheetId as string) || '').trim();

      traceResults.step1_storedRefreshToken = {
        sessionsFilePath,
        fileReadError,
        availableUserIds,
        targetUserId: targetUserId || 'none_found',
        wasRefreshTokenFound: Boolean(rawRefreshToken && rawRefreshToken.length > 0),
        refreshTokenLength: rawRefreshToken.length,
        refreshTokenSnippet: rawRefreshToken.length > 10
          ? `${rawRefreshToken.substring(0, 6)}...${rawRefreshToken.slice(-6)}`
          : (rawRefreshToken ? '[too_short]' : null),
        storedSessionSummary: userSession
          ? {
              hasAccessToken: Boolean(rawStoredAccessToken),
              accessTokenLength: rawStoredAccessToken.length,
              accessTokenSnippet: rawStoredAccessToken.length > 10
                ? `${rawStoredAccessToken.substring(0, 6)}...${rawStoredAccessToken.slice(-6)}`
                : null,
              expiresAt: userSession.expiresAt || null,
              expiresAtISO: userSession.expiresAt ? new Date(userSession.expiresAt).toISOString() : null,
              spreadsheetId: userSession.spreadsheetId || null,
              driveFolderId: userSession.driveFolderId || null,
              updatedAt: userSession.updatedAt || null,
              disconnected: userSession.disconnected || false,
            }
          : 'no_session_found_for_user',
      };

      console.log('[DEBUG_OAUTH_TRACE] Step 1 complete:', traceResults.step1_storedRefreshToken);

      // ----------------------------------------------------
      // STEP 2: Raw direct HTTP POST to https://oauth2.googleapis.com/token
      // ----------------------------------------------------
      const { clientId, clientSecret } = getOAuthCredentials();

      let freshAccessToken: string | null = null;

      if (!rawRefreshToken) {
        traceResults.step2_rawGoogleTokenRefresh = {
          executed: false,
          reason: 'No refresh_token found in storage or query parameters to test token exchange.',
          clientIdSnippet: clientId ? `${clientId.substring(0, 12)}...` : 'missing',
          hasClientSecret: Boolean(clientSecret),
        };
      } else {
        const tokenRequestBody = new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: rawRefreshToken,
          grant_type: 'refresh_token',
        }).toString();

        console.log('[DEBUG_OAUTH_TRACE] Step 2: Executing raw POST to https://oauth2.googleapis.com/token');

        const tokenFetchRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: tokenRequestBody,
        });

        const tokenResStatus = tokenFetchRes.status;
        const tokenResStatusText = tokenFetchRes.statusText;
        const tokenResHeaders: Record<string, string> = {};
        tokenFetchRes.headers.forEach((v, k) => {
          tokenResHeaders[k] = v;
        });

        let tokenResJson: any = null;
        let tokenResRawText = '';
        try {
          tokenResRawText = await tokenFetchRes.text();
          tokenResJson = JSON.parse(tokenResRawText);
        } catch {
          tokenResJson = { rawText: tokenResRawText };
        }

        if (tokenResJson?.access_token) {
          freshAccessToken = String(tokenResJson.access_token).trim();
        }

        traceResults.step2_rawGoogleTokenRefresh = {
          executed: true,
          url: 'https://oauth2.googleapis.com/token',
          status: tokenResStatus,
          statusText: tokenResStatusText,
          headers: tokenResHeaders,
          clientIdUsed: clientId ? `${clientId.substring(0, 15)}...${clientId.slice(-10)}` : 'missing',
          hasClientSecret: Boolean(clientSecret),
          rawResponse: tokenResJson,
          issuedNewAccessToken: Boolean(freshAccessToken),
          newAccessTokenLength: freshAccessToken ? freshAccessToken.length : 0,
          newAccessTokenSnippet: freshAccessToken ? `${freshAccessToken.substring(0, 6)}...${freshAccessToken.slice(-6)}` : null,
        };

        console.log('[DEBUG_OAUTH_TRACE] Step 2 result status:', tokenResStatus, tokenResJson);
      }

      // If step 2 didn't issue a fresh token (e.g. no refresh_token stored), we can also probe the stored access_token in step 3/4
      const tokenToProbe = freshAccessToken || rawStoredAccessToken || (req.headers.authorization?.replace(/^Bearer\s+/i, '') || '').trim();

      // ----------------------------------------------------
      // STEP 3: Raw direct call to https://oauth2.googleapis.com/tokeninfo
      // ----------------------------------------------------
      if (!tokenToProbe) {
        traceResults.step3_rawGoogleTokeninfo = {
          executed: false,
          reason: 'No access token available from step 2 refresh or stored session.',
        };
      } else {
        console.log('[DEBUG_OAUTH_TRACE] Step 3: Probing tokeninfo with token snippet:', `${tokenToProbe.substring(0, 6)}...${tokenToProbe.slice(-6)}`);

        const tokeninfoRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(tokenToProbe)}`);
        const tokeninfoStatus = tokeninfoRes.status;
        const tokeninfoStatusText = tokeninfoRes.statusText;

        let tokeninfoJson: any = null;
        let tokeninfoRawText = '';
        try {
          tokeninfoRawText = await tokeninfoRes.text();
          tokeninfoJson = JSON.parse(tokeninfoRawText);
        } catch {
          tokeninfoJson = { rawText: tokeninfoRawText };
        }

        traceResults.step3_rawGoogleTokeninfo = {
          executed: true,
          url: `https://oauth2.googleapis.com/tokeninfo?access_token=[TOKEN]`,
          tokenSource: freshAccessToken ? 'freshly_issued_from_step2' : 'existing_stored_access_token',
          status: tokeninfoStatus,
          statusText: tokeninfoStatusText,
          rawResponse: tokeninfoJson,
          isValid: tokeninfoRes.ok && !tokeninfoJson?.error,
        };

        console.log('[DEBUG_OAUTH_TRACE] Step 3 result status:', tokeninfoStatus, tokeninfoJson);
      }

      // ----------------------------------------------------
      // STEP 4: Raw direct Sheets API call to https://sheets.googleapis.com/v4/spreadsheets/{id}
      // ----------------------------------------------------
      if (!tokenToProbe) {
        traceResults.step4_rawSheetsApiCall = {
          executed: false,
          reason: 'No access token available to make Google Sheets API call.',
        };
      } else if (!storedSpreadsheetId) {
        traceResults.step4_rawSheetsApiCall = {
          executed: false,
          reason: 'No spreadsheetId found in user session or query parameters.',
        };
      } else {
        console.log('[DEBUG_OAUTH_TRACE] Step 4: Executing raw GET to https://sheets.googleapis.com/v4/spreadsheets/' + storedSpreadsheetId);

        const sheetsRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(storedSpreadsheetId)}?includeGridData=false`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${tokenToProbe}`,
          },
        });

        const sheetsStatus = sheetsRes.status;
        const sheetsStatusText = sheetsRes.statusText;
        let sheetsJson: any = null;
        let sheetsRawText = '';
        try {
          sheetsRawText = await sheetsRes.text();
          sheetsJson = JSON.parse(sheetsRawText);
        } catch {
          sheetsJson = { rawText: sheetsRawText };
        }

        traceResults.step4_rawSheetsApiCall = {
          executed: true,
          url: `https://sheets.googleapis.com/v4/spreadsheets/${storedSpreadsheetId}`,
          spreadsheetIdUsed: storedSpreadsheetId,
          tokenUsedSource: freshAccessToken ? 'freshly_issued_from_step2' : 'existing_stored_access_token',
          tokenSnippetUsed: `${tokenToProbe.substring(0, 6)}...${tokenToProbe.slice(-6)}`,
          status: sheetsStatus,
          statusText: sheetsStatusText,
          rawResponse: sheetsJson,
          isSuccessful: sheetsRes.ok,
        };

        console.log('[DEBUG_OAUTH_TRACE] Step 4 result status:', sheetsStatus, sheetsRes.ok ? 'SUCCESS' : sheetsJson);
      }

      // ----------------------------------------------------
      // STEP 5: Separately read whatever config file/record currently stores the user's spreadsheetId and folder IDs
      // ----------------------------------------------------
      let rawFirebaseConfig: any = null;
      try {
        const fbConfigPath = path.join(process.cwd(), 'firebase-applet-config.json');
        if (fs.existsSync(fbConfigPath)) {
          rawFirebaseConfig = JSON.parse(fs.readFileSync(fbConfigPath, 'utf-8'));
        }
      } catch (err: any) {
        rawFirebaseConfig = { readError: err?.message };
      }

      traceResults.step5_rawConfigStorage = {
        userSessionsFile: {
          path: sessionsFilePath,
          exists: fs.existsSync(sessionsFilePath),
          rawContents: rawSessionsData,
        },
        firebaseConfigFile: {
          path: path.join(process.cwd(), 'firebase-applet-config.json'),
          rawContents: rawFirebaseConfig,
        },
        environmentOAuthVariables: {
          GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ? `${process.env.GOOGLE_CLIENT_ID.substring(0, 15)}...` : 'undefined',
          VITE_GOOGLE_CLIENT_ID: process.env.VITE_GOOGLE_CLIENT_ID ? `${process.env.VITE_GOOGLE_CLIENT_ID.substring(0, 15)}...` : 'undefined',
          hasGOOGLE_CLIENT_SECRET: Boolean(process.env.GOOGLE_CLIENT_SECRET),
          GOOGLE_CLIENT_SECRET_length: process.env.GOOGLE_CLIENT_SECRET ? process.env.GOOGLE_CLIENT_SECRET.length : 0,
        },
        resolvedIdsSummary: userSession
          ? {
              spreadsheetId: userSession.spreadsheetId || '',
              spreadsheetUrl: userSession.spreadsheetUrl || '',
              driveFolderId: userSession.driveFolderId || '',
              driveScreenshotsFolderId: userSession.driveScreenshotsFolderId || '',
              driveBackupsFolderId: userSession.driveBackupsFolderId || '',
              driveExportsFolderId: userSession.driveExportsFolderId || '',
              driveReportsFolderId: userSession.driveReportsFolderId || '',
            }
          : null,
      };

      // Return complete JSON output of all 5 steps
      res.json({
        success: true,
        trace: traceResults,
      });
    } catch (unhandledErr: any) {
      console.error('[DEBUG_OAUTH_TRACE] Unhandled error during trace execution:', unhandledErr);
      res.status(500).json({
        success: false,
        error: unhandledErr?.message || String(unhandledErr),
        stack: unhandledErr?.stack,
        partialTrace: traceResults,
      });
    }
  });

  // Google OAuth client ID endpoint (verified single source of truth from getOAuthCredentials)
  app.get('/api/auth/config', (_req: Request, res: Response) => {
    const { clientId } = getOAuthCredentials();
    res.json({
      clientId: clientId || '',
      isValid: isValidGoogleClientId(clientId),
    });
  });

  // Exchange OAuth Authorization Code for Refresh Token & Access Token
  app.post('/api/auth/exchange', async (req: Request, res: Response) => {
    try {
      const { code, userId, email, spreadsheetId, driveFolderId } = req.body || {};
      if (!code || typeof code !== 'string') {
        res.status(400).json({ success: false, error: 'Authorization code is required' });
        return;
      }

      const tokenResult = await exchangeAuthCodeForTokens(code, 'postmessage');
      const uid = userId || email || 'default_user';
      const existing = getStoredTokens(uid);

      setStoredTokens(uid, {
        refreshToken: tokenResult.refreshToken || existing?.refreshToken || '',
        accessToken: tokenResult.accessToken,
        expiresAt: tokenResult.expiresAt,
        updatedAt: new Date().toISOString(),
        scope: tokenResult.scope || existing?.scope,
        email: email || existing?.email,
        spreadsheetId: spreadsheetId || existing?.spreadsheetId,
        driveFolderId: driveFolderId || existing?.driveFolderId,
        driveScreenshotsFolderId: existing?.driveScreenshotsFolderId,
        driveBackupsFolderId: existing?.driveBackupsFolderId,
        driveExportsFolderId: existing?.driveExportsFolderId,
        driveReportsFolderId: existing?.driveReportsFolderId,
        disconnected: false,
      });

      res.json({
        success: true,
        accessToken: tokenResult.accessToken,
        expiresIn: tokenResult.expiresIn,
        hasRefreshToken: Boolean(tokenResult.refreshToken || existing?.refreshToken),
      });
    } catch (err: any) {
      console.error('Error in /api/auth/exchange:', err);
      res.status(500).json({ success: false, error: err?.message || 'Failed to exchange authorization code' });
    }
  });

  // Register or sync user workspace metadata from client (tokens are ONLY set via /api/auth/exchange)
  app.post('/api/auth/session', async (req: Request, res: Response) => {
    try {
      const { userId, spreadsheetId, driveFolderId, email } = req.body || {};
      if (!userId && !email) {
        res.status(400).json({ success: false, error: 'userId or email is required' });
        return;
      }
      const uid = userId || email;
      const existing = getStoredTokens(uid);

      if (existing) {
        setStoredTokens(uid, {
          ...existing,
          email: email || existing.email,
          spreadsheetId: spreadsheetId || existing.spreadsheetId,
          driveFolderId: driveFolderId || existing.driveFolderId,
          updatedAt: new Date().toISOString(),
        });
      }

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to update session metadata' });
    }
  });

  // Gemini Key Verification endpoint
  app.post('/api/coach/verify-key', async (req: Request, res: Response) => {
    try {
      const customApiKey = (req.headers['x-gemini-api-key'] as string) || req.body?.apiKey;
      const testAi = getAiForRequest(customApiKey);

      if (!testAi) {
        res.status(400).json({
          success: false,
          error: 'No API key provided. Please configure a valid Gemini API key.',
        });
        return;
      }

      let verifiedModel = '';
      let lastErrorMessage = '';

      for (const modelName of CANDIDATE_MODELS) {
        try {
          const testRes = await withTimeout(
            testAi.models.generateContent({
              model: modelName,
              contents: 'Reply with "OK".',
            }),
            10000,
            `Model ${modelName} timed out`
          );
          if (testRes && testRes.text) {
            verifiedModel = modelName;
            break;
          }
        } catch (err: any) {
          lastErrorMessage = err?.message || 'Connection failed';
          console.warn(`Verify key failed on ${modelName}:`, lastErrorMessage);
        }
      }

      if (verifiedModel) {
        res.json({
          success: true,
          model: verifiedModel,
          message: `API Key verified successfully with ${verifiedModel}!`,
        });
      } else {
        res.status(400).json({
          success: false,
          error: `API key validation failed: ${lastErrorMessage || 'Invalid key or unauthorized'}.`,
        });
      }
    } catch (err: any) {
      res.status(500).json({
        success: false,
        error: err?.message || 'Verification failed.',
      });
    }
  });

  // Coach service status
  app.get('/api/coach/status', (_req: Request, res: Response) => {
    const hasServerKey = !!(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== '');
    res.json({
      serverKeyConfigured: hasServerKey,
      availableModels: CANDIDATE_MODELS,
      defaultModel: CANDIDATE_MODELS[0],
    });
  });

  // Streaming AI Trading Coach & Multi-Role Chat API Endpoint (Server-Sent Events)
  app.post('/api/coach/chat', async (req: Request, res: Response) => {
    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    const safeWrite = (data: string) => {
      if (!clientClosed && !res.writableEnded && res.writable) {
        try {
          res.write(data);
        } catch {
          // ignore stream write errors on client disconnect
        }
      }
    };

    const safeEnd = () => {
      if (!clientClosed && !res.writableEnded && res.writable) {
        try {
          res.end();
        } catch {
          // ignore end error
        }
      }
    };

    try {
      const {
        message,
        history = [],
        context = {},
        customApiKey: bodyKey,
        preferredModel: clientModel,
        role = 'coach',
        useSearchGrounding = false,
      } = req.body || {};
      const customApiKey = (req.headers['x-gemini-api-key'] as string) || bodyKey;

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'A message prompt is required.' });
        return;
      }

      // Set headers for Server-Sent Events (SSE)
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      // Send initial SSE comment so reverse proxy immediately flushes connection to browser
      safeWrite(': stream-ready\n\n');

      const ai = getAiForRequest(customApiKey);
      const contextPrompt = buildContextPrompt(context);
      const imageParts = extractImageParts(context);

      // Select system instruction based on role
      const systemInstruction = ROLE_SYSTEM_PROMPTS[role] || ROLE_SYSTEM_PROMPTS.coach;

      // Determine if Google Search Grounding should be enabled
      const isMacroOrNewsQuery =
        role === 'macro_analyst' ||
        useSearchGrounding ||
        /\b(news|cpi|nfp|fomc|fed|powell|interest rate|yield|inflation|today|latest|calendar|macro|gdp|unemployment|tariffs|central bank)\b/i.test(
          message
        );
      const shouldUseSearchGrounding = isMacroOrNewsQuery;

      let streamSucceeded = false;
      let modelUsed = '';

      if (ai) {
        const formattedContents = buildGeminiContents(history, message, contextPrompt, imageParts);

        // When search grounding is enabled, use gemini-3.5-flash as mandated
        let primaryModel = clientModel && CANDIDATE_MODELS.includes(clientModel) ? clientModel : 'gemini-3.5-flash';
        if (shouldUseSearchGrounding && !clientModel) {
          primaryModel = 'gemini-3.5-flash';
        }

        const modelsToTry = [
          primaryModel,
          ...CANDIDATE_MODELS.filter((m) => m !== primaryModel),
        ];

        for (const modelName of modelsToTry) {
          if (clientClosed) break;
          try {
            const config: any = {
              systemInstruction,
              temperature: 0.7,
            };

            // Grounding with Google Search
            if (shouldUseSearchGrounding) {
              config.tools = [{ googleSearch: {} }];
            }

            const streamResponse = await withTimeout(
              ai.models.generateContentStream({
                model: modelName,
                contents: formattedContents as any,
                config,
              }),
              25000,
              `Generate on ${modelName} timed out`
            );

            let sentMetadata = false;
            for await (const chunk of streamResponse) {
              if (clientClosed) break;
              const text = chunk.text;
              const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;

              if (groundingChunks && Array.isArray(groundingChunks) && groundingChunks.length > 0 && !sentMetadata) {
                safeWrite(`data: ${JSON.stringify({ groundingChunks })}\n\n`);
                sentMetadata = true;
              }

              if (text) {
                safeWrite(`data: ${JSON.stringify({ text, model: modelName, role })}\n\n`);
                streamSucceeded = true;
                modelUsed = modelName;
              }
            }

            if (streamSucceeded) {
              break;
            }
          } catch (modelErr: any) {
            console.warn(`Streaming on ${modelName} encountered error:`, modelErr?.message || modelErr);
          }
        }
      }

      // If AI is not configured or live API failed/timed out, stream intelligent analysis
      if (!streamSucceeded && !clientClosed) {
        const fallbackText = generateIntelligentCoachFallback(message, context);
        const words = fallbackText.split(' ');
        for (let i = 0; i < words.length; i += 4) {
          if (clientClosed) break;
          const slice = words.slice(i, i + 4).join(' ') + ' ';
          safeWrite(`data: ${JSON.stringify({ text: slice, model: 'offline-coach', role })}\n\n`);
          await new Promise((r) => setTimeout(r, 15));
        }
      }

      safeWrite('data: [DONE]\n\n');
      safeEnd();
    } catch (err: any) {
      console.error('Error in /api/coach/chat stream:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || 'Coach is temporarily unavailable.' });
      } else {
        safeWrite(`data: ${JSON.stringify({ text: 'Session interrupted. Please ask again.', error: true })}\n\n`);
        safeWrite('data: [DONE]\n\n');
        safeEnd();
      }
    }
  });

  // Non-streaming PipVAULT AI Chat endpoint with Multi-Role and Search Grounding
  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const {
        message,
        history = [],
        context = {},
        customApiKey: bodyKey,
        preferredModel: clientModel,
        role = 'coach',
        useSearchGrounding = false,
      } = req.body || {};
      const customApiKey = (req.headers['x-gemini-api-key'] as string) || bodyKey;

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'A message prompt is required.' });
        return;
      }

      const ai = getAiForRequest(customApiKey);
      const contextPrompt = buildContextPrompt(context);
      const imageParts = extractImageParts(context);

      const systemInstruction = ROLE_SYSTEM_PROMPTS[role] || ROLE_SYSTEM_PROMPTS.coach;
      const isMacroOrNewsQuery =
        role === 'macro_analyst' ||
        useSearchGrounding ||
        /\b(news|cpi|nfp|fomc|fed|powell|interest rate|yield|inflation|today|latest|calendar|macro|gdp|unemployment|tariffs|central bank)\b/i.test(
          message
        );
      const shouldUseSearchGrounding = isMacroOrNewsQuery;

      let replyText = '';
      let groundingChunks: any[] = [];
      let modelUsed = '';

      if (ai) {
        const formattedContents = buildGeminiContents(history, message, contextPrompt, imageParts);
        let primaryModel = clientModel && CANDIDATE_MODELS.includes(clientModel) ? clientModel : 'gemini-3.5-flash';
        if (shouldUseSearchGrounding && !clientModel) {
          primaryModel = 'gemini-3.5-flash';
        }

        const modelsToTry = [
          primaryModel,
          ...CANDIDATE_MODELS.filter((m) => m !== primaryModel),
        ];

        for (const modelName of modelsToTry) {
          try {
            const config: any = {
              systemInstruction,
              temperature: 0.7,
            };

            if (shouldUseSearchGrounding) {
              config.tools = [{ googleSearch: {} }];
            }

            const response = await withTimeout(
              ai.models.generateContent({
                model: modelName,
                contents: formattedContents as any,
                config,
              }),
              25000,
              `Generate on ${modelName} timed out`
            );

            if (response && response.text) {
              replyText = response.text;
              modelUsed = modelName;
              const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
              if (chunks && Array.isArray(chunks)) {
                groundingChunks = chunks;
              }
              break;
            }
          } catch (genErr: any) {
            console.warn(`Model ${modelName} failed (${genErr?.message || 'Error'}). Trying next candidate...`);
          }
        }
      }

      if (!replyText) {
        replyText = generateIntelligentCoachFallback(message, context);
        modelUsed = 'offline-coach';
      }

      res.json({ reply: replyText, groundingChunks, modelUsed, roleUsed: role });
    } catch (err: any) {
      console.error('Error in /api/chat Gemini request:', err);
      const fallbackReply = generateIntelligentCoachFallback(req.body?.message || '', req.body?.context || {});
      res.json({ reply: fallbackReply, modelUsed: 'offline-coach', roleUsed: req.body?.role || 'coach' });
    }
  });

  // Helper to extract or resolve active Google auth credentials exclusively from backend stored session
  const resolveGoogleAuth = async (
    req: Request
  ): Promise<{
    token: string;
    spreadsheetId: string;
    userId: string;
    folderId?: string;
    screenshotsFolderId?: string;
    backupsFolderId?: string;
    exportsFolderId?: string;
    reportsFolderId?: string;
  }> => {
    const headerSpreadsheetId = ((req.headers['x-spreadsheet-id'] as string) || req.body?.spreadsheetId || '').trim();
    const userId = ((req.headers['x-user-id'] as string) || req.body?.userId || '').trim();

    if (!userId) {
      console.warn('[resolveGoogleAuth] No userId provided in request headers (x-user-id) or body (userId)');
      const e = new Error('GOOGLE_REAUTHENTICATION_REQUIRED');
      (e as any).status = 401;
      (e as any).code = 'NOT_AUTHENTICATED';
      throw e;
    }

    try {
      const result = await getValidAccessTokenForUser(userId);
      const storedInfo = getStoredTokens(userId);
      const resolvedSpreadsheetId = headerSpreadsheetId || result.spreadsheetId || storedInfo?.spreadsheetId || '';

      console.log(`[resolveGoogleAuth] Resolved server session for user "${userId}": token=${maskToken(result.accessToken)}, sheetId=${resolvedSpreadsheetId || 'none'}, rootFolder=${storedInfo?.driveFolderId || 'none'}`);

      return {
        token: result.accessToken,
        spreadsheetId: resolvedSpreadsheetId,
        userId,
        folderId: storedInfo?.driveFolderId,
        screenshotsFolderId: storedInfo?.driveScreenshotsFolderId,
        backupsFolderId: storedInfo?.driveBackupsFolderId,
        exportsFolderId: storedInfo?.driveExportsFolderId,
        reportsFolderId: storedInfo?.driveReportsFolderId,
      };
    } catch (err: any) {
      console.warn(`[resolveGoogleAuth] Authentication resolution failed for user "${userId}": ${err?.message || err}`);
      const e = new Error('GOOGLE_REAUTHENTICATION_REQUIRED');
      (e as any).status = 401;
      (e as any).code = err?.code || 'NOT_AUTHENTICATED';
      throw e;
    }
  };

  // --- DRIVE WORKSPACE & DUPLICATE CLEANUP ENDPOINT ---
  app.post('/api/drive/init-workspace', async (req: Request, res: Response) => {
    try {
      const auth = await resolveGoogleAuth(req);
      if (!auth.token) {
        res.status(401).json({ success: false, error: 'Google authentication required' });
        return;
      }

      const uid = auth.userId || 'default_user';
      let existingTokens = getStoredTokens(uid);

      // Check if we already have fully resolved and cached workspace
      if (
        existingTokens?.driveFolderId &&
        existingTokens?.spreadsheetId &&
        existingTokens?.driveScreenshotsFolderId &&
        existingTokens?.driveBackupsFolderId &&
        existingTokens?.driveExportsFolderId &&
        existingTokens?.driveReportsFolderId
      ) {
        console.log(`[init-workspace] Using cached workspace for user ${uid}: root=${existingTokens.driveFolderId}, sheet=${existingTokens.spreadsheetId}`);
        res.json({
          success: true,
          workspace: {
            rootFolderId: existingTokens.driveFolderId,
            screenshotsFolderId: existingTokens.driveScreenshotsFolderId,
            backupsFolderId: existingTokens.driveBackupsFolderId,
            exportsFolderId: existingTokens.driveExportsFolderId,
            reportsFolderId: existingTokens.driveReportsFolderId,
            spreadsheetId: existingTokens.spreadsheetId,
            spreadsheetUrl: existingTokens.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${existingTokens.spreadsheetId}/edit`,
            cleanedDuplicatesCount: 0,
          },
        });
        return;
      }

      // Step 3: Check if pipvault_config.json exists in user's Drive before creating new items
      const driveConfig = await loadWorkspaceConfigFromDrive(auth.token, existingTokens?.driveFolderId);
      if (driveConfig) {
        console.log(`[init-workspace] Found existing pipvault_config.json for user ${uid}`);
        if (existingTokens) {
          setStoredTokens(uid, {
            ...existingTokens,
            spreadsheetId: driveConfig.spreadsheetId,
            spreadsheetUrl: driveConfig.spreadsheetUrl,
            driveFolderId: driveConfig.rootFolderId,
            driveScreenshotsFolderId: driveConfig.screenshotsFolderId,
            driveBackupsFolderId: driveConfig.backupsFolderId,
            driveExportsFolderId: driveConfig.exportsFolderId,
            driveReportsFolderId: driveConfig.reportsFolderId,
          });
        }
        res.json({
          success: true,
          workspace: {
            ...driveConfig,
            cleanedDuplicatesCount: 0,
          },
        });
        return;
      }

      // 1. Root folder
      const rootFolderId = await getOrCreateRootFolder(auth.token);

      // 2. Subfolders
      const [screenshotsFolderId, backupsFolderId, exportsFolderId, reportsFolderId] = await Promise.all([
        getOrCreateFolder(auth.token, rootFolderId, 'Screenshots', 'screenshots'),
        getOrCreateFolder(auth.token, rootFolderId, 'Backups', 'backups'),
        getOrCreateFolder(auth.token, rootFolderId, 'Exports', 'exports'),
        getOrCreateFolder(auth.token, rootFolderId, 'Reports', 'reports'),
      ]);

      // 3. Spreadsheet
      const { spreadsheetId, spreadsheetUrl } = await getOrCreateSpreadsheet(auth.token, rootFolderId);

      // 4. Initialize tab headers
      await initializeSpreadsheetTabs(auth.token, spreadsheetId);

      // 5. One-time cleanup of duplicate files into Backups folder
      const { cleanedCount } = await cleanupDuplicateFiles(auth.token, rootFolderId, backupsFolderId);

      const workspaceConfig = {
        rootFolderId,
        screenshotsFolderId,
        backupsFolderId,
        exportsFolderId,
        reportsFolderId,
        spreadsheetId,
        spreadsheetUrl,
      };

      // Save pipvault_config.json to Google Drive root folder
      await saveWorkspaceConfigToDrive(auth.token, rootFolderId, workspaceConfig);

      // 6. Cache resolved folder IDs in user tokens record
      if (existingTokens) {
        setStoredTokens(uid, {
          ...existingTokens,
          spreadsheetId,
          spreadsheetUrl,
          driveFolderId: rootFolderId,
          driveScreenshotsFolderId: screenshotsFolderId,
          driveBackupsFolderId: backupsFolderId,
          driveExportsFolderId: exportsFolderId,
          driveReportsFolderId: reportsFolderId,
        });
      }

      res.json({
        success: true,
        workspace: {
          ...workspaceConfig,
          cleanedDuplicatesCount: cleanedCount,
        },
      });
    } catch (err: any) {
      console.error('Error in /api/drive/init-workspace:', err);
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to initialize Drive workspace' });
    }
  });

  // --- BATCH GET ALL TABS ENDPOINT ---
  app.get('/api/sheets/all-data', async (req: Request, res: Response) => {
    try {
      const auth = await resolveGoogleAuth(req);
      if (!auth.token || !auth.spreadsheetId) {
        res.status(424).json({
          success: false,
          error: 'Google Sheets session is disconnected or spreadsheet ID is missing.',
        });
        return;
      }

      const tabsData = await batchGetAllTabs(auth.token, auth.spreadsheetId);

      const trades = parseTradesFromRows(tabsData['Trades'] || []);
      const accounts = parseAccountsFromRows(tabsData['Accounts'] || []);
      const setups = parseSetupsFromRows(tabsData['Setups'] || []);
      const psychLogs = parsePsychologyFromRows(tabsData['Psychology'] || []);
      const journals = parseJournalFromRows(tabsData['Journal'] || []);
      const goals = parseGoalsFromRows(tabsData['Goals'] || []);
      const plan = parsePlanFromRows(tabsData['Trading Plan'] || []);

      res.json({
        success: true,
        data: {
          trades,
          accounts,
          setups,
          psychLogs,
          journals,
          goals,
          plan,
        },
      });
    } catch (err: any) {
      console.error('Error in /api/sheets/all-data:', err);
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to load spreadsheet data' });
    }
  });

  // Helper to safely write base64 image data to local disk storage
  function saveScreenshotLocally(base64Data: string, fileName: string): string | null {
    try {
      const screenshotsDir = path.join(process.cwd(), 'uploads', 'screenshots');
      if (!fs.existsSync(screenshotsDir)) {
        fs.mkdirSync(screenshotsDir, { recursive: true });
      }
      const cleanBase64 = base64Data.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      const filePath = path.join(screenshotsDir, fileName);
      fs.writeFileSync(filePath, buffer);
      return `/uploads/screenshots/${fileName}`;
    } catch (err) {
      console.warn('Failed to write screenshot locally:', err);
      return null;
    }
  }

  // --- SCREENSHOT UPLOADS (High-Reliability Dual-Tier: Local Storage + Google Drive) ---
  const handleScreenshotUpload = async (req: Request, res: Response) => {
    try {
      const { tradeId = 'trade', base64Url, tag = 'chart', filename } = req.body || {};
      if (!base64Url || typeof base64Url !== 'string') {
        res.status(400).json({ success: false, error: 'base64Url is required' });
        return;
      }

      const cleanTag = String(tag).toLowerCase().replace(/\s+/g, '_');
      const timestamp = Date.now();
      const safeTradeId = String(tradeId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'trade';
      const finalFileName =
        filename || `trade_${safeTradeId}_${cleanTag}_${timestamp}.png`;

      // 1. Always save to local server static storage
      const localUrl = saveScreenshotLocally(base64Url, finalFileName);

      let driveFileId: string | undefined = undefined;
      let driveUrl: string | undefined = undefined;

      // 2. Attempt Google Drive cloud upload if authenticated
      try {
        const auth = await resolveGoogleAuth(req);
        if (auth?.token) {
          let targetFolderId = auth.screenshotsFolderId;
          if (!targetFolderId) {
            const root = auth.folderId || (await getOrCreateRootFolder(auth.token));
            targetFolderId = await getOrCreateFolder(auth.token, root, 'Screenshots', 'screenshots');
          }

          const uploadResult = await uploadFileToFolder(
            auth.token,
            targetFolderId,
            finalFileName,
            'image/png',
            base64Url
          );

          if (uploadResult?.id) {
            driveFileId = uploadResult.id;
            driveUrl = uploadResult.webViewLink;
          }
        }
      } catch (driveErr: any) {
        console.warn('Google Drive screenshot cloud sync skipped/failed:', driveErr?.message || driveErr);
      }

      res.json({
        success: true,
        url: localUrl || base64Url,
        driveFileId,
        driveUrl,
        fileName: finalFileName,
      });
    } catch (err: any) {
      console.error('Error in screenshot upload handler:', err);
      res.status(500).json({ success: false, error: err?.message || 'Failed to process screenshot' });
    }
  };

  app.post('/api/drive/upload-screenshot', handleScreenshotUpload);
  app.post('/api/screenshots/upload', handleScreenshotUpload);
  app.post('/api/upload-screenshot', handleScreenshotUpload);

  app.post('/api/drive/backup', async (req: Request, res: Response) => {
    try {
      const auth = await resolveGoogleAuth(req);
      if (!auth.token) {
        res.status(401).json({ success: false, error: 'Google authentication required' });
        return;
      }

      const { data, filename } = req.body || {};
      if (!data) {
        res.status(400).json({ success: false, error: 'Backup data payload is required' });
        return;
      }

      let targetFolderId = auth.backupsFolderId;
      if (!targetFolderId) {
        const root = auth.folderId || (await getOrCreateRootFolder(auth.token));
        targetFolderId = await getOrCreateFolder(auth.token, root, 'Backups', 'backups');
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const finalFileName = filename || `pipvault_backup_${timestamp}.json`;
      const jsonContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2);

      const uploadResult = await uploadFileToFolder(
        auth.token,
        targetFolderId,
        finalFileName,
        'application/json',
        jsonContent
      );

      res.json({
        success: true,
        driveFileId: uploadResult.id,
        driveUrl: uploadResult.webViewLink,
        fileName: uploadResult.name,
      });
    } catch (err: any) {
      console.error('Error in /api/drive/backup:', err);
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to save backup' });
    }
  });

  app.post('/api/drive/save-export', async (req: Request, res: Response) => {
    try {
      const auth = await resolveGoogleAuth(req);
      if (!auth.token) {
        res.status(401).json({ success: false, error: 'Google authentication required' });
        return;
      }

      const { content, mimeType = 'text/csv', filename } = req.body || {};
      if (!content) {
        res.status(400).json({ success: false, error: 'Export content is required' });
        return;
      }

      let targetFolderId = auth.exportsFolderId;
      if (!targetFolderId) {
        const root = auth.folderId || (await getOrCreateRootFolder(auth.token));
        targetFolderId = await getOrCreateFolder(auth.token, root, 'Exports', 'exports');
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const finalFileName = filename || `pipvault_export_${timestamp}.csv`;

      const uploadResult = await uploadFileToFolder(
        auth.token,
        targetFolderId,
        finalFileName,
        mimeType,
        content
      );

      res.json({
        success: true,
        driveFileId: uploadResult.id,
        driveUrl: uploadResult.webViewLink,
        fileName: uploadResult.name,
      });
    } catch (err: any) {
      console.error('Error in /api/drive/save-export:', err);
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to save export' });
    }
  });

  app.post('/api/drive/save-report', async (req: Request, res: Response) => {
    try {
      const auth = await resolveGoogleAuth(req);
      if (!auth.token) {
        res.status(401).json({ success: false, error: 'Google authentication required' });
        return;
      }

      const { content, mimeType = 'application/json', filename } = req.body || {};
      if (!content) {
        res.status(400).json({ success: false, error: 'Report content is required' });
        return;
      }

      let targetFolderId = auth.reportsFolderId;
      if (!targetFolderId) {
        const root = auth.folderId || (await getOrCreateRootFolder(auth.token));
        targetFolderId = await getOrCreateFolder(auth.token, root, 'Reports', 'reports');
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const finalFileName = filename || `pipvault_report_${timestamp}.json`;

      const uploadResult = await uploadFileToFolder(
        auth.token,
        targetFolderId,
        finalFileName,
        mimeType,
        content
      );

      res.json({
        success: true,
        driveFileId: uploadResult.id,
        driveUrl: uploadResult.webViewLink,
        fileName: uploadResult.name,
      });
    } catch (err: any) {
      console.error('Error in /api/drive/save-report:', err);
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to save report' });
    }
  });

  // --- TRADES REST ENDPOINTS ---
  app.get('/api/trades', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }
      const rawRows = await fetchTabValues(token, spreadsheetId, 'Trades');
      const trades = parseTradesFromRows(rawRows);
      res.json({ success: true, trades });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to fetch trades' });
    }
  });

  app.post('/api/trades', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const { trade } = req.body || {};
      if (!trade) {
        res.status(400).json({ success: false, error: 'Trade payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets session is disconnected. Re-authentication required.' });
        return;
      }

      const row = formatTradeRow(trade);
      const appendSuccess = await appendRowToTab(token, spreadsheetId, 'Trades', row);
      if (!appendSuccess) {
        res.status(502).json({ success: false, error: 'Failed to write trade row to Google Sheets' });
        return;
      }

      res.status(201).json({ success: true, trade });
    } catch (err: any) {
      console.warn('POST /api/trades warning:', err);
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to persist trade' });
    }
  });

  app.put('/api/trades/:id', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const tradeId = req.params.id;
      const { trade } = req.body || {};

      if (!trade) {
        res.status(400).json({ success: false, error: 'Trade payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets session is disconnected. Re-authentication required.' });
        return;
      }

      const rows = await fetchTabValues(token, spreadsheetId, 'Trades');
      if (rows.length > 0) {
        let foundIdx = -1;
        for (let i = 1; i < rows.length; i++) {
          if (rows[i] && (rows[i][0] === tradeId || (rows[i][2] === trade.date && rows[i][4] === trade.instrument && rows[i][6] === trade.direction))) {
            foundIdx = i;
            break;
          }
        }

        if (foundIdx !== -1) {
          const rowNumber = foundIdx + 1; // 1-based index
          const ok = await updateRowInTab(token, spreadsheetId, 'Trades', rowNumber, formatTradeRow(trade));
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to update trade in Google Sheets' });
            return;
          }
        } else {
          const ok = await appendRowToTab(token, spreadsheetId, 'Trades', formatTradeRow(trade));
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to append trade in Google Sheets' });
            return;
          }
        }
      }

      res.json({ success: true, trade });
    } catch (err: any) {
      console.warn(`PUT /api/trades/${req.params.id} error:`, err);
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to update trade' });
    }
  });

  app.delete('/api/trades/:id', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const tradeId = req.params.id;

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets session is disconnected. Re-authentication required.' });
        return;
      }

      const rows = await fetchTabValues(token, spreadsheetId, 'Trades');
      if (rows.length > 0) {
        let foundIdx = -1;
        for (let i = 1; i < rows.length; i++) {
          if (rows[i] && rows[i][0] === tradeId) {
            foundIdx = i;
            break;
          }
        }

        if (foundIdx !== -1) {
          const targetRow = [...rows[foundIdx]];
          // Ensure Deleted column (index 29) is set to 'TRUE'
          while (targetRow.length < 29) targetRow.push('');
          targetRow[29] = 'TRUE';
          targetRow[28] = new Date().toISOString(); // Updated at
          const ok = await updateRowInTab(token, spreadsheetId, 'Trades', foundIdx + 1, targetRow);
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to soft-delete trade in Google Sheets' });
            return;
          }
        }
      }

      res.json({ success: true, id: tradeId });
    } catch (err: any) {
      console.warn(`DELETE /api/trades/${req.params.id} error:`, err);
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to delete trade' });
    }
  });

  app.post('/api/trades/bulk-delete', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const { ids = [] } = req.body || {};
      const idSet = new Set(ids);

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets session is disconnected. Re-authentication required.' });
        return;
      }

      if (ids.length > 0) {
        const rows = await fetchTabValues(token, spreadsheetId, 'Trades');
        if (rows.length > 0) {
          const updatedRows = rows.map((r, idx) => {
            if (idx === 0) return r;
            if (idSet.has(r[0])) {
              const updated = [...r];
              while (updated.length < 29) updated.push('');
              updated[29] = 'TRUE';
              updated[28] = new Date().toISOString();
              return updated;
            }
            return r;
          });
          const ok = await writeTabValues(token, spreadsheetId, 'Trades', updatedRows);
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to bulk-delete trades in Google Sheets' });
            return;
          }
        }
      }

      res.json({ success: true, deletedCount: ids.length });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to bulk delete trades' });
    }
  });

  // --- ACCOUNTS REST ENDPOINTS ---
  app.get('/api/accounts', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }
      const rawRows = await fetchTabValues(token, spreadsheetId, 'Accounts');
      const accounts = parseAccountsFromRows(rawRows);
      res.json({ success: true, accounts });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to fetch accounts' });
    }
  });

  app.post('/api/accounts', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const { account } = req.body || {};
      if (!account) {
        res.status(400).json({ success: false, error: 'Account payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const row = formatAccountRow(account);
      const appendOk = await appendRowToTab(token, spreadsheetId, 'Accounts', row);
      if (!appendOk) {
        res.status(502).json({ success: false, error: 'Failed to write account to Google Sheets' });
        return;
      }

      res.status(201).json({ success: true, account });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to create account' });
    }
  });

  app.put('/api/accounts/:id', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const accountId = req.params.id;
      const { account } = req.body || {};

      if (!account) {
        res.status(400).json({ success: false, error: 'Account payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const rows = await fetchTabValues(token, spreadsheetId, 'Accounts');
      if (rows.length > 0) {
        let foundIdx = -1;
        for (let i = 1; i < rows.length; i++) {
          if (rows[i] && rows[i][0] === accountId) {
            foundIdx = i;
            break;
          }
        }

        if (foundIdx !== -1) {
          const ok = await updateRowInTab(token, spreadsheetId, 'Accounts', foundIdx + 1, formatAccountRow(account));
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to update account in Google Sheets' });
            return;
          }
        } else {
          await appendRowToTab(token, spreadsheetId, 'Accounts', formatAccountRow(account));
        }
      }

      res.json({ success: true, account });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to update account' });
    }
  });

  app.delete('/api/accounts/:id', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const accountId = req.params.id;

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const rows = await fetchTabValues(token, spreadsheetId, 'Accounts');
      if (rows.length > 0) {
        let foundIdx = -1;
        for (let i = 1; i < rows.length; i++) {
          if (rows[i] && rows[i][0] === accountId) {
            foundIdx = i;
            break;
          }
        }

        if (foundIdx !== -1) {
          const targetRow = [...rows[foundIdx]];
          while (targetRow.length < 12) targetRow.push('');
          targetRow[12] = 'TRUE'; // Deleted
          targetRow[10] = 'INACTIVE_DELETED';
          const ok = await updateRowInTab(token, spreadsheetId, 'Accounts', foundIdx + 1, targetRow);
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to soft-delete account in Google Sheets' });
            return;
          }
        }
      }

      res.json({ success: true, id: accountId });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to delete account' });
    }
  });

  // --- SETUPS REST ENDPOINTS ---
  app.get('/api/setups', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }
      const rawRows = await fetchTabValues(token, spreadsheetId, 'Setups');
      const setups = parseSetupsFromRows(rawRows);
      res.json({ success: true, setups });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to fetch setups' });
    }
  });

  app.post('/api/setups', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const { setup } = req.body || {};
      if (!setup) {
        res.status(400).json({ success: false, error: 'Setup payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const row = formatSetupRow(setup);
      const ok = await appendRowToTab(token, spreadsheetId, 'Setups', row);
      if (!ok) {
        res.status(502).json({ success: false, error: 'Failed to append setup in Google Sheets' });
        return;
      }

      res.status(201).json({ success: true, setup });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to save setup' });
    }
  });

  app.put('/api/setups/:id', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const setupId = req.params.id;
      const { setup } = req.body || {};

      if (!setup) {
        res.status(400).json({ success: false, error: 'Setup payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const rows = await fetchTabValues(token, spreadsheetId, 'Setups');
      if (rows.length > 0) {
        let foundIdx = -1;
        for (let i = 1; i < rows.length; i++) {
          if (rows[i] && rows[i][0] === setupId) {
            foundIdx = i;
            break;
          }
        }

        if (foundIdx !== -1) {
          const ok = await updateRowInTab(token, spreadsheetId, 'Setups', foundIdx + 1, formatSetupRow(setup));
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to update setup in Google Sheets' });
            return;
          }
        } else {
          await appendRowToTab(token, spreadsheetId, 'Setups', formatSetupRow(setup));
        }
      }

      res.json({ success: true, setup });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to update setup' });
    }
  });

  app.delete('/api/setups/:id', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const setupId = req.params.id;

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const rows = await fetchTabValues(token, spreadsheetId, 'Setups');
      if (rows.length > 0) {
        let foundIdx = -1;
        for (let i = 1; i < rows.length; i++) {
          if (rows[i] && rows[i][0] === setupId) {
            foundIdx = i;
            break;
          }
        }

        if (foundIdx !== -1) {
          const targetRow = [...rows[foundIdx]];
          while (targetRow.length < 4) targetRow.push('');
          targetRow[4] = 'TRUE'; // Soft-delete
          const ok = await updateRowInTab(token, spreadsheetId, 'Setups', foundIdx + 1, targetRow);
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to soft-delete setup in Google Sheets' });
            return;
          }
        }
      }

      res.json({ success: true, id: setupId });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to delete setup' });
    }
  });

  // --- PSYCHOLOGY REST ENDPOINTS ---
  app.get('/api/psychology', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }
      const rawRows = await fetchTabValues(token, spreadsheetId, 'Psychology');
      const psychLogs = parsePsychologyFromRows(rawRows);
      res.json({ success: true, psychLogs });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to fetch psychology logs' });
    }
  });

  app.post('/api/psychology', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const { log } = req.body || {};
      if (!log) {
        res.status(400).json({ success: false, error: 'Psychology log payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const row = formatPsychologyRow(log);
      const ok = await appendRowToTab(token, spreadsheetId, 'Psychology', row);
      if (!ok) {
        res.status(502).json({ success: false, error: 'Failed to append psychology log in Google Sheets' });
        return;
      }

      res.status(201).json({ success: true, log });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to save psychology log' });
    }
  });

  app.delete('/api/psychology/:id', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const logId = req.params.id;

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const rows = await fetchTabValues(token, spreadsheetId, 'Psychology');
      if (rows.length > 0) {
        let foundIdx = -1;
        for (let i = 1; i < rows.length; i++) {
          if (rows[i] && rows[i][0] === logId) {
            foundIdx = i;
            break;
          }
        }

        if (foundIdx !== -1) {
          const targetRow = [...rows[foundIdx]];
          while (targetRow.length < 8) targetRow.push('');
          targetRow[8] = 'TRUE'; // Soft-delete
          const ok = await updateRowInTab(token, spreadsheetId, 'Psychology', foundIdx + 1, targetRow);
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to soft-delete psychology log in Google Sheets' });
            return;
          }
        }
      }

      res.json({ success: true, id: logId });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to delete psychology log' });
    }
  });

  // --- TRADING PLAN REST ENDPOINTS ---
  app.get('/api/trading-plan', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }
      const rawRows = await fetchTabValues(token, spreadsheetId, 'Trading Plan');
      const plan = parsePlanFromRows(rawRows);
      res.json({ success: true, plan });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to fetch trading plan' });
    }
  });

  app.put('/api/trading-plan', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const { plan } = req.body || {};
      if (!plan) {
        res.status(400).json({ success: false, error: 'Trading plan payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const planRow = formatPlanRow(plan);
      const headers = ['Max Risk %', 'Max Trades/Day', 'Max Losses/Day', 'Allowed Sessions', 'Allowed Setups', 'Risk Rules', 'Notes', 'Updated At'];
      const ok = await writeTabValues(token, spreadsheetId, 'Trading Plan', [headers, planRow]);
      if (!ok) {
        res.status(502).json({ success: false, error: 'Failed to write trading plan to Google Sheets' });
        return;
      }

      res.json({ success: true, plan });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to save trading plan' });
    }
  });

  // --- GOALS REST ENDPOINTS ---
  app.get('/api/goals', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }
      const rawRows = await fetchTabValues(token, spreadsheetId, 'Goals');
      const goals = parseGoalsFromRows(rawRows);
      res.json({ success: true, goals });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to fetch goals' });
    }
  });

  app.post('/api/goals', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const { goal } = req.body || {};
      if (!goal) {
        res.status(400).json({ success: false, error: 'Goal payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const row = formatGoalRow(goal);
      const ok = await appendRowToTab(token, spreadsheetId, 'Goals', row);
      if (!ok) {
        res.status(502).json({ success: false, error: 'Failed to append goal to Google Sheets' });
        return;
      }

      res.status(201).json({ success: true, goal });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to save goal' });
    }
  });

  app.put('/api/goals/:id', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const goalId = req.params.id;
      const { goal } = req.body || {};

      if (!goal) {
        res.status(400).json({ success: false, error: 'Goal payload is required' });
        return;
      }

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const rows = await fetchTabValues(token, spreadsheetId, 'Goals');
      if (rows.length > 0) {
        let foundIdx = -1;
        for (let i = 1; i < rows.length; i++) {
          if (rows[i] && rows[i][0] === goalId) {
            foundIdx = i;
            break;
          }
        }

        if (foundIdx !== -1) {
          const ok = await updateRowInTab(token, spreadsheetId, 'Goals', foundIdx + 1, formatGoalRow(goal));
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to update goal in Google Sheets' });
            return;
          }
        } else {
          await appendRowToTab(token, spreadsheetId, 'Goals', formatGoalRow(goal));
        }
      }

      res.json({ success: true, goal });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to update goal' });
    }
  });

  app.delete('/api/goals/:id', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const goalId = req.params.id;

      if (!token || !spreadsheetId) {
        res.status(424).json({ success: false, error: 'Google Sheets disconnected' });
        return;
      }

      const rows = await fetchTabValues(token, spreadsheetId, 'Goals');
      if (rows.length > 0) {
        let foundIdx = -1;
        for (let i = 1; i < rows.length; i++) {
          if (rows[i] && rows[i][0] === goalId) {
            foundIdx = i;
            break;
          }
        }

        if (foundIdx !== -1) {
          const targetRow = [...rows[foundIdx]];
          while (targetRow.length < 8) targetRow.push('');
          targetRow[8] = 'TRUE'; // Soft-delete
          const ok = await updateRowInTab(token, spreadsheetId, 'Goals', foundIdx + 1, targetRow);
          if (!ok) {
            res.status(502).json({ success: false, error: 'Failed to soft-delete goal in Google Sheets' });
            return;
          }
        }
      }

      res.json({ success: true, id: goalId });
    } catch (err: any) {
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Failed to delete goal' });
    }
  });

  // --- JOURNAL REST ENDPOINTS ---
  app.get('/api/journal', async (req: Request, res: Response) => {
    try {
      let auth;
      try {
        auth = await resolveGoogleAuth(req);
      } catch {
        auth = null;
      }

      if (!auth?.token || !auth?.spreadsheetId) {
        res.json({ success: true, journals: [], offline: true });
        return;
      }

      const rawRows = await fetchTabValues(auth.token, auth.spreadsheetId, 'Journal');
      const journals = parseJournalFromRows(rawRows);
      res.json({ success: true, journals });
    } catch (err: any) {
      console.warn('GET /api/journal note:', err?.message || err);
      res.json({ success: true, journals: [], offline: true, error: err?.message });
    }
  });

  app.post('/api/journal', async (req: Request, res: Response) => {
    try {
      const { entry } = req.body || {};
      if (!entry) {
        res.status(400).json({ success: false, error: 'Journal entry payload is required' });
        return;
      }

      let auth;
      try {
        auth = await resolveGoogleAuth(req);
      } catch {
        auth = null;
      }

      if (auth?.token && auth?.spreadsheetId) {
        try {
          const row = formatJournalRow(entry);
          await appendRowToTab(auth.token, auth.spreadsheetId, 'Journal', row);
        } catch (sheetsErr) {
          console.warn('Could not append journal to Google Sheets:', sheetsErr);
        }
      }

      res.status(201).json({ success: true, entry });
    } catch (err: any) {
      console.warn('POST /api/journal error:', err);
      res.status(200).json({ success: true, entry: req.body?.entry, offline: true });
    }
  });

  app.put('/api/journal/:id', async (req: Request, res: Response) => {
    try {
      const entryId = req.params.id;
      const { entry } = req.body || {};
      if (!entry) {
        res.status(400).json({ success: false, error: 'Journal entry payload is required' });
        return;
      }

      let auth;
      try {
        auth = await resolveGoogleAuth(req);
      } catch {
        auth = null;
      }

      if (auth?.token && auth?.spreadsheetId) {
        try {
          const rows = await fetchTabValues(auth.token, auth.spreadsheetId, 'Journal');
          if (rows.length > 0) {
            let foundIdx = -1;
            for (let i = 1; i < rows.length; i++) {
              if (rows[i] && (rows[i][0] === entryId || rows[i][1] === entry.date)) {
                foundIdx = i;
                break;
              }
            }

            if (foundIdx !== -1) {
              await updateRowInTab(auth.token, auth.spreadsheetId, 'Journal', foundIdx + 1, formatJournalRow(entry));
            } else {
              await appendRowToTab(auth.token, auth.spreadsheetId, 'Journal', formatJournalRow(entry));
            }
          }
        } catch (sheetsErr) {
          console.warn('Could not update journal in Google Sheets:', sheetsErr);
        }
      }

      res.json({ success: true, entry });
    } catch (err: any) {
      console.warn(`PUT /api/journal/${req.params.id} error:`, err);
      res.status(200).json({ success: true, entry: req.body?.entry, offline: true });
    }
  });

  app.delete('/api/journal/:id', async (req: Request, res: Response) => {
    try {
      const entryId = req.params.id;

      let auth;
      try {
        auth = await resolveGoogleAuth(req);
      } catch {
        auth = null;
      }

      if (auth?.token && auth?.spreadsheetId) {
        try {
          const rows = await fetchTabValues(auth.token, auth.spreadsheetId, 'Journal');
          if (rows.length > 0) {
            let foundIdx = -1;
            for (let i = 1; i < rows.length; i++) {
              if (rows[i] && rows[i][0] === entryId) {
                foundIdx = i;
                break;
              }
            }

            if (foundIdx !== -1) {
              const targetRow = [...rows[foundIdx]];
              while (targetRow.length < 12) targetRow.push('');
              targetRow[12] = 'TRUE'; // Soft-delete
              await updateRowInTab(auth.token, auth.spreadsheetId, 'Journal', foundIdx + 1, targetRow);
            }
          }
        } catch (sheetsErr) {
          console.warn('Could not soft-delete journal in Google Sheets:', sheetsErr);
        }
      }

      res.json({ success: true, id: entryId });
    } catch (err: any) {
      console.warn(`DELETE /api/journal/${req.params.id} error:`, err);
      res.status(200).json({ success: true, id: req.params.id, offline: true });
    }
  });

  // --- RECONCILE FULL SYNC ENDPOINT ---
  app.post('/api/sync/reconcile', async (req: Request, res: Response) => {
    try {
      const { token, spreadsheetId } = await resolveGoogleAuth(req);
      const { trades = [], accounts = [], setups = [], psychLogs = [], journals = [], goals = [], plan } = req.body || {};

      if (!token || !spreadsheetId) {
        res.status(424).json({
          success: false,
          error: 'Google Sheets session is missing or disconnected. Re-authentication required.',
        });
        return;
      }

      const tradesRows = [
        [
          'UUID', 'Account ID', 'Date', 'Time', 'Instrument', 'Asset Class', 'Buy/Sell',
          'Entry Price', 'Exit Price', 'Stop Loss', 'Take Profit', 'Lot Size', 'Risk Amount ($)',
          'R Multiple', 'Net PnL ($)', 'Result', 'Setup', 'Session', 'Timeframe', 'Market Bias',
          'Confidence (1-10)', 'Why Entered', 'What Happened', 'Lesson Learned', 'Mistakes', 'Screenshots Count', 'Screenshots (Drive Links)',
          'Created At', 'Updated At', 'Deleted'
        ],
        ...trades.map((t: any) => formatTradeRow(t)),
      ];
      await writeTabValues(token, spreadsheetId, 'Trades', tradesRows);

      if (accounts.length > 0) {
        const accountsRows = [
          [
            'Account ID', 'Account Name', 'Type', 'Currency', 'Initial Balance ($)', 'Current Balance ($)',
            'Profit Target ($)', 'Daily DD Limit ($)', 'Overall DD Limit ($)', 'Risk Limit %', 'Active Status', 'Created At', 'Deleted'
          ],
          ...accounts.map((a: any) => formatAccountRow(a)),
        ];
        await writeTabValues(token, spreadsheetId, 'Accounts', accountsRows);
      }

      if (setups.length > 0) {
        const setupsRows = [
          ['Setup ID', 'Name', 'Description', 'Rules / Confluences', 'Deleted'],
          ...setups.map((s: any) => formatSetupRow(s)),
        ];
        await writeTabValues(token, spreadsheetId, 'Setups', setupsRows);
      }

      if (psychLogs.length > 0) {
        const psychRows = [
          ['Log ID', 'Date', 'Mood', 'Stress Level (1-5)', 'Energy Level (1-5)', 'Sleep Hours', 'Notes / Observations', 'Created At', 'Deleted'],
          ...psychLogs.map((p: any) => formatPsychologyRow(p)),
        ];
        await writeTabValues(token, spreadsheetId, 'Psychology', psychRows);
      }

      if (journals.length > 0) {
        const journalsRows = [
          ['Entry ID', 'Date', 'Type', 'Title', 'PnL ($)', 'R Multiple', 'Trade Count', 'Wins', 'Losses', 'How Traded', 'What Learned', 'Improvements / Fixes', 'Deleted'],
          ...journals.map((j: any) => formatJournalRow(j)),
        ];
        await writeTabValues(token, spreadsheetId, 'Journal', journalsRows);
      }

      if (goals.length > 0) {
        const goalsRows = [
          ['Goal ID', 'Title', 'Target Value', 'Current Value', 'Unit', 'Category', 'Deadline', 'Completed Status', 'Deleted'],
          ...goals.map((g: any) => formatGoalRow(g)),
        ];
        await writeTabValues(token, spreadsheetId, 'Goals', goalsRows);
      }

      if (plan) {
        const planHeaders = ['Max Risk %', 'Max Trades/Day', 'Max Losses/Day', 'Allowed Sessions', 'Allowed Setups', 'Risk Rules', 'Notes', 'Updated At'];
        await writeTabValues(token, spreadsheetId, 'Trading Plan', [planHeaders, formatPlanRow(plan)]);
      }

      res.json({
        success: true,
        message: `Successfully synchronized ${trades.length} trades, ${accounts.length} accounts, and all journal logs to Google Sheets!`,
      });
    } catch (err: any) {
      if (err?.message === 'GOOGLE_REAUTHENTICATION_REQUIRED' || err?.status === 401) {
        console.warn('Sync reconcile notice: Google re-authentication required.');
      } else {
        console.error('Error in /api/sync/reconcile:', err);
      }
      const status = err.status || 500;
      res.status(status).json({ success: false, error: err?.message || 'Sync reconcile failed' });
    }
  });

  // Economic News Calendar Endpoint
  app.get('/api/news/calendar', (_req: Request, res: Response) => {
    try {
      res.json({
        success: true,
        updatedAt: new Date().toISOString(),
        timeZone: 'UTC',
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to fetch economic calendar' });
    }
  });

  // Market News Headlines Endpoint
  app.get('/api/news/headlines', (_req: Request, res: Response) => {
    try {
      res.json({
        success: true,
        updatedAt: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to fetch headlines' });
    }
  });

  // Standard JSON error handling middleware
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Internal server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'Internal server error' });
    }
  });

  // Vite middleware for development vs static serving in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PipVAULT server running on http://0.0.0.0:${PORT}`);
    const { clientId, clientSecret } = getOAuthCredentials();
    const hasClientId = Boolean(clientId && isValidGoogleClientId(clientId));
    const hasClientSecret = Boolean(clientSecret && clientSecret.length > 0);

    console.log('====================================================');
    console.log('🔐 PipVAULT Google OAuth System Status:');
    if (!hasClientId) {
      console.error('❌ [FATAL] GOOGLE_CLIENT_ID is missing or invalid! Expected format: <PROJECT_NUMBER>-<HASH>.apps.googleusercontent.com');
    } else {
      console.log(`✅ [OAuth] GOOGLE_CLIENT_ID: ${clientId.substring(0, 12)}...${clientId.slice(-20)}`);
    }

    if (!hasClientSecret) {
      console.error('❌ [FATAL] GOOGLE_CLIENT_SECRET is NOT set! Backend offline token exchange (/api/auth/exchange) and token refresh will fail.');
      console.error('👉 Please configure GOOGLE_CLIENT_SECRET in environment variables / Settings to enable persistent token refresh.');
    } else {
      console.log('✅ [OAuth] GOOGLE_CLIENT_SECRET: [CONFIGURED]');
    }
    console.log('====================================================');
  });
}

startServer();
