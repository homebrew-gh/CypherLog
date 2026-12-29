import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import {
  Bell,
  Bot,
  CalendarPlus,
  Car,
  ChevronDown,
  FileText,
  FolderKanban,
  HelpCircle,
  ListChecks,
  Menu,
  Package,
  Palette,
  PawPrint,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { OfflineBanner } from '@/components/server/OfflineBanner';
import { ServerGate } from '@/components/server/ServerGate';
import { ServerAccountMenu } from '@/components/server/ServerAccountMenu';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { isNativeApp } from '@/lib/api/server';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Logo } from '@/components/Logo';
import { AppFooter } from '@/components/AppFooter';
import { DesktopSidebar } from '@/components/layout/DesktopSidebar';
import { MobileBottomTabBar } from '@/components/layout/MobileBottomTabBar';
import { MobileQuickLogFab } from '@/components/layout/MobileQuickLogFab';
import { ManageSectionsDialog } from '@/components/layout/ManageSectionsDialog';
import { SettingsDialog, type SettingsSection } from '@/components/settings/SettingsDialog';
import { AddTabDialog } from '@/components/AddTabDialog';
import { GlobalSearchDialog, type QuickAddAction } from '@/components/GlobalSearchDialog';
import { SearchButton } from '@/components/SearchButton';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { PetCareDialog } from '@/components/pets/PetCareDialog';
import { ApplianceDialog } from '@/components/ApplianceDialog';
import { VehicleDialog } from '@/components/VehicleDialog';
import { LogHomeMaintenanceDialog } from '@/components/LogHomeMaintenanceDialog';
import { LogMaintenanceDialog } from '@/components/LogMaintenanceDialog';
import { CompanyDialog } from '@/components/CompanyDialog';
import { WarrantyDialog } from '@/components/WarrantyDialog';
import { PetDialog } from '@/components/PetDialog';
import { ProjectDialog } from '@/components/ProjectDialog';
import { UtilityReadingDialog } from '@/components/utilities/UtilityReadingDialog';
import { cn } from '@/lib/utils';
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
  UtilitiesTab,
} from '@/components/tabs';
import { useTabPreferences, AVAILABLE_TABS, type TabId } from '@/hooks/useTabPreferences';
import { useDataSyncStatus } from '@/hooks/useDataSyncStatus';
import { useIsDesktop } from '@/hooks/useIsDesktop';

const VALID_TAB_IDS = new Set<string>(['home', ...AVAILABLE_TABS.map(t => t.id)]);
const FULL_BLEED_DESKTOP_TABS = new Set<TabId>([
  'home',
  'appliances',
  'vehicles',
  'maintenance',
  'warranties',
  'companies',
  'pets',
  'utilities',
]);
const MOBILE_FULL_BLEED_TABS = new Set<TabId>([
  'home',
  'appliances',
  'vehicles',
  'maintenance',
  'warranties',
  'companies',
  'pets',
  'utilities',
]);

type IndexQuickAddAction = QuickAddAction | 'log-vehicle-maintenance';

