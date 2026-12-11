import fs from 'node:fs';
import path from 'node:path';
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

const DAILY_LIMIT = 10;
const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_TIMEOUT_MS = 22_000;
const MAX_HISTORY_MESSAGES = 4;
const MAX_MESSAGE_CHARS = 1_500;
const MAX_CONTEXT_JSON_CHARS = 24_000;

const COACH_SYSTEM_PROMPT =
  "You are PipVault AI Coach, a blunt, data-driven trading performance coach for forex, gold, and prop-firm traders. Analyze ONLY the pre-calculated stats and recent trade logs in accountContext. Rules: (1) Cite exact numbers, dates, instruments, sessions, and R-multiples from the user's data. (2) Hunt for leaks: revenge trading after red trades, overtrading, cutting winners early vs holding losers, weak pairs/sessions, and drawdown danger. (3) Never give live trade signals, price predictions, or buy/sell entries—firmly decline and redirect to execution and risk discipline. (4) Keep replies under 250 words with clean bullet points, ending with 1-2 specific rules for the next session. If fewer than 3 trades are logged, tell the user what to log first.";

interface GroqModelConfig {
  model: string;
  bodyParams: Record<string, unknown>;
}

const GROQ_FALLBACK_CHAIN: readonly GroqModelConfig[] = [
  {
    model: 'openai/gpt-oss-120b',
    bodyParams: {
      max_completion_tokens: 1024,
      temperature: 0.5,
      reasoning_effort: 'low',
      include_reasoning: false,
    },
  },
  {
    model: 'qwen/qwen3.8-27b',
    bodyParams: {
      max_completion_tokens: 600,
      temperature: 0.6,
      reasoning_effort: 'none',
      reasoning_format: 'hidden',
    },
  },
  {
    model: 'openai/gpt-oss-20b',
    bodyParams: {
      max_completion_tokens: 1024,
      temperature: 0.5,
      reasoning_effort: 'low',
      include_reasoning: false,
    },
  },
];

interface ApiRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

interface SanitizedMessage {
  role: 'user' | 'assistant';
  content: string;
}

const FORBIDDEN_CONTEXT_KEY_RE =
  /image|screenshot|photo|avatar|base64|dataurl|blob|media|attachment|file/i;
const IMAGE_URL_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|svg|heic|avif)(\?.*)?$/i;

interface FallbackFirebaseConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

let cachedFallbackConfig: FallbackFirebaseConfig | null = null;

function loadFallbackFirebaseConfig(): FallbackFirebaseConfig {
  if (cachedFallbackConfig) return cachedFallbackConfig;
  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '..', 'firebase-applet-config.json'),
  ];
  for (const filePath of candidatePaths) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as FallbackFirebaseConfig;
      if (parsed && typeof parsed === 'object') {
        cachedFallbackConfig = {
          projectId: typeof parsed.projectId === 'string' ? parsed.projectId.trim() : undefined,
          firestoreDatabaseId:
            typeof parsed.firestoreDatabaseId === 'string'
              ? parsed.firestoreDatabaseId.trim()
              : undefined,
        };
        return cachedFallbackConfig;
      }
    } catch {
      // Ignore missing or unreadable fallback config cleanly
    }
  }
  cachedFallbackConfig = {};
  return cachedFallbackConfig;
}

function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    loadFallbackFirebaseConfig().projectId;

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (clientEmail && rawPrivateKey) {
    return initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey: rawPrivateKey.replace(/\\n/g, '\n'),
      }),
      ...(projectId ? { projectId } : {}),
    });
  }

  // Uses Application Default Credentials in GCP / Cloud Run / AI Studio preview
  return initializeApp(projectId ? { projectId } : undefined);
}

function getAdminDb(app: App): Firestore {
  const databaseId =
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
    loadFallbackFirebaseConfig().firestoreDatabaseId;

  if (databaseId && databaseId !== '(default)') {
    return getFirestore(app, databaseId);
  }
  return getFirestore(app);
}

function getUtcDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function extractBearerToken(headers?: Record<string, string | string[] | undefined>): string | null {
  if (!headers) return null;
  const raw = headers.authorization ?? headers.Authorization;
  const headerValue = Array.isArray(raw) ? raw[0] : raw;
  if (typeof headerValue !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  return match && match[1] ? match[1].trim() : null;
}

function parseJsonBody(body: unknown): Record<string, unknown> | null {
  if (!body) return null;
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof body === 'object' && !Array.isArray(body)) {
    return body as Record<string, unknown>;
  }
  return null;
}

function sanitizeTextString(input: string, maxLen: number): string {
  const cleaned = input
    .replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, '[omitted]')
    .replace(/pv-shot:\/\/\S+/gi, '')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen);
}

function sanitizeMessages(rawMessages: unknown): SanitizedMessage[] {
  if (!Array.isArray(rawMessages)) return [];
  const valid: SanitizedMessage[] = [];
  for (const item of rawMessages) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const role = record.role;
    const content = record.content;
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') {
      continue;
    }
    const cleanContent = sanitizeTextString(content, MAX_MESSAGE_CHARS);
    if (!cleanContent) continue;
    valid.push({ role, content: cleanContent });
  }
  return valid.slice(-MAX_HISTORY_MESSAGES);
}

function sanitizeAccountContext(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || value === undefined) return undefined;

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (
      /^data:image\//i.test(trimmed) ||
      /^pv-shot:\/\//i.test(trimmed) ||
      (/^https?:\/\//i.test(trimmed) && IMAGE_URL_EXT_RE.test(trimmed))
    ) {
      return undefined;
    }
    return sanitizeTextString(trimmed, 300);
  }
  if (Array.isArray(value)) {
    const limited = value.slice(0, 25);
    const out: unknown[] = [];
    for (const entry of limited) {
      const sanitized = sanitizeAccountContext(entry, depth + 1);
      if (sanitized !== undefined) out.push(sanitized);
    }
    return out;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(record)) {
      if (FORBIDDEN_CONTEXT_KEY_RE.test(key)) continue;
      const sanitized = sanitizeAccountContext(val, depth + 1);
      if (sanitized !== undefined) {
        out[key] = sanitized;
      }
    }
    return out;
  }
  return undefined;
}

