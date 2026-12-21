import { type NostrEvent, type NostrMetadata } from '@nostrify/nostrify';
import { type NLoginType, NUser, useNostrLogin } from '@nostrify/react/login';
import { useNostr } from '@nostrify/react';
import { useCallback, useMemo, useRef, useEffect } from 'react';

import { clearAmberAndroidSignerCache, obtainAmberAndroidSigner } from '@/lib/amberAndroidSigner';
import { AMBER_PERMISSION_SCHEMA_VERSION } from '@/lib/amberNip55Permissions';
import { logger } from '@/lib/logger';

export function useCurrentUser() {
  const { nostr } = useNostr();
  const { logins, removeLogin } = useNostrLogin();
  // Bunker sign-in needs the live pool; other login types must not recreate `loginToUser`
  // when `nostr` changes — a new AmberAndroidSigner per pool swap breaks serial native decrypt.
  const nostrRef = useRef(nostr);
  useEffect(() => {
    nostrRef.current = nostr;
  }, [nostr]);

  useEffect(() => {
    if (logins.length === 0) {
      clearAmberAndroidSignerCache();
    }
  }, [logins.length]);

  useEffect(() => {
    for (const login of logins) {
      if (login.type !== 'x-amber-android') continue;
      const version = login.data && typeof login.data.permissionsVersion === 'number'
        ? login.data.permissionsVersion
        : 0;
      if (version >= AMBER_PERMISSION_SCHEMA_VERSION) continue;
      logger.warn('[useCurrentUser] Removing stale Amber login so permissions can be re-granted');
      removeLogin(login.id);
    }
  }, [logins, removeLogin]);

  const loginToUser = useCallback((login: NLoginType): NUser => {
    switch (login.type) {
      case 'nsec': // Nostr login with secret key
        return NUser.fromNsecLogin(login);
      case 'bunker': // Nostr login with NIP-46 "bunker://" URI
        return NUser.fromBunkerLogin(login, nostrRef.current);
      case 'extension': // Nostr login with NIP-07 browser extension
        return NUser.fromExtensionLogin(login);
      case 'x-amber-android': {
        const pkg = login.data && typeof login.data.signerPackage === 'string' ? login.data.signerPackage : '';
        if (!pkg) {
          throw new Error('Missing Amber signer package in saved login');
        }
        return new NUser(
          login.type,
          login.pubkey,
          obtainAmberAndroidSigner(login.id, { signerPackage: pkg, pubkey: login.pubkey }),
        );
      }
      default:
        throw new Error(`Unsupported login type: ${login.type}`);
    }
  }, []);

  const users = useMemo(() => {
    const users: NUser[] = [];

    for (const login of logins) {
      try {
        const user = loginToUser(login);
        users.push(user);
      } catch {
        logger.warn('[useCurrentUser] Skipped invalid login');
      }
    }

    return users;
  }, [logins, loginToUser]);

  const user = users[0] as NUser | undefined;

  return useMemo(() => ({
    user,
    users,
    event: undefined as NostrEvent | undefined,
    metadata: undefined as NostrMetadata | undefined,
  }), [user, users]);
}
