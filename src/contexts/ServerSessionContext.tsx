/**
 * Who is signed in to the CypherLog server, and which household they are working in.
 *
 * The server session (not a Nostr login) is what lets the app read and write data: a person may sign
 * in with a Nostr signer or, without Nostr, with a password. A Nostr login in the app is only the
 * signer used for the server's sign-in challenge.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError, NoServerError, ServerUnreachableError } from '@/lib/api/client';
import {
  clearAllOfflineData,
  clearSessionSnapshot,
  getUnsentSummary,
  loadSnapshot,
  migrateOfflineScope,
  saveSnapshot,
  __clearOfflineVaultCache,
} from '@/lib/api/offline';
import {
  getLastUserId,
  getLastUsername,
  getPreviousServerUrl,
  getStoredHousehold,
  getStoredServerUrl,
  isNativeApp,
  LAST_USER_ID_KEY,
  LAST_USER_NAME_KEY,
  PREVIOUS_SERVER_URL_KEY,
  SERVER_URL_KEY,
  setLastUserId,
  setLastUsername,
  setPreviousServerUrl,
  setSessionToken,
  setStoredHousehold,
  setStoredServerUrl,
  __hydrateServerVault,
} from '@/lib/api/server';
import {
  getProfile,
  listHouseholds,
  signOut as apiSignOut,
  type Household,
  type Profile,
} from '@/lib/api/session';
import { clearAuthorizedBlobCache } from '@/hooks/server/useAuthorizedUrl';
import { AppLock } from '@/lib/capacitor/appLockPlugin';
import { DailyReminders } from '@/lib/capacitor/dailyRemindersPlugin';

export type SessionStatus = 'no-server' | 'loading' | 'signed-out' | 'signed-in' | 'unreachable';

export interface PendingAccountSwitch {
  previousUsername: string | null;
  unsentCount: number;
}

export interface ServerSession {
  status: SessionStatus;
  /** Signed in from the device's last copy: the server can't be reached right now (Android). */
  offline: boolean;
  profile: Profile | null;
  households: Household[];
  /** The household the app is showing, or null when the person belongs to none. */
  household: Household | null;
  /** Its slug, for API paths; throws if there is none (screens only render with one). */
  slug: string | null;
  /** Active server address (Android). */
  serverUrl: string | null;
  /** Non-null when a different person signed in while unsent offline changes exist. */
  pendingAccountSwitch: PendingAccountSwitch | null;
  setHousehold: (slug: string) => void;
  /** Android: set or clear the server address while preserving offline records and outbox. */
  setServerUrl: (url: string | null) => void;
  /** Android: switch the server address, migrating offline data and asking for sign-in again. */
  changeServerAddress: (newUrl: string) => void;
  /** Confirm dropping the previous user's unsent offline edits and continue as the new user. */
  confirmDropUnsentAndSwitch: () => Promise<void>;
  /** Sign out of the newly authenticated account while keeping the previous user's unsent edits. */
  cancelAccountSwitch: () => Promise<void>;
  /** Re-read the profile and households (after signing in, joining or creating a household). */
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<ServerSession | undefined>(undefined);

export const SESSION_QUERY_KEY = ['server-session'] as const;

interface SessionData {
  profile: Profile | null;
  households: Household[];
  /** Shown from the device's last copy because the server can't be reached (Android). */
  offline?: boolean;
  /** Set when a different account authenticated on native while unsent offline changes exist. */
  accountSwitch?: PendingAccountSwitch;
}

async function loadSession(signal: AbortSignal): Promise<SessionData> {
  try {
    const profile = await getProfile(signal);
    const households = await listHouseholds(signal);
    if (isNativeApp()) {
      const lastUserId = getLastUserId();
      if (!lastUserId || lastUserId === profile.id) {
        setLastUserId(profile.id);
        setLastUsername(profile.username);
        saveSnapshot('session', { profile, households });
        return { profile, households };
      }
      const summary = getUnsentSummary();
      if (summary.count > 0) {
        return {
          profile,
          households,
          accountSwitch: {
            previousUsername: getLastUsername(),
            unsentCount: summary.count,
          },
        };
      }
      clearAllOfflineData();
      setLastUserId(profile.id);
      setLastUsername(profile.username);
      saveSnapshot('session', { profile, households });
    }
    return { profile, households };
  } catch (e) {
    if (e instanceof ApiError && e.isUnauthorized) {
      clearSessionSnapshot();
      return { profile: null, households: [] };
    }
    // Android without a connection: carry on with the last session, from the stored copies.
    const last = isNativeApp() && e instanceof ServerUnreachableError ? loadSnapshot<SessionData>('session') : undefined;
    if (last?.profile) return { ...last, offline: true };
    throw e;
  }
}

