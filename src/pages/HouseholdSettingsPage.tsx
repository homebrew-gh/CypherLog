import { useSearchParams } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import { Bell, Bot, Inbox, Settings2, ShieldCheck, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DetailPageGate, DetailPageShell } from '@/components/detail/DetailPageShell';
import { HouseholdMembersTab } from '@/components/server/HouseholdMembersTab';
import { NotificationsTab } from '@/components/server/NotificationsTab';
import { DraftsInboxTab } from '@/components/server/DraftsInboxTab';
import { TokensTab } from '@/components/server/TokensTab';
import { AccountSecurityTab } from '@/components/server/AccountSecurityTab';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useDrafts } from '@/hooks/server/useDrafts';

type SettingsTab = 'members' | 'notifications' | 'drafts' | 'tokens' | 'account';

const VALID_TABS = new Set<string>(['members', 'notifications', 'drafts', 'tokens', 'account']);

function HouseholdSettingsContent() {
  const { household } = useServerSession();
  const { data: drafts = [] } = useDrafts();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const activeTab: SettingsTab = rawTab && VALID_TABS.has(rawTab) ? (rawTab as SettingsTab) : 'members';

  useSeoMeta({
    title: 'Household & Server - Cypher Log',
    description:
      'Manage household members, notifications, pending drafts, AI/API tokens, and account security.',
  });

  const handleTabChange = (next: string) => {
    const updated = new URLSearchParams(searchParams);
    updated.set('tab', next);
    setSearchParams(updated, { replace: true });
  };

  return (
    <DetailPageShell
      backTo="/"
      backLabel="Back to Home"
      icon={
        <div className="p-2 rounded-lg bg-primary/10">
          <Settings2 className="h-6 w-6 text-primary" />
        </div>
      }
      title="Household & Server"
      subtitle={household?.title}
    >
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <TabsList className="flex flex-wrap sm:inline-flex h-auto w-full sm:w-auto gap-1 p-1">
          <TabsTrigger value="members" className="gap-1.5 flex-1 sm:flex-none">
            <Users className="h-4 w-4 shrink-0" />
            <span>Members</span>
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-1.5 flex-1 sm:flex-none">
            <Bell className="h-4 w-4 shrink-0" />
            <span>Alerts</span>
          </TabsTrigger>
          <TabsTrigger value="drafts" className="gap-1.5 flex-1 sm:flex-none">
            <Inbox className="h-4 w-4 shrink-0" />
            <span>Drafts</span>
            {drafts.length > 0 && (
              <Badge variant="secondary" className="ml-0.5 text-[10px] px-1.5 py-0">
                {drafts.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="tokens" className="gap-1.5 flex-1 sm:flex-none">
            <Bot className="h-4 w-4 shrink-0" />
            <span>Tokens &amp; AI</span>
          </TabsTrigger>
          <TabsTrigger value="account" className="gap-1.5 flex-1 sm:flex-none">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Account</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="mt-0">
          <HouseholdMembersTab />
        </TabsContent>
        <TabsContent value="notifications" className="mt-0">
          <NotificationsTab />
        </TabsContent>
        <TabsContent value="drafts" className="mt-0">
          <DraftsInboxTab />
        </TabsContent>
        <TabsContent value="tokens" className="mt-0">
          <TokensTab />
        </TabsContent>
        <TabsContent value="account" className="mt-0">
          <AccountSecurityTab />
        </TabsContent>
      </Tabs>
    </DetailPageShell>
  );
}

export function HouseholdSettingsPage() {
  return (
    <DetailPageGate>
      <HouseholdSettingsContent />
    </DetailPageGate>
  );
}

export default HouseholdSettingsPage;
