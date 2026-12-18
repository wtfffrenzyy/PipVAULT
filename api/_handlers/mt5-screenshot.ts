import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import { initializeApp, getApps, getApp, App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  normalizeMt5Symbol,
  normalizeMt5Direction,
  computeMt5RMultiple,
  detectTradingSession,
  parseMt5Timestamp,
} from '../../src/utils/mt5Normalizer.js';

const MAX_IMAGES = 3;
const MAX_IMAGE_BASE64_CHARS = 2_200_000; // ~1.6 MB raw image cap per screenshot
const FIREBASE_AUTH_TIMEOUT_MS = 10_000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const VISION_MODEL = 'gemini-2.5-flash';

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
  end?: () => void;
  setHeader?: (name: string, value: string) => void;
}

interface IncomingImagePart {
  mimeType: string;
  data: string;
}

export interface ExtractedMt5ScreenshotTrade {
  symbol: string;
  rawSymbol: string;
  direction: 'LONG' | 'SHORT';
  volume: number;
  entryPrice: number;
  exitPrice: number;
  pnl: number;
  commission?: number;
  swap?: number;
  sl?: number;
  tp?: number;
  positionId?: string;
  closeTime: string;
  rMultiple?: number;
  session: 'Asia' | 'London' | 'New York' | 'Overlap';
}

interface FirebaseAuthConfig {
  apiKey: string;
  projectId: string;
}

let cachedAuthConfig: FirebaseAuthConfig | null = null;
let cachedAuthAdminApp: App | null = null;

function loadFirebaseAuthConfig(): FirebaseAuthConfig {
  if (cachedAuthConfig) return cachedAuthConfig;

  let fileCfg: { apiKey?: unknown; projectId?: unknown } = {};
  try {
    const configPath = path.join(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      fileCfg = parsed as typeof fileCfg;
    }
  } catch {
    // Fallback to environment variables
  }

  const apiKey =
    (typeof fileCfg.apiKey === 'string' && fileCfg.apiKey.trim()) ||
    process.env.FIREBASE_API_KEY?.trim() ||
    process.env.VITE_FIREBASE_API_KEY?.trim() ||
    '';
  const projectId =
    (typeof fileCfg.projectId === 'string' && fileCfg.projectId.trim()) ||
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim() ||
    '';

  cachedAuthConfig = { apiKey, projectId };
  return cachedAuthConfig;
}

function getAuthVerifyAdminApp(projectId: string): App {
  if (cachedAuthAdminApp) return cachedAuthAdminApp;
  if (getApps().length > 0) {
    cachedAuthAdminApp = getApp();
    return cachedAuthAdminApp;
  }
  cachedAuthAdminApp = initializeApp(projectId ? { projectId } : {});
  return cachedAuthAdminApp;
}

async function verifyIdTokenViaRest(idToken: string, apiKey: string): Promise<string | null> {
  if (!apiKey) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FIREBASE_AUTH_TIMEOUT_MS);
  try {
    const url = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { users?: Array<{ localId?: unknown }> };
    const localId = data?.users?.[0]?.localId;
    return typeof localId === 'string' && localId.trim() ? localId.trim() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function verifyCallerUid(idToken: string): Promise<string | null> {
  const cfg = loadFirebaseAuthConfig();
  try {
    const app = getAuthVerifyAdminApp(cfg.projectId);
    const decoded = await getAuth(app).verifyIdToken(idToken);
    if (decoded?.uid) return decoded.uid;
  } catch {
    // Fall back cleanly to Identity Toolkit REST verification when certs/project differ
  }
  return verifyIdTokenViaRest(idToken, cfg.apiKey);
}

function extractBearerToken(
  headers?: Record<string, string | string[] | undefined>
): string | null {
  if (!headers) return null;
  const raw = headers.authorization ?? headers.Authorization;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(value.trim());
  return match && match[1]?.trim() ? match[1].trim() : null;
}

function parseJsonBody(rawBody: unknown): Record<string, unknown> | null {
  if (!rawBody) return null;
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    return rawBody as Record<string, unknown>;
  }
  return null;
}

