import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerSession } from '@/contexts/ServerSessionContext';
import {
  listTokens,
  mintToken,
  revokeToken,
  updateToken,
  type MintTokenInput,
  type UpdateTokenInput,
} from '@/lib/api/tokens';

const TOKENS_KEY = ['auth-tokens'] as const;

export function useAuthTokens() {
  const { status } = useServerSession();
  return useQuery({
    queryKey: TOKENS_KEY,
    queryFn: ({ signal }) => listTokens(signal),
    enabled: status === 'signed-in',
    staleTime: 30_000,
  });
}

export function useAuthTokenActions() {
  const qc = useQueryClient();

  const invalidate = () => qc.invalidateQueries({ queryKey: TOKENS_KEY });

  const mint = useMutation({
    mutationFn: (input: MintTokenInput) => mintToken(input),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTokenInput }) => updateToken(id, input),
    onSuccess: invalidate,
  });

  const revoke = useMutation({
    mutationFn: (id: string) => revokeToken(id),
    onSuccess: invalidate,
  });

  return { mint, update, revoke };
}
