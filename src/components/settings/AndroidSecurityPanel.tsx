import { useCallback, useEffect, useState } from 'react';
import {
  Fingerprint,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Shield,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/hooks/useToast';
import {
  AppLock,
  type AppLockState,
  type LockTimeoutSeconds,
  type MaxFailedAttempts,
} from '@/lib/capacitor/appLockPlugin';

const TIMEOUT_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: 'Immediately' },
  { value: '60', label: '1 minute' },
  { value: '300', label: '5 minutes' },
  { value: '900', label: '15 minutes' },
];

const WIPE_OPTIONS: { value: string; label: string }[] = [
  { value: '5', label: '5 attempts' },
  { value: '10', label: '10 attempts' },
  { value: '0', label: 'Never' },
];

const PIN_PATTERN = /^[0-9]{4,8}$/;

function sanitizeDigits(value: string): string {
  return value.replace(/[^0-9]/g, '').slice(0, 8);
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message?: unknown }).message ?? '').trim();
    if (msg) return msg;
  }
  return fallback;
}

export function AndroidSecurityPanel() {
  const [state, setState] = useState<AppLockState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Setup PIN form state
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  // Change / Disable PIN inline panels
  const [activeForm, setActiveForm] = useState<'none' | 'change' | 'disable'>('none');
  const [currentPin, setCurrentPin] = useState('');
  const [changeNewPin, setChangeNewPin] = useState('');
  const [changeConfirmPin, setChangeConfirmPin] = useState('');

  const loadState = useCallback(async () => {
    try {
      const next = await AppLock.getState();
      setState(next);
    } catch {
      toast({
        title: 'Could not load security settings',
        description: 'Unable to read Android App Lock status.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadState();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [loadState]);

  const resetForms = () => {
    setNewPin('');
    setConfirmPin('');
    setCurrentPin('');
    setChangeNewPin('');
    setChangeConfirmPin('');
    setActiveForm('none');
  };

  const handleSetupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!PIN_PATTERN.test(newPin)) {
      toast({
        title: 'Invalid PIN',
        description: 'Enter a 4 to 8 digit PIN (6+ digits recommended).',
        variant: 'destructive',
      });
      return;
    }
    if (newPin !== confirmPin) {
      toast({
        title: 'PINs do not match',
        description: 'Please enter the same PIN in both fields.',
        variant: 'destructive',
      });
      return;
    }

    setBusy(true);
    try {
      const updated = await AppLock.setupPin({ pin: newPin });
      setState(updated);
      resetForms();
      toast({
        title: 'PIN lock enabled',
        description: 'Your local session and offline cache are now encrypted with your PIN.',
      });
    } catch (err) {
      toast({
        title: 'Could not enable PIN lock',
        description: getErrorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPin) {
      toast({
        title: 'Current PIN required',
        description: 'Enter your current PIN to set a new one.',
        variant: 'destructive',
      });
      return;
    }
    if (!PIN_PATTERN.test(changeNewPin)) {
      toast({
        title: 'Invalid new PIN',
        description: 'Enter a 4 to 8 digit PIN (6+ digits recommended).',
        variant: 'destructive',
      });
      return;
    }
    if (changeNewPin !== changeConfirmPin) {
      toast({
        title: 'PINs do not match',
        description: 'Please confirm your new PIN.',
        variant: 'destructive',
      });
      return;
    }

    setBusy(true);
    try {
      const updated = await AppLock.changePin({
        currentPin,
        newPin: changeNewPin,
      });
      setState(updated);
      resetForms();
      toast({
        title: 'PIN updated',
        description: 'Your local vault key has been re-wrapped with your new PIN.',
      });
    } catch (err) {
      toast({
        title: 'Could not change PIN',
        description: getErrorMessage(err, 'Check your current PIN and try again.'),
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDisablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPin) {
      toast({
        title: 'Current PIN required',
        description: 'Enter your current PIN to turn off App Lock.',
        variant: 'destructive',
      });
      return;
    }

    setBusy(true);
    try {
      const updated = await AppLock.disablePin({ currentPin });
      setState(updated);
      resetForms();
      toast({
        title: 'PIN lock disabled',
        description: 'Your local vault is now protected by the Android device key only.',
      });
    } catch (err) {
      toast({
        title: 'Could not disable PIN lock',
        description: getErrorMessage(err, 'Check your current PIN and try again.'),
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBiometric = async (enabled: boolean) => {
    setBusy(true);
    try {
      const updated = await AppLock.setBiometricEnabled({ enabled });
      setState(updated);
      toast({
        title: enabled ? 'Biometric unlock enabled' : 'Biometric unlock disabled',
      });
    } catch (err) {
      toast({
        title: 'Could not update biometric setting',
        description: getErrorMessage(err, 'Biometric unlock was cancelled or unavailable.'),
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSettings = async (patch: {
    lockTimeoutSeconds?: LockTimeoutSeconds;
    screenPrivacy?: boolean;
    maxFailedAttempts?: MaxFailedAttempts;
  }) => {
    setBusy(true);
    try {
      const updated = await AppLock.updateSettings(patch);
      setState(updated);
    } catch (err) {
      toast({
        title: 'Could not save setting',
        description: getErrorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLockNow = async () => {
    try {
      await AppLock.lockNow();
    } catch {
      toast({
        title: 'Could not lock app',
        description: 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-10 text-muted-foreground gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-sm">Loading App Lock status...</span>
        </CardContent>
      </Card>
    );
  }

  if (!state) {
    return null;
  }

  return (
    <div className="space-y-4">
      <Alert className={state.pinEnabled ? 'border-emerald-500/40 bg-emerald-500/5' : undefined}>
        {state.pinEnabled ? (
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
        ) : (
          <Shield className="h-4 w-4" />
        )}
        <AlertTitle>
          {state.pinEnabled ? 'PIN-Encrypted Vault Active' : 'Device-Encrypted (No PIN)'}
        </AlertTitle>
        <AlertDescription>
          {state.pinEnabled
            ? 'Your session token, server address, and offline household cache are encrypted at rest with a key derived from your PIN.'
            : 'Local data is encrypted with your Android device key only. Set a PIN to lock the app and remove the device key from disk.'}
        </AlertDescription>
      </Alert>

      {!state.pinEnabled ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4" />
              Set up App PIN
            </CardTitle>
            <CardDescription>
              Choose a 4 to 8 digit PIN (6+ digits recommended). This PIN is separate from your phone&apos;s passcode and cannot be recovered if forgotten.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSetupPin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="app-lock-new-pin">New PIN</Label>
                <Input
                  id="app-lock-new-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  placeholder="6+ digits recommended"
                  value={newPin}
                  onChange={(e) => setNewPin(sanitizeDigits(e.target.value))}
                  disabled={busy}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="app-lock-confirm-pin">Confirm PIN</Label>
                <Input
                  id="app-lock-confirm-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  placeholder="Re-enter PIN"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(sanitizeDigits(e.target.value))}
                  disabled={busy}
                />
              </div>
              <Button type="submit" disabled={busy} className="w-full sm:w-auto gap-2">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <Lock className="h-4 w-4" />
                Enable PIN Lock
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lock className="h-4 w-4" />
                App Lock Controls
              </CardTitle>
              <CardDescription>
                Lock Cypher Log immediately, rotate your PIN, or return to device-key encryption.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={() => void handleLockNow()}
                  disabled={busy}
                  className="gap-2"
                >
                  <Lock className="h-4 w-4" />
                  Lock now
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCurrentPin('');
                    setChangeNewPin('');
                    setChangeConfirmPin('');
                    setActiveForm(activeForm === 'change' ? 'none' : 'change');
                  }}
                  disabled={busy}
                  className="gap-2"
                >
                  <KeyRound className="h-4 w-4" />
                  Change PIN
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCurrentPin('');
                    setActiveForm(activeForm === 'disable' ? 'none' : 'disable');
                  }}
                  disabled={busy}
                  className="gap-2 text-destructive hover:text-destructive"
                >
                  <ShieldOff className="h-4 w-4" />
                  Turn off PIN
                </Button>
              </div>

              {activeForm === 'change' && (
                <form onSubmit={handleChangePin} className="space-y-3 rounded-lg border border-border p-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="app-lock-current-change">Current PIN</Label>
                    <Input
                      id="app-lock-current-change"
                      type="password"
                      inputMode="numeric"
                      autoComplete="current-password"
                      value={currentPin}
                      onChange={(e) => setCurrentPin(sanitizeDigits(e.target.value))}
                      disabled={busy}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="app-lock-new-change">New PIN</Label>
                    <Input
                      id="app-lock-new-change"
                      type="password"
                      inputMode="numeric"
                      autoComplete="new-password"
                      placeholder="4 to 8 digits"
                      value={changeNewPin}
                      onChange={(e) => setChangeNewPin(sanitizeDigits(e.target.value))}
                      disabled={busy}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="app-lock-confirm-change">Confirm new PIN</Label>
                    <Input
                      id="app-lock-confirm-change"
                      type="password"
                      inputMode="numeric"
                      autoComplete="new-password"
                      value={changeConfirmPin}
                      onChange={(e) => setChangeConfirmPin(sanitizeDigits(e.target.value))}
                      disabled={busy}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={busy}>
                      {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Save new PIN
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={resetForms} disabled={busy}>
                      Cancel
                    </Button>
                  </div>
                </form>
              )}

              {activeForm === 'disable' && (
                <form onSubmit={handleDisablePin} className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4">
                  <p className="text-sm text-muted-foreground">
                    Enter your current PIN to turn off App Lock and re-wrap your vault with the Android device key.
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="app-lock-current-disable">Current PIN</Label>
                    <Input
                      id="app-lock-current-disable"
                      type="password"
                      inputMode="numeric"
                      autoComplete="current-password"
                      value={currentPin}
                      onChange={(e) => setCurrentPin(sanitizeDigits(e.target.value))}
                      disabled={busy}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" variant="destructive" disabled={busy}>
                      {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                      Disable PIN
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={resetForms} disabled={busy}>
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Protection Preferences</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <Label htmlFor="app-lock-biometric" className="flex items-center gap-2">
                    <Fingerprint className="h-4 w-4" />
                    Biometric unlock
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {state.biometricAvailable
                      ? 'Use strong fingerprint or face authentication instead of typing your PIN. Your PIN remains the fallback.'
                      : 'Strong biometric authentication is not available or not enrolled on this device.'}
                  </p>
                </div>
                <Switch
                  id="app-lock-biometric"
                  checked={state.biometricEnabled}
                  disabled={busy || (!state.biometricAvailable && !state.biometricEnabled)}
                  onCheckedChange={(checked) => void handleToggleBiometric(checked)}
                />
              </div>

              <Separator />

              <div className="space-y-2">
                <Label htmlFor="app-lock-timeout">Auto-lock timeout</Label>
                <Select
                  value={String(state.lockTimeoutSeconds)}
                  onValueChange={(value) =>
                    void handleUpdateSettings({
                      lockTimeoutSeconds: Number(value) as LockTimeoutSeconds,
                    })
                  }
                  disabled={busy}
                >
                  <SelectTrigger id="app-lock-timeout">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMEOUT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  How long Cypher Log stays unlocked after switching away from the app.
                </p>
              </div>

              <Separator />

              <div className="flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <Label htmlFor="app-lock-screen-privacy">
                    Hide app preview &amp; block screenshots
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Applies Android FLAG_SECURE so Recents thumbnails are blanked and screenshots are blocked.
                  </p>
                </div>
                <Switch
                  id="app-lock-screen-privacy"
                  checked={state.screenPrivacy}
                  disabled={busy}
                  onCheckedChange={(checked) =>
                    void handleUpdateSettings({ screenPrivacy: checked })
                  }
                />
              </div>

              <Separator />

              <div className="space-y-2">
                <Label htmlFor="app-lock-wipe">Wipe local data after failed attempts</Label>
                <Select
                  value={String(state.maxFailedAttempts)}
                  onValueChange={(value) =>
                    void handleUpdateSettings({
                      maxFailedAttempts: Number(value) as MaxFailedAttempts,
                    })
                  }
                  disabled={busy}
                >
                  <SelectTrigger id="app-lock-wipe">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WIPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Clears only the local session and offline cache on this phone. Your household records remain safe on your server.
                </p>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Background Daily Reminders</AlertTitle>
        <AlertDescription>
          When Android Daily Reminders are enabled, a separate Android Keystore-encrypted session copy allows background checks while locked, and notification details are redacted on the lock screen. Disable Daily Reminders if you want zero background credentials outside the PIN vault.
        </AlertDescription>
      </Alert>
    </div>
  );
}
