/**
 * Signing in to the CypherLog server (crate routes `/api/v1/auth/*`).
 *
 * Nostr: the server hands out a one-minute challenge; the person's signer (NIP-07 extension,
 * NIP-46 bunker or Amber) signs a NIP-98 event for the verify URL carrying it. Password: for a
 * household member without Nostr. On the web the answer sets an HttpOnly session cookie; on
 * Android it returns a bearer token the app keeps (`bearer: true`).
 */
import type { NostrEvent } from '@nostrify/nostrify';

import { api, apiUrl, sha256Hex, toBase64Utf8 } from './client';
import { isNativeApp, setSessionToken } from './server';

/** What can sign a Nostr event: the logged-in user's signer. */
export interface EventSigner {
  signEvent(event: Omit<NostrEvent, 'id' | 'pubkey' | 'sig'>): Promise<NostrEvent>;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  email: string | null;
  email_verified: boolean;
  pending_email?: string | null;
  email_reset_allowed?: boolean;
  has_password: boolean;
  role: 'admin' | 'member' | string;
  created_utc: string;
}

export interface Household {
  slug: string;
  title: string;
  role: 'owner' | 'contributor' | 'reader';
}

type SignInAnswer =
  | { status: 'ok'; token?: string }
  | { status: 'needs_profile'; signup_ticket: string };

export type SignInResult =
  | { kind: 'signed_in' }
  /** The key has an open invitation but no account yet: pick a username to finish. */
  | { kind: 'needs_profile'; ticket: string };

function keep(answer: { token?: string }) {
  if (isNativeApp() && answer.token) setSessionToken(answer.token);
}

/** Sign in with a Nostr key. A key with no account and no invitation is a 403. */
export async function signInWithNostr(signer: EventSigner, rememberDevice = true): Promise<SignInResult> {
  const { challenge } = await api.post<{ challenge: string }>('/api/v1/auth/nostr/challenge', { purpose: 'sign_in' });
  const url = apiUrl('/api/v1/auth/nostr/verify');
  const event = await signer.signEvent({
    kind: 27235,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ['u', url],
      ['method', 'POST'],
      ['challenge', challenge],
    ],
    content: '',
  });
  const answer = await api.post<SignInAnswer>('/api/v1/auth/nostr/verify', {
    event,
    remember_device: rememberDevice,
    bearer: isNativeApp(),
  });
  if (answer.status === 'needs_profile') return { kind: 'needs_profile', ticket: answer.signup_ticket };
  keep(answer);
  return { kind: 'signed_in' };
}

export async function signInWithPassword(username: string, password: string, rememberDevice = true): Promise<void> {
  const answer = await api.post<{ token?: string }>('/api/v1/auth/login', {
    username,
    password,
    remember_device: rememberDevice,
    bearer: isNativeApp(),
  });
  keep(answer);
}

/** Finish an invited Nostr key's account (after `needs_profile`), or accept an emailed invitation. */
export async function acceptInvitation(input: {
  signupTicket?: string;
  token?: string;
  username: string;
  displayName: string;
  password?: string;
}): Promise<{ household?: string }> {
  const answer = await api.post<{ token?: string; household?: string }>('/api/v1/invitations/accept', {
    signup_ticket: input.signupTicket,
    token: input.token,
    username: input.username,
    display_name: input.displayName,
    password: input.password,
    remember_device: true,
    bearer: isNativeApp(),
  });
  keep(answer);
  return { household: answer.household };
}

/** Accept an invitation link while already signed in to an existing account. */
export async function acceptInvitationSignedIn(token: string): Promise<{ household: string }> {
  const answer = await api.post<{ status: string; household: string }>('/api/v1/invitations/accept', { token });
  return { household: answer.household };
}

/** Sign a NIP-98 step-up verification header for a sensitive request. */
export async function buildStepUpHeader(
  signer: EventSigner,
  method: 'PATCH' | 'DELETE' | 'POST',
  path: string,
  bodyObj: Record<string, unknown>,
): Promise<Record<string, string>> {
  const { challenge } = await api.post<{ challenge: string }>('/api/v1/auth/nostr/challenge', { purpose: 'step_up' });
  const payload = await sha256Hex(JSON.stringify(bodyObj));
  const event = await signer.signEvent({
    kind: 27235,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ['u', apiUrl(path)],
      ['method', method],
      ['challenge', challenge],
      ['payload', payload],
    ],
    content: '',
  });
  return { 'X-Cypherlog-Step-Up': `Nostr ${toBase64Utf8(JSON.stringify(event))}` };
}

export async function signOut(): Promise<void> {
  try {
    await api.post('/api/v1/auth/logout');
  } finally {
    setSessionToken(null);
  }
}

export function getProfile(signal?: AbortSignal): Promise<Profile> {
  return api.get<Profile>('/api/v1/me/profile', undefined, signal);
}

export async function listHouseholds(signal?: AbortSignal): Promise<Household[]> {
  const r = await api.get<{ households: Household[] }>('/api/v1/households', undefined, signal);
  return r.households;
}

export function createHousehold(slug: string, title: string): Promise<Household> {
  return api.post<Household>('/api/v1/households', { slug, title });
}

/** Set a new password from a one-time reset link (`/reset-password#token=…`). */
export async function confirmPasswordReset(token: string, newPassword: string): Promise<void> {
  await api.post('/api/v1/auth/password-reset/confirm', { token, new_password: newPassword });
}
