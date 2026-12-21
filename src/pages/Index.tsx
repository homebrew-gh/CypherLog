import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import { Bell, Bot, HelpCircle, ListChecks, Menu, Palette, RefreshCw, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { OfflineBanner } from '@/components/server/OfflineBanner';
import { ServerGate } from '@/components/server/ServerGate';
import { ServerAccountMenu } from '@/components/server/ServerAccountMenu';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { isNativeApp } from '@/lib/api/server';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Logo } from '@/components/Logo';
import { SettingsDialog, type SettingsSection } from '@/components/settings/SettingsDialog';
import { TabNavigation } from '@/components/TabNavigation';
import { AddTabDialog } from '@/components/AddTabDialog';
import { GlobalSearchDialog, type QuickAddAction } from '@/components/GlobalSearchDialog';
import { SearchButton } from '@/components/SearchButton';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { ApplianceDialog } from '@/components/ApplianceDialog';
import { VehicleDialog } from '@/components/VehicleDialog';
import { LogHomeMaintenanceDialog } from '@/components/LogHomeMaintenanceDialog';
import { CompanyDialog } from '@/components/CompanyDialog';
import { WarrantyDialog } from '@/components/WarrantyDialog';
import { PetDialog } from '@/components/PetDialog';
import { ProjectDialog } from '@/components/ProjectDialog';
import type { MaintenanceSchedule } from '@/lib/types';
import {
  HomeTab,
  AppliancesTab,
  MaintenanceTab,
  VehiclesTab,
  WarrantiesTab,
  CompaniesTab,
  ProjectsTab,
  PetsTab,
} from '@/components/tabs';
import { useTabPreferences, AVAILABLE_TABS, type TabId } from '@/hooks/useTabPreferences';
import { useDataSyncStatus } from '@/hooks/useDataSyncStatus';

const VALID_TAB_IDS = new Set<string>(['home', ...AVAILABLE_TABS.map(t => t.id)]);

