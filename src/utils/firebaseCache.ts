import type { AssetClass, SessionName, TimeFrame, TradeDirection } from '../types';

export const FIREBASE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const AUTOSAVE_DEBOUNCE_MS = 1500; // 1.5s debounce for text/settings/plan saves
export const TRADE_DRAFT_DEBOUNCE_MS = 250; // ~250ms debounce for Add Trade form draft cache

export interface CachedWorkspaceRecord<TWorkspace = Record<string, unknown>> {
  version: 1;
  uid: string;
  workspace: TWorkspace;
  lastSyncedAt: number;
  lastLocalWriteIso?: string;
  payloadHash?: string;
}

export function getFirebaseCacheKey(uid: string): string {
  return `pv_cache_v1_${uid}`;
}

/**
 * Deterministic lightweight FNV-1a + length fingerprint of a JSON-serializable payload.
 * Used to skip redundant Firestore writes when data has not actually changed.
 */
export function computeWorkspacePayloadHash(payload: unknown): string {
  try {
    const serialized = JSON.stringify(payload);
    if (!serialized) return '0:0';
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < serialized.length; i += 1) {
      const code = serialized.charCodeAt(i);
      h1 ^= code;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= code;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `${serialized.length}:${(h1 >>> 0).toString(16)}:${(h2 >>> 0).toString(16)}`;
  } catch {
    return `${Date.now()}`;
  }
}

export function readUserCache<TWorkspace = Record<string, unknown>>(
  uid: string
): CachedWorkspaceRecord<TWorkspace> | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(getFirebaseCacheKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedWorkspaceRecord<TWorkspace>> | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.workspace) {
      return null;
    }
    const lastSyncedAt =
      typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
        ? parsed.lastSyncedAt
        : 0;
    return {
      version: 1,
      uid,
      workspace: parsed.workspace,
      lastSyncedAt,
      lastLocalWriteIso:
        typeof parsed.lastLocalWriteIso === 'string' ? parsed.lastLocalWriteIso : undefined,
      payloadHash: typeof parsed.payloadHash === 'string' ? parsed.payloadHash : undefined,
    };
  } catch {
    return null;
  }
}

export function writeUserCache<TWorkspace = Record<string, unknown>>(
  uid: string,
  workspace: TWorkspace,
  options?: {
    lastSyncedAt?: number;
    preserveLastSyncedAt?: boolean;
    lastLocalWriteIso?: string;
    payloadHash?: string;
  }
): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    let lastSyncedAt =
      typeof options?.lastSyncedAt === 'number' && Number.isFinite(options.lastSyncedAt)
        ? options.lastSyncedAt
        : 0;

    if (options?.preserveLastSyncedAt && lastSyncedAt === 0) {
      const existing = readUserCache(uid);
      lastSyncedAt = existing?.lastSyncedAt || 0;
    }

    const record: CachedWorkspaceRecord<TWorkspace> = {
      version: 1,
      uid,
      workspace,
      lastSyncedAt,
      lastLocalWriteIso: options?.lastLocalWriteIso,
      payloadHash: options?.payloadHash,
    };

    window.localStorage.setItem(getFirebaseCacheKey(uid), JSON.stringify(record));
  } catch {
    // Gracefully ignore QuotaExceededError / private browsing restrictions
  }
}

export function isUserCacheFresh(
  uid: string,
  maxAgeMs: number = FIREBASE_CACHE_TTL_MS
): boolean {
  const cached = readUserCache(uid);
  if (!cached || !cached.lastSyncedAt) return false;
  return Date.now() - cached.lastSyncedAt < maxAgeMs;
}

export function getUserCacheLastSyncedAt(uid: string): number {
  const cached = readUserCache(uid);
  return cached?.lastSyncedAt || 0;
}

export function clearUserCache(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(getFirebaseCacheKey(uid));
  } catch {
    // Ignore storage cleanup errors
  }
}

// ============================================================================
// Persistent Client-Side Tombstone Guard (`pv_deleted_ids_v1_${uid}`)
// ============================================================================

export const TOMBSTONE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const memoryTombstones = new Map<string, Record<string, number>>();

export function getDeletedIdsKey(uid: string): string {
  return `pv_deleted_ids_v1_${uid}`;
}

export function getInitializedFlagKey(uid: string): string {
  return `pv_initialized_${uid}`;
}

export function extractEntityIds(
  item: { id?: string; _docId?: string; docId?: string } | null | undefined
): string[] {
  if (!item || typeof item !== 'object') return [];
  const raw = [item.id, item._docId, item.docId];
  const unique = new Set<string>();
  for (const val of raw) {
    if (typeof val === 'string' && val.trim().length > 0) {
      unique.add(val.trim());
    }
  }
  return Array.from(unique);
}

