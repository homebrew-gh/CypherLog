/**
 * What the app shows until it has a server, a signed-in person and a household: the server
 * address (Android), sign-in (Nostr or password), finishing an invited account, or making a
 * first household.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ChevronDown, KeyRound, Loader2, LockKeyhole, Home, UserPlus } from 'lucide-react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/Logo';
import { AppFooter } from '@/components/AppFooter';
import { LoginArea } from '@/components/auth/LoginArea';
import { LoadingAnimation } from '@/components/LoadingAnimation';
import { ServerSetupFlow } from '@/components/server/ServerSetupFlow';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { nip19 } from 'nostr-tools';
import { ApiError, ServerUnreachableError } from '@/lib/api/client';
import { isNativeApp } from '@/lib/api/server';
import {
  acceptInvitation,
  acceptInvitationSignedIn,
  confirmPasswordReset,
  createHousehold,
  signInWithNostr,
  signInWithPassword,
} from '@/lib/api/session';

function explain(e: unknown): string {
  if (e instanceof ServerUnreachableError) return 'The server could not be reached. Check the address and your connection.';
  if (e instanceof ApiError) {
    if (e.status === 401) return 'That sign-in was not accepted.';
    if (e.status === 403) return e.code || 'This key has no account on this server. Ask the server admin for an invitation.';
    if (e.status === 429) return 'Too many attempts. Wait a minute and try again.';
    if (e.status === 409) return 'That name is taken.';
    if (e.code) return e.code;
  }
  return e instanceof Error ? e.message : 'Something went wrong.';
}

function Shell({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <div className="max-w-md mx-auto py-12">
      <div className="flex flex-col items-center text-center mb-8">
        <div className="inline-flex items-center justify-center w-24 h-24 rounded-3xl mb-5 overflow-hidden shadow-xl bg-white/80 dark:bg-[#3a3a3a]">
          <Logo className="h-24 w-24 object-cover" />
        </div>
        <h1 className="text-3xl font-bold text-theme-heading">CypherLog</h1>
      </div>
      <Card className="border-border shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">{icon}{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
    </div>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <Alert variant="destructive">
      <AlertTriangle className="h-4 w-4" />
      <AlertDescription>{text}</AlertDescription>
    </Alert>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInWithPassword(username.trim(), password);
      onDone();
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="username">Username</Label>
        <Input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <ErrorLine text={error} />
      <Button type="submit" className="w-full" disabled={busy || !username || !password}>
        {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <LockKeyhole className="h-4 w-4 mr-2" />}
        Sign in
      </Button>
    </form>
  );
}

/** An invited Nostr key's first sign-in: pick the account's name. */
function FinishAccount({ ticket, onDone }: { ticket: string; onDone: () => void }) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await acceptInvitation({ signupTicket: ticket, username: username.trim().toLowerCase(), displayName: displayName.trim() || username.trim() });
      onDone();
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell icon={<KeyRound className="h-5 w-5 text-primary" />} title="Finish your account" description="You were invited. Choose how you'll appear to your household.">
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="new-username">Username</Label>
          <Input id="new-username" autoCapitalize="none" placeholder="lowercase letters, digits, - or _" value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="display-name">Display name</Label>
          <Input id="display-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        <ErrorLine text={error} />
        <Button type="submit" className="w-full" disabled={busy || !username}>
          {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Join
        </Button>
      </form>
    </Shell>
  );
}

