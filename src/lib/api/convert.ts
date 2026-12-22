/**
 * Converting between the app's display formats and the server's (SCHEMA §1.2).
 * The app shows and edits dates as MM/DD/YYYY; the server stores YYYY-MM-DD.
 */

/** `MM/DD/YYYY` (or already `YYYY-MM-DD`) to `YYYY-MM-DD`; empty or unreadable gives null. */
export function toServerDate(s: string | undefined | null): string | null {
  if (!s) return null;
  const t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (!m) return null;
  return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

/** `YYYY-MM-DD` to `MM/DD/YYYY`; anything else is returned as it is. */
export function fromServerDate(s: unknown): string {
  if (typeof s !== 'string' || !s) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : s;
}

/** An optional text field: empty strings are sent as null so the server clears the value. */
export function textOrNull(v: string | undefined | null): string | null {
  const t = v?.trim();
  return t ? t : null;
}

export function str(v: unknown): string | undefined {
  return typeof v === 'string' && v !== '' ? v : undefined;
}

export function num(v: unknown): number | undefined {
  return typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : undefined;
}

/** A unix-seconds `createdAt` from the server's `created_utc`, for code that sorts by it. */
export function createdAt(utc: unknown): number {
  const t = typeof utc === 'string' ? Date.parse(utc) : NaN;
  return isNaN(t) ? 0 : Math.floor(t / 1000);
}

/** Money as the server keeps it: a plain decimal string ("599.99"), or null. "$1,299.00" → "1299.00". */
export function toServerMoney(v: string | undefined | null): string | null {
  if (!v) return null;
  let t = v.replace(/[^0-9.-]/g, '').trim();
  if (!t) return null;
  if (t.startsWith('.')) t = `0${t}`;
  else if (t.startsWith('-.')) t = `-0${t.slice(1)}`;
  if (t.endsWith('.')) t = t.slice(0, -1);
  return /^-?[0-9]{1,15}(\.[0-9]{1,8})?$/.test(t) ? t : null;
}
