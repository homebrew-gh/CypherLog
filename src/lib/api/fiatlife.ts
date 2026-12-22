/**
 * FiatLife, over the server (SCHEMA §4.1). FiatLife keeps which payment belongs to which business or
 * project; this app only shows them. Answers are never kept on the device.
 */
import { api, apiUrl } from './client';
import type { AuthToken } from './tokens';

/** `ok`, or why there are no payments to show. */
export type PeerStatus = 'ok' | 'not_connected' | 'refused' | 'unavailable';

/** A file kept here for a payment. FiatLife knows nothing of it. */
export interface Receipt {
  id: string;
  name: string | null;
  mime: string;
  bytes: number;
  can_remove: boolean;
}

/** US dollars, as decimal text. More than zero was paid; less is a refund. */
export interface Payment {
  id: string;
  date: string;
  payee: string;
  amount: string;
  pending: boolean;
  url: string | null;
  /** Missing from a server older than the app. */
  receipts?: Receipt[];
}

/** `other_receipts`: the caller's own receipts here whose payment isn't in the list. */
export type Payments = { other_receipts?: Receipt[] } & (
  | {
      status: 'ok';
      /** Newest first, up to 500; `total` and `count` cover them all. */
      payments: Payment[];
      total: string;
      count: number;
      /** Where FiatLife's records begin, for this person. */
      first_date: string | null;
      budget: { amount: string; currency: string | null } | null;
      left: string | null;
    }
  | { status: Exclude<PeerStatus, 'ok'> }
);

export type PaidFor = 'company' | 'project';

const at = (slug: string) => `/api/v1/households/${encodeURIComponent(slug)}/payments`;
const refOf = (type: PaidFor, id: string) => `cypherlog:${type}:${id}`;

export const getPayments = (slug: string, type: PaidFor, id: string, signal?: AbortSignal) => api.get<Payments>(at(slug), { ref: refOf(type, id) }, signal);

/** Keep an uploaded file as a payment's receipt. */
export const addReceipt = (slug: string, type: PaidFor, id: string, r: { payment_id: string; sha256: string; name: string }) =>
  api.post<{ id: string }>(`${at(slug)}/receipts`, { ref: refOf(type, id), ...r });
export const removeReceipt = (slug: string, type: PaidFor, id: string, receipt: string) =>
  api.delete(`${at(slug)}/receipts/${encodeURIComponent(receipt)}`, { ref: refOf(type, id) });
/** Where a receipt opens. Its type and name ride in the fragment, for the file viewer. */
export const receiptUrl = (slug: string, type: PaidFor, id: string, r: Receipt) =>
  `${apiUrl(`${at(slug)}/receipts/${encodeURIComponent(r.id)}`, { ref: refOf(type, id) })}#${new URLSearchParams({ mime: r.mime, name: r.name ?? 'Receipt' })}`;

export interface FiatLifeConnection {
  /** Whether the server knows where FiatLife is. */
  installed: boolean;
  /** The id of the key pasted here, never the key. */
  theirKey: string | null;
  /** Keys made here for FiatLife to use. */
  ourKeys: AuthToken[];
}

export async function getConnection(signal?: AbortSignal): Promise<FiatLifeConnection> {
  const [theirs, ours] = await Promise.all([
    api.get<{ peers?: string[]; peer_tokens: { id: string; app: string }[] }>('/api/v1/me/peer-tokens', undefined, signal),
    api.get<{ tokens: AuthToken[] }>('/api/v1/auth/tokens', undefined, signal),
  ]);
  return {
    installed: theirs.peers?.includes('fiatlife') ?? false,
    theirKey: theirs.peer_tokens.find((t) => t.app === 'fiatlife')?.id ?? null,
    ourKeys: ours.tokens.filter((t) => t.kind === 'peer_app' && t.scopes.includes('peer')),
  };
}

export const connect = (key: string) => api.post<{ id: string }>('/api/v1/me/peer-tokens', { app: 'fiatlife', token: key.trim() });
export const disconnect = (id: string) => api.delete(`/api/v1/me/peer-tokens/${id}`);

/** A key for FiatLife. It lists the names of businesses and projects, and nothing else. */
export const makeKey = async () =>
  (
    await api.post<{ token: string }>('/api/v1/auth/tokens', {
      kind: 'peer_app',
      label: 'FiatLife',
      scopes: ['peer'],
      households: ['*'],
      allowed_visibilities: ['household', 'private'],
    })
  ).token;
export const removeKey = (id: string) => api.delete(`/api/v1/auth/tokens/${id}`);
