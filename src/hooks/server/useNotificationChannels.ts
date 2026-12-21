import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerSession } from '@/contexts/ServerSessionContext';
import {
  createNotificationChannel,
  deleteNotificationChannel,
  getNostrNotificationSender,
  listNotificationChannels,
  sendTestNotification,
  updateNotificationChannel,
  verifyNotificationChannel,
  type NotificationChannelKind,
} from '@/lib/api/notifications';

export function useNotificationChannels() {
  const { status } = useServerSession();
  return useQuery({
    queryKey: ['notification-channels'],
    queryFn: ({ signal }) => listNotificationChannels(signal),
    enabled: status === 'signed-in',
    staleTime: 30_000,
  });
}

export function useNostrNotificationSender() {
  const { status } = useServerSession();
  return useQuery({
    queryKey: ['notification-nostr-sender'],
    queryFn: ({ signal }) => getNostrNotificationSender(signal),
    enabled: status === 'signed-in',
    staleTime: 5 * 60_000,
  });
}

export function useNotificationChannelActions() {
  const qc = useQueryClient();

  const invalidate = useCallback(
    () => qc.invalidateQueries({ queryKey: ['notification-channels'] }),
    [qc],
  );

  const addChannel = useCallback(async (input: {
    kind: NotificationChannelKind;
    label: string;
    config: Record<string, unknown>;
    events?: string[];
  }) => {
    const created = await createNotificationChannel(input);
    await invalidate();
    return created;
  }, [invalidate]);

  const updateChannel = useCallback(async (
    id: string,
    patch: { label?: string; enabled?: boolean; events?: string[] },
  ) => {
    const updated = await updateNotificationChannel(id, patch);
    await invalidate();
    return updated;
  }, [invalidate]);

  const removeChannel = useCallback(async (id: string) => {
    await deleteNotificationChannel(id);
    await invalidate();
  }, [invalidate]);

  const sendTest = useCallback(async (id: string) => {
    await sendTestNotification(id);
    await invalidate();
  }, [invalidate]);

  const verifyChannel = useCallback(async (id: string, code: string) => {
    await verifyNotificationChannel(id, code);
    await invalidate();
  }, [invalidate]);

  return {
    addChannel,
    updateChannel,
    removeChannel,
    sendTest,
    verifyChannel,
  };
}