function stripCodeFences(rawText: string): string {
  return rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function parseOptionalNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.replace(/\s+/g, '').replace(/,/g, '');
    if (!cleaned) return undefined;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

const EXTRACTION_SYSTEM_PROMPT = `You are a precision financial OCR parser specialized in MetaTrader 5 (MT5) iOS and Android mobile History tab screenshots.

Extract EVERY closed trade row visible across the provided screenshot(s) into the required JSON schema.

STRICT RULES:
1. Extract ONLY closed trade rows (rows showing a symbol, "buy" or "sell" + lot size, an entry -> exit price pair, a date/time, and a realized profit/loss number).
2. IGNORE top/bottom account summary blocks ("Profit:", "Deposit:", "Withdrawal:", "Credit:", "Balance:", "Swap:", "Commission:").
3. IGNORE balance/deposit/withdrawal/credit transfer rows and IGNORE cancelled or pending orders ("canceled", "buy limit", "sell limit", "buy stop", "sell stop").
4. Direction mapping: "buy" -> "LONG", "sell" -> "SHORT".
5. Price arrow parsing: For "2641.20 -> 2655.80" (or similar arrow), entryPrice is the FIRST number (2641.20) and exitPrice is the SECOND number (2655.80).
6. P&L accuracy: Preserve the exact sign (negative numbers MUST include the minus sign, e.g. -142.50; positive numbers like 320.40). Remove spaces inside thousands separators (e.g. "1 240.50" -> 1240.50). If an expanded MT5 row shows Swap or Commission lines alongside Profit, return commission and swap in their optional fields and ensure "pnl" represents the true net profit/loss (profit + commission + swap) WITHOUT double-counting.
7. Expanded row details: If a trade row is tapped/expanded showing "S / L:", "T / P:", or a "#ticket" / position ID, include numeric sl, numeric tp, and string positionId. Otherwise omit them.
8. Timestamp: Convert MT5 timestamps (e.g. "2026.12.14 14:32:10") into ISO 8601 UTC format ("2026-12-14T14:32:10Z"). If only a date or partial time is visible, provide the best ISO timestamp shown and add a short note in "warnings".
9. Deduplicate identical rows if overlapping screenshots repeat the same trade.
10. Never invent trades. If no closed trades are visible, return { "trades": [], "warnings": ["No closed MT5 trades detected in the uploaded screenshot(s)."] }.`;

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
): Promise<void> {
  if (res.setHeader) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }

  const method = (req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.status(200);
    if (res.end) {
      res.end();
    } else {
      res.json({ ok: true });
    }
    return;
  }

  if (method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed. Use POST.' });
    return;
  }

  // 1. Auth Guard — verify Firebase Auth ID token before calling Gemini Vision
  const idToken = extractBearerToken(req.headers);
  if (!idToken) {
    res.status(401).json({ ok: false, error: 'Please sign in to scan MT5 screenshots.' });
    return;
  }

  const uid = await verifyCallerUid(idToken);
  if (!uid) {
    res.status(401).json({ ok: false, error: 'Invalid or expired session. Please sign in again.' });
    return;
  }

  // 2. Validate Gemini API key (server-side only)
  const geminiApiKey =
    process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim() || '';
  if (!geminiApiKey) {
    res.status(500).json({
      ok: false,
      error: 'GEMINI_API_KEY is missing in server environment variables.',
    });
    return;
  }

  // 3. Validate image payload (1..3 compressed images)
  const body = parseJsonBody(req.body);
  if (!body || !Array.isArray(body.images)) {
    res.status(400).json({ ok: false, error: 'Please upload 1 to 3 MT5 History screenshots.' });
    return;
  }

  const rawImages = body.images.slice(0, MAX_IMAGES);
  if (rawImages.length === 0) {
    res.status(400).json({ ok: false, error: 'At least one screenshot image is required.' });
    return;
  }

  const validImages: IncomingImagePart[] = [];
  for (const item of rawImages) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawMime = typeof rec.mimeType === 'string' ? rec.mimeType.trim().toLowerCase() : '';
    const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const rawData = typeof rec.data === 'string' ? rec.data.trim() : '';
    // Strip optional data URL prefix if client sent one
    const cleanBase64 = rawData.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();

    if (!ALLOWED_MIME_TYPES.has(mimeType) || !cleanBase64) {
      res.status(400).json({
        ok: false,
        error: 'Unsupported image format. Upload PNG, JPG, or WEBP screenshots.',
      });
      return;
    }
    if (cleanBase64.length > MAX_IMAGE_BASE64_CHARS) {
      res.status(413).json({
        ok: false,
        error: 'One of the screenshots exceeds the maximum compressed size. Please retry.',
      });
      return;
    }
    validImages.push({ mimeType, data: cleanBase64 });
  }

  const tzOffsetMin =
    typeof body.timezoneOffsetMinutes === 'number' && Number.isFinite(body.timezoneOffsetMinutes)
      ? Math.max(-840, Math.min(840, Math.round(body.timezoneOffsetMinutes)))
      : 0;

  try {
    const ai = new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const parts: Array<
      { inlineData: { mimeType: string; data: string } } | { text: string }
    > = [
      ...validImages.map((img) => ({
        inlineData: {
          mimeType: img.mimeType,
          data: img.data,
        },
      })),
      {
        text: `Extract all closed MT5 trades from these ${validImages.length} MT5 History screenshot(s). User browser UTC offset minutes: ${tzOffsetMin}. Return strictly JSON matching the schema.`,
      },
    ];

    const response = await ai.models.generateContent({
      model: VISION_MODEL,
      contents: { parts },
      config: {
        systemInstruction: EXTRACTION_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            trades: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  symbol: { type: Type.STRING },
                  direction: { type: Type.STRING },
                  volume: { type: Type.NUMBER },
                  entryPrice: { type: Type.NUMBER },
                  exitPrice: { type: Type.NUMBER },
                  pnl: { type: Type.NUMBER },
                  commission: { type: Type.NUMBER },
                  swap: { type: Type.NUMBER },
                  sl: { type: Type.NUMBER },
                  tp: { type: Type.NUMBER },
                  positionId: { type: Type.STRING },
                  closeTime: { type: Type.STRING },
                },
                required: ['symbol', 'direction', 'volume', 'entryPrice', 'exitPrice', 'pnl'],
              },
            },
            warnings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['trades', 'warnings'],
        },
      },
    });

    const rawText = stripCodeFences(response.text ?? '');
    if (!rawText) {
      res.status(502).json({
        ok: false,
        error: 'Vision scanner returned an empty response. Please try a clearer screenshot.',
      });
      return;
    }

    let parsed: { trades?: unknown; warnings?: unknown };
    try {
      parsed = JSON.parse(rawText) as { trades?: unknown; warnings?: unknown };
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Could not parse structured trades from the screenshot. Please crop closer to the trade list.',
      });
      return;
    }

    const warnings: string[] = Array.isArray(parsed.warnings)
      ? parsed.warnings
          .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
          .map((w) => w.trim())
          .slice(0, 8)
      : [];

    const rawTrades = Array.isArray(parsed.trades) ? parsed.trades : [];
    const normalizedTrades: ExtractedMt5ScreenshotTrade[] = [];

    for (const row of rawTrades) {
      if (!row || typeof row !== 'object') continue;
      const item = row as Record<string, unknown>;

      const rawSymbol = typeof item.symbol === 'string' ? item.symbol.trim() : '';
      const pnl = parseOptionalNumber(item.pnl);
      if (!rawSymbol || pnl === undefined) continue;

      const symbol = normalizeMt5Symbol(rawSymbol);
      if (!symbol || symbol === 'UNKNOWN') continue;

      const pvDirection = normalizeMt5Direction(
        typeof item.direction === 'string' ? item.direction : 'BUY'
      );
      const direction: 'LONG' | 'SHORT' = pvDirection === 'SELL' ? 'SHORT' : 'LONG';

      const volume = Math.max(0.001, parseOptionalNumber(item.volume) ?? 0.01);
      const entryPrice = parseOptionalNumber(item.entryPrice) ?? 0;
      const exitPrice = parseOptionalNumber(item.exitPrice) ?? 0;
      const slRaw = parseOptionalNumber(item.sl);
      const tpRaw = parseOptionalNumber(item.tp);
      const sl = slRaw && slRaw > 0 ? slRaw : undefined;
      const tp = tpRaw && tpRaw > 0 ? tpRaw : undefined;
      const commission = parseOptionalNumber(item.commission);
      const swap = parseOptionalNumber(item.swap);
      const positionId =
        typeof item.positionId === 'string' && item.positionId.trim()
          ? item.positionId.trim().replace(/^#/, '')
          : undefined;

      const closeParsed = parseMt5Timestamp(
        typeof item.closeTime === 'string' ? item.closeTime : undefined
      );
      const rMultiple = computeMt5RMultiple(direction, entryPrice, exitPrice, sl);
      const session = detectTradingSession(closeParsed.iso);

      normalizedTrades.push({
        symbol,
        rawSymbol,
        direction,
        volume: Number(volume.toFixed(4)),
        entryPrice,
        exitPrice,
        pnl: Number(pnl.toFixed(2)),
        ...(commission !== undefined ? { commission: Number(commission.toFixed(2)) } : {}),
        ...(swap !== undefined ? { swap: Number(swap.toFixed(2)) } : {}),
        ...(sl !== undefined ? { sl } : {}),
        ...(tp !== undefined ? { tp } : {}),
        ...(positionId ? { positionId } : {}),
        closeTime: closeParsed.iso,
        ...(rMultiple !== undefined ? { rMultiple } : {}),
        session,
      });
    }

    res.status(200).json({
      ok: true,
      trades: normalizedTrades,
      warnings,
    });
  } catch (err: unknown) {
    console.error('[api/mt5-screenshot] Gemini Vision error:', err);
    const message =
      err instanceof Error && err.message
        ? err.message
        : 'Failed to scan MT5 screenshot. Please try again.';
    res.status(502).json({
      ok: false,
      error: message.length > 220 ? `${message.slice(0, 217)}...` : message,
    });
  }
}
