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
import { clearAllOfflineData, __clearOfflineVaultCache, loadSnapshot, saveSnapshot } from '@/lib/api/offline';
import {
  __hydrateServerVault,
  getStoredHousehold,
  getStoredServerUrl,
  isNativeApp,
  SERVER_URL_KEY,
  setSessionToken,
  setStoredHousehold,
  setStoredServerUrl,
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
  setHousehold: (slug: string) => void;
  /** Android: set or change the server address; signs out of the old one. */
  setServerUrl: (url: string | null) => void;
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
}

async function loadSession(signal: AbortSignal): Promise<SessionData> {
  try {
    const profile = await getProfile(signal);
    const households = await listHouseholds(signal);
    if (isNativeApp()) saveSnapshot('session', { profile, households });
    return { profile, households };
  } catch (e) {
    if (e instanceof ApiError && e.isUnauthorized) {
      saveSnapshot('session', undefined);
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

  const households = useMemo(() => q.data?.households ?? [], [q.data]);
  const stored = getStoredHousehold();
  const household = households.find((h) => h.slug === stored) ?? households[0] ?? null;

  useEffect(() => {
    if (household && household.slug !== stored) setStoredHousehold(household.slug);
  }, [household, stored]);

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
      saveSnapshot('session', undefined);
      clearAllOfflineData();
      clearAuthorizedBlobCache();
    }
    qc.clear();
  }, [qc]);

  const setServerUrl = useCallback(
    (url: string | null) => {
      if (isNativeApp()) {
        __hydrateServerVault(url ? { [SERVER_URL_KEY]: url } : {});
        __clearOfflineVaultCache();
        clearAuthorizedBlobCache();
        setStoredServer(url);
        void DailyReminders.clearSession().catch(() => {});
        void AppLock.clearVaultEntries({ preserveServerUrl: url }).catch(() => {});
      } else {
        setSessionToken(null);
        setStoredHousehold(null);
        setStoredServerUrl(url);
        setStoredServer(url);
        clearAllOfflineData();
        clearAuthorizedBlobCache();
      }
      qc.clear();
    },
    [qc],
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
    setHousehold,
    setServerUrl,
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
  return s.status === 'signed-in' ? s.slug : null;
}