export function ServerSessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  // Kept in state, not only read from storage: choosing a server on Android must re-render the
  // gate (clearing the query cache doesn't, because the session query was disabled until now).
  const [storedServer, setStoredServer] = useState(() => getStoredServerUrl());
  const hasServer = !isNativeApp() || !!storedServer;

  const q = useQuery({
    queryKey: [...SESSION_QUERY_KEY, storedServer ?? ''],
    queryFn: ({ signal }) => loadSession(signal),
    enabled: hasServer,
    retry: (n, e) => !(e instanceof NoServerError) && n < 2,
    staleTime: 5 * 60_000,
    refetchInterval: (query) => (query.state.data?.offline ? 30_000 : false),
  });

  const pendingAccountSwitch = q.data?.accountSwitch ?? null;
  const households = useMemo(() => q.data?.households ?? [], [q.data]);
  const stored = getStoredHousehold();
  const household = households.find((h) => h.slug === stored) ?? households[0] ?? null;

  useEffect(() => {
    if (household && !pendingAccountSwitch && household.slug !== stored) setStoredHousehold(household.slug);
  }, [household, pendingAccountSwitch, stored]);

  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
  }, [qc]);

  const setHousehold = useCallback(
    (slug: string) => {
      setStoredHousehold(slug);
      // Everything shown belongs to a household: drop it all and read the new one.
      qc.removeQueries({ predicate: (query) => query.queryKey[0] !== SESSION_QUERY_KEY[0] });
      void qc.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
    },
    [qc],
  );

  const changeServerAddress = useCallback(
    (newUrl: string) => {
      if (isNativeApp()) {
        const oldUrl = getStoredServerUrl() ?? getPreviousServerUrl();
        if (oldUrl && oldUrl !== newUrl) {
          migrateOfflineScope(oldUrl, newUrl);
        }
        setSessionToken(null);
        setPreviousServerUrl(null);
        clearAuthorizedBlobCache();
        setStoredServerUrl(newUrl);
        setStoredServer(newUrl);
        clearSessionSnapshot();
        void DailyReminders.clearSession().catch(() => {});
      } else {
        setSessionToken(null);
        setStoredHousehold(null);
        setStoredServerUrl(newUrl);
        setStoredServer(newUrl);
      }
      qc.clear();
    },
    [qc],
  );

  const signOut = useCallback(async () => {
    try {
      await apiSignOut();
    } catch {
      // Signed out locally either way.
    }
    if (isNativeApp()) {
      const keepServerUrl = getStoredServerUrl();
      __hydrateServerVault(keepServerUrl ? { [SERVER_URL_KEY]: keepServerUrl } : {});
      __clearOfflineVaultCache();
      clearAuthorizedBlobCache();
      void DailyReminders.clearSession().catch(() => {});
      void AppLock.clearVaultEntries({ preserveServerUrl: keepServerUrl }).catch(() => {});
    } else {
      setSessionToken(null);
      clearSessionSnapshot();
      clearAllOfflineData();
      clearAuthorizedBlobCache();
    }
    qc.clear();
  }, [qc]);

  const confirmDropUnsentAndSwitch = useCallback(async () => {
    const profile = q.data?.profile;
    clearAllOfflineData();
    clearAuthorizedBlobCache();
    if (profile) {
      setLastUserId(profile.id);
      setLastUsername(profile.username);
      saveSnapshot('session', { profile, households });
      qc.setQueryData<SessionData>([...SESSION_QUERY_KEY, storedServer ?? ''], {
        profile,
        households,
      });
    }
    await qc.invalidateQueries();
  }, [q.data?.profile, households, storedServer, qc]);

  const cancelAccountSwitch = useCallback(async () => {
    try {
      await apiSignOut();
    } catch {
      // Signed out locally either way.
    }
    setSessionToken(null);
    clearSessionSnapshot();
    clearAuthorizedBlobCache();
    void DailyReminders.clearSession().catch(() => {});
    qc.clear();
  }, [qc]);

  const setServerUrl = useCallback(
    (url: string | null) => {
      if (url) {
        changeServerAddress(url);
        return;
      }
      if (isNativeApp()) {
        const currentUrl = getStoredServerUrl();
        if (currentUrl) {
          setPreviousServerUrl(currentUrl);
        }
        setSessionToken(null);
        clearSessionSnapshot();
        clearAuthorizedBlobCache();
        setStoredServerUrl(null);
        setStoredServer(null);
        // Keep last user id/name, previous server URL, and offline records so switching addresses preserves them.
        const keepServerUrl = getPreviousServerUrl();
        const lastUserId = getLastUserId();
        const lastUsername = getLastUsername();
        void AppLock.setVaultItems({
          entries: {
            [SERVER_URL_KEY]: null,
            ...(keepServerUrl ? { [PREVIOUS_SERVER_URL_KEY]: keepServerUrl } : {}),
            ...(lastUserId ? { [LAST_USER_ID_KEY]: lastUserId } : {}),
            ...(lastUsername ? { [LAST_USER_NAME_KEY]: lastUsername } : {}),
          },
        }).catch(() => {});
        void DailyReminders.clearSession().catch(() => {});
      } else {
        setSessionToken(null);
        setStoredHousehold(null);
        setStoredServerUrl(null);
        setStoredServer(null);
        clearAllOfflineData();
        clearAuthorizedBlobCache();
      }
      qc.clear();
    },
    [changeServerAddress, qc],
  );

  let status: SessionStatus;
  if (!hasServer) status = 'no-server';
  else if (q.isLoading) status = 'loading';
  else if (q.isError) status = 'unreachable';
  else if (q.data?.profile) status = 'signed-in';
  else status = 'signed-out';

  const value: ServerSession = {
    status,
    offline: !!q.data?.offline,
    profile: q.data?.profile ?? null,
    households,
    household,
    slug: household?.slug ?? null,
    serverUrl: storedServer,
    pendingAccountSwitch,
    setHousehold,
    setServerUrl,
    changeServerAddress,
    confirmDropUnsentAndSwitch,
    cancelAccountSwitch,
    refresh,
    signOut,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useServerSession(): ServerSession {
  const v = useContext(Ctx);
  if (!v) throw new Error('useServerSession must be used inside ServerSessionProvider');
  return v;
}

/** The current household's slug for a data hook; queries stay disabled until there is one. */
export function useHouseholdSlug(): string | null {
  const s = useServerSession();
  return s.status === 'signed-in' && !s.pendingAccountSwitch ? s.slug : null;
}
