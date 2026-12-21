/** Account profile credentials, linked Nostr keys, and trusted devices (`/api/v1/me/*`). */
import type { NostrEvent } from '@nostrify/nostrify';

import { api, apiUrl } from './client';
import type { EventSigner } from './session';
import type { StepUpProof } from './household';

export interface NostrKeyRecord {
  pubkey: string;
  npub: string | null;
  label: string;
  added_utc: string;
  last_used_utc: string | null;
}

export interface TrustedDevice {
  id: string;
  label: string;
  created_utc: string;
  last_used_utc: string;
  expires_utc: string;
}

export async function updateDisplayName(displayName: string): Promise<void> {
  await api.patch('/api/v1/me/profile', { display_name: displayName.trim() });
}

export async function updateProfileCredentials(
  input: {
    email?: string | null;
    email_reset_allowed?: boolean;
    password?: string | null;
  },
  proof: StepUpProof,
): Promise<void> {
  const body: Record<string, unknown> = {};
  if (input.email !== undefined) body.email = input.email;
  if (input.email_reset_allowed !== undefined) body.email_reset_allowed = input.email_reset_allowed;
  if (input.password !== undefined) body.password = input.password;
  if (proof.currentPassword) body.current_password = proof.currentPassword;
  await api.patch('/api/v1/me/profile', body, proof.headers);
}

export async function listNostrKeys(signal?: AbortSignal): Promise<NostrKeyRecord[]> {
  const res = await api.get<{ keys: NostrKeyRecord[] }>('/api/v1/me/nostr-keys', undefined, signal);
  return res.keys;
}

/** Obtain a server `add_key` challenge and sign the NIP-98 ownership proof with the new signer. */
export async function signAddNostrKeyEvent(signer: EventSigner): Promise<NostrEvent> {
  const { challenge } = await api.post<{ challenge: string }>('/api/v1/auth/nostr/challenge', {
    purpose: 'add_key',
  });
  return signer.signEvent({
    kind: 27235,
    created_at: Math.floor(Date.now() / 1000),
    tags: [
      ['u', apiUrl('/api/v1/me/nostr-keys')],
      ['method', 'POST'],
      ['challenge', challenge],
    ],
    content: '',
  });
}

export async function addNostrKey(
  event: NostrEvent,
  label: string,
  proof: StepUpProof,
): Promise<{ pubkey: string }> {
  const body: Record<string, unknown> = {
    event,
    label: label.trim() || 'Nostr key',
    ...(proof.currentPassword ? { current_password: proof.currentPassword } : {}),
  };
  return api.post<{ pubkey: string }>('/api/v1/me/nostr-keys', body, undefined, proof.headers);
}

export async function removeNostrKey(pubkey: string, proof: StepUpProof): Promise<void> {
  const body: Record<string, unknown> = proof.currentPassword
    ? { current_password: proof.currentPassword }
    : {};
  await api.delete(
    `/api/v1/me/nostr-keys/${encodeURIComponent(pubkey)}`,
    undefined,
    body,
    proof.headers,
  );
}

export async function listDevices(signal?: AbortSignal): Promise<TrustedDevice[]> {
  const res = await api.get<{ devices: TrustedDevice[] }>('/api/v1/me/devices', undefined, signal);
  return res.devices;
}

export async function revokeDevice(id: string): Promise<void> {
  await api.delete(`/api/v1/me/devices/${encodeURIComponent(id)}`);
}
