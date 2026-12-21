import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { createHousehold } from '@/lib/api/session';
import {
  createInvitation,
  listInvitations,
  listMembers,
  removeMember,
  revokeInvitation,
  updateMemberRole,
  type HouseholdRole,
  type StepUpProof,
} from '@/lib/api/household';

export function useHouseholdMembers() {
  const { status, slug } = useServerSession();
  return useQuery({
    queryKey: ['household-members', slug],
    queryFn: ({ signal }) => listMembers(slug!, signal),
    enabled: status === 'signed-in' && !!slug,
    staleTime: 30_000,
  });
}

export function useHouseholdInvitations() {
  const { status, slug, household } = useServerSession();
  return useQuery({
    queryKey: ['household-invitations', slug],
    queryFn: ({ signal }) => listInvitations(slug!, signal),
    enabled: status === 'signed-in' && !!slug && household?.role === 'owner',
    staleTime: 30_000,
  });
}

export function useHouseholdManagementActions() {
  const { slug, refresh, setHousehold } = useServerSession();
  const qc = useQueryClient();

  const needSlug = useCallback(() => {
    if (!slug) throw new Error('No active household');
    return slug;
  }, [slug]);

  const changeMemberRole = useCallback(async (userId: string, role: HouseholdRole, proof: StepUpProof) => {
    const s = needSlug();
    await updateMemberRole(s, userId, role, proof);
    await qc.invalidateQueries({ queryKey: ['household-members', s] });
    await refresh();
  }, [needSlug, qc, refresh]);

  const removeHouseholdMember = useCallback(async (userId: string, proof: StepUpProof) => {
    const s = needSlug();
    await removeMember(s, userId, proof);
    await qc.invalidateQueries({ queryKey: ['household-members', s] });
    await refresh();
  }, [needSlug, qc, refresh]);

  const inviteMember = useCallback(async (input: { role: HouseholdRole; email?: string; npub?: string }) => {
    const s = needSlug();
    const created = await createInvitation(s, input);
    await qc.invalidateQueries({ queryKey: ['household-invitations', s] });
    return created;
  }, [needSlug, qc]);

  const revokeInvite = useCallback(async (id: string) => {
    const s = needSlug();
    await revokeInvitation(s, id);
    await qc.invalidateQueries({ queryKey: ['household-invitations', s] });
  }, [needSlug, qc]);

  const createNewHousehold = useCallback(async (newSlug: string, title: string) => {
    const created = await createHousehold(newSlug, title);
    await refresh();
    setHousehold(created.slug);
    return created;
  }, [refresh, setHousehold]);

  return {
    changeMemberRole,
    removeHouseholdMember,
    inviteMember,
    revokeInvite,
    createNewHousehold,
  };
}
