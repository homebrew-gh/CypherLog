/** The signed-in person's menu: who they are, which household, and signing out. */
import { Check, ChevronDown, Home, LogOut, Server } from 'lucide-react';
import { useNostrLogin } from '@nostrify/react/login';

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
import { isNativeApp } from '@/lib/api/server';

export function ServerAccountMenu() {
  const { profile, households, household, setHousehold, signOut, setServerUrl } = useServerSession();
  const { logins, removeLogin } = useNostrLogin();
  if (!profile) return null;

  const fullSignOut = async () => {
    await signOut();
    // The Nostr login was only the signer for the server's challenge; forget it too.
    for (const l of logins) removeLogin(l.id);
  };

  const initial = (profile.display_name || profile.username).slice(0, 1).toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="gap-2 rounded-full pl-1 pr-3 h-9" aria-label="Account menu">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/15 text-primary text-sm font-semibold">{initial}</span>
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
        {isNativeApp() && (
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
