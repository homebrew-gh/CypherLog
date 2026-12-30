import { useEffect, useState } from 'react';
import type { NostrEvent } from '@nostrify/nostrify';
import {
  Check,
  Copy,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  Mail,
  Trash2,
  User,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { LoginArea } from '@/components/auth/LoginArea';
import { StepUpConfirmDialog } from '@/components/server/StepUpConfirmDialog';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import {
  useAccountActions,
  useNostrKeys,
  useTrustedDevices,
} from '@/hooks/server/useAccountSecurity';
import { toast } from '@/hooks/useToast';
import { signAddNostrKeyEvent, type NostrKeyRecord, type TrustedDevice } from '@/lib/api/account';
import type { StepUpProof } from '@/lib/api/household';

type PendingStepUp =
  | {
      kind: 'email';
      title: string;
      description: string;
      confirmLabel: string;
      method: 'PATCH';
      path: string;
      body: Record<string, unknown>;
      conflictMessage: string;
      allowNostrStepUp: boolean;
    }
  | {
      kind: 'password';
      title: string;
      description: string;
      confirmLabel: string;
      destructive?: boolean;
      method: 'PATCH';
      path: string;
      body: Record<string, unknown>;
      conflictMessage: string;
      allowNostrStepUp: boolean;
    }
  | {
      kind: 'add_key';
      title: string;
      description: string;
      confirmLabel: string;
      method: 'POST';
      path: string;
      body: { event: NostrEvent; label: string };
      conflictMessage: string;
      allowNostrStepUp: boolean;
    }
  | {
      kind: 'remove_key';
      key: NostrKeyRecord;
      title: string;
      description: string;
      confirmLabel: string;
      destructive: true;
      method: 'DELETE';
      path: string;
      body: Record<string, unknown>;
      conflictMessage: string;
      allowNostrStepUp: boolean;
    };

function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function truncateKey(val: string): string {
  if (val.length <= 22) return val;
  return `${val.slice(0, 12)}…${val.slice(-8)}`;
}

export function AccountSecurityTab() {
  const { profile } = useServerSession();
  const { user } = useCurrentUser();
  const { data: nostrKeys = [], isLoading: keysLoading } = useNostrKeys();
  const { data: devices = [], isLoading: devicesLoading } = useTrustedDevices();
  const { saveDisplayName, updateCredentials, linkNostrKey, unlinkNostrKey, removeDevice } =
    useAccountActions();

  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [emailResetAllowed, setEmailResetAllowed] = useState(Boolean(profile?.email_reset_allowed));

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const [newKeyLabel, setNewKeyLabel] = useState('Nostr key');
  const [signingKeyEvent, setSigningKeyEvent] = useState(false);
  const [copiedPubkey, setCopiedPubkey] = useState<string | null>(null);

  const [stepUp, setStepUp] = useState<PendingStepUp | null>(null);
  const [revokingDevice, setRevokingDevice] = useState<TrustedDevice | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name);
      setEmail(profile.email ?? '');
      setEmailResetAllowed(Boolean(profile.email_reset_allowed));
    }
  }, [profile]);

  if (!profile) return null;

  const connectedPubkey = user?.pubkey;
  const isConnectedKeyLinked = Boolean(
    connectedPubkey && nostrKeys.some((k) => k.pubkey === connectedPubkey),
  );

  const handleSaveDisplayName = async () => {
    const trimmed = displayName.trim();
    if (!trimmed) {
      toast({ title: 'Display name required', variant: 'destructive' });
      return;
    }
    try {
      await saveDisplayName.mutateAsync(trimmed);
      toast({ title: 'Display name updated' });
    } catch (e) {
      toast({
        title: 'Could not update display name',
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleRequestEmailSave = () => {
    const nextEmail = email.trim() || null;
    const prevEmail = profile.email ?? null;
    const prevReset = Boolean(profile.email_reset_allowed);
    const body: Record<string, unknown> = {};
    if (nextEmail !== prevEmail) body.email = nextEmail;
    if (emailResetAllowed !== prevReset) body.email_reset_allowed = emailResetAllowed;

    if (Object.keys(body).length === 0) {
      toast({ title: 'No changes to save' });
      return;
    }

    setStepUp({
      kind: 'email',
      title: 'Confirm Email & Recovery Change',
      description:
        'Updating recovery email settings signs out other sessions and devices after verification.',
      confirmLabel: 'Save Email Settings',
      method: 'PATCH',
      path: '/api/v1/me/profile',
      body,
      conflictMessage: 'This email address cannot be updated right now.',
      allowNostrStepUp: true,
    });
  };

  const handleRequestPasswordChange = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (newPassword.length < 8) {
      toast({
        title: 'Password too short',
        description: 'Passwords must be at least 8 characters long.',
        variant: 'destructive',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({
        title: 'Passwords do not match',
        description: 'Please confirm the exact same password.',
        variant: 'destructive',
      });
      return;
    }
    if (profile.has_password) {
      if (!currentPassword) {
        toast({
          title: 'Current password required',
          description: 'Enter your current password to save a new one.',
          variant: 'destructive',
        });
        return;
      }
      setChangingPassword(true);
      try {
        await updateCredentials.mutateAsync({
          input: { password: newPassword },
          proof: { currentPassword },
        });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        toast({ title: 'Password saved' });
      } catch (err) {
        toast({
          title: 'Could not update password',
          description: err instanceof Error ? err.message : 'Check your current password and try again.',
          variant: 'destructive',
        });
      } finally {
        setChangingPassword(false);
      }
      return;
    }
    setStepUp({
      kind: 'password',
      title: 'Set Account Password',
      description:
        'This signs out your other devices and stops your agent keys and links to other apps. You will need to make those again.',
      confirmLabel: 'Set Password',
      method: 'PATCH',
      path: '/api/v1/me/profile',
      body: { password: newPassword },
      conflictMessage: 'Could not update password.',
      allowNostrStepUp: true,
    });
  };

  const handleRequestRemovePassword = () => {
    setStepUp({
      kind: 'password',
      title: 'Remove Password Sign-In',
      description:
        'You will only be able to sign in with your linked Nostr keys. Other sessions will be signed out.',
      confirmLabel: 'Remove Password',
      destructive: true,
      method: 'PATCH',
      path: '/api/v1/me/profile',
      body: { password: null },
      conflictMessage: 'Cannot remove your last sign-in method.',
      allowNostrStepUp: true,
    });
  };

  const handlePrepareLinkKey = async () => {
    if (!user?.signer) return;
    setSigningKeyEvent(true);
    try {
      const event = await signAddNostrKeyEvent(user.signer);
      const label = newKeyLabel.trim() || 'Nostr key';
      setStepUp({
        kind: 'add_key',
        title: 'Verify & Link Nostr Key',
        description: isConnectedKeyLinked
          ? 'Verify this action to finish linking the key.'
          : 'Ownership of the new key is proven. Now verify with your existing password to link it to this account.',
        confirmLabel: 'Link Key',
        method: 'POST',
        path: '/api/v1/me/nostr-keys',
        body: { event, label },
        conflictMessage: 'This Nostr key is already linked to an account.',
        allowNostrStepUp: isConnectedKeyLinked,
      });
    } catch (e) {
      toast({
        title: 'Could not sign key proof',
        description: e instanceof Error ? e.message : 'Check your Nostr signer and try again.',
        variant: 'destructive',
      });
    } finally {
      setSigningKeyEvent(false);
    }
  };

  const handleRequestRemoveKey = (key: NostrKeyRecord) => {
    setStepUp({
      kind: 'remove_key',
      key,
      title: `Remove "${key.label}"?`,
      description:
        'Removing this Nostr key ends every session and minted token started with it.',
      confirmLabel: 'Remove Key',
      destructive: true,
      method: 'DELETE',
      path: `/api/v1/me/nostr-keys/${encodeURIComponent(key.pubkey)}`,
      body: {},
      conflictMessage:
        'Cannot remove your last sign-in method — add a password or another Nostr key first.',
      allowNostrStepUp: true,
    });
  };

  const handleStepUpConfirm = async (proof: StepUpProof) => {
    if (!stepUp) return;
    if (stepUp.kind === 'email') {
      await updateCredentials.mutateAsync({
        input: stepUp.body as { email?: string | null; email_reset_allowed?: boolean },
        proof,
      });
      toast({ title: 'Email settings updated' });
    } else if (stepUp.kind === 'password') {
      await updateCredentials.mutateAsync({
        input: stepUp.body as { password: string | null },
        proof,
      });
      setNewPassword('');
      setConfirmPassword('');
      toast({
        title: stepUp.body.password === null ? 'Password removed' : 'Password saved',
      });
    } else if (stepUp.kind === 'add_key') {
      await linkNostrKey.mutateAsync({
        event: stepUp.body.event,
        label: stepUp.body.label,
        proof,
      });
      setNewKeyLabel('Nostr key');
      toast({ title: 'Nostr key linked' });
    } else if (stepUp.kind === 'remove_key') {
      await unlinkNostrKey.mutateAsync({ pubkey: stepUp.key.pubkey, proof });
      toast({ title: 'Nostr key removed' });
    }
  };

  const handleCopyKey = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPubkey(text);
      toast({ title: 'Copied', description: 'Public key copied to clipboard.' });
      setTimeout(() => setCopiedPubkey(null), 1800);
    } catch {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  const handleRevokeDevice = async () => {
    if (!revokingDevice) return;
    try {
      await removeDevice.mutateAsync(revokingDevice.id);
      setRevokingDevice(null);
      toast({ title: 'Device revoked' });
    } catch (e) {
      toast({
        title: 'Could not revoke device',
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Profile & Recovery Email */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5 text-primary" />
            Profile &amp; Recovery Email
          </CardTitle>
          <CardDescription>
            Manage how your name appears in the household and configure email recovery.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-mono text-muted-foreground">@{profile.username}</span>
            <Badge variant="outline">{profile.role}</Badge>
            <span className="text-xs text-muted-foreground">
              Member since {formatDate(profile.created_utc)}
            </span>
          </div>

          <div className="space-y-2 max-w-md">
            <Label htmlFor="acct-display-name">Display Name</Label>
            <div className="flex gap-2">
              <Input
                id="acct-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={200}
              />
              <Button
                onClick={() => void handleSaveDisplayName()}
                disabled={saveDisplayName.isPending || displayName.trim() === profile.display_name}
              >
                {saveDisplayName.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                Save
              </Button>
            </div>
          </div>

          <div className="pt-4 border-t space-y-4 max-w-md">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" />
                <Label htmlFor="acct-email">Recovery Email</Label>
                {profile.email && (
                  <Badge variant={profile.email_verified ? 'secondary' : 'outline'} className="text-[10px]">
                    {profile.email_verified ? 'Verified' : 'Unverified'}
                  </Badge>
                )}
              </div>
              <Input
                id="acct-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
              {profile.pending_email && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Verification pending for <strong>{profile.pending_email}</strong>. Check your inbox
                  for the confirmation link.
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="acct-email-reset" className="cursor-pointer">
                  Allow password reset by email
                </Label>
                <p className="text-xs text-muted-foreground">
                  Lets you request a one-time reset link at your verified email address.
                </p>
              </div>
              <Switch
                id="acct-email-reset"
                checked={emailResetAllowed}
                onCheckedChange={setEmailResetAllowed}
              />
            </div>

            <Button variant="outline" onClick={handleRequestEmailSave}>
              Save Email Settings
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Password */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-primary" />
                Password
              </CardTitle>
              <CardDescription>
                {profile.has_password
                  ? 'Password sign-in is enabled on your account.'
                  : 'No password set. You currently sign in with Nostr only.'}
              </CardDescription>
            </div>
            <Badge variant={profile.has_password ? 'secondary' : 'outline'}>
              {profile.has_password ? 'Enabled' : 'Not set'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 max-w-md">
          <form onSubmit={(e) => void handleRequestPasswordChange(e)} className="space-y-4">
            <input
              type="text"
              name="username"
              autoComplete="username"
              value={profile.username}
              readOnly
              tabIndex={-1}
              aria-hidden="true"
              className="sr-only"
            />
            {profile.has_password && (
              <div className="space-y-2">
                <Label htmlFor="acct-current-pw">Current Password</Label>
                <Input
                  id="acct-current-pw"
                  name="current-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={changingPassword}
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="acct-new-pw">
                {profile.has_password ? 'New Password' : 'Password'}
              </Label>
              <Input
                id="acct-new-pw"
                name="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                disabled={changingPassword}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="acct-confirm-pw">Confirm Password</Label>
              <Input
                id="acct-confirm-pw"
                name="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                disabled={changingPassword}
              />
            </div>
            <p className="text-xs text-muted-foreground rounded-md border border-border/70 bg-muted/40 p-2.5 leading-relaxed">
              This signs out your other devices and stops your agent keys and links to other apps.
              You will need to make those again.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                disabled={
                  changingPassword ||
                  !newPassword ||
                  !confirmPassword ||
                  (profile.has_password && !currentPassword)
                }
              >
                {changingPassword && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                {profile.has_password ? 'Update Password' : 'Set Password'}
              </Button>
              {profile.has_password && nostrKeys.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  onClick={handleRequestRemovePassword}
                  disabled={changingPassword}
                >
                  Remove Password
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Nostr Sign-In Keys */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            Nostr Sign-In Keys
          </CardTitle>
          <CardDescription>
            Keys allowed to sign in to this account via NIP-07, NIP-46 bunker, or Amber. Your
            records belong to your account, not your key — losing a key never loses records on your
            server. Your Nostr identity outside our apps can’t be recovered.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {keysLoading ? (
            <Skeleton className="h-14 w-full" />
          ) : nostrKeys.length === 0 ? (
            <p className="text-sm text-muted-foreground">No Nostr keys linked yet.</p>
          ) : (
            <div className="space-y-2">
              {nostrKeys.map((k) => {
                const displayKey = k.npub || k.pubkey;
                return (
                  <div
                    key={k.pubkey}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border p-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm">{k.label}</span>
                        {connectedPubkey === k.pubkey && (
                          <Badge variant="secondary" className="text-[10px]">
                            Connected
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
                        <span>{truncateKey(displayKey)}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyKey(displayKey)}
                          className="hover:text-foreground"
                          aria-label="Copy Nostr key"
                        >
                          {copiedPubkey === displayKey ? (
                            <Check className="h-3 w-3 text-green-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Added {formatDate(k.added_utc)} · Last used {formatDate(k.last_used_utc)}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                      onClick={() => handleRequestRemoveKey(k)}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1" />
                      Remove
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-4 border-t space-y-3">
            <h4 className="text-sm font-medium">Link a Nostr Key</h4>
            {!user?.signer ? (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Connect the Nostr signer you want to link to this account.
                </p>
                <LoginArea />
              </div>
            ) : isConnectedKeyLinked ? (
              <p className="text-xs text-muted-foreground">
                The currently connected Nostr key is already linked to this account.
              </p>
            ) : (
              <div className="space-y-3 max-w-md">
                {!profile.has_password && (
                  <p className="text-xs text-amber-600 dark:text-amber-400">
                    Because adding a new key must be verified with an existing credential, set a
                    temporary password above first (or verify with an already-linked key).
                  </p>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="acct-new-key-label">Key Label</Label>
                  <Input
                    id="acct-new-key-label"
                    value={newKeyLabel}
                    onChange={(e) => setNewKeyLabel(e.target.value)}
                    maxLength={100}
                    placeholder="e.g. Hardware Signer or Phone Amber"
                  />
                </div>
                <Button
                  variant="outline"
                  onClick={() => void handlePrepareLinkKey()}
                  disabled={signingKeyEvent || !profile.has_password}
                >
                  {signingKeyEvent && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                  Sign &amp; Link Connected Key
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Trusted Devices */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Laptop className="h-5 w-5 text-primary" />
            Trusted Devices
          </CardTitle>
          <CardDescription>
            Browsers and devices remembered for easier sign-in. Revoking a device signs it out on
            its next refresh.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {devicesLoading ? (
            <Skeleton className="h-14 w-full" />
          ) : devices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No remembered devices.</p>
          ) : (
            <div className="space-y-2">
              {devices.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{d.label}</p>
                    <p className="text-xs text-muted-foreground">
                      Added {formatDate(d.created_utc)} · Last used {formatDate(d.last_used_utc)} ·
                      Expires {formatDate(d.expires_utc)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10 shrink-0"
                    onClick={() => setRevokingDevice(d)}
                  >
                    Revoke
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Step-up dialog */}
      {stepUp && (
        <StepUpConfirmDialog
          open={!!stepUp}
          onOpenChange={(open) => !open && setStepUp(null)}
          title={stepUp.title}
          description={stepUp.description}
          confirmLabel={stepUp.confirmLabel}
          destructive={stepUp.kind === 'remove_key' || (stepUp.kind === 'password' && stepUp.destructive)}
          method={stepUp.method}
          path={stepUp.path}
          bodyWithoutPassword={stepUp.body}
          allowNostrStepUp={stepUp.allowNostrStepUp}
          conflictMessage={stepUp.conflictMessage}
          onConfirm={handleStepUpConfirm}
        />
      )}

      {/* Revoke device confirmation */}
      <AlertDialog open={!!revokingDevice} onOpenChange={(open) => !open && setRevokingDevice(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke device &ldquo;{revokingDevice?.label}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This browser or device will no longer be trusted for sign-in.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeDevice.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void handleRevokeDevice()}
              disabled={removeDevice.isPending}
            >
              Revoke Device
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
