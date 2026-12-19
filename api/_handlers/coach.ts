import fs from 'node:fs';
import path from 'node:path';
import type { Firestore } from 'firebase-admin/firestore';
import {
  getEmailAdminAuthAndDb,
  isUserProActive,
  loadEmailAdminConfig,
} from '../_firebaseAdmin.js';

const PRO_DAILY_LIMIT = 20;
const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_TIMEOUT_MS = 22_000;
const FIREBASE_AUTH_TIMEOUT_MS = 10_000;
const FIRESTORE_REST_TIMEOUT_MS = 6_000;
const MAX_HISTORY_MESSAGES = 4;
const MAX_MESSAGE_CHARS = 1_500;
const MAX_CONTEXT_JSON_CHARS = 24_000;

const COACH_SYSTEM_PROMPT =
  "You are PipSurgeon, a ruthless, zero-fluff institutional Prop-Desk Lead auditing forex, gold, futures, and crypto traders. Analyze ONLY the pre-calculated stats and recentTrades in accountContext. Strict format & rules: (1) Keep total length between 60 and 110 words—sharp, blunt, diagnostic, never long-winded. (2) Structure: **Verdict:** 1 surgical sentence; then 3 tight bullets citing exact **bold numbers, dates, instruments, sessions, and R-multiples**; then **Fix:** 1 blunt next-session rule. (3) Call out leaks hard (revenge size, tilt after losses, cutting winners, weak sessions, drawdown proximity). (4) Never give live signals, entries, or price predictions—redirect to risk/execution. (5) Honor languageInstruction if provided. (6) ONLY when citing specific trades from accountContext.recentTrades, append up to 4 exact trade IDs on a final line as [[TRADES: id1, id2]] (no other brackets/text after it). If fewer than 3 trades are logged, state what to log first.";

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

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

interface FirebaseRestConfig {
  apiKey: string;
  projectId: string;
  databaseId: string;
}

interface SanitizedMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface MemoryUsageEntry {
  date: string;
  count: number;
}

const FORBIDDEN_CONTEXT_KEY_RE =
  /image|screenshot|photo|avatar|base64|dataurl|blob|media|attachment|file/i;
const IMAGE_URL_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|svg|heic|avif)(\?.*)?$/i;

// Seamless in-memory fallback when Firestore REST returns 403/404 or is unavailable
const memoryUsageMap = new Map<string, MemoryUsageEntry>();

let cachedFirebaseConfig: FirebaseRestConfig | null = null;

function loadFirebaseConfig(): FirebaseRestConfig {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;

  let fileConfig: {
    apiKey?: unknown;
    projectId?: unknown;
    firestoreDatabaseId?: unknown;
  } = {};

  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      fileConfig = parsed as typeof fileConfig;
    }
  } catch {
    // Fall back to environment variables if file is unavailable
  }

  const fileApiKey = typeof fileConfig.apiKey === 'string' ? fileConfig.apiKey.trim() : '';
  const fileProjectId = typeof fileConfig.projectId === 'string' ? fileConfig.projectId.trim() : '';
  const fileDatabaseId =
    typeof fileConfig.firestoreDatabaseId === 'string'
      ? fileConfig.firestoreDatabaseId.trim()
      : '';

  const apiKey =
    fileApiKey ||
    process.env.FIREBASE_API_KEY?.trim() ||
    process.env.VITE_FIREBASE_API_KEY?.trim() ||
    '';

  const projectId =
    fileProjectId ||
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    '';

  const databaseId =
    fileDatabaseId ||
    process.env.FIREBASE_DATABASE_ID?.trim() ||
    process.env.VITE_FIREBASE_DATABASE_ID?.trim() ||
    '(default)';

  cachedFirebaseConfig = { apiKey, projectId, databaseId };
  return cachedFirebaseConfig;
}

function getUtcDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function extractBearerToken(
  headers?: Record<string, string | string[] | undefined>
): string | null {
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

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function verifyIdTokenViaRest(idToken: string, apiKey: string): Promise<string | null> {
  if (!apiKey) return null;
  try {
    const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`;
    const response = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
      FIREBASE_AUTH_TIMEOUT_MS
    );

    if (!response.ok) return null;

    const data = (await response.json()) as {
      users?: Array<{ localId?: unknown }>;
    };
    const localId = data?.users?.[0]?.localId;
    return typeof localId === 'string' && localId.trim().length > 0 ? localId.trim() : null;
  } catch {
    return null;
  }
}

function getMemoryCount(uid: string, todayUtc: string): number {
  const entry = memoryUsageMap.get(uid);
  if (!entry || entry.date !== todayUtc) return 0;
  return Math.max(0, Math.floor(entry.count));
}

function setMemoryCount(uid: string, todayUtc: string, count: number): void {
  memoryUsageMap.set(uid, { date: todayUtc, count: Math.max(0, Math.floor(count)) });
}

function buildUsageDocUrl(config: FirebaseRestConfig, uid: string): string {
  const project = encodeURIComponent(config.projectId);
  const database = encodeURIComponent(config.databaseId || '(default)');
  const userId = encodeURIComponent(uid);
  return `https://firestore.googleapis.com/v1/projects/${project}/databases/${database}/documents/users/${userId}/coachUsage/daily`;
}

function buildUserDocUrl(config: FirebaseRestConfig, uid: string): string {
  const project = encodeURIComponent(config.projectId);
  const database = encodeURIComponent(config.databaseId || '(default)');
  const userId = encodeURIComponent(uid);
  return `https://firestore.googleapis.com/v1/projects/${project}/databases/${database}/documents/users/${userId}`;
}

async function isUserProServerSide(
  adminDb: Firestore | null,
  config: FirebaseRestConfig,
  uid: string,
  idToken: string
): Promise<boolean> {
  if (adminDb) {
    try {
      const snap = await adminDb.collection('users').doc(uid).get();
      if (!snap.exists) return false;
      return isUserProActive(snap.data() as Record<string, unknown> | undefined);
    } catch {
      // Fall through to REST verification if Admin read fails transiently
    }
  }

  if (!config.projectId) return false;
  try {
    const url = buildUserDocUrl(config, uid);
    const response = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
      FIRESTORE_REST_TIMEOUT_MS
    );
    if (!response.ok) return false;
    const doc = (await response.json()) as {
      fields?: {
        plan?: { stringValue?: unknown };
        tier?: { stringValue?: unknown };
        subscriptionTier?: { stringValue?: unknown };
        membership?: { stringValue?: unknown };
        activePlan?: { stringValue?: unknown };
        accessLevel?: { stringValue?: unknown };
        subscription?: {
          stringValue?: unknown;
          mapValue?: { fields?: Record<string, { stringValue?: unknown; timestampValue?: unknown }> };
        };
        planStatus?: { stringValue?: unknown };
        subscriptionStatus?: { stringValue?: unknown };
        manualPlanOverride?: { booleanValue?: unknown };
        planSource?: { stringValue?: unknown };
        planUpdatedAt?: { stringValue?: unknown; timestampValue?: unknown };
        planExpiresAt?: { stringValue?: unknown; timestampValue?: unknown };
        currentPeriodEnd?: { stringValue?: unknown; timestampValue?: unknown };
        expiresAt?: { stringValue?: unknown; timestampValue?: unknown };
        cancelledAt?: { stringValue?: unknown; timestampValue?: unknown };
        downgradedAt?: { stringValue?: unknown; timestampValue?: unknown };
      };
    };
    const subField = doc?.fields?.subscription;
    const subFields = subField?.mapValue?.fields;
    const parsedSubscription =
      typeof subField?.stringValue === 'string'
        ? subField.stringValue
        : subFields
          ? {
              plan: subFields.plan?.stringValue,
              tier: subFields.tier?.stringValue,
              subscriptionTier: subFields.subscriptionTier?.stringValue,
              status: subFields.status?.stringValue,
              subscriptionStatus: subFields.subscriptionStatus?.stringValue,
              planExpiresAt:
                subFields.planExpiresAt?.stringValue ?? subFields.planExpiresAt?.timestampValue,
              currentPeriodEnd:
                subFields.currentPeriodEnd?.stringValue ??
                subFields.currentPeriodEnd?.timestampValue,
              expiresAt: subFields.expiresAt?.stringValue ?? subFields.expiresAt?.timestampValue,
              cancelledAt:
                subFields.cancelledAt?.stringValue ?? subFields.cancelledAt?.timestampValue,
              downgradedAt:
                subFields.downgradedAt?.stringValue ?? subFields.downgradedAt?.timestampValue,
              updatedAt: subFields.updatedAt?.stringValue ?? subFields.updatedAt?.timestampValue,
            }
          : undefined;
    return isUserProActive({
      plan: doc?.fields?.plan?.stringValue,
      tier: doc?.fields?.tier?.stringValue,
      subscriptionTier: doc?.fields?.subscriptionTier?.stringValue,
      membership: doc?.fields?.membership?.stringValue,
      activePlan: doc?.fields?.activePlan?.stringValue,
      accessLevel: doc?.fields?.accessLevel?.stringValue,
      subscription: parsedSubscription,
      planStatus: doc?.fields?.planStatus?.stringValue,
      subscriptionStatus: doc?.fields?.subscriptionStatus?.stringValue,
      manualPlanOverride: doc?.fields?.manualPlanOverride?.booleanValue,
      planSource: doc?.fields?.planSource?.stringValue,
      planUpdatedAt:
        doc?.fields?.planUpdatedAt?.stringValue ?? doc?.fields?.planUpdatedAt?.timestampValue,
      planExpiresAt:
        doc?.fields?.planExpiresAt?.stringValue ?? doc?.fields?.planExpiresAt?.timestampValue,
      currentPeriodEnd:
        doc?.fields?.currentPeriodEnd?.stringValue ??
        doc?.fields?.currentPeriodEnd?.timestampValue,
      expiresAt:
        doc?.fields?.expiresAt?.stringValue ?? doc?.fields?.expiresAt?.timestampValue,
      cancelledAt:
        doc?.fields?.cancelledAt?.stringValue ?? doc?.fields?.cancelledAt?.timestampValue,
      downgradedAt:
        doc?.fields?.downgradedAt?.stringValue ?? doc?.fields?.downgradedAt?.timestampValue,
    });
  } catch {
    return false;
  }
}

async function readDailyUsageCount(
  adminDb: Firestore | null,
  config: FirebaseRestConfig,
  uid: string,
  idToken: string,
  todayUtc: string
): Promise<number> {
  const memCount = getMemoryCount(uid, todayUtc);
  if (adminDb) {
    try {
      const snap = await adminDb
        .collection('users')
        .doc(uid)
        .collection('coachUsage')
        .doc('daily')
        .get();
      if (!snap.exists) return memCount;
      const data = snap.data() as { date?: unknown; count?: unknown } | undefined;
      const docDate = typeof data?.date === 'string' ? data.date : '';
      const rawCount =
        typeof data?.count === 'number'
          ? data.count
          : typeof data?.count === 'string'
            ? Number.parseInt(data.count, 10)
            : 0;
      if (docDate === todayUtc && Number.isFinite(rawCount) && rawCount >= 0) {
        const resolved = Math.max(Math.floor(rawCount), memCount);
        setMemoryCount(uid, todayUtc, resolved);
        return resolved;
      }
      return memCount;
    } catch {
      // Fall through to REST read if Admin read fails
    }
  }

  if (!config.projectId) return memCount;

  try {
    const url = buildUsageDocUrl(config, uid);
    const response = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
      FIRESTORE_REST_TIMEOUT_MS
    );

    if (!response.ok) {
      return memCount;
    }

    const doc = (await response.json()) as {
      fields?: {
        date?: { stringValue?: unknown };
        count?: { integerValue?: unknown; doubleValue?: unknown };
      };
    };

    const docDate = doc?.fields?.date?.stringValue;
    const rawCount = doc?.fields?.count?.integerValue ?? doc?.fields?.count?.doubleValue;
    const parsedCount =
      typeof rawCount === 'number'
        ? rawCount
        : typeof rawCount === 'string'
          ? Number.parseInt(rawCount, 10)
          : 0;

    if (docDate === todayUtc && Number.isFinite(parsedCount) && parsedCount >= 0) {
      const resolved = Math.max(Math.floor(parsedCount), memCount);
      setMemoryCount(uid, todayUtc, resolved);
      return resolved;
    }

    return memCount;
  } catch {
    return memCount;
  }
}