function pruneTombstoneMap(
  map: Record<string, number>,
  nowMs: number = Date.now()
): { pruned: Record<string, number>; changed: boolean } {
  const cutoff = nowMs - TOMBSTONE_TTL_MS;
  const pruned: Record<string, number> = {};
  let changed = false;
  for (const [id, deletedAt] of Object.entries(map)) {
    if (
      typeof id === 'string' &&
      id.trim().length > 0 &&
      typeof deletedAt === 'number' &&
      Number.isFinite(deletedAt) &&
      deletedAt >= cutoff
    ) {
      pruned[id] = deletedAt;
    } else {
      changed = true;
    }
  }
  return { pruned, changed };
}

function persistTombstones(uid: string, map: Record<string, number>): void {
  const key = getDeletedIdsKey(uid);
  memoryTombstones.set(key, map);
  if (typeof window === 'undefined') return;
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(map));
    }
  } catch {
    // Gracefully keep in-memory guard active if localStorage quota is restricted
  }
}

export function readTombstones(uid?: string | null): Record<string, number> {
  if (!uid) return {};
  const key = getDeletedIdsKey(uid);
  const nowMs = Date.now();

  const fromMemory = memoryTombstones.get(key);
  if (fromMemory) {
    const { pruned, changed } = pruneTombstoneMap(fromMemory, nowMs);
    if (changed) {
      persistTombstones(uid, pruned);
    }
    return pruned;
  }

  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      memoryTombstones.set(key, {});
      return {};
    }
    const parsed = JSON.parse(raw) as Record<string, number> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      memoryTombstones.set(key, {});
      return {};
    }
    const { pruned, changed } = pruneTombstoneMap(parsed, nowMs);
    memoryTombstones.set(key, pruned);
    if (changed) {
      persistTombstones(uid, pruned);
    }
    return pruned;
  } catch {
    return {};
  }
}

export function recordDeletedIds(
  uid: string | null | undefined,
  ids: Array<string | undefined | null>
): Record<string, number> {
  if (!uid || !Array.isArray(ids) || ids.length === 0) {
    return uid ? readTombstones(uid) : {};
  }
  const nowMs = Date.now();
  const current = { ...readTombstones(uid) };
  let added = false;
  for (const rawId of ids) {
    if (typeof rawId === 'string' && rawId.trim().length > 0) {
      current[rawId.trim()] = nowMs;
      added = true;
    }
  }
  if (added) {
    persistTombstones(uid, current);
  }
  return current;
}

export function isIdTombstoned(
  uid: string | null | undefined,
  id?: string | null,
  docId?: string | null,
  underscoreDocId?: string | null
): boolean {
  if (!uid) return false;
  const tombstones = readTombstones(uid);
  if (Object.keys(tombstones).length === 0) return false;
  if (typeof id === 'string' && id && Boolean(tombstones[id])) return true;
  if (typeof docId === 'string' && docId && Boolean(tombstones[docId])) return true;
  if (typeof underscoreDocId === 'string' && underscoreDocId && Boolean(tombstones[underscoreDocId])) {
    return true;
  }
  return false;
}

export function filterOutTombstoned<
  T extends { id?: string; _docId?: string; docId?: string }
>(uid: string | null | undefined, items: T[]): T[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  if (!uid) return items;
  const tombstones = readTombstones(uid);
  if (Object.keys(tombstones).length === 0) return items;
  return items.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    if (typeof item.id === 'string' && item.id && tombstones[item.id]) return false;
    if (typeof item._docId === 'string' && item._docId && tombstones[item._docId]) return false;
    if (typeof item.docId === 'string' && item.docId && tombstones[item.docId]) return false;
    return true;
  });
}

export function clearTombstones(uid?: string | null): void {
  if (!uid) return;
  const key = getDeletedIdsKey(uid);
  memoryTombstones.delete(key);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage cleanup errors
  }
}

export function isUserWorkspaceInitializedFlag(uid?: string | null): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return window.localStorage.getItem(getInitializedFlagKey(uid)) === '1';
  } catch {
    return false;
  }
}

export function markUserWorkspaceInitializedFlag(uid?: string | null): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(getInitializedFlagKey(uid), '1');
  } catch {
    // Ignore storage errors
  }
}

export function clearUserWorkspaceInitializedFlag(uid?: string | null): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(getInitializedFlagKey(uid));
  } catch {
    // Ignore storage cleanup errors
  }
}

