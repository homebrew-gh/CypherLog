import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
import { Separator } from '@/components/ui/separator';
import { LoginArea } from '@/components/auth/LoginArea';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { ApiError } from '@/lib/api/client';
import { buildStepUpHeader } from '@/lib/api/session';
import type { StepUpProof } from '@/lib/api/household';

interface StepUpConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  method: 'PATCH' | 'DELETE' | 'POST';
  path: string;
  bodyWithoutPassword: Record<string, unknown>;
  allowNostrStepUp?: boolean;
  conflictMessage?: string;
  onConfirm: (proof: StepUpProof) => Promise<void>;
}

function formatStepUpError(e: unknown, conflictMessage: string): string {
  if (e instanceof ApiError) {
    if (e.status === 403) {
      return 'Verification failed. Check your password or Nostr signing key and try again.';
    }
    if (e.status === 409) {
      return conflictMessage;
    }
    if (e.status === 429) {
      return 'Too many attempts. Wait a minute and try again.';
    }
    if (e.code) return e.code;
  }
  return e instanceof Error ? e.message : 'Something went wrong. Please try again.';
}

export function StepUpConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = false,
  method,
  path,
  bodyWithoutPassword,
  allowNostrStepUp = true,
  conflictMessage = 'Cannot remove or demote the last owner of the household.',
  onConfirm,
}: StepUpConfirmDialogProps) {
  const { profile } = useServerSession();
  const { user } = useCurrentUser();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<'nostr' | 'password' | null>(null);

  useEffect(() => {
    if (open) {
      setPassword('');
      setError(null);
      setBusyMode(null);
    }
  }, [open]);

  const hasSigner = !!user?.signer && allowNostrStepUp;
  const hasPassword = !!profile?.has_password;
  const isBusy = busyMode !== null;

  const handleNostrConfirm = async () => {
    if (!user?.signer) return;
    setBusyMode('nostr');
    setError(null);
    try {
      const headers = await buildStepUpHeader(user.signer, method, path, bodyWithoutPassword);
      await onConfirm({ headers });
      onOpenChange(false);
    } catch (e) {
      setError(formatStepUpError(e, conflictMessage));
    } finally {
      setBusyMode(null);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) return;
    setBusyMode('password');
    setError(null);
    try {
      await onConfirm({ currentPassword: password });
      onOpenChange(false);
    } catch (err) {
      setError(formatStepUpError(err, conflictMessage));
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !isBusy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {hasSigner && (
            <Button
              type="button"
              variant={destructive ? 'destructive' : 'default'}
              className="w-full"
              disabled={isBusy}
              onClick={() => void handleNostrConfirm()}
            >
              {busyMode === 'nostr' ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <KeyRound className="h-4 w-4 mr-2" />
              )}
              Verify with Nostr &amp; {confirmLabel}
            </Button>
          )}

          {hasSigner && hasPassword && (
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <Separator className="flex-1" />
              <span>or</span>
              <Separator className="flex-1" />
            </div>
          )}

          {hasPassword && (
            <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="step-up-password">Current password</Label>
                <Input
                  id="step-up-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isBusy}
                  placeholder="Enter your password to verify"
                />
              </div>
              <Button
                type="submit"
                variant={hasSigner ? 'outline' : destructive ? 'destructive' : 'default'}
                className="w-full"
                disabled={isBusy || !password}
              >
                {busyMode === 'password' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {confirmLabel}
              </Button>
            </form>
          )}

          {!hasSigner && !hasPassword && allowNostrStepUp && (
            <div className="space-y-3 rounded-lg border bg-muted/40 p-4 text-center">
              <p className="text-sm text-muted-foreground">
                Connect your Nostr signing key to verify this sensitive action.
              </p>
              <div className="flex justify-center">
                <LoginArea className="justify-center" />
              </div>
            </div>
          )}

          {!hasSigner && !hasPassword && !allowNostrStepUp && (
            <div className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
              This action must be verified with your password or an already-linked Nostr key. Set a
              password in the Password section first, then try linking your new key again.
            </div>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={isBusy}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
