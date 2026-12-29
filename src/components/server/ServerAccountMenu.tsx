/** The signed-in person's menu: who they are, which household, settings links, and signing out. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Bot, Check, ChevronDown, Home, Inbox, Lock, LogOut, Server, ShieldCheck, Users } from 'lucide-react';
import { useNostrLogin } from '@nostrify/react/login';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useDrafts } from '@/hooks/server/useDrafts';
import { isNativeApp } from '@/lib/api/server';
import { AppLock } from '@/lib/capacitor/appLockPlugin';

export function ServerAccountMenu() {
  const { profile, households, household, setHousehold, signOut, setServerUrl } = useServerSession();
  const { data: drafts = [] } = useDrafts();
  const { logins, removeLogin } = useNostrLogin();
  const native = isNativeApp();
  const [pinEnabled, setPinEnabled] = useState(false);

  const refreshLockState = () => {
    if (!native) return;
    void AppLock.getState()
      .then((state) => setPinEnabled(state.pinEnabled))
      .catch(() => {});
  };

  useEffect(() => {
    refreshLockState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native]);

  if (!profile) return null;

  const fullSignOut = async () => {
    await signOut();
    // The Nostr login was only the signer for the server's challenge; forget it too.
    for (const l of logins) removeLogin(l.id);
  };

  const initial = (profile.display_name || profile.username).slice(0, 1).toUpperCase();
  const hasDrafts = drafts.length > 0;

  return (
    <DropdownMenu onOpenChange={(open) => { if (open) refreshLockState(); }}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="relative gap-1 sm:gap-2 rounded-full pl-1 pr-1.5 sm:pr-3 h-9 shrink-0" aria-label="Account menu">
          <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-primary text-sm font-semibold">
            {initial}
            {hasDrafts && (
              <span
                className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-background"
                aria-label={`${drafts.length} pending drafts`}
              />
            )}
          </span>
          <span className="hidden sm:inline max-w-32 truncate text-sm">{household?.title}</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <div className="text-sm font-medium">{profile.display_name}</div>
          <div className="text-xs text-muted-foreground">@{profile.username}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">Household</DropdownMenuLabel>
        {households.map((h) => (
          <DropdownMenuItem key={h.slug} onClick={() => h.slug !== household?.slug && setHousehold(h.slug)}>
            <Home className="h-4 w-4 mr-2" />
            <span className="flex-1 truncate">{h.title}</span>
            {h.slug === household?.slug && <Check className="h-4 w-4 text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/household?tab=members">
            <Users className="h-4 w-4 mr-2" />
            <span className="flex-1">Household &amp; Members</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/household?tab=notifications">
            <Bell className="h-4 w-4 mr-2" />
            <span className="flex-1">Notifications</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/household?tab=drafts">
            <Inbox className="h-4 w-4 mr-2" />
            <span className="flex-1">Drafts</span>
            {hasDrafts && (
              <Badge variant="secondary" className="ml-2 text-[10px] px-1.5 py-0">
                {drafts.length}
              </Badge>
            )}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/household?tab=tokens">
            <Bot className="h-4 w-4 mr-2" />
            <span className="flex-1">API &amp; AI Tokens</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/household?tab=account">
            <ShieldCheck className="h-4 w-4 mr-2" />
            <span className="flex-1">Account &amp; Security</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {native && pinEnabled && (
          <DropdownMenuItem onClick={() => void AppLock.lockNow().catch(() => {})}>
            <Lock className="h-4 w-4 mr-2" />Lock app
          </DropdownMenuItem>
        )}
        {native && (
          <DropdownMenuItem onClick={() => setServerUrl(null)}>
            <Server className="h-4 w-4 mr-2" />Change server
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => void fullSignOut()}>
          <LogOut className="h-4 w-4 mr-2" />Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
