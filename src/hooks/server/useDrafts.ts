import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { approveDraft, discardDraft, listDrafts } from '@/lib/api/drafts';

export function useDrafts() {
  const { status, slug } = useServerSession();
  return useQuery({
    queryKey: ['drafts', slug],
    queryFn: ({ signal }) => listDrafts(slug!, undefined, signal),
    enabled: status === 'signed-in' && !!slug,
    staleTime: 30_000,
  });
}

export function useDraftActions() {
  const { slug } = useServerSession();
  const qc = useQueryClient();

  const needSlug = useCallback(() => {
    if (!slug) throw new Error('No active household');
    return slug;
  }, [slug]);

  const approve = useCallback(async (id: string) => {
    const s = needSlug();
    const res = await approveDraft(s, id);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['drafts', s] }),
      qc.invalidateQueries({ queryKey: ['records', s] }),
    ]);
    return res;
  }, [needSlug, qc]);

  const discard = useCallback(async (id: string) => {
    const s = needSlug();
    await discardDraft(s, id);
    await qc.invalidateQueries({ queryKey: ['drafts', s] });
  }, [needSlug, qc]);

  return { approve, discard };
}