const Index = () => {
  useSeoMeta({
    title: 'Cypher Log - Home Ownership Management',
    description: 'Manage your home appliances, vehicles, warranties, pets, projects, and maintenance schedules.',
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const session = useServerSession();
  // The app's data screens need a server session and a household (ServerGate handles the rest).
  const ready = session.status === 'signed-in' && !!session.household;
  const { preferences, setActiveTab, isLoading: _isPreferencesLoading } = useTabPreferences();
  const { isSynced: isDataSynced } = useDataSyncStatus();

  // Wire ?tab=<validTabId> query parameter to activate the requested tab and clear it
  useEffect(() => {
    const requestedTab = searchParams.get('tab');
    if (requestedTab && VALID_TAB_IDS.has(requestedTab)) {
      setActiveTab(requestedTab as TabId);
      const next = new URLSearchParams(searchParams);
      next.delete('tab');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, setActiveTab]);

  // Data sync is happening in background - show indicator but don't block UI
  const isBackgroundSyncing = ready && !isDataSynced;

  // Dialog states
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('appearance');
  const [addTabDialogOpen, setAddTabDialogOpen] = useState(false);

  const openSettings = (section: SettingsSection) => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };
  
  // Global search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickAddAction, setQuickAddAction] = useState<QuickAddAction | null>(null);
  const [viewingMaintenance, setViewingMaintenance] = useState<MaintenanceSchedule | undefined>();
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceSchedule | undefined>();
  
  // Scroll target state for navigating to specific sections within tabs
  const [scrollTarget, setScrollTarget] = useState<string | undefined>(undefined);

  const handleNavigateToTab = (tabId: TabId, target?: string) => {
    setScrollTarget(target);
    setActiveTab(tabId);
    // Clear the scroll target after a short delay so it can be re-triggered
    if (target) {
      setTimeout(() => setScrollTarget(undefined), 500);
    }
  };

  const renderTabContent = () => {
    switch (preferences.activeTab) {
      case 'home':
        return (
          <HomeTab 
            onNavigateToTab={handleNavigateToTab} 
            onAddTab={() => setAddTabDialogOpen(true)} 
          />
        );
      case 'appliances':
        return <AppliancesTab scrollTarget={scrollTarget} />;
      case 'maintenance':
        return <MaintenanceTab scrollTarget={scrollTarget} />;
      case 'vehicles':
        return <VehiclesTab scrollTarget={scrollTarget} />;
      case 'warranties':
        return <WarrantiesTab scrollTarget={scrollTarget} />;
      case 'companies':
        return <CompaniesTab scrollTarget={scrollTarget} />;
      case 'projects':
        return <ProjectsTab />;
      case 'pets':
        return <PetsTab scrollTarget={scrollTarget} />;
      default:
        return (
          <HomeTab 
            onNavigateToTab={handleNavigateToTab} 
            onAddTab={() => setAddTabDialogOpen(true)} 
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-theme-gradient tool-pattern-bg">
      {/* Header + Tab Navigation - Combined sticky container */}
      <div className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border">
        <header>
          <div className="container mx-auto px-4 py-3 flex items-center justify-between">
            {/* Left - Menu & Logo */}
            <div className="flex items-center gap-3">
              {ready && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="rounded-full">
                      <Menu className="h-5 w-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-60">
                    <DropdownMenuLabel>App Settings</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => openSettings('appearance')}>
                      <Palette className="h-4 w-4 mr-2" />
                      Appearance &amp; Units
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => openSettings('lists')}>
                      <ListChecks className="h-4 w-4 mr-2" />
                      Categories &amp; Lists
                    </DropdownMenuItem>
                    {isNativeApp() && (
                      <DropdownMenuItem onClick={() => openSettings('reminders')}>
                        <Bell className="h-4 w-4 mr-2" />
                        Daily Reminders
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Quick Reference</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                      <Link to="/quick-reference">
                        <ShieldAlert className="h-4 w-4 mr-2" />
                        House &amp; Pet Sitter Sheet
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Household &amp; AI</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                      <Link to="/household?tab=members">
                        <Users className="h-4 w-4 mr-2" />
                        Household &amp; Members
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/household?tab=tokens">
                        <Bot className="h-4 w-4 mr-2" />
                        AI &amp; API Tokens
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/household?tab=account">
                        <ShieldCheck className="h-4 w-4 mr-2" />
                        Account &amp; Security
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Help</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                      <Link to="/faq">
                        <HelpCircle className="h-4 w-4 mr-2" />
                        FAQ &amp; Data Info
                      </Link>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <button 
                onClick={() => setActiveTab('home')}
                className="flex items-center gap-2 hover:opacity-80 transition-opacity"
              >
                <Logo className="h-10 w-10" />
                <span className="font-bold text-xl text-theme-heading">Cypher Log</span>
              </button>
            </div>

            {/* Right - Search, Theme Toggle (logged-in only), House Key Tip & Login */}
            <div className="flex items-center gap-2">
              {ready && (
                <SearchButton onClick={() => setSearchOpen(true)} />
              )}
              {ready && <ThemeToggle />}
              {ready && <ServerAccountMenu />}
            </div>
          </div>
        </header>

        {/* Tab Navigation - Only shown when logged in and initial auth is complete */}
        {ready && (
          <TabNavigation onAddTabClick={() => setAddTabDialogOpen(true)} />
        )}
      </div>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        {!ready ? (
          // No server, not signed in, or no household yet
          <ServerGate>{null}</ServerGate>
        ) : (
          // Logged in - Tab-based dashboard
          <div className="space-y-8">
            <OfflineBanner />

            {/* Background sync indicator - subtle notification */}
            {isBackgroundSyncing && (
              <div className="flex items-center justify-center gap-2 py-2 px-4 bg-primary/10 rounded-lg text-sm text-primary animate-pulse">
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Loading from your server...</span>
              </div>
            )}

            
            {/* Tab Content */}
            {renderTabContent()}

            {/* Footer */}
            <footer className="text-center py-8 text-sm text-muted-foreground space-y-2">
              <p className="flex items-center justify-center gap-3 flex-wrap">
                <Link to="/faq" className="hover:text-primary transition-colors">
                  FAQ
                </Link>
                <span className="text-border">•</span>
                <Link to="/privacy" className="hover:text-primary transition-colors">
                  Privacy Policy
                </Link>
                <span className="text-border">•</span>
                <Link to="/terms" className="hover:text-primary transition-colors">
                  Terms of Use
                </Link>
                <span className="text-border">•</span>
                <Link to="/license" className="hover:text-primary transition-colors">
                  MIT License
                </Link>
              </p>
            </footer>
          </div>
        )}
      </main>

      {/* Dialogs */}
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        initialSection={settingsSection}
      />

      <AddTabDialog
        isOpen={addTabDialogOpen}
        onClose={() => setAddTabDialogOpen(false)}
      />

      {/* Global Search */}
      {ready && (
        <GlobalSearchDialog
          open={searchOpen}
          onOpenChange={setSearchOpen}
          onSelectMaintenance={setViewingMaintenance}
          onQuickAdd={setQuickAddAction}
        />
      )}

      {/* Quick-add dialogs triggered from command palette */}
      {quickAddAction === 'appliance' && (
        <ApplianceDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'vehicle' && (
        <VehicleDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'maintenance' && (
        <MaintenanceDialog isOpen onClose={() => setQuickAddAction(null)} mode="appliance" />
      )}
      {quickAddAction === 'log-home-maintenance' && (
        <LogHomeMaintenanceDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'company' && (
        <CompanyDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'warranty' && (
        <WarrantyDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'pet' && (
        <PetDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'project' && (
        <ProjectDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}

      {/* Detail dialogs opened from search */}
      {viewingMaintenance && (
        <MaintenanceDetailDialog
          isOpen={!!viewingMaintenance}
          onClose={() => setViewingMaintenance(undefined)}
          maintenance={viewingMaintenance}
          onEdit={() => {
            const target = viewingMaintenance;
            setViewingMaintenance(undefined);
            setEditingMaintenance(target);
          }}
        />
      )}

      {editingMaintenance && (
        <MaintenanceDialog
          isOpen={!!editingMaintenance}
          onClose={() => setEditingMaintenance(undefined)}
          maintenance={editingMaintenance}
          mode={editingMaintenance.vehicleId ? 'vehicle' : 'appliance'}
        />
      )}
    </div>
  );
};

export default Index;
