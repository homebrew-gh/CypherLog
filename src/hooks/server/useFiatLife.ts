import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { connect, disconnect, getConnection, getPayments, makeKey, removeKey, type PaidFor } from '@/lib/api/fiatlife';

const PAYMENTS = 'fiatlife-payments';
const CONNECTION = ['fiatlife-connection'] as const;

/** Payments linked in FiatLife to a business or project, as the signed-in person may see them. */
export function usePayments(type: PaidFor, id: string | undefined) {
  const { status, slug } = useServerSession();
  return useQuery({
    queryKey: [PAYMENTS, slug, type, id],
    queryFn: ({ signal }) => getPayments(slug!, type, id!, signal),
    enabled: status === 'signed-in' && !!slug && !!id,
    // A link made in FiatLife in another tab shows on coming back.
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

export function useFiatLifeConnection() {
  const { status } = useServerSession();
  return useQuery({ queryKey: CONNECTION, queryFn: ({ signal }) => getConnection(signal), enabled: status === 'signed-in' });
}

export function useFiatLifeActions() {
  const qc = useQueryClient();
  const onSuccess = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: CONNECTION }),
      qc.invalidateQueries({ queryKey: [PAYMENTS] }),
      qc.invalidateQueries({ queryKey: ['auth-tokens'] }),
    ]);
  return {
    connect: useMutation({ mutationFn: connect, onSuccess }),
    disconnect: useMutation({ mutationFn: disconnect, onSuccess }),
    makeKey: useMutation({ mutationFn: makeKey, onSuccess }),
    removeKey: useMutation({ mutationFn: removeKey, onSuccess }),
  };
}
