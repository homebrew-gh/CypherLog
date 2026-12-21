import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NostrEvent } from '@nostrify/nostrify';
import { useServerSession } from '@/contexts/ServerSessionContext';
import {
  addNostrKey,
  listDevices,
  listNostrKeys,
  removeNostrKey,
  revokeDevice,
  updateDisplayName,
  updateProfileCredentials,
} from '@/lib/api/account';
import type { StepUpProof } from '@/lib/api/household';

const NOSTR_KEYS_QUERY_KEY = ['account-nostr-keys'] as const;
const DEVICES_QUERY_KEY = ['account-devices'] as const;

export function useNostrKeys() {
  const { status } = useServerSession();
  return useQuery({
    queryKey: NOSTR_KEYS_QUERY_KEY,
    queryFn: ({ signal }) => listNostrKeys(signal),
    enabled: status === 'signed-in',
    staleTime: 30_000,
  });
}

export function useTrustedDevices() {
  const { status } = useServerSession();
  return useQuery({
    queryKey: DEVICES_QUERY_KEY,
    queryFn: ({ signal }) => listDevices(signal),
    enabled: status === 'signed-in',
    staleTime: 30_000,
  });
}

export function useAccountActions() {
  const qc = useQueryClient();
  const { refresh } = useServerSession();

  const saveDisplayName = useMutation({
    mutationFn: (displayName: string) => updateDisplayName(displayName),
    onSuccess: () => refresh(),
  });

  const updateCredentials = useMutation({
    mutationFn: ({
      input,
      proof,
    }: {
      input: { email?: string | null; email_reset_allowed?: boolean; password?: string | null };
      proof: StepUpProof;
    }) => updateProfileCredentials(input, proof),
    onSuccess: () => Promise.all([refresh(), qc.invalidateQueries({ queryKey: DEVICES_QUERY_KEY })]),
  });

  const linkNostrKey = useMutation({
    mutationFn: ({
      event,
      label,
      proof,
    }: {
      event: NostrEvent;
      label: string;
      proof: StepUpProof;
    }) => addNostrKey(event, label, proof),
    onSuccess: () => qc.invalidateQueries({ queryKey: NOSTR_KEYS_QUERY_KEY }),
  });

  const unlinkNostrKey = useMutation({
    mutationFn: ({ pubkey, proof }: { pubkey: string; proof: StepUpProof }) =>
      removeNostrKey(pubkey, proof),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: NOSTR_KEYS_QUERY_KEY }),
        qc.invalidateQueries({ queryKey: DEVICES_QUERY_KEY }),
        refresh(),
      ]),
  });

  const removeDevice = useMutation({
    mutationFn: (id: string) => revokeDevice(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: DEVICES_QUERY_KEY }),
  });

  return {
    saveDisplayName,
    updateCredentials,
    linkNostrKey,
    unlinkNostrKey,
    removeDevice,
  };
}
