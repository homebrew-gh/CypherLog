// NOTE: This file is stable and usually should not be modified.
// It is important that all functionality in this file is preserved, and should only be modified if explicitly requested.

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button.tsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import LoginDialog from './LoginDialog';
import { useLoggedInAccounts } from '@/hooks/useLoggedInAccounts';
import { useLoginActions } from '@/hooks/useLoginActions';
import { AccountSwitcher } from './AccountSwitcher';
import { cn } from '@/lib/utils';
import { AmberSigner } from '@/lib/capacitor/amberSignerPlugin';
import { useCapacitorAndroid } from '@/hooks/useCapacitorAndroid';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertTriangle } from 'lucide-react';

export interface LoginAreaProps {
  className?: string;
}

export function LoginArea({ className }: LoginAreaProps) {
  const { currentUser } = useLoggedInAccounts();
  const login = useLoginActions();
  const [loginDialogOpen, setLoginDialogOpen] = useState(false);
  const [amberBusy, setAmberBusy] = useState(false);
  const [amberErr, setAmberErr] = useState<string | null>(null);
  const [amberInstalled, setAmberInstalled] = useState<boolean | null>(null);
  const [androidSignInOpen, setAndroidSignInOpen] = useState(false);

  const isAndroidApp = useCapacitorAndroid();

  useEffect(() => {
    if (!isAndroidApp || currentUser) {
      setAmberInstalled(null);
      return;
    }
    let cancelled = false;
    AmberSigner.isAvailable()
      .then((r) => {
        if (!cancelled) setAmberInstalled(r.installed);
      })
      .catch(() => {
        if (!cancelled) setAmberInstalled(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAndroidApp, currentUser]);

  const handleLogin = () => {
    setLoginDialogOpen(false);
    setAndroidSignInOpen(false);
    setAmberErr(null);
  };

  const handleAmberDirect = async () => {
    setAmberErr(null);
    setAmberBusy(true);
    try {
      await login.amberAndroid();
      handleLogin();
    } catch (e: unknown) {
      setAmberErr(e instanceof Error ? e.message : 'Amber login failed');
    } finally {
      setAmberBusy(false);
    }
  };

  return (
    <div className={cn("inline-flex items-center justify-center", className)}>
      {currentUser ? (
        <AccountSwitcher
          onAddAccountClick={() => {
            setLoginDialogOpen(true);
          }}
        />
      ) : isAndroidApp ? (
        <div className="flex flex-col gap-2 w-full max-w-sm">
          {amberErr && !androidSignInOpen && (
            <Alert variant="destructive" className="py-2">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-xs">{amberErr}</AlertDescription>
            </Alert>
          )}
          <div className="flex gap-3 justify-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAndroidSignInOpen(true)}
              disabled={amberBusy}
              className="flex min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-4 py-2 font-medium"
            >
              <span className="truncate">Connect Amber</span>
            </Button>
          </div>

          <Dialog
            open={androidSignInOpen}
            onOpenChange={(open) => {
              if (!open && amberBusy) return;
              setAndroidSignInOpen(open);
            }}
          >
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Connect a Nostr signer</DialogTitle>
                <DialogDescription>
                  Sign in with Amber (NIP-55).
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-3 py-1">
                {amberErr && (
                  <Alert variant="destructive" className="py-2">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription className="text-xs">{amberErr}</AlertDescription>
                  </Alert>
                )}
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  CypherLog only asks Amber to sign a one-time NIP-98 sign-in event (kind 27235) to verify your account with your server.
                </div>
                <Button
                  type="button"
                  onClick={() => void handleAmberDirect()}
                  disabled={amberBusy || amberInstalled === false}
                  className="w-full rounded-full font-medium"
                >
                  {amberBusy ? 'Opening Amber…' : 'Connect Amber'}
                </Button>
                {amberInstalled === false && (
                  <p className="text-center text-xs text-muted-foreground px-1">
                    Install Amber (NIP-55) from F-Droid or GitHub.
                  </p>
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      ) : (
        <div className="flex flex-col gap-2 w-full max-w-sm">
          {typeof navigator !== 'undefined' &&
            /Android/i.test(navigator.userAgent) &&
            !isAndroidApp && (
              <p className="text-[11px] text-center text-muted-foreground px-1 leading-snug">
                Amber sign-in appears in the CypherLog Android app. In a browser, use an extension
                or remote signer (Nostr Connect).
              </p>
            )}
          <div className="flex gap-3 justify-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLoginDialogOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-full w-full font-medium"
            >
              <span className="truncate">Connect Nostr signer</span>
            </Button>
          </div>
        </div>
      )}

      <LoginDialog
        isOpen={loginDialogOpen}
        onClose={() => {
          setLoginDialogOpen(false);
        }}
        onLogin={handleLogin}
      />
    </div>
  );
}