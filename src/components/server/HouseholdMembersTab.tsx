import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Home,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Plus,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { nip19 } from 'nostr-tools';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useServerSession } from '@/contexts/ServerSessionContext';
import {
  useHouseholdInvitations,
  useHouseholdManagementActions,
  useHouseholdMembers,
} from '@/hooks/server/useHouseholdManagement';
import { toast } from '@/hooks/useToast';
import { ApiError } from '@/lib/api/client';
import type { HouseholdRole, StepUpProof } from '@/lib/api/household';
import { StepUpConfirmDialog } from './StepUpConfirmDialog';

const ROLE_LABELS: Record<HouseholdRole, string> = {
  owner: 'Owner',
  contributor: 'Contributor',
  reader: 'Reader',
};

const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,63}$/;

function slugifyTitle(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function formatInvitationTarget(email: string | null, pubkey: string | null): string {
  if (email) return email;
  if (pubkey) {
    try {
      const npub = pubkey.startsWith('npub1') ? pubkey : nip19.npubEncode(pubkey);
      return `${npub.slice(0, 12)}…${npub.slice(-6)}`;
    } catch {
      return `${pubkey.slice(0, 10)}…${pubkey.slice(-6)}`;
    }
  }
  return 'Invitation';
}

function formatExpiryDate(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

interface PendingStepUp {
  title: string;
  description: string;
  confirmLabel: string;
  destructive: boolean;
  method: 'PATCH' | 'DELETE';
  path: string;
  bodyWithoutPassword: Record<string, unknown>;
  run: (proof: StepUpProof) => Promise<void>;
}

export function HouseholdMembersTab() {
  const { household, profile, slug } = useServerSession();
  const { data: members = [], isLoading: loadingMembers } = useHouseholdMembers();
  const isOwner = household?.role === 'owner';
  const { data: invitations = [], isLoading: loadingInvitations } = useHouseholdInvitations();
  const {
    changeMemberRole,
    removeHouseholdMember,
    inviteMember,
    revokeInvite,
    createNewHousehold,
  } = useHouseholdManagementActions();

  const ownerCount = members.filter((m) => m.role === 'owner').length;

  const [stepUp, setStepUp] = useState<PendingStepUp | null>(null);

  // Create household dialog
  const [newHouseholdOpen, setNewHouseholdOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [creatingHousehold, setCreatingHousehold] = useState(false);

  // Invite member state
  const [inviteKind, setInviteKind] = useState<'email' | 'npub'>('email');
  const [inviteValue, setInviteValue] = useState('');
  const [inviteRole, setInviteRole] = useState<HouseholdRole>('contributor');
  const [sendingInvite, setSendingInvite] = useState(false);
  const [createdInviteLink, setCreatedInviteLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [revokingIds, setRevokingIds] = useState<Set<string>>(() => new Set());

  const handleOpenNewHousehold = () => {
    setNewTitle('');
    setNewSlug('');
    setSlugEdited(false);
    setNewHouseholdOpen(true);
  };

  const handleCreateHousehold = async (e: FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    const finalSlug = (slugEdited ? newSlug : slugifyTitle(title)).trim().toLowerCase();
    if (!title) {
      toast({ title: 'Title required', description: 'Enter a name for the household.', variant: 'destructive' });
      return;
    }
    if (!SLUG_REGEX.test(finalSlug)) {
      toast({
        title: 'Invalid slug',
        description: 'Use lowercase letters, digits, and hyphens, starting with a letter or digit.',
        variant: 'destructive',
      });
      return;
    }

    setCreatingHousehold(true);
    try {
      await createNewHousehold(finalSlug, title);
      setNewHouseholdOpen(false);
      toast({ title: 'Household created', description: `Switched to "${title}".` });
    } catch (err) {
      toast({
        title: 'Could not create household',
        description: err instanceof ApiError && err.isConflict
          ? 'That household slug is already taken.'
          : err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setCreatingHousehold(false);
    }
  };

  const handleRoleSelect = (userId: string, displayName: string, nextRole: HouseholdRole) => {
    if (!slug) return;
    setStepUp({
      title: 'Change Member Role',
      description: `Change ${displayName}'s role to ${ROLE_LABELS[nextRole]}. Verify your identity to continue.`,
      confirmLabel: 'Update Role',
      destructive: false,
      method: 'PATCH',
      path: `/api/v1/households/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}`,
      bodyWithoutPassword: { role: nextRole },
      run: async (proof) => {
        await changeMemberRole(userId, nextRole, proof);
        toast({ title: 'Role updated', description: `${displayName} is now a ${ROLE_LABELS[nextRole]}.` });
      },
    });
  };

  const handleRemoveClick = (userId: string, displayName: string, isSelf: boolean) => {
    if (!slug) return;
    setStepUp({
      title: isSelf ? 'Leave Household' : 'Remove Member',
      description: isSelf
        ? `Are you sure you want to leave "${household?.title}"? Verify your identity to continue.`
        : `Remove ${displayName} from "${household?.title}"? They will lose access to household records.`,
      confirmLabel: isSelf ? 'Leave Household' : 'Remove Member',
      destructive: true,
      method: 'DELETE',
      path: `/api/v1/households/${encodeURIComponent(slug)}/members/${encodeURIComponent(userId)}`,
      bodyWithoutPassword: {},
      run: async (proof) => {
        await removeHouseholdMember(userId, proof);
        toast({
          title: isSelf ? 'Left household' : 'Member removed',
          description: isSelf
            ? `You left "${household?.title}".`
            : `${displayName} was removed from the household.`,
        });
      },
    });
  };

  const handleInviteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const val = inviteValue.trim();
    if (!val) return;
    setSendingInvite(true);
    setCreatedInviteLink(null);
    setCopiedLink(false);
    try {
      const created = await inviteMember(
        inviteKind === 'email'
          ? { role: inviteRole, email: val }
          : { role: inviteRole, npub: val },
      );
      setInviteValue('');
      if (created.link) {
        setCreatedInviteLink(created.link);
        toast({
          title: 'Invitation created',
          description: 'Share the link below — it expires in 7 days.',
        });
      } else {
        toast({
          title: 'Invitation created',
          description: `Invited ${inviteKind === 'npub' ? 'Nostr key' : val} as ${ROLE_LABELS[inviteRole]}.`,
        });
      }
    } catch (err) {
      toast({
        title: 'Invitation failed',
        description: err instanceof ApiError && err.code
          ? err.code
          : 'Check the email or npub and try again.',
        variant: 'destructive',
      });
    } finally {
      setSendingInvite(false);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!createdInviteLink) return;
    try {
      await navigator.clipboard.writeText(createdInviteLink);
      setCopiedLink(true);
      toast({ title: 'Copied', description: 'Invitation link copied to clipboard.' });
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast({ title: 'Copy failed', description: 'Select and copy the link manually.', variant: 'destructive' });
    }
  };

  const handleRevoke = async (id: string) => {
    setRevokingIds((prev) => new Set(prev).add(id));
    try {
      await revokeInvite(id);
      toast({ title: 'Invitation revoked', description: 'The invitation can no longer be used.' });
    } catch {
      toast({ title: 'Error', description: 'Could not revoke invitation.', variant: 'destructive' });
    } finally {
      setRevokingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Current Household Card */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Home className="h-5 w-5 text-primary" />
              Current Household
            </CardTitle>
            <CardDescription>
              Shared home records belong to this household.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={handleOpenNewHousehold}>
            <Plus className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">New Household</span>
          </Button>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <div>
            <p className="text-lg font-semibold">{household?.title}</p>
            <p className="text-xs text-muted-foreground font-mono">{household?.slug}</p>
          </div>
          {household && (
            <Badge variant="secondary" className="ml-auto">
              {ROLE_LABELS[household.role]}
            </Badge>
          )}
        </CardContent>
      </Card>

      {/* Members Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Members
          </CardTitle>
          <CardDescription>
            Owners manage members and invitations. Contributors edit records. Readers have view-only access.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loadingMembers ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-8 w-24" />
                </div>
              ))}
            </div>
          ) : members.length === 0 ? (
            <p className="text-sm text-muted-foreground">No members found.</p>
          ) : (
            members.map((member) => {
              const isSelf = member.user_id === profile?.id;
              const isSoleOwner = member.role === 'owner' && ownerCount <= 1;
              const initial = (member.display_name || member.username).slice(0, 1).toUpperCase();

              return (
                <div
                  key={member.user_id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border bg-muted/20 flex-wrap sm:flex-nowrap"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary font-semibold text-sm">
                      {initial}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">
                        {member.display_name}
                        {isSelf && <span className="text-muted-foreground font-normal"> (You)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">@{member.username}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isOwner ? (
                      <>
                        <Select
                          value={member.role}
                          disabled={isSoleOwner}
                          onValueChange={(value) => {
                            const nextRole = value as HouseholdRole;
                            if (nextRole !== member.role) {
                              handleRoleSelect(member.user_id, member.display_name, nextRole);
                            }
                          }}
                        >
                          <SelectTrigger className="w-[130px] h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="owner">Owner</SelectItem>
                            <SelectItem value="contributor">Contributor</SelectItem>
                            <SelectItem value="reader">Reader</SelectItem>
                          </SelectContent>
                        </Select>
                        {!isSelf && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isSoleOwner}
                            className="h-8 text-destructive hover:text-destructive"
                            onClick={() => handleRemoveClick(member.user_id, member.display_name, false)}
                          >
                            <Trash2 className="h-3.5 w-3.5 sm:mr-1.5" />
                            <span className="hidden sm:inline">Remove</span>
                          </Button>
                        )}
                      </>
                    ) : (
                      <Badge variant="outline">{ROLE_LABELS[member.role]}</Badge>
                    )}

                    {isSelf && !isSoleOwner && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-destructive hover:text-destructive"
                        onClick={() => handleRemoveClick(member.user_id, member.display_name, true)}
                      >
                        <LogOut className="h-3.5 w-3.5 mr-1.5" />
                        Leave Household
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Invitations Card (owners only) */}
      {isOwner && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" />
              Invitations
            </CardTitle>
            <CardDescription>
              Invite someone by email/link or directly by their Nostr public key (npub).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={(e) => void handleInviteSubmit(e)} className="space-y-3">
              <ToggleGroup
                type="single"
                value={inviteKind}
                onValueChange={(v) => {
                  if (v) {
                    setInviteKind(v as 'email' | 'npub');
                    setInviteValue('');
                  }
                }}
                className="justify-start"
              >
                <ToggleGroupItem value="email" size="sm" className="gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  Email / Link
                </ToggleGroupItem>
                <ToggleGroupItem value="npub" size="sm" className="gap-1.5">
                  <KeyRound className="h-3.5 w-3.5" />
                  Nostr Key (npub)
                </ToggleGroupItem>
              </ToggleGroup>

              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={inviteValue}
                  onChange={(e) => setInviteValue(e.target.value)}
                  type={inviteKind === 'email' ? 'email' : 'text'}
                  placeholder={inviteKind === 'email' ? 'name@example.com' : 'npub1...'}
                  autoCapitalize="none"
                  className="flex-1"
                  disabled={sendingInvite}
                />
                <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as HouseholdRole)}>
                  <SelectTrigger className="w-full sm:w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="owner">Owner</SelectItem>
                    <SelectItem value="contributor">Contributor</SelectItem>
                    <SelectItem value="reader">Reader</SelectItem>
                  </SelectContent>
                </Select>
                <Button type="submit" disabled={sendingInvite || !inviteValue.trim()}>
                  {sendingInvite && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Invite
                </Button>
              </div>
            </form>

            {createdInviteLink && (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
                <p className="text-xs font-medium text-foreground">
                  Invitation link ready — share directly; expires in 7 days.
                </p>
                <div className="flex items-center gap-2">
                  <Input readOnly value={createdInviteLink} className="font-mono text-xs bg-background" />
                  <Button type="button" size="sm" variant="outline" onClick={() => void handleCopyInviteLink()}>
                    {copiedLink ? <Check className="h-4 w-4 mr-1.5 text-green-600" /> : <Copy className="h-4 w-4 mr-1.5" />}
                    {copiedLink ? 'Copied' : 'Copy Link'}
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Pending Invitations</p>
              {loadingInvitations ? (
                <Skeleton className="h-12 w-full rounded-lg" />
              ) : invitations.length === 0 ? (
                <p className="text-sm text-muted-foreground">No pending invitations.</p>
              ) : (
                invitations.map((inv) => {
                  const isRevoking = revokingIds.has(inv.id);
                  return (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg border bg-card"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {inv.email ? (
                          <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
                        ) : (
                          <KeyRound className="h-4 w-4 text-muted-foreground shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {formatInvitationTarget(inv.email, inv.nostr_pubkey)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Expires {formatExpiryDate(inv.expires_utc)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline">{ROLE_LABELS[inv.role]}</Badge>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isRevoking}
                          className="text-destructive hover:text-destructive h-8"
                          onClick={() => void handleRevoke(inv.id)}
                        >
                          {isRevoking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Revoke'}
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* New Household Dialog */}
      <Dialog open={newHouseholdOpen} onOpenChange={(next) => !creatingHousehold && setNewHouseholdOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>New Household</DialogTitle>
            <DialogDescription>
              Create a separate household space for another property or group.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateHousehold(e)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-household-title">Household name</Label>
              <Input
                id="new-household-title"
                value={newTitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewTitle(val);
                  if (!slugEdited) setNewSlug(slugifyTitle(val));
                }}
                placeholder="e.g., Lake House"
                disabled={creatingHousehold}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-household-slug">Slug</Label>
              <Input
                id="new-household-slug"
                value={newSlug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setNewSlug(e.target.value.toLowerCase());
                }}
                placeholder="lake-house"
                autoCapitalize="none"
                className="font-mono text-sm"
                disabled={creatingHousehold}
              />
              <p className="text-xs text-muted-foreground">
                Lowercase letters, digits, and hyphens only.
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewHouseholdOpen(false)} disabled={creatingHousehold}>
                Cancel
              </Button>
              <Button type="submit" disabled={creatingHousehold || !newTitle.trim()}>
                {creatingHousehold && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Create
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {stepUp && (
        <StepUpConfirmDialog
          open={!!stepUp}
          onOpenChange={(open) => !open && setStepUp(null)}
          title={stepUp.title}
          description={stepUp.description}
          confirmLabel={stepUp.confirmLabel}
          destructive={stepUp.destructive}
          method={stepUp.method}
          path={stepUp.path}
          bodyWithoutPassword={stepUp.bodyWithoutPassword}
          onConfirm={stepUp.run}
        />
      )}
    </div>
  );
}