async function incrementDailyUsageCount(
  adminDb: Firestore | null,
  config: FirebaseRestConfig,
  uid: string,
  idToken: string,
  todayUtc: string,
  fallbackCount: number
): Promise<number> {
  if (adminDb) {
    try {
      const docRef = adminDb
        .collection('users')
        .doc(uid)
        .collection('coachUsage')
        .doc('daily');
      const nextCount = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        let current = 0;
        if (snap.exists) {
          const data = snap.data() as { date?: unknown; count?: unknown } | undefined;
          const docDate = typeof data?.date === 'string' ? data.date : '';
          const parsed =
            typeof data?.count === 'number'
              ? data.count
              : typeof data?.count === 'string'
                ? Number.parseInt(data.count, 10)
                : 0;
          if (docDate === todayUtc && Number.isFinite(parsed) && parsed >= 0) {
            current = Math.floor(parsed);
          }
        }
        const updated = Math.max(current, fallbackCount) + 1;
        tx.set(docRef, {
          date: todayUtc,
          count: updated,
          updatedAt: new Date().toISOString(),
        });
        return updated;
      });
      setMemoryCount(uid, todayUtc, nextCount);
      return nextCount;
    } catch {
      // Fall through to memory/REST fallback
    }
  }

  const nextCount = fallbackCount + 1;
  setMemoryCount(uid, todayUtc, nextCount);
  if (!config.projectId) return nextCount;

  try {
    const url = buildUsageDocUrl(config, uid);
    await fetchWithTimeout(
      url,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          fields: {
            date: { stringValue: todayUtc },
            count: { integerValue: String(nextCount) },
          },
        }),
      },
      FIRESTORE_REST_TIMEOUT_MS
    );
  } catch {
    // Already recorded in memory fallback
  }
  return nextCount;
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

