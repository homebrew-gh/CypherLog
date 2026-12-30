/**
 * Offline support for the Android app (M4): the last copy of what the server sent, and the edits
 * made while the server couldn't be reached (the outbox), which are sent on reconnect with the
 * `expected_version` they were made against. A clash (409) or a refusal is kept as a conflict for
 * the person to settle; nothing typed is dropped.
 *
 * Stored in localStorage, per server and household. The web app is served by the server itself,
 * so it doesn't keep these.
 */
import { AppLock } from '@/lib/capacitor/appLockPlugin';
import type { FileInput, RecordLink, RecordType, ServerRecord, Visibility } from './records';
import { isNativeApp, serverBase } from './server';

export const OFFLINE_PREFIX = 'cypherlog:offline:';
const scope = () => `${OFFLINE_PREFIX}${serverBase() ?? ''}:`;

const nativeOfflineCache = new Map<string, string>();

function read<T>(key: string, fallback: T): T {
  try {
    const fullKey = scope() + key;
    const raw = isNativeApp() ? (nativeOfflineCache.get(fullKey) ?? null) : localStorage.getItem(fullKey);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    const fullKey = scope() + key;
    if (isNativeApp()) {
      if (value === undefined) {
        nativeOfflineCache.delete(fullKey);
        void AppLock.setVaultItems({ entries: { [fullKey]: null } }).catch(() => {});
      } else {
        const serialized = JSON.stringify(value);
        nativeOfflineCache.set(fullKey, serialized);
        void AppLock.setVaultItems({ entries: { [fullKey]: serialized } }).catch(() => {});
      }
      return;
    }
    if (value === undefined) localStorage.removeItem(fullKey);
    else localStorage.setItem(fullKey, JSON.stringify(value));
  } catch {
    // Storage full: the copy is only a convenience; the outbox is small.
  }
}

const listeners = new Set<() => void>();
function changed() {
  for (const f of listeners) f();
}
export function onOfflineChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Populate the in-memory native offline cache from the decrypted Android vault snapshot. */
export function __hydrateOfflineVault(entries: Record<string, string>): void {
  nativeOfflineCache.clear();
  for (const [key, value] of Object.entries(entries)) {
    if (key.startsWith(OFFLINE_PREFIX) && typeof value === 'string') {
      nativeOfflineCache.set(key, value);
    }
  }
  changed();
}

/** Clear the in-memory native offline cache on vault lock or wipe without touching disk. */
export function __clearOfflineVaultCache(): void {
  nativeOfflineCache.clear();
  changed();
}

/** Clear all offline snapshots, outbox entries, and conflicts (used on sign-out or server switch). */
export function clearAllOfflineData(): void {
  if (isNativeApp()) {
    const removals: Record<string, null> = {};
    for (const key of nativeOfflineCache.keys()) {
      removals[key] = null;
    }
    nativeOfflineCache.clear();
    if (Object.keys(removals).length > 0) {
      void AppLock.setVaultItems({ entries: removals }).catch(() => {});
    }
    changed();
    return;
  }
  const toRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(OFFLINE_PREFIX)) {
      toRemove.push(key);
    }
  }
  for (const key of toRemove) {
    localStorage.removeItem(key);
  }
  changed();
}

/** Remove only the cached session snapshot for the active server (preserves records, outbox, and conflicts). */
export function clearSessionSnapshot(): void {
  saveSnapshot('session', undefined);
}

/**
 * Move cached records, outbox ops, and conflicts from `oldUrl` to `newUrl` when the user
 * updates the address for the same server. Drops `snap:session` so the user must sign in again.
 */
export function migrateOfflineScope(oldUrl: string, newUrl: string): void {
  if (!oldUrl || !newUrl || oldUrl === newUrl) return;
  const oldPrefix = `${OFFLINE_PREFIX}${oldUrl}:`;
  const newPrefix = `${OFFLINE_PREFIX}${newUrl}:`;

  if (isNativeApp()) {
    const updates: Record<string, string | null> = {};
    const moved: Array<[string, string]> = [];
    for (const key of Array.from(nativeOfflineCache.keys())) {
      if (!key.startsWith(oldPrefix)) continue;
      const suffix = key.slice(oldPrefix.length);
      const value = nativeOfflineCache.get(key);
      nativeOfflineCache.delete(key);
      updates[key] = null;
      if (suffix === 'snap:session' || value === undefined) continue;
      const destKey = newPrefix + suffix;
      moved.push([destKey, value]);
      updates[destKey] = value;
    }
    for (const [destKey, value] of moved) {
      nativeOfflineCache.set(destKey, value);
    }
    // Never carry a session snapshot across server addresses.
    const newSessionKey = `${newPrefix}snap:session`;
    nativeOfflineCache.delete(newSessionKey);
    updates[newSessionKey] = null;

    if (Object.keys(updates).length > 0) {
      void AppLock.setVaultItems({ entries: updates }).catch(() => {});
    }
    changed();
    return;
  }

  const keysToMove: Array<{ oldKey: string; suffix: string; value: string }> = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(oldPrefix)) continue;
    const value = localStorage.getItem(key);
    if (value !== null) {
      keysToMove.push({ oldKey: key, suffix: key.slice(oldPrefix.length), value });
    }
  }
  for (const { oldKey, suffix, value } of keysToMove) {
    localStorage.removeItem(oldKey);
    if (suffix !== 'snap:session') {
      localStorage.setItem(newPrefix + suffix, value);
    }
  }
  localStorage.removeItem(`${newPrefix}snap:session`);
  changed();
}

