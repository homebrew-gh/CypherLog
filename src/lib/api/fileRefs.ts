/**
 * Files on records, for screens that still think in URLs (`receiptUrl`, `manualUrl`, …).
 *
 * - A stored file is shown at its server URL (`fileUrl`), under the record's access check.
 * - A fresh upload, not yet on a record, is `cypherlog-file:<sha256>` until the record is saved.
 * - Anything else is a link elsewhere (a manufacturer's manual page), kept as `external_url`.
 */
import { fileUrl, type FileInput, type FileRole, type RecordFile, type RecordType, type ServerRecord } from './records';

export const UPLOAD_SCHEME = 'cypherlog-file:';

export function uploadRef(sha256: string): string {
  return `${UPLOAD_SCHEME}${sha256}`;
}

/** Local copies of this session's uploads, so a screen can preview one before its record is saved. */
const uploadPreviews = new Map<string, string>();

export function rememberUpload(sha256: string, file: Blob): void {
  if (!uploadPreviews.has(sha256)) uploadPreviews.set(sha256, URL.createObjectURL(file));
}

/** For a fresh upload's `cypherlog-file:` ref, a URL the browser can show; otherwise undefined. */
export function uploadPreviewUrl(url: string): string | undefined {
  return url.startsWith(UPLOAD_SCHEME) ? uploadPreviews.get(url.slice(UPLOAD_SCHEME.length)) : undefined;
}

/** The URL a screen shows for one of a record's files. */
export function urlOf(r: ServerRecord, f: RecordFile): string {
  if (f.status === 'external') return f.external_url ?? '';
  // The server path has no file extension, so the type and name ride in the fragment
  // (never sent to the server) for the file viewer to read.
  const hint = new URLSearchParams();
  if (f.mime) hint.set('mime', f.mime);
  if (f.name) hint.set('name', f.name);
  const h = hint.toString();
  return fileUrl(r.household, r.type, r.id, f.id) + (h ? `#${h}` : '');
}

/** The first file with a role, as a URL; undefined when there is none. */
export function roleUrl(r: ServerRecord, role: FileRole): string | undefined {
  const f = r.files?.find((x) => x.role === role);
  return f ? urlOf(r, f) : undefined;
}

/** Every file with a role, as `{url, name}`. */
export function roleFiles(r: ServerRecord, role: FileRole): { url: string; name?: string; meta: Record<string, unknown> }[] {
  return (r.files ?? []).filter((f) => f.role === role).map((f) => ({ url: urlOf(r, f), name: f.name ?? undefined, meta: f.meta ?? {} }));
}

/** A URL from a screen back to a file input: a new upload, a file the record already has, or a link. */
export function inputFor(url: string, role: FileRole, existing: ServerRecord | undefined, name?: string, meta?: Record<string, unknown>): FileInput | null {
  const u = url.trim();
  if (!u) return null;
  if (u.startsWith(UPLOAD_SCHEME)) return { sha256: u.slice(UPLOAD_SCHEME.length), role, name, meta };
  const bare = (x: string) => x.split('#')[0];
  const had = existing?.files?.find((f) => bare(urlOf(existing, f)) === bare(u));
  if (had) {
    return had.sha256
      ? { sha256: had.sha256, role, name: name ?? had.name ?? undefined, meta: meta ?? had.meta }
      : { external_url: had.external_url ?? u, role, name: name ?? had.name ?? undefined, meta: meta ?? had.meta };
  }
  if (/^https?:\/\//i.test(u)) return { external_url: u, role, name, meta };
  return null;
}

/**
 * The full `files` list for a save: the roles a screen manages, from its URLs, plus every file
 * of any other role the record already has (a screen never drops files it doesn't show).
 */
export function filesForSave(
  existing: ServerRecord | undefined,
  managed: Partial<Record<FileRole, (string | { url: string; name?: string; meta?: Record<string, unknown> } | undefined)[]>>,
): FileInput[] {
  const out: FileInput[] = [];
  const roles = Object.keys(managed) as FileRole[];
  for (const f of existing?.files ?? []) {
    if (roles.includes(f.role)) continue;
    out.push(f.sha256 ? { sha256: f.sha256, role: f.role, name: f.name ?? undefined, meta: f.meta } : { external_url: f.external_url ?? '', role: f.role, name: f.name ?? undefined, meta: f.meta });
  }
  for (const role of roles) {
    for (const v of managed[role] ?? []) {
      if (!v) continue;
      const item = typeof v === 'string' ? { url: v } : v;
      const input = inputFor(item.url, role, existing, item.name, item.meta);
      if (input && !out.some((o) => o.role === input.role && ((o.sha256 && o.sha256 === input.sha256) || (o.external_url && o.external_url === input.external_url)))) out.push(input);
    }
  }
  return out;
}

export type { RecordType };