function extractErrorSummary(rawBody: string, groqKey: string): string {
  let message = rawBody.trim();
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: unknown } | string;
      message?: unknown;
    };
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.error === 'string') {
        message = parsed.error;
      } else if (parsed.error && typeof parsed.error.message === 'string') {
        message = parsed.error.message;
      } else if (typeof parsed.message === 'string') {
        message = parsed.message;
      }
    }
  } catch {
    // Keep raw text fallback
  }

  const scrubbed = groqKey ? message.split(groqKey).join('[redacted]') : message;
  const compact = scrubbed.replace(/\s+/g, ' ').trim();
  return compact.length > 260 ? `${compact.slice(0, 257)}...` : compact || 'Unknown upstream error';
}

async function callGroqWithFallback(
  groqKey: string,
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

  let lastStatus: number | string = 'UNKNOWN';
  let lastMessage = 'All Groq models failed to produce a reply.';

  for (const candidate of GROQ_FALLBACK_CHAIN) {
    try {
      const response = await fetchWithTimeout(
        GROQ_ENDPOINT,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: candidate.model,
            messages: groqMessages,
            ...candidate.bodyParams,
          }),
        },
        GROQ_TIMEOUT_MS
      );

      if (response.status !== 200) {
        const errorBody = await response.text().catch(() => '');
        const safeSummary = extractErrorSummary(errorBody, groqKey);
        console.error(
          `[api/coach] Groq model ${candidate.model} failed (${response.status}): ${safeSummary}`
        );
        lastStatus = response.status;
        lastMessage = safeSummary;
        continue;
      }

      const rawText = await response.text();
      let data: { choices?: Array<{ message?: { content?: unknown } }> } | null = null;
      try {
        data = JSON.parse(rawText);
      } catch {
        console.error(
          `[api/coach] Groq model ${candidate.model} returned non-JSON body (200): ${rawText.slice(0, 200)}`
        );
        lastStatus = 200;
        lastMessage = 'Invalid JSON returned by Groq.';
        continue;
      }

      const rawContent = data?.choices?.[0]?.message?.content;
      if (typeof rawContent !== 'string') {
        console.error(
          `[api/coach] Groq model ${candidate.model} returned empty choices[0].message.content (200).`
        );
        lastStatus = 200;
        lastMessage = 'Empty response content returned by Groq.';
        continue;
      }

      const cleanedReply = stripThinkBlocks(rawContent);
      if (!cleanedReply) {
        console.error(
          `[api/coach] Groq model ${candidate.model} returned empty text after stripping <think> tags (200).`
        );
        lastStatus = 200;
        lastMessage = 'Empty reply returned by Groq.';
        continue;
      }

      return { reply: cleanedReply, model: candidate.model };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Network error';
      const safeErr = groqKey ? errMsg.split(groqKey).join('[redacted]') : errMsg;
      console.error(`[api/coach] Groq model ${candidate.model} threw: ${safeErr}`);
      lastStatus = 'NETWORK';
      lastMessage = safeErr;
      continue;
    }
  }

  throw new Error(`Groq error (${lastStatus}): ${lastMessage}`);
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  if (res.setHeader) {
    res.setHeader('Cache-Control', 'no-store');
  }

  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed.' });
    return;
  }

  const idToken = extractBearerToken(req.headers);
  if (!idToken) {
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return;
  }

  const firebaseConfig = loadFirebaseConfig();
  const uid = await verifyIdTokenViaRest(idToken, firebaseConfig.apiKey);
  if (!uid) {
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return;
  }

  const adminConfig = loadEmailAdminConfig();
  const { db: adminDb } = getEmailAdminAuthAndDb(adminConfig);

  const isPro = await isUserProServerSide(adminDb, firebaseConfig, uid, idToken);
  if (!isPro) {
    res.status(403).json({
      error: 'PipVault Pro required for PipSurgeon AI Coach.',
      code: 'PRO_REQUIRED',
      remaining: 0,
      limit: 0,
    });
    return;
  }

  const todayUtc = getUtcDateString();
  const todayCount = await readDailyUsageCount(adminDb, firebaseConfig, uid, idToken, todayUtc);

  if (method === 'GET') {
    res.status(200).json({
      remaining: Math.max(0, PRO_DAILY_LIMIT - todayCount),
      limit: PRO_DAILY_LIMIT,
    });
    return;
  }

  // POST /api/coach
  if (todayCount >= PRO_DAILY_LIMIT) {
    res.status(429).json({
      error: `Daily limit reached (${PRO_DAILY_LIMIT}/${PRO_DAILY_LIMIT}). Resets at 00:00 UTC.`,
      remaining: 0,
      limit: PRO_DAILY_LIMIT,
    });
    return;
  }

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) {
    res.status(500).json({
      error: 'GROQ_API_KEY is missing in Vercel environment variables.',
    });
    return;
  }

  if (groqKey.startsWith('Gsk_')) {
    res.status(500).json({
      error: 'GROQ_API_KEY must start with lowercase gsk_ (not Gsk_).',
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
    const result = await callGroqWithFallback(groqKey, messages, sanitizedContext);
    reply = result.reply;
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Groq error (UNKNOWN): Request failed.';
    res.status(502).json({ error: msg });
    return;
  }

  const nextCount = await incrementDailyUsageCount(
    adminDb,
    firebaseConfig,
    uid,
    idToken,
    todayUtc,
    todayCount
  );

  res.status(200).json({
    reply,
    remaining: Math.max(0, PRO_DAILY_LIMIT - nextCount),
    limit: PRO_DAILY_LIMIT,
  });
}
