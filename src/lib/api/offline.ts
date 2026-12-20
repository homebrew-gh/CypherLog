/**
 * Offline support for the Android app (M4): the last copy of what the server sent, and the edits
 * made while the server couldn't be reached (the outbox), which are sent on reconnect with the
 * `expected_version` they were made against. A clash (409) or a refusal is kept as a conflict for
 * the person to settle; nothing typed is dropped.
 *
 * Stored in localStorage, per server and household. The web app is served by the server itself,
 * so it doesn't keep these.
 */
import type { FileInput, RecordLink, RecordType, ServerRecord, Visibility } from './records';
import { serverBase } from './server';

const PREFIX = 'cypherlog:offline:';
const scope = () => `${PREFIX}${serverBase() ?? ''}:`;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(scope() + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === undefined) localStorage.removeItem(scope() + key);
    else localStorage.setItem(scope() + key, JSON.stringify(value));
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