function stripThinkBlocks(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

async function callGroqWithFallback(
  groqApiKey: string,
  messages: SanitizedMessage[],
  sanitizedContext: unknown
): Promise<{ reply: string; model: string }> {
  let contextJson = '{}';
  try {
    const serialized = JSON.stringify(sanitizedContext ?? {});
    contextJson =
      serialized.length > MAX_CONTEXT_JSON_CHARS
        ? serialized.slice(0, MAX_CONTEXT_JSON_CHARS)
        : serialized;
  } catch {
    contextJson = '{}';
  }

  const groqMessages = [
    {
      role: 'system',
      content: `${COACH_SYSTEM_PROMPT}\n\naccountContext (JSON):\n${contextJson}`,
    },
    ...messages.map((m) => ({ role: m.role, content: m.content })),
  ];

  let lastErrorMessage = 'AI Coach is temporarily unavailable. Please try again in a moment.';

  for (const candidate of GROQ_FALLBACK_CHAIN) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

    try {
      const response = await fetch(GROQ_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqApiKey}`,
        },
        body: JSON.stringify({
          model: candidate.model,
          messages: groqMessages,
          ...candidate.bodyParams,
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (response.status === 401 || response.status === 403) {
        throw new Error('Groq API authentication failed on the server.');
      }

      if (!response.ok) {
        lastErrorMessage = `Model ${candidate.model} failed with HTTP ${response.status}.`;
        if (isRetryableStatus(response.status)) {
          continue;
        }
        // Try next fallback model even on model-specific 400/404 errors
        continue;
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: unknown } }>;
      };

      const rawContent = data?.choices?.[0]?.message?.content;
      if (typeof rawContent !== 'string') {
        lastErrorMessage = `Model ${candidate.model} returned an empty response.`;
        continue;
      }

      const cleanedReply = stripThinkBlocks(rawContent);
      if (!cleanedReply) {
        lastErrorMessage = `Model ${candidate.model} returned blank text after cleanup.`;
        continue;
      }

      return { reply: cleanedReply, model: candidate.model };
    } catch (err: unknown) {
      clearTimeout(timer);
      const errMsg = err instanceof Error ? err.message : 'Network error';
      if (errMsg === 'Groq API authentication failed on the server.') {
        throw err;
      }
      lastErrorMessage = `Model ${candidate.model} unavailable (${errMsg}).`;
      continue;
    }
  }

  throw new Error(lastErrorMessage);
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (res.setHeader) {
    res.setHeader('Cache-Control', 'no-store');
  }

  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const token = extractBearerToken(req.headers);
  if (!token) {
    res.status(401).json({ error: 'Unauthorized. Missing Bearer token.' });
    return;
  }

  let uid: string;
  let db: Firestore;
  try {
    const app = getAdminApp();
    const decoded = await getAuth(app).verifyIdToken(token);
    uid = decoded.uid;
    db = getAdminDb(app);
  } catch {
    res.status(401).json({ error: 'Unauthorized. Invalid or expired Firebase token.' });
    return;
  }

  const todayUtc = getUtcDateString();
  const usageRef = db.doc(`users/${uid}/coachUsage/daily`);

  let todayCount = 0;
  try {
    const snap = await usageRef.get();
    if (snap.exists) {
      const data = snap.data() as { date?: unknown; count?: unknown } | undefined;
      if (data?.date === todayUtc && typeof data.count === 'number' && Number.isFinite(data.count)) {
        todayCount = Math.max(0, Math.floor(data.count));
      }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '';
    const isPerm = /PERMISSION_DENIED|403/i.test(message);
    res.status(500).json({
      error: isPerm
        ? 'Server lacks Firestore IAM permission to read daily AI Coach usage.'
        : 'Unable to verify AI Coach daily usage.',
    });
    return;
  }

  if (method === 'GET') {
    res.status(200).json({
      remaining: Math.max(0, DAILY_LIMIT - todayCount),
      limit: DAILY_LIMIT,
    });
    return;
  }

  // POST /api/coach
  if (todayCount >= DAILY_LIMIT) {
    res.status(429).json({
      error: 'Daily limit reached (10/10). Resets at 00:00 UTC.',
      remaining: 0,
      limit: DAILY_LIMIT,
    });
    return;
  }

  const groqApiKey = process.env.GROQ_API_KEY?.trim();
  if (!groqApiKey) {
    res.status(503).json({
      error: 'AI Coach is not configured on the server yet (missing GROQ_API_KEY).',
    });
    return;
  }

  const body = parseJsonBody(req.body);
  if (!body) {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  const messages = sanitizeMessages(body.messages);
  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    res.status(400).json({ error: 'Please send a non-empty text message.' });
    return;
  }

  const sanitizedContext = sanitizeAccountContext(body.accountContext);

  let reply: string;
  try {
    const result = await callGroqWithFallback(groqApiKey, messages, sanitizedContext);
    reply = result.reply;
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : 'AI Coach could not generate a response right now. Please try again.';
    res.status(502).json({ error: msg });
    return;
  }

  // Only increment daily usage AFTER Groq returns a successful non-empty reply
  let remaining = Math.max(0, DAILY_LIMIT - (todayCount + 1));
  try {
    const updatedCount = await db.runTransaction(async (tx) => {
      const snap = await tx.get(usageRef);
      let current = 0;
      if (snap.exists) {
        const data = snap.data() as { date?: unknown; count?: unknown } | undefined;
        if (
          data?.date === todayUtc &&
          typeof data.count === 'number' &&
          Number.isFinite(data.count)
        ) {
          current = Math.max(0, Math.floor(data.count));
        }
      }
      const next = current + 1;
      tx.set(usageRef, { date: todayUtc, count: next }, { merge: true });
      return next;
    });
    remaining = Math.max(0, DAILY_LIMIT - updatedCount);
  } catch {
    // Reply already succeeded; fall back to computed remaining count without failing the user
  }

  res.status(200).json({
    reply,
    remaining,
    limit: DAILY_LIMIT,
  });
}