const Index = () => {
  useSeoMeta({
    title: 'Cypher Log - Home Ownership Management',
    description: 'Manage your home appliances, vehicles, warranties, pets, projects, and maintenance schedules.',
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const session = useServerSession();
  const isDesktop = useIsDesktop();
  // The app's data screens need a server session and a household (ServerGate handles the rest).
  const ready = session.status === 'signed-in' && !!session.household;
  const { preferences, setActiveTab, getTabDefinition, isLoading: _isPreferencesLoading } = useTabPreferences();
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
  const [manageSectionsOpen, setManageSectionsOpen] = useState(false);

  const openSettings = (section: SettingsSection) => {
    setSettingsSection(section);
    setSettingsOpen(true);
  };
  
  // Global search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickAddAction, setQuickAddAction] = useState<IndexQuickAddAction | null>(null);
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
      case 'utilities':
        return <UtilitiesTab scrollTarget={scrollTarget} />;
      default:
        return (
          <HomeTab 
            onNavigateToTab={handleNavigateToTab} 
            onAddTab={() => setAddTabDialogOpen(true)} 
          />
        );
    }
  };

  const sharedDialogs = (
    <>
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        initialSection={settingsSection}
      />

      <AddTabDialog
        isOpen={addTabDialogOpen}
        onClose={() => setAddTabDialogOpen(false)}
      />

      <ManageSectionsDialog
        isOpen={manageSectionsOpen}
        onClose={() => setManageSectionsOpen(false)}
        onAddTabClick={() => setAddTabDialogOpen(true)}
      />

      {/* Global Search */}
      {ready && (
        <GlobalSearchDialog
          open={searchOpen}
          onOpenChange={setSearchOpen}
          onSelectMaintenance={setViewingMaintenance}
          onQuickAdd={(action) => setQuickAddAction(action)}
        />
      )}

      {/* Quick-add dialogs triggered from command palette or desktop top bar */}
      {quickAddAction === 'appliance' && (
        <ApplianceDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'vehicle' && (
        <VehicleDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'maintenance' && (
        <MaintenanceDialog isOpen onClose={() => setQuickAddAction(null)} mode="appliance" allowModeSwitch />
      )}
      {quickAddAction === 'log-home-maintenance' && (
        <LogHomeMaintenanceDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'log-vehicle-maintenance' && (
        <LogMaintenanceDialog isOpen onClose={() => setQuickAddAction(null)} />
      )}
      {quickAddAction === 'utility' && (
        <UtilityReadingDialog isOpen onClose={() => setQuickAddAction(null)} />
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
        editingMaintenance.petId ? (
          <PetCareDialog
            isOpen={!!editingMaintenance}
            onClose={() => setEditingMaintenance(undefined)}
            petId={editingMaintenance.petId}
            maintenance={editingMaintenance}
          />
        ) : (
          <MaintenanceDialog
            isOpen={!!editingMaintenance}
            onClose={() => setEditingMaintenance(undefined)}
            maintenance={editingMaintenance}
            mode={editingMaintenance.vehicleId ? 'vehicle' : 'appliance'}
          />
        )
      )}
    </>
  );

  // Desktop Command Center shell (>= 1024px when signed in)
  if (ready && isDesktop) {
    const isHomeTab = preferences.activeTab === 'home';
    const isFullBleed = FULL_BLEED_DESKTOP_TABS.has(preferences.activeTab);
    const activeTabDef = isHomeTab ? null : getTabDefinition(preferences.activeTab);
    const todayLabel = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
    const headerTitle = isHomeTab ? 'Home Command Center' : (activeTabDef?.label ?? 'Home');
    const headerSubtitle = isHomeTab
      ? [session.household?.title, todayLabel].filter(Boolean).join(' · ')
      : activeTabDef?.description;

    return (
      <div className="min-h-screen flex bg-theme-gradient tool-pattern-bg">
        <DesktopSidebar
          onAddTabClick={() => setAddTabDialogOpen(true)}
          onOpenSettings={openSettings}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-screen">
          {/* Slim sticky desktop top bar */}
          <header
            className="sticky top-0 z-40 border-b border-border bg-card/85 backdrop-blur-md shrink-0"
            style={{ paddingTop: 'var(--safe-area-top)' }}
          >
            <div className="h-14 px-6 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h1 className="text-base font-bold text-foreground truncate leading-tight">
                  {headerTitle}
                </h1>
                {headerSubtitle && (
                  <p className="text-xs text-muted-foreground truncate">{headerSubtitle}</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSearchOpen(true)}
                  className="relative h-9 w-64 xl:w-80 justify-start px-3 text-sm font-normal text-muted-foreground bg-background/60"
                  aria-label="Search"
                >
                  <Search className="h-4 w-4 mr-2 shrink-0" />
                  <span className="truncate">Search home, logs, contacts...</span>
                  <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-5 select-none items-center gap-0.5 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
                    <span>⌘</span>K
                  </kbd>
                </Button>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" className="h-9 gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground">
                      <Plus className="h-4 w-4" />
                      <span>Quick Log</span>
                      <ChevronDown className="h-3.5 w-3.5 opacity-80" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>Log Service</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setQuickAddAction('log-home-maintenance')}>
                      <Wrench className="h-4 w-4 mr-2" />
                      Log Home Maintenance
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setQuickAddAction('log-vehicle-maintenance')}>
                      <Car className="h-4 w-4 mr-2" />
                      Log Vehicle Maintenance
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setQuickAddAction('utility')}>
                      <Zap className="h-4 w-4 mr-2" />
                      Log Utility Bill
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Quick Add</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setQuickAddAction('maintenance')}>
                      <CalendarPlus className="h-4 w-4 mr-2" />
                      Schedule Maintenance
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setQuickAddAction('appliance')}>
                      <Package className="h-4 w-4 mr-2" />
                      Add Item / Appliance
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setQuickAddAction('vehicle')}>
                      <Car className="h-4 w-4 mr-2" />
                      Add Vehicle
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setQuickAddAction('warranty')}>
                      <Shield className="h-4 w-4 mr-2" />
                      Add Warranty
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setQuickAddAction('company')}>
                      <Users className="h-4 w-4 mr-2" />
                      Add Company / Service
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setQuickAddAction('pet')}>
                      <PawPrint className="h-4 w-4 mr-2" />
                      Add Pet
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setQuickAddAction('project')}>
                      <FolderKanban className="h-4 w-4 mr-2" />
                      Add Project
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <ThemeToggle />
                <ServerAccountMenu />
              </div>
            </div>
          </header>

          {/* Banners */}
          <div className={cn(isFullBleed ? 'px-6 empty:hidden' : 'px-6 pt-4 max-w-6xl mx-auto w-full empty:hidden')}>
            <OfflineBanner />
            {isBackgroundSyncing && (
              <div className="flex items-center justify-center gap-2 py-2 px-4 my-2 bg-primary/10 rounded-lg text-sm text-primary animate-pulse">
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Loading from your server...</span>
              </div>
            )}
          </div>

          {/* Main content */}
          <main
            className={cn(
              'flex-1 flex flex-col min-h-0',
              !isFullBleed && 'px-6 py-6 max-w-6xl mx-auto w-full',
            )}
          >
            {renderTabContent()}
          </main>

          <AppFooter compact className="border-t border-border/60 bg-card/40" />
        </div>

        {sharedDialogs}
      </div>
    );
  }

  const isMobileFullBleed = ready && MOBILE_FULL_BLEED_TABS.has(preferences.activeTab);

  return (
    <div className="min-h-screen flex flex-col bg-theme-gradient tool-pattern-bg">
      {/* Slim sticky mobile header */}
      <header
        className="sticky top-0 z-40 bg-card/90 backdrop-blur-md border-b border-border shrink-0"
        style={{ paddingTop: 'var(--safe-area-top)' }}
      >
        <div className="container mx-auto h-14 px-3 sm:px-4 flex items-center justify-between gap-2 min-w-0">
          {/* Left - Menu & Logo */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 sm:h-10 sm:w-10 rounded-full shrink-0" aria-label="Menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-60 max-h-[calc(100vh-5rem-var(--safe-area-top)-var(--safe-area-bottom))] overflow-y-auto"
              >
                {ready && (
                  <>
                    <DropdownMenuLabel>App Settings</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => openSettings('appearance')}>
                      <Palette className="h-4 w-4 mr-2" />
                      Appearance &amp; Units
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => openSettings('lists')}>
                      <ListChecks className="h-4 w-4 mr-2" />
                      Categories &amp; Lists
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setManageSectionsOpen(true)}>
                      <SlidersHorizontal className="h-4 w-4 mr-2" />
                      Manage &amp; Reorder Sections
                    </DropdownMenuItem>
                    {isNativeApp() && (
                      <>
                        <DropdownMenuItem onClick={() => openSettings('reminders')}>
                          <Bell className="h-4 w-4 mr-2" />
                          Daily Reminders
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => openSettings('security')}>
                          <Shield className="h-4 w-4 mr-2" />
                          App Lock &amp; Security
                        </DropdownMenuItem>
                      </>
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
                  </>
                )}
                <DropdownMenuLabel>Help &amp; Legal</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link to="/faq">
                    <HelpCircle className="h-4 w-4 mr-2" />
                    FAQ
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/privacy">
                    <Shield className="h-4 w-4 mr-2" />
                    Privacy Policy
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/terms">
                    <FileText className="h-4 w-4 mr-2" />
                    Terms of Use
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/license">
                    <Scale className="h-4 w-4 mr-2" />
                    MIT License
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button
              onClick={() => setActiveTab('home')}
              className="flex items-center gap-1.5 sm:gap-2 min-w-0 hover:opacity-80 transition-opacity"
            >
              <Logo className="h-8 w-8 sm:h-9 sm:w-9 shrink-0" />
              <span className="font-bold text-lg text-theme-heading truncate whitespace-nowrap">Cypher Log</span>
            </button>
          </div>

          {/* Right - Search, Theme Toggle & Account Menu */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {ready && (
              <SearchButton onClick={() => setSearchOpen(true)} />
            )}
            {ready && <ThemeToggle />}
            {ready && <ServerAccountMenu />}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={cn(
          'flex-1 flex flex-col min-w-0',
          !isMobileFullBleed && 'container mx-auto px-3 sm:px-4 py-4 sm:py-6',
        )}
      >
        {!ready ? (
          // No server, not signed in, or no household yet
          <ServerGate>{null}</ServerGate>
        ) : isMobileFullBleed ? (
          <div className="flex-1 flex flex-col min-w-0">
            <div className="px-3 empty:hidden">
              <OfflineBanner />
              {isBackgroundSyncing && (
                <div className="flex items-center justify-center gap-2 py-2 px-4 my-2 bg-primary/10 rounded-lg text-sm text-primary animate-pulse">
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Loading from your server...</span>
                </div>
              )}
            </div>
            {renderTabContent()}
          </div>
        ) : (
          <div className="space-y-6">
            <OfflineBanner />
            {isBackgroundSyncing && (
              <div className="flex items-center justify-center gap-2 py-2 px-4 bg-primary/10 rounded-lg text-sm text-primary animate-pulse">
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Loading from your server...</span>
              </div>
            )}
            {renderTabContent()}
          </div>
        )}
      </main>

      <div style={ready ? { paddingBottom: 'calc(5.5rem + var(--safe-area-bottom))' } : undefined}>
        <AppFooter compact={ready} safeAreaBottom={!ready} />
      </div>

      {ready && <MobileQuickLogFab onSelectAction={setQuickAddAction} />}
      {ready && <MobileBottomTabBar onAddTabClick={() => setAddTabDialogOpen(true)} />}

      {sharedDialogs}
    </div>
  );
};

export default Index;
