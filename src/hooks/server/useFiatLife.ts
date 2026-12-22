import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useUploadFile } from '@/hooks/useUploadFile';
import { addReceipt, connect, disconnect, getConnection, getPayments, makeKey, removeKey, removeReceipt, type PaidFor } from '@/lib/api/fiatlife';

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

/** Adding and removing the receipts of the payments on a business or project. */
export function useReceipts(type: PaidFor, id: string) {
  const { slug } = useServerSession();
  const upload = useUploadFile();
  const qc = useQueryClient();
  const onSettled = () => qc.invalidateQueries({ queryKey: [PAYMENTS] });
  return {
    add: useMutation({
      mutationFn: async ({ payment, file }: { payment: string; file: File }) => {
        const sha256 = (await upload.mutateAsync(file)).find(([tag]) => tag === 'x')![1];
        await addReceipt(slug!, type, id, { payment_id: payment, sha256, name: file.name.slice(0, 200) });
      },
      onSettled,
    }),
    remove: useMutation({ mutationFn: (receipt: string) => removeReceipt(slug!, type, id, receipt), onSettled }),
  };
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
