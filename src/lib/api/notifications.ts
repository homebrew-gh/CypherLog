/** Notification channel management over `/api/v1/me/notifications/channels`. */
import { api, ApiError } from './client';

export type NotificationChannelKind = 'nostr_dm' | 'email' | 'shoutrrr' | 'webhook';

export interface NotificationChannel {
  id: string;
  kind: NotificationChannelKind;
  label: string;
  events: string[];
  enabled: boolean;
  verified: boolean;
  needs_reentry: boolean;
  last_success_utc: string | null;
  last_error: string | null;
  created_utc: string;
  test_sent?: boolean;
}

export interface NotificationChannelsResponse {
  channels: NotificationChannel[];
  events: string[];
}

export interface NostrSenderInfo {
  npub: string;
  pubkey: string;
}

export function listNotificationChannels(signal?: AbortSignal): Promise<NotificationChannelsResponse> {
  return api.get<NotificationChannelsResponse>('/api/v1/me/notifications/channels', undefined, signal);
}

export function createNotificationChannel(input: {
  kind: NotificationChannelKind;
  label: string;
  config: Record<string, unknown>;
  events?: string[];
}): Promise<NotificationChannel> {
  return api.post<NotificationChannel>('/api/v1/me/notifications/channels', input);
}

export function updateNotificationChannel(
  id: string,
  patch: { label?: string; enabled?: boolean; events?: string[] },
): Promise<NotificationChannel> {
  return api.patch<NotificationChannel>(`/api/v1/me/notifications/channels/${encodeURIComponent(id)}`, patch);
}

export async function deleteNotificationChannel(id: string): Promise<void> {
  await api.delete(`/api/v1/me/notifications/channels/${encodeURIComponent(id)}`);
}

export async function sendTestNotification(id: string): Promise<void> {
  await api.post(`/api/v1/me/notifications/channels/${encodeURIComponent(id)}/test`);
}

export async function verifyNotificationChannel(id: string, code: string): Promise<void> {
  await api.post(`/api/v1/me/notifications/channels/${encodeURIComponent(id)}/verify`, { code });
}

export async function getNostrNotificationSender(signal?: AbortSignal): Promise<NostrSenderInfo | null> {
  try {
    return await api.get<NostrSenderInfo>('/api/v1/notifications/nostr-sender', undefined, signal);
  } catch (e) {
    if (e instanceof ApiError && e.isNotFound) return null;
    throw e;
  }
}
