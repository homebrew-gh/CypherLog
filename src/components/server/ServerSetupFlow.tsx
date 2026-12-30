import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ExternalLink,
  Loader2,
  QrCode,
  Server,
  ShieldAlert,
} from 'lucide-react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/Logo';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { isNativeApp } from '@/lib/api/server';
import {
  ONBOARDING_ERRORS,
  parseServerAddress,
  probeServerHealth,
} from '@/lib/api/serverOnboarding';
import { ServerOnboarding } from '@/lib/capacitor/serverOnboardingPlugin';

export const ONBOARDING_PROGRESS_KEY = 'cypherlog:onboarding-progress';
const GET_STARTED_URL = 'https://scrappletown.com/get-started';
const PHONE_ROOT_CA_URL = 'https://scrappletown.com/start9/#root-ca';

type SetupStep = 'welcome' | 'find' | 'certificate';

interface SavedProgress {
  step: SetupStep;
  pendingAddress: string | null;
}

function loadProgress(): SavedProgress | null {
  try {
    const raw = localStorage.getItem(ONBOARDING_PROGRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    if (
      parsed.step !== 'welcome' &&
      parsed.step !== 'find' &&
      parsed.step !== 'certificate'
    ) {
      return null;
    }
    return {
      step: parsed.step,
      pendingAddress: typeof parsed.pendingAddress === 'string' ? parsed.pendingAddress : null,
    };
  } catch {
    return null;
  }
}

function saveProgress(progress: SavedProgress): void {
  try {
    localStorage.setItem(ONBOARDING_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Storage unavailable: keep state in memory.
  }
}

function clearProgress(): void {
  try {
    localStorage.removeItem(ONBOARDING_PROGRESS_KEY);
  } catch {
    // Ignore storage errors.
  }
}

function SetupShell({
  embedded,
  icon,
  title,
  description,
  children,
}: {
  embedded?: boolean;
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  if (embedded) {
    return (
      <div className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold flex items-center gap-2">
            {icon}
            {title}
          </h3>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {children}
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-10 sm:py-12">
      <div className="flex flex-col items-center text-center mb-8">
        <div className="inline-flex items-center justify-center w-24 h-24 rounded-3xl mb-5 overflow-hidden shadow-xl bg-white/80 dark:bg-[#3a3a3a]">
          <Logo className="h-24 w-24 object-cover" />
        </div>
        <h1 className="text-3xl font-bold text-theme-heading">CypherLog</h1>
      </div>
      <Card className="border-border shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {icon}
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
    </div>
  );
}

export interface ServerSetupFlowProps {
  mode: 'first-run' | 'change-server';
  embedded?: boolean;
  onDone?: (url: string) => void;
  onCancel?: () => void;
}

export function ServerSetupFlow({
  mode,
  embedded = false,
  onDone,
  onCancel,
}: ServerSetupFlowProps) {
  const { changeServerAddress } = useServerSession();
  const native = isNativeApp();

  const initial = mode === 'first-run' ? loadProgress() : null;
  const [step, setStep] = useState<SetupStep>(() => {
    if (mode === 'change-server') return 'find';
    if (initial?.step === 'certificate' && !initial.pendingAddress) return 'find';
    return initial?.step ?? 'welcome';
  });
  const [pendingAddress, setPendingAddress] = useState<string | null>(
    () => initial?.pendingAddress ?? null,
  );
  const [showManual, setShowManual] = useState(false);
  const [manualValue, setManualValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mode !== 'first-run') return;
    saveProgress({ step, pendingAddress });
  }, [mode, step, pendingAddress]);

  const handleScan = async () => {
    setError(null);
    if (!native) {
      setShowManual(true);
      setError('Camera QR scanning is available in the CypherLog Android app. Type the address below.');
      return;
    }
    setBusy(true);
    try {
      const res = await ServerOnboarding.scanQrCode();
      if (res.status === 'cancelled') return;
      if (res.status === 'denied') {
        setShowManual(true);
        setError('Camera permission was not granted. Type the server address instead.');
        return;
      }
      if (res.status === 'wireguard') {
        setError(ONBOARDING_ERRORS.wireguard);
        return;
      }
      const parsed = parseServerAddress(res.value, 'scan');
      if (parsed.kind === 'wireguard') {
        setError(ONBOARDING_ERRORS.wireguard);
        return;
      }
      if (parsed.kind === 'not_address') {
        setError(ONBOARDING_ERRORS.not_address);
        return;
      }
      setPendingAddress(parsed.url);
    } catch {
      setError(ONBOARDING_ERRORS.not_address);
    } finally {
      setBusy(false);
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseServerAddress(manualValue, 'manual');
    if (parsed.kind === 'wireguard') {
      setError(ONBOARDING_ERRORS.wireguard);
      return;
    }
    if (parsed.kind === 'not_address') {
      setError(ONBOARDING_ERRORS.not_address);
      return;
    }
    setPendingAddress(parsed.url);
  };

  const handleConnect = async () => {
    if (!pendingAddress) return;
    setBusy(true);
    setError(null);
    try {
      const res = await probeServerHealth(pendingAddress);
      if (res.status === 'ok') {
        if (mode === 'first-run') clearProgress();
        changeServerAddress(pendingAddress);
        onDone?.(pendingAddress);
        return;
      }
      if (res.status === 'cert_untrusted') {
        setError(ONBOARDING_ERRORS.cert_untrusted);
        setStep('certificate');
        return;
      }
      setError(ONBOARDING_ERRORS[res.status]);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenSecuritySettings = async () => {
    if (!native) return;
    try {
      await ServerOnboarding.openSecuritySettings();
    } catch {
      // Ignore if settings intent cannot be opened on this device.
    }
  };

  if (step === 'welcome' && mode === 'first-run') {
    return (
      <SetupShell
        embedded={embedded}
        icon={<Server className="h-5 w-5 text-primary" />}
        title="Welcome"
        description="Your home, vehicles, pets, maintenance and projects, on a server you own."
      >
        <p className="text-sm text-muted-foreground">
          CypherLog keeps your records on a server you own, so set that up first.
        </p>
        <div className="space-y-2 pt-1">
          <Button className="w-full" onClick={() => setStep('find')}>
            My server is ready
          </Button>
          <Button variant="outline" className="w-full" asChild>
            <a href={GET_STARTED_URL} target="_blank" rel="noopener noreferrer">
              Show me how
              <ExternalLink className="h-4 w-4 ml-2" />
            </a>
          </Button>
        </div>
      </SetupShell>
    );
  }

  if (step === 'certificate' && pendingAddress) {
    return (
      <SetupShell
        embedded={embedded}
        icon={<ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
        title="Trust your server’s certificate"
        description={pendingAddress}
      >
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{ONBOARDING_ERRORS.cert_untrusted}</AlertDescription>
        </Alert>
        <ol className="text-sm text-muted-foreground space-y-1.5 list-decimal list-inside">
          <li>Download your StartOS server’s Root CA certificate onto this phone.</li>
          <li>Open Android security settings and install it as a CA certificate.</li>
          <li>Return here and tap Try again.</li>
        </ol>
        <a
          href={PHONE_ROOT_CA_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
        >
          Phone certificate guide
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        {error && error !== ONBOARDING_ERRORS.cert_untrusted && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="space-y-2 pt-1">
          {native && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => void handleOpenSecuritySettings()}
            >
              Open Android security settings
            </Button>
          )}
          <Button
            type="button"
            className="w-full"
            disabled={busy}
            onClick={() => void handleConnect()}
          >
            {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Try again
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            disabled={busy}
            onClick={() => {
              setError(null);
              setStep('find');
            }}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </div>
      </SetupShell>
    );
  }

  return (
    <SetupShell
      embedded={embedded}
      icon={<Server className="h-5 w-5 text-primary" />}
      title={mode === 'change-server' ? 'Change server address' : 'Find your server'}
      description={
        pendingAddress
          ? 'Confirm this address before connecting.'
          : 'In StartOS, open CypherLog, choose Interfaces and click QR next to the address.'
      }
    >
      {pendingAddress ? (
        <div className="space-y-4">
          <div className="rounded-lg border bg-muted/40 p-3 space-y-1">
            <p className="text-sm font-medium text-foreground break-words">
              Connect to <span className="font-mono break-words">{pendingAddress}</span>?
            </p>
            {mode === 'change-server' && (
              <p className="text-xs text-muted-foreground">
                Your offline records and unsent changes stay on this phone. You will be asked to sign
                in again.
              </p>
            )}
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="space-y-2">
            <Button
              type="button"
              className="w-full"
              disabled={busy}
              onClick={() => void handleConnect()}
            >
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Connect
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              disabled={busy}
              onClick={() => {
                setError(null);
                setPendingAddress(null);
              }}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <Button
            type="button"
            className="w-full"
            disabled={busy}
            onClick={() => void handleScan()}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <QrCode className="h-4 w-4 mr-2" />
            )}
            Scan the code
          </Button>

          {!showManual ? (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={busy}
              onClick={() => {
                setError(null);
                setShowManual(true);
              }}
            >
              Type the address instead
            </Button>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-3 pt-1">
              <div className="space-y-2">
                <Label htmlFor="server-url">Server address</Label>
                <Input
                  id="server-url"
                  name="server-url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="url"
                  placeholder="https://cypherlog.example.local"
                  value={manualValue}
                  onChange={(e) => setManualValue(e.target.value)}
                />
              </div>
              <Button type="submit" variant="outline" className="w-full" disabled={busy || !manualValue.trim()}>
                Continue
              </Button>
            </form>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {(mode === 'first-run' || onCancel) && (
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              disabled={busy}
              onClick={() => {
                setError(null);
                if (onCancel) onCancel();
                else setStep('welcome');
              }}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          )}
        </div>
      )}
    </SetupShell>
  );
}