function SignIn() {
  const { refresh, serverUrl } = useServerSession();
  const { user } = useCurrentUser();
  const native = isNativeApp();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);
  const [nostrOpen, setNostrOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [changingServer, setChangingServer] = useState(false);
  const tried = useRef<string | null>(null);

  const nostrSignIn = async () => {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const r = await signInWithNostr(user.signer);
      if (r.kind === 'needs_profile') setTicket(r.ticket);
      else await refresh();
    } catch (e) {
      // Name the key that signed, so a mix-up between signer accounts is easy to spot.
      const npub = nip19.npubEncode(user.pubkey);
      setError(
        e instanceof ApiError && e.status === 403 && e.code !== 'forbidden'
          ? `This key (${npub.slice(0, 12)}…${npub.slice(-6)}) has no account on this server. Ask the server admin for an invitation, or sign in with the key the account was made for.`
          : explain(e),
      );
    } finally {
      setBusy(false);
    }
  };

  // A Nostr login just added in this screen goes straight on to the server's challenge.
  useEffect(() => {
    if (user && tried.current !== user.pubkey) {
      tried.current = user.pubkey;
      setNostrOpen(true);
      void nostrSignIn();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.pubkey]);

  if (ticket) return <FinishAccount ticket={ticket} onDone={() => void refresh()} />;
  if (changingServer) {
    return (
      <ServerSetupFlow
        mode="change-server"
        onDone={() => setChangingServer(false)}
        onCancel={() => setChangingServer(false)}
      />
    );
  }

  return (
    <Shell
      icon={<LockKeyhole className="h-5 w-5 text-primary" />}
      title="Sign in"
      description={
        native
          ? 'Use the username and password you saved when you set up CypherLog.'
          : 'Sign in with your username and password.'
      }
    >
      <PasswordForm onDone={() => void refresh()} />

      <div className="pt-2 border-t border-border space-y-2">
        <Collapsible open={nostrOpen} onOpenChange={setNostrOpen}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="w-full flex items-center justify-between py-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <span>Use a Nostr key instead</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${nostrOpen ? 'rotate-180' : ''}`} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-3 pt-2">
            {user ? (
              <Button variant="outline" className="w-full" onClick={() => void nostrSignIn()} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <KeyRound className="h-4 w-4 mr-2" />}
                Sign in with Nostr
              </Button>
            ) : (
              <div className="flex justify-center">
                <LoginArea className="justify-center w-full" />
              </div>
            )}
            {user && (
              <div className="flex justify-center">
                <LoginArea className="max-w-60" />
              </div>
            )}
            <ErrorLine text={error} />
          </CollapsibleContent>
        </Collapsible>

        <Collapsible open={helpOpen} onOpenChange={setHelpOpen}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="w-full flex items-center justify-between py-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <span>Can’t sign in?</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${helpOpen ? 'rotate-180' : ''}`} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-1.5">
            <p className="text-xs text-muted-foreground leading-relaxed">
              On your server, stop CypherLog, run Reset an Account, start it again and open the link
              it gives you.
            </p>
          </CollapsibleContent>
        </Collapsible>
      </div>

      {native && serverUrl && (
        <div className="pt-2 border-t border-border flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="font-mono truncate">{serverUrl}</span>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs shrink-0"
            onClick={() => setChangingServer(true)}
          >
            Change server
          </Button>
        </div>
      )}
    </Shell>
  );
}

function FirstHousehold() {
  const { refresh, profile } = useServerSession();
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const slug = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'home';
    setBusy(true);
    setError(null);
    try {
      await createHousehold(slug, title.trim() || 'Home');
      await refresh();
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell icon={<Home className="h-5 w-5 text-primary" />} title={`Welcome${profile ? `, ${profile.display_name}` : ''}`} description="You're not in a household yet. Start one, or ask a member to invite you.">
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="household-title">Household name</Label>
          <Input id="household-title" placeholder="The Lake House" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <ErrorLine text={error} />
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Create household
        </Button>
      </form>
    </Shell>
  );
}

function Unreachable() {
  const { refresh } = useServerSession();
  const [changingServer, setChangingServer] = useState(false);

  if (changingServer) {
    return (
      <ServerSetupFlow
        mode="change-server"
        onDone={() => setChangingServer(false)}
        onCancel={() => setChangingServer(false)}
      />
    );
  }

  return (
    <Shell icon={<AlertTriangle className="h-5 w-5 text-destructive" />} title="Can't reach your server" description="Your records are on your server, and it isn't answering right now.">
      <Button className="w-full" onClick={() => void refresh()}>Try again</Button>
      {isNativeApp() && (
        <Button variant="outline" className="w-full" onClick={() => setChangingServer(true)}>
          Change server
        </Button>
      )}
    </Shell>
  );
}

/**
 * `/reset-password#token=…`: the one-time link from "Reset an Account" (StartOS) or
 * `cypherlog reclaim`. Sets a new password; every session of the account was already ended.
 */
function StandalonePage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg">
      <main className="flex-1 container mx-auto px-4">{children}</main>
      <AppFooter compact />
    </div>
  );
}

export function ResetPasswordPage() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== again) return setError("The two passwords don't match.");
    setBusy(true);
    setError(null);
    try {
      await confirmPasswordReset(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 400 ? 'This link has expired or was already used. Ask for a new one.' : explain(err));
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <StandalonePage>
        <Shell icon={<LockKeyhole className="h-5 w-5 text-primary" />} title="Reset link incomplete" description="Open the whole link you were given, including everything after the #.">
          <Button className="w-full" onClick={() => window.location.assign('/')}>Go to sign-in</Button>
        </Shell>
      </StandalonePage>
    );
  }
  if (done) {
    return (
      <StandalonePage>
        <Shell icon={<LockKeyhole className="h-5 w-5 text-primary" />} title="Password set" description="Sign in with your username and the new password.">
          <Button className="w-full" onClick={() => window.location.assign('/')}>Go to sign-in</Button>
        </Shell>
      </StandalonePage>
    );
  }
  return (
    <StandalonePage>
      <Shell icon={<LockKeyhole className="h-5 w-5 text-primary" />} title="Set a new password" description="This link works once. Your account was signed out everywhere when it was made.">
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-password-again">Again</Label>
            <Input id="new-password-again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          </div>
          <ErrorLine text={error} />
          <Button type="submit" className="w-full" disabled={busy || !password}>
            {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Set password
          </Button>
        </form>
      </Shell>
    </StandalonePage>
  );
}

