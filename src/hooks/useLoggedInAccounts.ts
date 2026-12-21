import { useMemo } from 'react';
import { useNostrLogin } from '@nostrify/react/login';
import type { NostrEvent, NostrMetadata } from '@nostrify/nostrify';

export interface Account {
  id: string;
  pubkey: string;
  event?: NostrEvent;
  metadata: NostrMetadata;
}

export function useLoggedInAccounts() {
  const { logins, setLogin, removeLogin } = useNostrLogin();

  const authors = useMemo<Account[]>(
    () => logins.map(({ id, pubkey }) => ({ id, pubkey, metadata: {} })),
    [logins],
  );

  const currentUser = authors[0];
  const otherUsers = authors.slice(1);

  return {
    authors,
    currentUser,
    otherUsers,
    setLogin,
    removeLogin,
    isProfileLoading: false,
  };
}