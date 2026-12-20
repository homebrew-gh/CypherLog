import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import { Menu, Settings, Car, Shield, HelpCircle, TreePine, Palette, RefreshCw, Coins, PawPrint, Building2, Scale } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { OfflineBanner } from '@/components/server/OfflineBanner';
import { ServerGate } from '@/components/server/ServerGate';
import { ServerAccountMenu } from '@/components/server/ServerAccountMenu';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Logo } from '@/components/Logo';
import { RoomManagementDialog } from '@/components/RoomManagementDialog';
import { VehicleTypeManagementDialog } from '@/components/VehicleTypeManagementDialog';
import { HomeFeatureManagementDialog } from '@/components/HomeFeatureManagementDialog';
import { WarrantyTypeManagementDialog } from '@/components/WarrantyTypeManagementDialog';
import { PetTypeManagementDialog } from '@/components/PetTypeManagementDialog';
import { CompanyTypeManagementDialog } from '@/components/CompanyTypeManagementDialog';
import { DisplaySettingsDialog } from '@/components/DisplaySettingsDialog';
import { CurrencySettingsDialog } from '@/components/CurrencySettingsDialog';
import { WeightSettingsDialog } from '@/components/WeightSettingsDialog';
import { DonateSection } from '@/components/DonateSection';
import { TabNavigation } from '@/components/TabNavigation';
import { AddTabDialog } from '@/components/AddTabDialog';
import { LoadingAnimation } from '@/components/LoadingAnimation';
import { GlobalSearchDialog } from '@/components/GlobalSearchDialog';
import { SearchButton } from '@/components/SearchButton';
import { CompanyDetailDialog } from '@/components/CompanyDetailDialog';
import { WarrantyDetailDialog } from '@/components/WarrantyDetailDialog';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { FeatureTourDialog } from '@/components/FeatureTourDialog';
import type { Company, Warranty, MaintenanceSchedule } from '@/lib/types';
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
import { useTabPreferences, type TabId } from '@/hooks/useTabPreferences';
import { useApplyColorTheme } from '@/hooks/useColorTheme';
import { useDataSyncStatus } from '@/hooks/useDataSyncStatus';