/**
 * `/invite#token=…`: accept a household invitation link while signed in or while creating a new
 * username/password account.
 */
export function AcceptInvitePage() {
  const session = useServerSession();
  const navigate = useNavigate();
  const token = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!token) {
    return (
      <StandalonePage>
        <Shell icon={<UserPlus className="h-5 w-5 text-primary" />} title="Invitation link incomplete" description="Open the full invitation link you were given, including everything after the #.">
          <Button className="w-full" onClick={() => navigate('/')}>Go to CypherLog</Button>
        </Shell>
      </StandalonePage>
    );
  }

  if (session.status === 'no-server') {
    return (
      <StandalonePage>
        <ServerSetupFlow mode="first-run" />
      </StandalonePage>
    );
  }

  if (session.status === 'loading') {
    return (
      <StandalonePage>
        <LoadingAnimation size="md" message="Checking invitation..." />
      </StandalonePage>
    );
  }

  if (session.status === 'unreachable') {
    return (
      <StandalonePage>
        <Unreachable />
      </StandalonePage>
    );
  }

  if (session.status === 'signed-in') {
    const handleJoin = async () => {
      setBusy(true);
      setError(null);
      try {
        const res = await acceptInvitationSignedIn(token);
        await session.refresh();
        if (res.household) session.setHousehold(res.household);
        navigate('/');
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setError('This invitation has expired, was revoked, or was already used.');
        } else if (err instanceof ApiError && err.isConflict) {
          setError('You are already a member of this household.');
        } else {
          setError(explain(err));
        }
      } finally {
        setBusy(false);
      }
    };

    return (
      <StandalonePage>
        <Shell
          icon={<UserPlus className="h-5 w-5 text-primary" />}
          title="Accept Household Invitation"
          description={`Signed in as ${session.profile?.display_name || session.profile?.username}. Join this household to access its shared records.`}
        >
          <ErrorLine text={error} />
          <Button className="w-full" onClick={() => void handleJoin()} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Accept &amp; Join Household
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => navigate('/')} disabled={busy}>
            Cancel
          </Button>
        </Shell>
      </StandalonePage>
    );
  }

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return setError('Choose a username.');
    if (password.length < 8) return setError('Use a password with at least 8 characters.');
    if (password !== again) return setError("The two passwords don't match.");
    setBusy(true);
    setError(null);
    try {
      const res = await acceptInvitation({
        token,
        username: username.trim().toLowerCase(),
        displayName: displayName.trim() || username.trim(),
        password,
      });
      await session.refresh();
      if (res.household) session.setHousehold(res.household);
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError('This invitation has expired, was revoked, or was already used.');
      } else if (err instanceof ApiError && err.isConflict) {
        setError('That username is already taken.');
      } else {
        setError(explain(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <StandalonePage>
      <Shell
        icon={<UserPlus className="h-5 w-5 text-primary" />}
        title="Accept Invitation"
        description="Create your account to join the household."
      >
        <form onSubmit={(e) => void handleSignup(e)} className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="invite-username">Username</Label>
            <Input
              id="invite-username"
              autoCapitalize="none"
              autoComplete="username"
              placeholder="lowercase letters, digits, - or _"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-display-name">Display name</Label>
            <Input
              id="invite-display-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-password">Password</Label>
            <Input
              id="invite-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-password-again">Confirm password</Label>
            <Input
              id="invite-password-again"
              type="password"
              autoComplete="new-password"
              value={again}
              onChange={(e) => setAgain(e.target.value)}
              disabled={busy}
            />
          </div>
          <ErrorLine text={error} />
          <Button type="submit" className="w-full" disabled={busy || !username || !password}>
            {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Create Account &amp; Join
          </Button>
        </form>
      </Shell>
    </StandalonePage>
  );
}

/** Renders `children` only once there is a server, a signed-in person and a household. */
export function ServerGate({ children }: { children: ReactNode }) {
  const s = useServerSession();
  switch (s.status) {
    case 'no-server':
      return <ServerSetupFlow mode="first-run" />;
    case 'loading':
      return <LoadingAnimation size="md" message="Connecting to your server..." />;
    case 'unreachable':
      return <Unreachable />;
    case 'signed-out':
      return <SignIn />;
    case 'signed-in':
      return s.household ? <>{children}</> : <FirstHousehold />;
  }
}
