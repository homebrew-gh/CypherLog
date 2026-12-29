/**
 * Household records over the server's record routes (SCHEMA §3.1): one generic layer that each
 * record hook (items, vehicles, …) builds on.
 */
import { api, apiRequest, apiUrl } from './client';

/** The server's record types and their route plurals (SCHEMA §2). */
export const RECORD_PLURALS = {
  property: 'properties',
  room: 'rooms',
  feature: 'features',
  item: 'items',
  vehicle: 'vehicles',
  company: 'companies',
  work_log: 'work-logs',
  maintenance: 'maintenance',
  completion: 'completions',
  warranty: 'warranties',
  pet: 'pets',
  vet_visit: 'vet-visits',
  project: 'projects',
  project_entry: 'project-entries',
  task: 'tasks',
  material: 'materials',
  research_note: 'research-notes',
  utility_reading: 'utility-readings',
} as const;

export type RecordType = keyof typeof RECORD_PLURALS;

export type Visibility = 'private' | 'household';

export type FileRole = 'receipt' | 'manual' | 'document' | 'invoice' | 'photo' | 'warranty';

/** A file on a record, as the server answers it. */
export interface RecordFile {
  id: string;
  role: FileRole;
  sha256: string | null;
  name: string | null;
  mime: string | null;
  bytes: number | null;
  status: 'stored' | 'external';
  external_url: string | null;
  meta: Record<string, unknown>;
}

/** A file as sent on create or edit: an uploaded file by hash, or a link elsewhere. */
export interface FileInput {
  sha256?: string;
  external_url?: string;
  role: FileRole;
  name?: string;
  meta?: Record<string, unknown>;
}

export interface RecordLink {
  ref: string;
  relation?: string | null;
}

/** The columns every record has (SCHEMA §1.1, as answered). */
export interface ServerRecord {
  id: string;
  ref: string;
  type: RecordType;
  household: string;
  owner_user_id: string;
  visibility: Visibility;
  version: number;
  created_utc: string;
  updated_utc: string;
  deleted_utc: string | null;
  created_by: string;
  updated_by: string;
  external_id: string | null;
  extensions: Record<string, unknown>;
  files: RecordFile[];
  links: RecordLink[];
  [field: string]: unknown;
}

export interface ListOptions {
  filters?: Record<string, string | number | boolean | undefined>;
  includeArchived?: boolean;
  signal?: AbortSignal;
}

function listKey(t: RecordType): string {
  return RECORD_PLURALS[t].replace(/-/g, '_');
}

function base(household: string, t: RecordType): string {
  return `/api/v1/households/${encodeURIComponent(household)}/${RECORD_PLURALS[t]}`;
}

/** A fresh retry-safe import ID for a create (the server returns the existing record on a repeat). */
export function newClientId(): string {
  return `client:${crypto.randomUUID()}`;
}

/** Every record of a type the caller can see, following the cursor to the end. */
export async function listRecords<R extends ServerRecord = ServerRecord>(household: string, t: RecordType, opts: ListOptions = {}): Promise<R[]> {
  const out: R[] = [];
  let cursor: string | null = null;
  do {
    const page: Record<string, unknown> = await api.get(base(household, t), {
      ...opts.filters,
      include_archived: opts.includeArchived ? 'true' : undefined,
      limit: 200,
      cursor: cursor ?? undefined,
    }, opts.signal);
    out.push(...((page[listKey(t)] as R[]) ?? []));
    cursor = (page.next_cursor as string | null) ?? null;
  } while (cursor);
  return out;
}

export function getRecord<R extends ServerRecord = ServerRecord>(household: string, t: RecordType, id: string, signal?: AbortSignal): Promise<R> {
  return api.get<R>(`${base(household, t)}/${encodeURIComponent(id)}`, undefined, signal);
}

export interface CreateInput {
  fields: Record<string, unknown>;
  visibility?: Visibility;
  files?: FileInput[];
  links?: RecordLink[];
  /** Retry-safe ID; one is made when not given. */
  externalId?: string;
}

export function createRecord<R extends ServerRecord = ServerRecord>(household: string, t: RecordType, input: CreateInput): Promise<R> {
  const body: Record<string, unknown> = { ...input.fields, external_id: input.externalId ?? newClientId() };
  if (input.visibility) body.visibility = input.visibility;
  if (input.files) body.files = input.files;
  if (input.links) body.links = input.links;
  return api.post<R>(base(household, t), body);
}

export interface UpdateInput {
  /** The version the change was made against; a newer one on the server answers 409. */
  expectedVersion: number;
  fields?: Record<string, unknown>;
  visibility?: Visibility;
  /** Full replacement lists when given. */
  files?: FileInput[];
  links?: RecordLink[];
}

export function updateRecord<R extends ServerRecord = ServerRecord>(household: string, t: RecordType, id: string, input: UpdateInput): Promise<R> {
  const body: Record<string, unknown> = { ...input.fields, expected_version: input.expectedVersion };
  if (input.visibility) body.visibility = input.visibility;
  if (input.files) body.files = input.files;
  if (input.links) body.links = input.links;
  return api.patch<R>(`${base(household, t)}/${encodeURIComponent(id)}`, body);
}

/** Soft delete (restorable), or `hard` to remove it for good. */
export function deleteRecord(household: string, t: RecordType, id: string, hard = false): Promise<void> {
  return api.delete(`${base(household, t)}/${encodeURIComponent(id)}`, hard ? { hard: 'true' } : undefined);
}

export function restoreRecord<R extends ServerRecord = ServerRecord>(household: string, t: RecordType, id: string): Promise<R> {
  return api.post<R>(`${base(household, t)}/${encodeURIComponent(id)}/restore`);
}

/** The files already on a record, as inputs for an edit that keeps them. */
export function filesAsInputs(files: RecordFile[]): FileInput[] {
  return files.map((f) => ({
    ...(f.sha256 ? { sha256: f.sha256 } : { external_url: f.external_url ?? '' }),
    role: f.role,
    name: f.name ?? undefined,
    meta: f.meta,
  }));
}

/** Upload bytes; the answer's `sha256` can then be named in a record's `files`. */
export async function uploadFile(household: string, file: Blob): Promise<{ sha256: string; bytes: number; mime: string }> {
  return apiRequest(`/api/v1/households/${encodeURIComponent(household)}/files`, { method: 'POST', raw: file });
}

/** The URL a stored file is served at, under its record's access check. */
export function fileUrl(household: string, t: RecordType, recordId: string, fileId: string): string {
  return apiUrl(`${base(household, t)}/${encodeURIComponent(recordId)}/files/${encodeURIComponent(fileId)}`);
}