export function getDemoPurgedFlagKey(uid: string): string {
  return `pv_demo_purged_v1_${uid}`;
}

export function isDemoPurgedFlagSet(uid?: string | null): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return window.localStorage.getItem(getDemoPurgedFlagKey(uid)) === '1';
  } catch {
    return false;
  }
}

export function markDemoPurgedFlag(uid?: string | null): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(getDemoPurgedFlagKey(uid), '1');
  } catch {
    // Ignore storage errors
  }
}

export function clearDemoPurgedFlag(uid?: string | null): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(getDemoPurgedFlagKey(uid));
  } catch {
    // Ignore storage cleanup errors
  }
}

// ============================================================================
// Unsaved Add Trade Form Draft Persistence (User-Scoped localStorage + Memory)
// ============================================================================

export interface AddTradeDraft {
  version: 1;
  instrument: string;
  assetClass: AssetClass;
  direction: TradeDirection;
  date: string;
  time: string;
  selectedAccountId: string;
  entry: number | '';
  exit: number | '';
  sl: number | '';
  tp: number | '';
  lotSize: number | '';
  setup: string;
  session: SessionName;
  timeframe: TimeFrame;
  marketBias: 'Bullish' | 'Bearish' | 'Neutral';
  confidence: number;
  whyEntered: string;
  whatHappened: string;
  lessonLearned: string;
  tradeNotes?: string[];
  mistakes: string[];
  tags: string[];
  tagInput: string;
  screenshots: string[];
  updatedAt: number;
}

export interface QuickLogTradeDraft {
  version: 1;
  accountId: string;
  instrument: string;
  direction: TradeDirection;
  lotSizeInput: string;
  entryInput: string;
  exitInput: string;
  setup: string;
  session: SessionName;
  notes: string;
  screenshots: string[];
  updatedAt: number;
}

const memoryAddTradeDrafts = new Map<string, AddTradeDraft>();
const memoryQuickLogDrafts = new Map<string, QuickLogTradeDraft>();

export function getAddTradeDraftKey(uid?: string): string {
  return `pv_add_trade_draft_v1_${uid || 'guest'}`;
}

export function getQuickLogDraftKey(uid?: string): string {
  return `pv_quick_log_draft_v1_${uid || 'guest'}`;
}

export function readAddTradeDraft(uid?: string): AddTradeDraft | null {
  const key = getAddTradeDraftKey(uid);
  const inMemory = memoryAddTradeDrafts.get(key);
  if (inMemory) {
    return inMemory;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AddTradeDraft> | null;
    if (!parsed || typeof parsed !== 'object') {
      window.localStorage.removeItem(key);
      return null;
    }
    const hydrated: AddTradeDraft = {
      version: 1,
      instrument: typeof parsed.instrument === 'string' && parsed.instrument ? parsed.instrument : 'XAUUSD',
      assetClass: (parsed.assetClass as AssetClass) || 'XAUUSD',
      direction: parsed.direction === 'SELL' ? 'SELL' : 'BUY',
      date: typeof parsed.date === 'string' ? parsed.date : '',
      time: typeof parsed.time === 'string' ? parsed.time : '',
      selectedAccountId: typeof parsed.selectedAccountId === 'string' ? parsed.selectedAccountId : '',
      entry: typeof parsed.entry === 'number' && Number.isFinite(parsed.entry) ? parsed.entry : '',
      exit: typeof parsed.exit === 'number' && Number.isFinite(parsed.exit) ? parsed.exit : '',
      sl: typeof parsed.sl === 'number' && Number.isFinite(parsed.sl) ? parsed.sl : '',
      tp: typeof parsed.tp === 'number' && Number.isFinite(parsed.tp) ? parsed.tp : '',
      lotSize: typeof parsed.lotSize === 'number' && Number.isFinite(parsed.lotSize) ? parsed.lotSize : '',
      setup: typeof parsed.setup === 'string' ? parsed.setup : '',
      session: (parsed.session as SessionName) || 'New York',
      timeframe: (parsed.timeframe as TimeFrame) || '5M',
      marketBias:
        parsed.marketBias === 'Bearish' || parsed.marketBias === 'Neutral'
          ? parsed.marketBias
          : 'Bullish',
      confidence:
        typeof parsed.confidence === 'number' && parsed.confidence >= 1 && parsed.confidence <= 10
          ? parsed.confidence
          : 5,
      whyEntered: typeof parsed.whyEntered === 'string' ? parsed.whyEntered : '',
      whatHappened: typeof parsed.whatHappened === 'string' ? parsed.whatHappened : '',
      lessonLearned: typeof parsed.lessonLearned === 'string' ? parsed.lessonLearned : '',
      tradeNotes: Array.isArray(parsed.tradeNotes)
        ? parsed.tradeNotes.filter((n): n is string => typeof n === 'string')
        : [],
      mistakes: Array.isArray(parsed.mistakes)
        ? parsed.mistakes.filter((m): m is string => typeof m === 'string')
        : [],
      tags: Array.isArray(parsed.tags)
        ? parsed.tags.filter((t): t is string => typeof t === 'string')
        : [],
      tagInput: typeof parsed.tagInput === 'string' ? parsed.tagInput : '',
      screenshots: Array.isArray(parsed.screenshots)
        ? parsed.screenshots.filter((s): s is string => typeof s === 'string')
        : [],
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
    memoryAddTradeDrafts.set(key, hydrated);
    return hydrated;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage cleanup errors
    }
    return null;
  }
}

