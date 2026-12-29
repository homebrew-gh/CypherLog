import { useEffect, useRef, useState } from 'react';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { toDailyReminderItem, useAttentionItems } from '@/hooks/useAttentionItems';
import { getSessionToken, getStoredServerUrl } from '@/lib/api/server';
import { DailyReminders } from '@/lib/capacitor/dailyRemindersPlugin';
import { logger } from '@/lib/logger';

const CACHE_HORIZON_DAYS = 365;

/**
 * Keeps the native Android daily reminder cache and server credentials in sync while signed in.
 * Mounted only on the native Android app.
 */
export function AndroidReminderSync() {
  const { slug } = useServerSession();
  const { items, isLoading } = useAttentionItems({
    maintenanceHorizonDays: CACHE_HORIZON_DAYS,
    expiryHorizonDays: CACHE_HORIZON_DAYS,
    projectHorizonDays: CACHE_HORIZON_DAYS,
  });
  const lastSignatureRef = useRef<string | null>(null);
  const [configEpoch, setConfigEpoch] = useState(0);

  useEffect(() => {
    const onConfigChanged = () => {
      lastSignatureRef.current = null;
      setConfigEpoch((n) => n + 1);
    };
    window.addEventListener('cypherlog:reminders-config-changed', onConfigChanged);
    return () => window.removeEventListener('cypherlog:reminders-config-changed', onConfigChanged);
  }, []);

  useEffect(() => {
    if (!slug || isLoading) return;

    const serverUrl = getStoredServerUrl() ?? '';
    const sessionToken = getSessionToken() ?? '';
    const reminderItems = items.map(toDailyReminderItem);
    const signature = JSON.stringify({
      serverUrl,
      sessionToken,
      slug,
      items: reminderItems,
    });

    if (lastSignatureRef.current === signature) return;
    lastSignatureRef.current = signature;

    void DailyReminders.syncState({
      serverUrl,
      sessionToken,
      householdSlug: slug,
      items: reminderItems,
    }).catch((err) => {
      lastSignatureRef.current = null;
      logger.warn('[AndroidReminderSync]', err);
    });
  }, [slug, isLoading, items, configEpoch]);

  return null;
}