const Index = () => {
  useSeoMeta({
    title: 'Cypher Log - Home Ownership Management',
    description: 'Manage your home appliances and maintenance schedules with Nostr.',
  });

  const session = useServerSession();
  // The app's data screens need a server session and a household (ServerGate handles the rest).
  const ready = session.status === 'signed-in' && !!session.household;
  const { preferences, setActiveTab, isLoading: _isPreferencesLoading } = useTabPreferences();
  const { isSynced: isDataSynced } = useDataSyncStatus();
  
  // Apply color theme to document root
  useApplyColorTheme();

  // Simple loading state - only wait for profile to load, data loads in background
  const isInitialLoading = false;
  
  // Determine loading message
  const loadingMessage = "Loading your data...";
  const loadingSubMessage = "Fetching from Nostr relays";
  
  // Data sync is happening in background - show indicator but don't block UI
  const isBackgroundSyncing = ready && !isDataSynced;

  // Dialog states
  const [roomManagementOpen, setRoomManagementOpen] = useState(false);
  const [vehicleTypeManagementOpen, setVehicleTypeManagementOpen] = useState(false);
  const [homeFeatureManagementOpen, setHomeFeatureManagementOpen] = useState(false);
  const [warrantyTypeManagementOpen, setWarrantyTypeManagementOpen] = useState(false);
  const [petTypeManagementOpen, setPetTypeManagementOpen] = useState(false);
  const [companyTypeManagementOpen, setCompanyTypeManagementOpen] = useState(false);
  const [_encryptionSettingsOpen, _setEncryptionSettingsOpen] = useState(false);
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false);
  const [currencySettingsOpen, setCurrencySettingsOpen] = useState(false);
  const [weightSettingsOpen, setWeightSettingsOpen] = useState(false);
  const [addTabDialogOpen, setAddTabDialogOpen] = useState(false);
  
  // Global search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [viewingCompany, setViewingCompany] = useState<Company | undefined>();
  const [viewingWarranty, setViewingWarranty] = useState<Warranty | undefined>();
  const [viewingMaintenance, setViewingMaintenance] = useState<MaintenanceSchedule | undefined>();
  
  // Feature tour state
  const [featureTourOpen, setFeatureTourOpen] = useState(false);
  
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
        return <WarrantiesTab />;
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
              {ready && !isInitialLoading && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="rounded-full">
                      <Menu className="h-5 w-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-56">
                    <DropdownMenuLabel>Settings</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setRoomManagementOpen(true)}>
                      <Settings className="h-4 w-4 mr-2" />
                      Rooms
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setVehicleTypeManagementOpen(true)}>
                      <Car className="h-4 w-4 mr-2" />
                      Vehicle Types
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setHomeFeatureManagementOpen(true)}>
                      <TreePine className="h-4 w-4 mr-2" />
                      Home Features
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setWarrantyTypeManagementOpen(true)}>
                      <Shield className="h-4 w-4 mr-2" />
                      Warranty Types
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setPetTypeManagementOpen(true)}>
                      <PawPrint className="h-4 w-4 mr-2" />
                      Pet Types
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setCompanyTypeManagementOpen(true)}>
                      <Building2 className="h-4 w-4 mr-2" />
                      Company Types
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Display</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setDisplaySettingsOpen(true)}>
                      <Palette className="h-4 w-4 mr-2" />
                      Color Theme
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setCurrencySettingsOpen(true)}>
                      <Coins className="h-4 w-4 mr-2" />
                      Currency
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setWeightSettingsOpen(true)}>
                      <Scale className="h-4 w-4 mr-2" />
                      Weight
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel>Help</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                      <Link to="/faq">
                        <HelpCircle className="h-4 w-4 mr-2" />
                        FAQ & Data Info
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
              {ready && !isInitialLoading && (
                <SearchButton onClick={() => setSearchOpen(true)} />
              )}
              {ready && <ThemeToggle />}
              {ready && <ServerAccountMenu />}
            </div>
          </div>
        </header>

        {/* Tab Navigation - Only shown when logged in and initial auth is complete */}
        {ready && !isInitialLoading && (
          <TabNavigation onAddTabClick={() => setAddTabDialogOpen(true)} />
        )}
      </div>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        {isInitialLoading ? (
          // Initial loading - shows during profile fetch and initial data sync
          <LoadingAnimation 
            size="md"
            message={loadingMessage}
            subMessage={loadingSubMessage}
          />
        ) : !ready ? (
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

            {/* Donate Section */}
            <section>
              <DonateSection />
            </section>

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
              <p>
                <a href="https://shakespeare.diy" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">
                  Vibed with Shakespeare
                </a>
              </p>
            </footer>
          </div>
        )}
      </main>

      {/* Dialogs */}
      <RoomManagementDialog
        isOpen={roomManagementOpen}
        onClose={() => setRoomManagementOpen(false)}
      />

      <AddTabDialog
        isOpen={addTabDialogOpen}
        onClose={() => setAddTabDialogOpen(false)}
      />

      <VehicleTypeManagementDialog
        isOpen={vehicleTypeManagementOpen}
        onClose={() => setVehicleTypeManagementOpen(false)}
      />

      <HomeFeatureManagementDialog
        isOpen={homeFeatureManagementOpen}
        onClose={() => setHomeFeatureManagementOpen(false)}
      />

      <WarrantyTypeManagementDialog
        isOpen={warrantyTypeManagementOpen}
        onClose={() => setWarrantyTypeManagementOpen(false)}
      />

      <PetTypeManagementDialog
        isOpen={petTypeManagementOpen}
        onClose={() => setPetTypeManagementOpen(false)}
      />

      <CompanyTypeManagementDialog
        isOpen={companyTypeManagementOpen}
        onClose={() => setCompanyTypeManagementOpen(false)}
      />

      <DisplaySettingsDialog
        isOpen={displaySettingsOpen}
        onClose={() => setDisplaySettingsOpen(false)}
      />

      <CurrencySettingsDialog
        isOpen={currencySettingsOpen}
        onClose={() => setCurrencySettingsOpen(false)}
      />
      <WeightSettingsDialog
        isOpen={weightSettingsOpen}
        onClose={() => setWeightSettingsOpen(false)}
      />

      {/* Global Search */}
      <GlobalSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSelectCompany={setViewingCompany}
        onSelectWarranty={setViewingWarranty}
        onSelectMaintenance={setViewingMaintenance}
      />

      {/* Detail dialogs opened from search */}
      {viewingCompany && (
        <CompanyDetailDialog
          isOpen={!!viewingCompany}
          onClose={() => setViewingCompany(undefined)}
          company={viewingCompany}
          onEdit={() => {}} // View-only from search
          onDelete={() => setViewingCompany(undefined)}
        />
      )}


      {viewingWarranty && (
        <WarrantyDetailDialog
          isOpen={!!viewingWarranty}
          onClose={() => setViewingWarranty(undefined)}
          warranty={viewingWarranty}
          onEdit={() => {}} // View-only from search
          onDelete={() => setViewingWarranty(undefined)}
        />
      )}

      {viewingMaintenance && (
        <MaintenanceDetailDialog
          isOpen={!!viewingMaintenance}
          onClose={() => setViewingMaintenance(undefined)}
          maintenance={viewingMaintenance}
          onEdit={() => {}} // View-only from search
        />
      )}

      {/* Feature Tour */}
      <FeatureTourDialog
        isOpen={featureTourOpen}
        onClose={() => setFeatureTourOpen(false)}
      />
    </div>
  );
};

export default Index;