export function writeAddTradeDraft(
  uid: string | undefined,
  draft: Omit<AddTradeDraft, 'version' | 'updatedAt'>
): void {
  const key = getAddTradeDraftKey(uid);
  const record: AddTradeDraft = {
    ...draft,
    version: 1,
    updatedAt: Date.now(),
  };
  // Always keep full draft (including screenshots) in memory as instant fallback
  memoryAddTradeDrafts.set(key, record);

  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(record));
  } catch {
    // QuotaExceededError (e.g. multiple screenshots) -> save text/numeric copy without screenshots
    try {
      const strippedRecord: AddTradeDraft = {
        ...record,
        screenshots: [],
      };
      window.localStorage.setItem(key, JSON.stringify(strippedRecord));
    } catch {
      // Private browsing / strict storage restriction — memory fallback stays active
    }
  }
}

export function clearAddTradeDraft(uid?: string): void {
  const key = getAddTradeDraftKey(uid);
  memoryAddTradeDrafts.delete(key);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage cleanup errors
  }
}

export function readQuickLogDraft(uid?: string): QuickLogTradeDraft | null {
  const key = getQuickLogDraftKey(uid);
  const inMemory = memoryQuickLogDrafts.get(key);
  if (inMemory) {
    return inMemory;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QuickLogTradeDraft> | null;
    if (!parsed || typeof parsed !== 'object') {
      window.localStorage.removeItem(key);
      return null;
    }
    const hydrated: QuickLogTradeDraft = {
      version: 1,
      accountId: typeof parsed.accountId === 'string' ? parsed.accountId : '',
      instrument: typeof parsed.instrument === 'string' && parsed.instrument ? parsed.instrument : 'XAUUSD',
      direction: parsed.direction === 'SELL' ? 'SELL' : 'BUY',
      lotSizeInput: typeof parsed.lotSizeInput === 'string' ? parsed.lotSizeInput : '1.00',
      entryInput: typeof parsed.entryInput === 'string' ? parsed.entryInput : '',
      exitInput: typeof parsed.exitInput === 'string' ? parsed.exitInput : '',
      setup: typeof parsed.setup === 'string' ? parsed.setup : '',
      session: (parsed.session as SessionName) || 'New York',
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      screenshots: Array.isArray(parsed.screenshots)
        ? parsed.screenshots.filter((s): s is string => typeof s === 'string')
        : [],
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
    memoryQuickLogDrafts.set(key, hydrated);
    return hydrated;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage cleanup errors
    }
    return null;
  }
}

export function writeQuickLogDraft(
  uid: string | undefined,
  draft: Omit<QuickLogTradeDraft, 'version' | 'updatedAt'>
): void {
  const key = getQuickLogDraftKey(uid);
  const record: QuickLogTradeDraft = {
    ...draft,
    version: 1,
    updatedAt: Date.now(),
  };
  memoryQuickLogDrafts.set(key, record);

  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(record));
  } catch {
    try {
      const strippedRecord: QuickLogTradeDraft = {
        ...record,
        screenshots: [],
      };
      window.localStorage.setItem(key, JSON.stringify(strippedRecord));
    } catch {
      // Ignore storage restriction — memory fallback stays active
    }
  }
}

export function clearQuickLogDraft(uid?: string): void {
  const key = getQuickLogDraftKey(uid);
  memoryQuickLogDrafts.delete(key);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage cleanup errors
  }
}

export function clearAllTradeDraftsForUser(uid?: string): void {
  clearAddTradeDraft(uid);
  clearQuickLogDraft(uid);
}