/** Count unsent outbox ops and unresolved conflicts across all households for a server scope. */
export function getUnsentSummary(urlOverride?: string | null): { count: number; slugs: string[] } {
  const base = urlOverride === undefined ? (serverBase() ?? '') : (urlOverride ?? '');
  const prefix = `${OFFLINE_PREFIX}${base}:`;
  const slugSet = new Set<string>();
  let count = 0;

  const inspect = (key: string, raw: string | null | undefined) => {
    if (!raw || !key.startsWith(prefix)) return;
    const suffix = key.slice(prefix.length);
    if (!suffix.startsWith('outbox:') && !suffix.startsWith('conflicts:')) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        count += parsed.length;
        slugSet.add(suffix.slice(suffix.indexOf(':') + 1));
      }
    } catch {
      // Ignore malformed offline entries.
    }
  };

  if (isNativeApp()) {
    for (const [key, value] of nativeOfflineCache.entries()) {
      inspect(key, value);
    }
  } else {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) inspect(key, localStorage.getItem(key));
    }
  }

  return { count, slugs: Array.from(slugSet) };
}

// ---- last copy of what the server sent ------------------------------------------------------

export const saveSnapshot = (key: string, value: unknown) => write(`snap:${key}`, value);
export const loadSnapshot = <T>(key: string): T | undefined => read<T | undefined>(`snap:${key}`, undefined);

// ---- outbox -------------------------------------------------------------------------------------

export interface PendingOp {
  id: string;
  slug: string;
  t: RecordType;
  kind: 'create' | 'update' | 'delete';
  /** For update and delete; a `pending:` id when the record was made offline. */
  recordId: string;
  fields: Record<string, unknown>;
  visibility?: Visibility;
  files?: FileInput[];
  links?: RecordLink[];
  externalId?: string;
  /** The version the edit was made against (update). */
  expectedVersion?: number;
  /** The record as the person last saw it, to show beside the server's copy in a clash. */
  base?: ServerRecord;
  queuedAt: string;
}

export const PENDING_PREFIX = 'pending:';

export function outbox(slug: string): PendingOp[] {
  return read<PendingOp[]>(`outbox:${slug}`, []);
}

function setOutbox(slug: string, ops: PendingOp[]) {
  write(`outbox:${slug}`, ops.length ? ops : undefined);
  changed();
}

export function enqueue(op: Omit<PendingOp, 'id' | 'queuedAt'>): PendingOp {
  const full: PendingOp = { ...op, id: crypto.randomUUID(), queuedAt: new Date().toISOString() };
  setOutbox(op.slug, [...outbox(op.slug), full]);
  return full;
}

export function dropOp(slug: string, id: string) {
  setOutbox(slug, outbox(slug).filter((o) => o.id !== id));
}

/** After a pending create reaches the server, point later ops (and their fields) at the real id. */
export function resolvePendingId(slug: string, pendingId: string, realId: string) {
  const swap = (v: unknown): unknown => (v === pendingId ? realId : Array.isArray(v) ? v.map(swap) : v);
  setOutbox(
    slug,
    outbox(slug).map((o) => ({
      ...o,
      recordId: o.recordId === pendingId ? realId : o.recordId,
      fields: Object.fromEntries(Object.entries(o.fields).map(([k, v]) => [k, swap(v)])),
      links: o.links?.map((l) => (l.ref.endsWith(`:${pendingId}`) ? { ...l, ref: l.ref.replace(pendingId, realId) } : l)),
    })),
  );
}

/** A list as the server sent it, with the household's unsent edits laid over it. */
export function withPending(slug: string, t: RecordType, list: ServerRecord[], filters: Record<string, unknown> = {}): ServerRecord[] {
  let out = list;
  for (const op of outbox(slug).filter((o) => o.t === t)) {
    if (op.kind === 'create') {
      const matches = Object.entries(filters).every(([k, v]) => v === undefined || op.fields[k] === v);
      if (matches && !out.some((r) => r.id === op.recordId)) out = [...out, pendingRecord(op)];
    } else if (op.kind === 'update') {
      out = out.map((r) => (r.id === op.recordId ? { ...r, ...op.fields, ...(op.links ? { links: op.links } : {}) } : r));
    } else {
      out = out.filter((r) => r.id !== op.recordId);
    }
  }
  return out;
}

/** What a screen sees for a record made offline, until the server has it. */
export function pendingRecord(op: PendingOp): ServerRecord {
  return {
    id: op.recordId,
    type: op.t,
    household: op.slug,
    ref: `cypherlog:${op.t}:${op.recordId}`,
    version: 0,
    owner_user_id: '',
    visibility: op.visibility ?? 'household',
    created_utc: op.queuedAt,
    updated_utc: op.queuedAt,
    deleted_utc: null,
    created_by: '',
    updated_by: '',
    external_id: op.externalId ?? null,
    extensions: {},
    files: [],
    links: op.links ?? [],
    ...op.fields,
  } as ServerRecord;
}

// ---- conflicts ----------------------------------------------------------------------------------

export interface Conflict {
  id: string;
  op: PendingOp;
  /** `clash`: the server's copy changed since; `rejected`: the server refused the edit. */
  reason: 'clash' | 'rejected';
  /** The server's copy now (clash), when it could be read. */
  theirs?: ServerRecord;
  message?: string;
}

export function conflicts(slug: string): Conflict[] {
  return read<Conflict[]>(`conflicts:${slug}`, []);
}

export function addConflict(slug: string, c: Omit<Conflict, 'id'>) {
  write(`conflicts:${slug}`, [...conflicts(slug), { ...c, id: crypto.randomUUID() }]);
  changed();
}

export function dropConflict(slug: string, id: string) {
  const left = conflicts(slug).filter((c) => c.id !== id);
  write(`conflicts:${slug}`, left.length ? left : undefined);
  changed();
}
