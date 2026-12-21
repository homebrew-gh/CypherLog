/** Household membership and invitations over `/api/v1/households/{slug}/members|invitations`. */
import { api } from './client';

export type HouseholdRole = 'owner' | 'contributor' | 'reader';

export interface HouseholdMember {
  user_id: string;
  username: string;
  display_name: string;
  role: HouseholdRole;
}

export interface HouseholdInvitation {
  id: string;
  role: HouseholdRole;
  email: string | null;
  nostr_pubkey: string | null;
  expires_utc: string;
  created_utc?: string;
  link?: string | null;
}

export interface StepUpProof {
  currentPassword?: string;
  headers?: Record<string, string>;
}

export async function listMembers(slug: string, signal?: AbortSignal): Promise<HouseholdMember[]> {
  const res = await api.get<{ members: HouseholdMember[] }>(
    `/api/v1/households/${encodeURIComponent(slug)}/members`,
    undefined,
    signal,
  );
  return res.members;
}

export async function updateMemberRole(
  slug: string,
  userId: string,
  role: HouseholdRole,
  proof: StepUpProof,
): Promise<void> {
  const body: Record<string, unknown> = {
    role,
    ...(proof.currentPassword ? { current_password: proof.currentPassword } : {}),
  };
  await api.patch(
    `/api/v1/households/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}`,
    body,
    proof.headers,
  );
}

export async function removeMember(
  slug: string,
  userId: string,
  proof: StepUpProof,
): Promise<void> {
  const body: Record<string, unknown> = proof.currentPassword
    ? { current_password: proof.currentPassword }
    : {};
  await api.delete(
    `/api/v1/households/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}`,
    undefined,
    body,
    proof.headers,
  );
}

export async function listInvitations(slug: string, signal?: AbortSignal): Promise<HouseholdInvitation[]> {
  const res = await api.get<{ invitations: HouseholdInvitation[] }>(
    `/api/v1/households/${encodeURIComponent(slug)}/invitations`,
    undefined,
    signal,
  );
  return res.invitations;
}

export async function createInvitation(
  slug: string,
  input: { role: HouseholdRole; email?: string; npub?: string },
): Promise<HouseholdInvitation> {
  return api.post<HouseholdInvitation>(
    `/api/v1/households/${encodeURIComponent(slug)}/invitations`,
    {
      role: input.role,
      ...(input.email ? { email: input.email } : {}),
      ...(input.npub ? { npub: input.npub } : {}),
    },
  );
}

export async function revokeInvitation(slug: string, id: string): Promise<void> {
  await api.delete(
    `/api/v1/households/${encodeURIComponent(slug)}/invitations/${encodeURIComponent(id)}`,
  );
}
