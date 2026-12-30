/**
 * Coordinates hydration, one-time legacy localStorage migration, and in-memory purging for the
 * Android encrypted local vault. No-op on web.
 */
import { clearAuthorizedBlobCache } from '@/hooks/server/useAuthorizedUrl';
import { AppLock } from '@/lib/capacitor/appLockPlugin';
import { __clearOfflineVaultCache, __hydrateOfflineVault, OFFLINE_PREFIX } from './offline';
import {
  __clearServerVaultCache,
  __hydrateServerVault,
  HOUSEHOLD_KEY,
  isNativeApp,
  LAST_USER_ID_KEY,
  LAST_USER_NAME_KEY,
  PREVIOUS_SERVER_URL_KEY,
  SERVER_URL_KEY,
  TOKEN_KEY,
} from './server';

const LEGACY_KEYS = [
  SERVER_URL_KEY,
  TOKEN_KEY,
  HOUSEHOLD_KEY,
  LAST_USER_ID_KEY,
  LAST_USER_NAME_KEY,
  PREVIOUS_SERVER_URL_KEY,
] as const;

function collectLegacyEntries(): { entries: Record<string, string>; keysToRemove: string[] } {
  const entries: Record<string, string> = {};
  const keysToRemove: string[] = [];

  for (const key of LEGACY_KEYS) {
    const value = localStorage.getItem(key);
    if (value !== null) {
      entries[key] = value;
      keysToRemove.push(key);
    }
  }

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(OFFLINE_PREFIX)) {
      const value = localStorage.getItem(key);
      if (value !== null) {
        entries[key] = value;
      }
      keysToRemove.push(key);
    }
  }

  return { entries, keysToRemove };
}

export async function hydrateNativeVault(): Promise<{ unlocked: boolean }> {
  if (!isNativeApp()) {
    return { unlocked: true };
  }

  const snapshot = await AppLock.getVaultSnapshot();
  if (!snapshot.unlocked) {
    purgeInMemoryVault();
    return { unlocked: false };
  }

  const merged: Record<string, string> = { ...(snapshot.entries ?? {}) };
  const legacy = collectLegacyEntries();

  if (legacy.keysToRemove.length > 0) {
    const toPersist: Record<string, string> = {};
    for (const [key, value] of Object.entries(legacy.entries)) {
      if (!(key in merged)) {
        merged[key] = value;
        toPersist[key] = value;
      }
    }
    if (Object.keys(toPersist).length > 0) {
      await AppLock.setVaultItems({ entries: toPersist });
    }
    for (const key of legacy.keysToRemove) {
      localStorage.removeItem(key);
    }
  }

  __hydrateServerVault(merged);
  __hydrateOfflineVault(merged);
  return { unlocked: true };
}

export function purgeInMemoryVault(): void {
  __clearServerVaultCache();
  __clearOfflineVaultCache();
  clearAuthorizedBlobCache();
}
