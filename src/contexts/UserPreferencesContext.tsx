import { createContext, useContext, useEffect, useRef, useCallback, useState, type ReactNode } from 'react';
import { SetPrivateRelayUrlsContext } from '@/components/NostrProvider';
import { useHouseholdSlug } from '@/contexts/ServerSessionContext';
import { api } from '@/lib/api/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useAppContext } from '@/hooks/useAppContext';
import { logger } from '@/lib/logger';

export type TabId = 
  | 'home'
  | 'appliances'
  | 'maintenance'
  | 'vehicles'
  | 'warranties'
  | 'companies'
  | 'projects'
  | 'pets';

export interface TabDefinition {
  id: TabId;
  label: string;
  icon: string;
  description: string;
}

export const AVAILABLE_TABS: TabDefinition[] = [
  { id: 'appliances', label: 'My Stuff', icon: 'Package', description: 'Track home appliances and equipment' },
  { id: 'maintenance', label: 'Maintenance', icon: 'Wrench', description: 'Schedule and track maintenance tasks' },
  { id: 'vehicles', label: 'Vehicles', icon: 'Car', description: 'Manage vehicle information and maintenance' },
  { id: 'warranties', label: 'Warranties', icon: 'Shield', description: 'Store warranty information and expiration dates' },
  { id: 'companies', label: 'Companies/Services', icon: 'Users', description: 'Keep contact info for service providers' },
  { id: 'projects', label: 'Projects', icon: 'FolderKanban', description: 'Plan and track home improvement projects' },
  { id: 'pets', label: 'Pets & Animals', icon: 'PawPrint', description: 'Track your pets and their care information' },
];

const KNOWN_TABS = new Set<string>(['home', ...AVAILABLE_TABS.map((t) => t.id)]);
const isKnownTab = (id: string): id is TabId => KNOWN_TABS.has(id);

export interface BlossomServer {
  url: string;
  enabled: boolean;
  /** Whether this server is trusted for sensitive/private uploads (receipts, documents, etc.) */
  isPrivate: boolean;
}

export type ColorTheme = 'blue' | 'orange' | 'green' | 'red' | 'pink' | 'purple';

export const COLOR_THEMES: { id: ColorTheme; label: string; color: string }[] = [
  { id: 'blue', label: 'Sky Blue', color: 'hsl(199, 89%, 48%)' },
  { id: 'orange', label: 'Amber', color: 'hsl(25, 95%, 53%)' },
  { id: 'green', label: 'Emerald', color: 'hsl(160, 84%, 39%)' },
  { id: 'red', label: 'Rose', color: 'hsl(350, 89%, 60%)' },
  { id: 'pink', label: 'Fuchsia', color: 'hsl(292, 84%, 61%)' },
  { id: 'purple', label: 'Violet', color: 'hsl(263, 70%, 50%)' },
];

// Default server is public - users must configure a private server for sensitive uploads
export const DEFAULT_BLOSSOM_SERVERS: BlossomServer[] = [
  { url: 'https://blossom.primal.net/', enabled: true, isPrivate: false },
];

// Exchange rates storage type
export interface StoredExchangeRates {
  base: string;
  rates: Record<string, number>;
  timestamp: number;
  btcPrice?: number;
}

export interface UserPreferences {
  // Tab preferences
  activeTabs: TabId[];
  activeTab: TabId;
  // Dashboard card order (separate from tab order in navigation)
  dashboardCardOrder: TabId[];
  // View preferences
  appliancesViewMode: 'list' | 'card';
  vehiclesViewMode: 'list' | 'card';
  companiesViewMode: 'list' | 'card';
  // Color theme preference
  colorTheme: ColorTheme;
  // Currency preferences
  entryCurrency: string; // Currency used for data entry
  displayCurrency: string; // Currency used for display/viewing
  exchangeRates?: StoredExchangeRates; // Cached exchange rates
  // Weight unit preferences
  entryWeightUnit: 'kg' | 'lb'; // Default unit for weight entry in forms
  displayWeightUnit: 'kg' | 'lb'; // Unit for displaying weights
  // Custom rooms
  customRooms: string[];
  // Hidden default rooms (allows users to "delete" default rooms)
  hiddenDefaultRooms: string[];
  // Custom vehicle types
  customVehicleTypes: string[];
  // Hidden default vehicle types
  hiddenDefaultVehicleTypes: string[];
  // Custom company/service types
  customCompanyTypes: string[];
  // Hidden default company types
  hiddenDefaultCompanyTypes: string[];
  // Custom home features
  customHomeFeatures: string[];
  // Hidden default home features
  hiddenDefaultHomeFeatures: string[];
  // Custom warranty types
  customWarrantyTypes: string[];
  // Hidden default warranty types
  hiddenDefaultWarrantyTypes: string[];
  // Custom pet types
  customPetTypes: string[];
  // Hidden default pet types
  hiddenDefaultPetTypes: string[];
  // Pets view mode
  petsViewMode: 'list' | 'card';
  // Projects view mode
  projectsViewMode: 'list' | 'card';
  // Blossom media servers
  blossomServers: BlossomServer[];
  // Private relay URLs (synced encrypted to NIP-78; not in NIP-65)
  privateRelays: string[];
  // Version for future migrations
  version: number;
}

/**
 * Type for preferences as stored on Nostr (blossomServers, privateRelays may be encrypted string)
 */
interface StoredPreferences extends Omit<UserPreferences, 'blossomServers' | 'privateRelays'> {
  blossomServers?: BlossomServer[] | string; // Can be array (legacy) or encrypted string
  privateRelays?: string[] | string; // Can be array (legacy) or encrypted string
}

const DEFAULT_PREFERENCES: UserPreferences = {
  activeTabs: [],
  activeTab: 'home',
  dashboardCardOrder: [],
  appliancesViewMode: 'card',
  vehiclesViewMode: 'card',
  companiesViewMode: 'card',
  colorTheme: 'purple',
  entryCurrency: 'USD',
  displayCurrency: 'USD',
  exchangeRates: undefined,
  entryWeightUnit: 'lb',
  displayWeightUnit: 'lb',
  customRooms: [],
  hiddenDefaultRooms: [],
  customVehicleTypes: [],
  hiddenDefaultVehicleTypes: [],
  customCompanyTypes: [],
  hiddenDefaultCompanyTypes: [],
  customHomeFeatures: [],
  hiddenDefaultHomeFeatures: [],
  customWarrantyTypes: [],
  hiddenDefaultWarrantyTypes: [],
  customPetTypes: [],
  hiddenDefaultPetTypes: [],
  petsViewMode: 'card',
  projectsViewMode: 'card',
  blossomServers: DEFAULT_BLOSSOM_SERVERS,
  privateRelays: [],
  version: 1,
};

interface UserPreferencesContextType {
  preferences: UserPreferences;
  isLoading: boolean;
  isSyncing: boolean;
  // Tab actions
  addTab: (tabId: TabId) => void;
  addTabs: (tabIds: TabId[]) => void;
  removeTab: (tabId: TabId) => void;
  setActiveTab: (tabId: TabId) => void;
  reorderTabs: (newOrder: TabId[]) => void;
  getTabDefinition: (tabId: TabId) => TabDefinition | undefined;
  getAvailableTabs: () => TabDefinition[];
  // Dashboard card actions
  reorderDashboardCards: (newOrder: TabId[]) => void;
  getDashboardCardOrder: () => TabId[];
  // View mode actions
  setAppliancesViewMode: (mode: 'list' | 'card') => void;
  setVehiclesViewMode: (mode: 'list' | 'card') => void;
  setCompaniesViewMode: (mode: 'list' | 'card') => void;
  // Room actions
  addCustomRoom: (room: string) => void;
  removeCustomRoom: (room: string) => void;
  hideDefaultRoom: (room: string) => void;
  restoreDefaultRoom: (room: string) => void;
  // Vehicle type actions
  addCustomVehicleType: (type: string) => void;
  removeCustomVehicleType: (type: string) => void;
  hideDefaultVehicleType: (type: string) => void;
  restoreDefaultVehicleType: (type: string) => void;
  // Company type actions
  addCustomCompanyType: (type: string) => void;
  removeCustomCompanyType: (type: string) => void;
  hideDefaultCompanyType: (type: string) => void;
  restoreDefaultCompanyType: (type: string) => void;
  // Home feature actions
  addCustomHomeFeature: (feature: string) => void;
  removeCustomHomeFeature: (feature: string) => void;
  hideDefaultHomeFeature: (feature: string) => void;
  restoreDefaultHomeFeature: (feature: string) => void;
  // Warranty type actions
  addCustomWarrantyType: (type: string) => void;
  removeCustomWarrantyType: (type: string) => void;
  hideDefaultWarrantyType: (type: string) => void;
  restoreDefaultWarrantyType: (type: string) => void;
  // Pet type actions
  addCustomPetType: (type: string) => void;
  removeCustomPetType: (type: string) => void;
  hideDefaultPetType: (type: string) => void;
  restoreDefaultPetType: (type: string) => void;
  // Pet view mode
  setPetsViewMode: (mode: 'list' | 'card') => void;
  // Project view mode
  setProjectsViewMode: (mode: 'list' | 'card') => void;
  // Blossom server actions
  addBlossomServer: (url: string, isPrivate?: boolean) => void;
  removeBlossomServer: (url: string) => void;
  toggleBlossomServer: (url: string) => void;
  toggleBlossomServerPrivate: (url: string) => void;
  reorderBlossomServers: (servers: BlossomServer[]) => void;
  getEnabledBlossomServers: () => string[];
  getPrivateBlossomServers: () => string[];
  hasPrivateBlossomServer: () => boolean;
  // Private relay list (synced encrypted to NIP-78; excluded from NIP-65)
  setPrivateRelay: (url: string, isPrivate: boolean) => void;
  // Color theme actions
  setColorTheme: (theme: ColorTheme) => void;
  // Currency actions
  setEntryCurrency: (currency: string) => void;
  setDisplayCurrency: (currency: string) => void;
  setExchangeRates: (rates: StoredExchangeRates) => void;
  // Weight unit actions
  setEntryWeightUnit: (unit: 'kg' | 'lb') => void;
  setDisplayWeightUnit: (unit: 'kg' | 'lb') => void;
}

export const UserPreferencesContext = createContext<UserPreferencesContextType | null>(null);

export function UserPreferencesProvider({ children }: { children: ReactNode }) {
  const slug = useHouseholdSlug();
  // The sync bookkeeping below keys on who is signed in; the household stands in for it.
  const user = slug ? { pubkey: slug } : null;
  const _queryClient = useQueryClient();
  const { config } = useAppContext();
  
  // Local storage for immediate persistence
  const [localPreferences, setLocalPreferences] = useLocalStorage<UserPreferences>(
    'cypherlog-user-preferences',
    DEFAULT_PREFERENCES
  );

  // Track the active tab separately as transient UI state
  // This prevents Nostr publishes on every tab switch
  // Always default to 'home' on initial load for consistent UX
  const [activeTab, setActiveTabState] = useState<TabId>('home');

  // Track if we've synced from remote on this session
  // Using state instead of ref so changes trigger re-render
  const [hasSyncedFromRemote, setHasSyncedFromRemote] = useState(false);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isPublishingRef = useRef(false);
  const lastTabChangeRef = useRef<number>(0);

  // Fetch preferences from the server (background sync); local storage is the primary
  // source for instant loading.

  const { data: remotePreferences, isLoading: _isLoadingRemote, isFetched } = useQuery({
    queryKey: ['user-preferences', slug],
    queryFn: async (c) => {
      // Preferences live on the CypherLog server, per person and household (SCHEMA §2.18).
      if (!slug) return null;
      try {
        const r = await api.get<{ preferences: Partial<StoredPreferences>; version: number }>(
          `/api/v1/households/${encodeURIComponent(slug)}/preferences`, undefined, c.signal);
        if (!r.preferences || Object.keys(r.preferences).length === 0) return null;
        return { ...DEFAULT_PREFERENCES, ...r.preferences } as UserPreferences;
      } catch (error) {
        logger.warn('[UserPreferences] Server fetch failed, using local storage:', error);
        return null;
      }
    },
    enabled: !!slug,
    staleTime: 60000,
    // Don't block on this - local storage is our primary source
    retry: 1,
  });

  // Track the last sync state
  const lastSyncedPubkeyRef = useRef<string | null>(null);
  const lastSyncedRelayTimestamp = useRef<number>(0);

  // Reset sync state when user or relays change
  useEffect(() => {
    if (!user?.pubkey) {
      // User logged out, reset sync state
      setHasSyncedFromRemote(false);
      lastSyncedPubkeyRef.current = null;
      lastSyncedRelayTimestamp.current = 0;
      return;
    }

    // Check if we need to reset sync state (new user or different relays)
    const userChanged = lastSyncedPubkeyRef.current !== user.pubkey;
    const relaysChanged = lastSyncedRelayTimestamp.current !== config.relayMetadata.updatedAt && lastSyncedRelayTimestamp.current !== 0;
    
    if (userChanged || relaysChanged) {
      setHasSyncedFromRemote(false);
    }
    
    lastSyncedPubkeyRef.current = user.pubkey;
    lastSyncedRelayTimestamp.current = config.relayMetadata.updatedAt;
  }, [user?.pubkey, config.relayMetadata.updatedAt]);

  // Merge two string arrays without duplicates (order: local first, then remote additions)
  const mergeStringArrays = useCallback((local: string[] | undefined, remote: string[] | undefined): string[] => {
    const a = local ?? [];
    const b = remote ?? [];
    const seen = new Set(a.map((s) => s.toLowerCase()));
    const out = [...a];
    for (const s of b) {
      if (!seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase());
        out.push(s);
      }
    }
    return out;
  }, []);

  // Apply remote preferences when fetched (but don't change activeTab - always start on home)
  // Full replace only when local has no tabs (new browser/PWA context). Otherwise merge type/room
  // lists from remote so custom rooms and types added on another device (e.g. browser) appear here.
  useEffect(() => {
    if (isFetched && !hasSyncedFromRemote && user?.pubkey) {
      if (remotePreferences) {
        const hasLocalTabs = localPreferences.activeTabs && localPreferences.activeTabs.length > 0;
        const hasRemoteTabs = remotePreferences.activeTabs && remotePreferences.activeTabs.length > 0;

        if (!hasLocalTabs && hasRemoteTabs) {
          // No local tabs but remote has tabs - this is a new browser/device, sync from remote
          logger.log('[UserPreferences] Syncing preferences from Nostr relay (new browser/device)');
          logger.log('[UserPreferences] Active tabs from relay:', remotePreferences.activeTabs);
          setLocalPreferences(remotePreferences);
        } else if (hasLocalTabs) {
          // Local has tabs (e.g. PWA with its own storage). Don't overwrite tabs or other prefs,
          // but merge type/room lists from remote so custom rooms and types from Nostr appear here.
          setLocalPreferences((prev) => ({
            ...prev,
            customRooms: mergeStringArrays(prev.customRooms, remotePreferences.customRooms),
            hiddenDefaultRooms: mergeStringArrays(prev.hiddenDefaultRooms, remotePreferences.hiddenDefaultRooms),
            customVehicleTypes: mergeStringArrays(prev.customVehicleTypes, remotePreferences.customVehicleTypes),
            hiddenDefaultVehicleTypes: mergeStringArrays(prev.hiddenDefaultVehicleTypes, remotePreferences.hiddenDefaultVehicleTypes),
            customCompanyTypes: mergeStringArrays(prev.customCompanyTypes, remotePreferences.customCompanyTypes),
            hiddenDefaultCompanyTypes: mergeStringArrays(prev.hiddenDefaultCompanyTypes, remotePreferences.hiddenDefaultCompanyTypes),

            customHomeFeatures: mergeStringArrays(prev.customHomeFeatures, remotePreferences.customHomeFeatures),
            hiddenDefaultHomeFeatures: mergeStringArrays(prev.hiddenDefaultHomeFeatures, remotePreferences.hiddenDefaultHomeFeatures),
            customWarrantyTypes: mergeStringArrays(prev.customWarrantyTypes, remotePreferences.customWarrantyTypes),
            hiddenDefaultWarrantyTypes: mergeStringArrays(prev.hiddenDefaultWarrantyTypes, remotePreferences.hiddenDefaultWarrantyTypes),
            customPetTypes: mergeStringArrays(prev.customPetTypes, remotePreferences.customPetTypes),
            hiddenDefaultPetTypes: mergeStringArrays(prev.hiddenDefaultPetTypes, remotePreferences.hiddenDefaultPetTypes),
          }));
          logger.log('[UserPreferences] Merged type/room lists from Nostr into local preferences');
        }
      }
      setHasSyncedFromRemote(true);
    }
  }, [isFetched, hasSyncedFromRemote, remotePreferences, setLocalPreferences, user?.pubkey, localPreferences.activeTabs, mergeStringArrays]);

  // Save preferences to the server (debounced)
  const saveToNostr = useCallback(
    async (preferences: UserPreferences) => {
      if (!slug) return;
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
      saveTimeoutRef.current = setTimeout(async () => {
        if (isPublishingRef.current) return;
        isPublishingRef.current = true;
        try {
          // Transient UI state, cached rates and relay-era settings stay on this device.
          const { activeTab: _activeTab, exchangeRates: _exchangeRates, blossomServers: _b, privateRelays: _p, ...rest } = preferences;
          await api.put(`/api/v1/households/${encodeURIComponent(slug)}/preferences`, { preferences: { ...rest, activeTab: 'home' } });
        } catch (error) {
          logger.error('Failed to save preferences to the server:', error);
        } finally {
          isPublishingRef.current = false;
        }
      }, 1000);
    },
    [slug]
  );

  // Update preferences (both local and remote)
  const updatePreferences = useCallback(
    (updater: (prev: UserPreferences) => UserPreferences) => {
      setLocalPreferences((prev) => {
        const newPrefs = updater(prev);
        // Save to the server when signed in to a household
        if (slug) {
          saveToNostr(newPrefs);
        }
        return newPrefs;
      });
    },
    [setLocalPreferences, saveToNostr, slug]
  );

  // Tab actions
  const addTab = useCallback((tabId: TabId) => {
    if (tabId === 'home') return;
    // Update the local activeTab state
    setActiveTabState(tabId);
    updatePreferences((prev) => {
      if (prev.activeTabs.includes(tabId)) return prev;
      return {
        ...prev,
        activeTabs: [...prev.activeTabs, tabId],
        activeTab: tabId,
      };
    });
  }, [updatePreferences]);

  const addTabs = useCallback((tabIds: TabId[]) => {
    const firstNewTab = tabIds.find(id => id !== 'home');
    if (firstNewTab) {
      setActiveTabState(firstNewTab);
    }
    updatePreferences((prev) => {
      const newTabs = tabIds.filter(
        id => id !== 'home' && !prev.activeTabs.includes(id)
      );
      if (newTabs.length === 0) return prev;
      return {
        ...prev,
        activeTabs: [...prev.activeTabs, ...newTabs],
        activeTab: newTabs[0],
      };
    });
  }, [updatePreferences]);

  const removeTab = useCallback((tabId: TabId) => {
    if (tabId === 'home') return;
    // If removing the currently active tab, switch to home
    if (activeTab === tabId) {
      setActiveTabState('home');
    }
    updatePreferences((prev) => ({
      ...prev,
      activeTabs: prev.activeTabs.filter(id => id !== tabId),
      activeTab: prev.activeTab === tabId ? 'home' : prev.activeTab,
    }));
  }, [updatePreferences, activeTab]);

  const setActiveTab = useCallback((tabId: TabId) => {
    // Throttle tab changes to prevent rapid switching from causing issues
    // 300ms gives enough time for the previous tab's queries to settle
    const now = Date.now();
    if (now - lastTabChangeRef.current < 300) {
      return; // Ignore if less than 300ms since last change
    }
    lastTabChangeRef.current = now;
    
    // Only update local React state - don't persist to localStorage or Nostr
    // This is transient UI state that doesn't need any persistence
    setActiveTabState(tabId);
  }, []);

  const reorderTabs = useCallback((newOrder: TabId[]) => {
    const filteredOrder = newOrder.filter(id => id !== 'home');
    updatePreferences((prev) => ({
      ...prev,
      activeTabs: filteredOrder,
    }));
  }, [updatePreferences]);

  const getTabDefinition = useCallback((tabId: TabId): TabDefinition | undefined => {
    if (tabId === 'home') {
      return { id: 'home', label: 'Home', icon: 'Home', description: 'Overview of all your tracked items' };
    }
    return AVAILABLE_TABS.find(tab => tab.id === tabId);
  }, []);

  const getAvailableTabs = useCallback((): TabDefinition[] => {
    return AVAILABLE_TABS.filter(tab => !localPreferences.activeTabs.includes(tab.id));
  }, [localPreferences.activeTabs]);

  // Dashboard card actions
  const reorderDashboardCards = useCallback((newOrder: TabId[]) => {
    const filteredOrder = newOrder.filter(id => id !== 'home');
    updatePreferences((prev) => ({
      ...prev,
      dashboardCardOrder: filteredOrder,
    }));
  }, [updatePreferences]);

  // Get the dashboard card order - returns activeTabs filtered by dashboardCardOrder if set,
  // otherwise returns activeTabs in their default order
  const getDashboardCardOrder = useCallback((): TabId[] => {
    const activeTabs = localPreferences.activeTabs || [];
    const dashboardOrder = localPreferences.dashboardCardOrder || [];
    
    if (dashboardOrder.length === 0) {
      // No custom order set, use activeTabs order
      return activeTabs;
    }
    
    // Filter dashboardOrder to only include currently active tabs
    const orderedTabs = dashboardOrder.filter(id => activeTabs.includes(id));
    
    // Add any active tabs not in dashboardOrder at the end
    const missingTabs = activeTabs.filter(id => !dashboardOrder.includes(id));
    
    return [...orderedTabs, ...missingTabs];
  }, [localPreferences.activeTabs, localPreferences.dashboardCardOrder]);

  // View mode actions
  const setAppliancesViewMode = useCallback((mode: 'list' | 'card') => {
    updatePreferences((prev) => ({
      ...prev,
      appliancesViewMode: mode,
    }));
  }, [updatePreferences]);

  const setVehiclesViewMode = useCallback((mode: 'list' | 'card') => {
    updatePreferences((prev) => ({
      ...prev,
      vehiclesViewMode: mode,
    }));
  }, [updatePreferences]);

  const setCompaniesViewMode = useCallback((mode: 'list' | 'card') => {
    updatePreferences((prev) => ({
      ...prev,
      companiesViewMode: mode,
    }));
  }, [updatePreferences]);

  // Room actions
  const addCustomRoom = useCallback((room: string) => {
    updatePreferences((prev) => {
      const currentCustomRooms = Array.isArray(prev.customRooms) ? prev.customRooms : [];
      const currentHiddenRooms = Array.isArray(prev.hiddenDefaultRooms) ? prev.hiddenDefaultRooms : [];
      if (currentCustomRooms.includes(room)) return prev;
      return {
        ...prev,
        customRooms: [...currentCustomRooms, room],
        // If adding a room that was a hidden default, remove it from hidden
        hiddenDefaultRooms: currentHiddenRooms.filter(r => r !== room),
      };
    });
  }, [updatePreferences]);

  const removeCustomRoom = useCallback((room: string) => {
    updatePreferences((prev) => ({
      ...prev,
      customRooms: (prev.customRooms || []).filter(r => r !== room),
    }));
  }, [updatePreferences]);

  const hideDefaultRoom = useCallback((room: string) => {
    updatePreferences((prev) => {
      const currentHiddenRooms = prev.hiddenDefaultRooms || [];
      if (currentHiddenRooms.includes(room)) return prev;
      return {
        ...prev,
        hiddenDefaultRooms: [...currentHiddenRooms, room],
      };
    });
  }, [updatePreferences]);

  const restoreDefaultRoom = useCallback((room: string) => {
    updatePreferences((prev) => ({
      ...prev,
      hiddenDefaultRooms: (prev.hiddenDefaultRooms || []).filter(r => r !== room),
    }));
  }, [updatePreferences]);

  // Vehicle type actions
  const addCustomVehicleType = useCallback((type: string) => {
    updatePreferences((prev) => {
      const currentCustomTypes = Array.isArray(prev.customVehicleTypes) ? prev.customVehicleTypes : [];
      const currentHiddenTypes = Array.isArray(prev.hiddenDefaultVehicleTypes) ? prev.hiddenDefaultVehicleTypes : [];
      if (currentCustomTypes.includes(type)) return prev;
      return {
        ...prev,
        customVehicleTypes: [...currentCustomTypes, type],
        // If adding a type that was a hidden default, remove it from hidden
        hiddenDefaultVehicleTypes: currentHiddenTypes.filter(t => t !== type),
      };
    });
  }, [updatePreferences]);

  const removeCustomVehicleType = useCallback((type: string) => {
    updatePreferences((prev) => ({
      ...prev,
      customVehicleTypes: (prev.customVehicleTypes || []).filter(t => t !== type),
    }));
  }, [updatePreferences]);

  const hideDefaultVehicleType = useCallback((type: string) => {
    updatePreferences((prev) => {
      const currentHiddenTypes = prev.hiddenDefaultVehicleTypes || [];
      if (currentHiddenTypes.includes(type)) return prev;
      return {
        ...prev,
        hiddenDefaultVehicleTypes: [...currentHiddenTypes, type],
      };
    });
  }, [updatePreferences]);

  const restoreDefaultVehicleType = useCallback((type: string) => {
    updatePreferences((prev) => ({
      ...prev,
      hiddenDefaultVehicleTypes: (prev.hiddenDefaultVehicleTypes || []).filter(t => t !== type),
    }));
  }, [updatePreferences]);

  // Company type actions
  const addCustomCompanyType = useCallback((type: string) => {
    updatePreferences((prev) => {
      const currentCustomTypes = prev.customCompanyTypes || [];
      const currentHiddenTypes = prev.hiddenDefaultCompanyTypes || [];
      if (currentCustomTypes.includes(type)) return prev;
      return {
        ...prev,
        customCompanyTypes: [...currentCustomTypes, type],
        // If adding a type that was a hidden default, remove it from hidden
        hiddenDefaultCompanyTypes: currentHiddenTypes.filter(t => t !== type),
      };
    });
  }, [updatePreferences]);

  const removeCustomCompanyType = useCallback((type: string) => {
    updatePreferences((prev) => ({
      ...prev,
      customCompanyTypes: Array.isArray(prev.customCompanyTypes) ? prev.customCompanyTypes.filter(t => t !== type) : [],
    }));
  }, [updatePreferences]);

  const hideDefaultCompanyType = useCallback((type: string) => {
    updatePreferences((prev) => {
      const currentHiddenTypes = prev.hiddenDefaultCompanyTypes || [];
      if (currentHiddenTypes.includes(type)) return prev;
      return {
        ...prev,
        hiddenDefaultCompanyTypes: [...currentHiddenTypes, type],
      };
    });
  }, [updatePreferences]);

  const restoreDefaultCompanyType = useCallback((type: string) => {
    updatePreferences((prev) => ({
      ...prev,
      hiddenDefaultCompanyTypes: (prev.hiddenDefaultCompanyTypes || []).filter(t => t !== type),
    }));
  }, [updatePreferences]);

  // Home feature actions
  const addCustomHomeFeature = useCallback((feature: string) => {
    updatePreferences((prev) => {
      const currentCustomFeatures = prev.customHomeFeatures || [];
      const currentHiddenFeatures = prev.hiddenDefaultHomeFeatures || [];
      if (currentCustomFeatures.includes(feature)) return prev;
      return {
        ...prev,
        customHomeFeatures: [...currentCustomFeatures, feature],
        // If adding a feature that was a hidden default, remove it from hidden
        hiddenDefaultHomeFeatures: currentHiddenFeatures.filter(f => f !== feature),
      };
    });
  }, [updatePreferences]);

  const removeCustomHomeFeature = useCallback((feature: string) => {
    updatePreferences((prev) => ({
      ...prev,
      customHomeFeatures: Array.isArray(prev.customHomeFeatures) ? prev.customHomeFeatures.filter(f => f !== feature) : [],
    }));
  }, [updatePreferences]);

  const hideDefaultHomeFeature = useCallback((feature: string) => {
    updatePreferences((prev) => {
      const currentHiddenFeatures = prev.hiddenDefaultHomeFeatures || [];
      if (currentHiddenFeatures.includes(feature)) return prev;
      return {
        ...prev,
        hiddenDefaultHomeFeatures: [...currentHiddenFeatures, feature],
      };
    });
  }, [updatePreferences]);

  const restoreDefaultHomeFeature = useCallback((feature: string) => {
    updatePreferences((prev) => ({
      ...prev,
      hiddenDefaultHomeFeatures: (prev.hiddenDefaultHomeFeatures || []).filter(f => f !== feature),
    }));
  }, [updatePreferences]);

  // Warranty type actions
  const addCustomWarrantyType = useCallback((type: string) => {
    updatePreferences((prev) => {
      const currentCustomTypes = Array.isArray(prev.customWarrantyTypes) ? prev.customWarrantyTypes : [];
      const currentHiddenTypes = Array.isArray(prev.hiddenDefaultWarrantyTypes) ? prev.hiddenDefaultWarrantyTypes : [];
      if (currentCustomTypes.includes(type)) return prev;
      return {
        ...prev,
        customWarrantyTypes: [...currentCustomTypes, type],
        // If adding a type that was a hidden default, remove it from hidden
        hiddenDefaultWarrantyTypes: currentHiddenTypes.filter(t => t !== type),
      };
    });
  }, [updatePreferences]);

  const removeCustomWarrantyType = useCallback((type: string) => {
    updatePreferences((prev) => ({
      ...prev,
      customWarrantyTypes: (prev.customWarrantyTypes || []).filter(t => t !== type),
    }));
  }, [updatePreferences]);

  const hideDefaultWarrantyType = useCallback((type: string) => {
    updatePreferences((prev) => {
      const currentHiddenTypes = prev.hiddenDefaultWarrantyTypes || [];
      if (currentHiddenTypes.includes(type)) return prev;
      return {
        ...prev,
        hiddenDefaultWarrantyTypes: [...currentHiddenTypes, type],
      };
    });
  }, [updatePreferences]);

  const restoreDefaultWarrantyType = useCallback((type: string) => {
    updatePreferences((prev) => ({
      ...prev,
      hiddenDefaultWarrantyTypes: (prev.hiddenDefaultWarrantyTypes || []).filter(t => t !== type),
    }));
  }, [updatePreferences]);

  // Pet type actions
  const addCustomPetType = useCallback((type: string) => {
    updatePreferences((prev) => {
      const currentCustomTypes = Array.isArray(prev.customPetTypes) ? prev.customPetTypes : [];
      const currentHiddenTypes = Array.isArray(prev.hiddenDefaultPetTypes) ? prev.hiddenDefaultPetTypes : [];
      if (currentCustomTypes.includes(type)) return prev;
      return {
        ...prev,
        customPetTypes: [...currentCustomTypes, type],
        // If adding a type that was a hidden default, remove it from hidden
        hiddenDefaultPetTypes: currentHiddenTypes.filter(t => t !== type),
      };
    });
  }, [updatePreferences]);

  const removeCustomPetType = useCallback((type: string) => {
    updatePreferences((prev) => ({
      ...prev,
      customPetTypes: Array.isArray(prev.customPetTypes) ? prev.customPetTypes.filter(t => t !== type) : [],
    }));
  }, [updatePreferences]);

  const hideDefaultPetType = useCallback((type: string) => {
    updatePreferences((prev) => {
      const currentHiddenTypes = prev.hiddenDefaultPetTypes || [];
      if (currentHiddenTypes.includes(type)) return prev;
      return {
        ...prev,
        hiddenDefaultPetTypes: [...currentHiddenTypes, type],
      };
    });
  }, [updatePreferences]);

  const restoreDefaultPetType = useCallback((type: string) => {
    updatePreferences((prev) => ({
      ...prev,
      hiddenDefaultPetTypes: (prev.hiddenDefaultPetTypes || []).filter(t => t !== type),
    }));
  }, [updatePreferences]);

  // Pet view mode
  const setPetsViewMode = useCallback((mode: 'list' | 'card') => {
    updatePreferences((prev) => ({
      ...prev,
      petsViewMode: mode,
    }));
  }, [updatePreferences]);

  // Project view mode
  const setProjectsViewMode = useCallback((mode: 'list' | 'card') => {
    updatePreferences((prev) => ({
      ...prev,
      projectsViewMode: mode,
    }));
  }, [updatePreferences]);

  // Blossom server actions
  const normalizeBlossomUrl = (url: string): string => {
    let normalized = url.trim();
    // Ensure https:// prefix
    if (!normalized.startsWith('http://') && !normalized.startsWith('https://')) {
      normalized = `https://${normalized}`;
    }
    // Ensure trailing slash
    if (!normalized.endsWith('/')) {
      normalized = `${normalized}/`;
    }
    return normalized;
  };

  const addBlossomServer = useCallback((url: string, isPrivate: boolean = false) => {
    const normalized = normalizeBlossomUrl(url);
    updatePreferences((prev) => {
      const currentServers = prev.blossomServers || DEFAULT_BLOSSOM_SERVERS;
      if (currentServers.some(s => s.url === normalized)) return prev;
      return {
        ...prev,
        blossomServers: [...currentServers, { url: normalized, enabled: true, isPrivate }],
      };
    });
  }, [updatePreferences]);

  const removeBlossomServer = useCallback((url: string) => {
    updatePreferences((prev) => ({
      ...prev,
      blossomServers: (prev.blossomServers || DEFAULT_BLOSSOM_SERVERS).filter(s => s.url !== url),
    }));
  }, [updatePreferences]);

  const toggleBlossomServer = useCallback((url: string) => {
    updatePreferences((prev) => ({
      ...prev,
      blossomServers: (prev.blossomServers || DEFAULT_BLOSSOM_SERVERS).map(s =>
        s.url === url ? { ...s, enabled: !s.enabled } : s
      ),
    }));
  }, [updatePreferences]);

  const toggleBlossomServerPrivate = useCallback((url: string) => {
    updatePreferences((prev) => ({
      ...prev,
      blossomServers: (prev.blossomServers || DEFAULT_BLOSSOM_SERVERS).map(s =>
        s.url === url ? { ...s, isPrivate: !s.isPrivate } : s
      ),
    }));
  }, [updatePreferences]);

  const reorderBlossomServers = useCallback((servers: BlossomServer[]) => {
    updatePreferences((prev) => ({
      ...prev,
      blossomServers: servers,
    }));
  }, [updatePreferences]);

  const getEnabledBlossomServers = useCallback((): string[] => {
    const servers = localPreferences.blossomServers || DEFAULT_BLOSSOM_SERVERS;
    return servers.filter(s => s.enabled).map(s => s.url);
  }, [localPreferences.blossomServers]);

  const getPrivateBlossomServers = useCallback((): string[] => {
    const servers = localPreferences.blossomServers || DEFAULT_BLOSSOM_SERVERS;
    return servers.filter(s => s.enabled && s.isPrivate).map(s => s.url);
  }, [localPreferences.blossomServers]);

  const hasPrivateBlossomServer = useCallback((): boolean => {
    const servers = localPreferences.blossomServers || DEFAULT_BLOSSOM_SERVERS;
    return servers.some(s => s.enabled && s.isPrivate);
  }, [localPreferences.blossomServers]);

  const setPrivateRelay = useCallback((url: string, isPrivate: boolean) => {
    updatePreferences((prev) => {
      const list = prev.privateRelays ?? [];
      if (isPrivate) {
        return list.includes(url) ? prev : { ...prev, privateRelays: [...list, url] };
      }
      return { ...prev, privateRelays: list.filter(u => u !== url) };
    });
  }, [updatePreferences]);

  // Color theme action
  const setColorTheme = useCallback((theme: ColorTheme) => {
    updatePreferences((prev) => ({
      ...prev,
      colorTheme: theme,
    }));
  }, [updatePreferences]);

  // Currency actions
  const setEntryCurrency = useCallback((currency: string) => {
    updatePreferences((prev) => ({
      ...prev,
      entryCurrency: currency,
    }));
  }, [updatePreferences]);

  const setDisplayCurrency = useCallback((currency: string) => {
    updatePreferences((prev) => ({
      ...prev,
      displayCurrency: currency,
    }));
  }, [updatePreferences]);

  const setExchangeRates = useCallback((rates: StoredExchangeRates) => {
    updatePreferences((prev) => ({
      ...prev,
      exchangeRates: rates,
    }));
  }, [updatePreferences]);

  const setEntryWeightUnit = useCallback((unit: 'kg' | 'lb') => {
    updatePreferences((prev) => ({
      ...prev,
      entryWeightUnit: unit,
    }));
  }, [updatePreferences]);

  const setDisplayWeightUnit = useCallback((unit: 'kg' | 'lb') => {
    updatePreferences((prev) => ({
      ...prev,
      displayWeightUnit: unit,
    }));
  }, [updatePreferences]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  // Normalize preferences to ensure all fields have default values
  // Also migrate old blossom servers that don't have isPrivate flag
  const normalizedBlossomServers = (localPreferences.blossomServers || DEFAULT_BLOSSOM_SERVERS).map(s => ({
    ...s,
    isPrivate: s.isPrivate ?? false, // Default to false for servers without the flag
  }));

  const normalizedPreferences: UserPreferences = {
    // Tabs saved before a tab was removed (Subscriptions moved to FiatLife) are dropped.
    activeTabs: (localPreferences.activeTabs || []).filter(isKnownTab),
    activeTab: activeTab,
    dashboardCardOrder: (localPreferences.dashboardCardOrder || []).filter(isKnownTab),
    appliancesViewMode: localPreferences.appliancesViewMode || 'card',
    vehiclesViewMode: localPreferences.vehiclesViewMode || 'card',
    companiesViewMode: localPreferences.companiesViewMode || 'card',
    colorTheme: localPreferences.colorTheme || 'purple',
    entryCurrency: localPreferences.entryCurrency || 'USD',
    displayCurrency: localPreferences.displayCurrency || 'USD',
    exchangeRates: localPreferences.exchangeRates,
    entryWeightUnit: localPreferences.entryWeightUnit || 'lb',
    displayWeightUnit: localPreferences.displayWeightUnit || 'lb',
    customRooms: Array.isArray(localPreferences.customRooms) ? localPreferences.customRooms : [],
    hiddenDefaultRooms: Array.isArray(localPreferences.hiddenDefaultRooms) ? localPreferences.hiddenDefaultRooms : [],
    customVehicleTypes: Array.isArray(localPreferences.customVehicleTypes) ? localPreferences.customVehicleTypes : [],
    hiddenDefaultVehicleTypes: Array.isArray(localPreferences.hiddenDefaultVehicleTypes) ? localPreferences.hiddenDefaultVehicleTypes : [],
    customCompanyTypes: Array.isArray(localPreferences.customCompanyTypes) ? localPreferences.customCompanyTypes : [],
    hiddenDefaultCompanyTypes: Array.isArray(localPreferences.hiddenDefaultCompanyTypes) ? localPreferences.hiddenDefaultCompanyTypes : [],
    customHomeFeatures: Array.isArray(localPreferences.customHomeFeatures) ? localPreferences.customHomeFeatures : [],
    hiddenDefaultHomeFeatures: Array.isArray(localPreferences.hiddenDefaultHomeFeatures) ? localPreferences.hiddenDefaultHomeFeatures : [],
    customWarrantyTypes: Array.isArray(localPreferences.customWarrantyTypes) ? localPreferences.customWarrantyTypes : [],
    hiddenDefaultWarrantyTypes: Array.isArray(localPreferences.hiddenDefaultWarrantyTypes) ? localPreferences.hiddenDefaultWarrantyTypes : [],
    customPetTypes: Array.isArray(localPreferences.customPetTypes) ? localPreferences.customPetTypes : [],
    hiddenDefaultPetTypes: Array.isArray(localPreferences.hiddenDefaultPetTypes) ? localPreferences.hiddenDefaultPetTypes : [],
    petsViewMode: localPreferences.petsViewMode || 'card',
    projectsViewMode: localPreferences.projectsViewMode || 'card',
    blossomServers: normalizedBlossomServers,
    privateRelays: localPreferences.privateRelays ?? [],
    version: localPreferences.version || 1,
  };

  // Sync private relay URLs to NostrProvider so the pool uses private-first order
  const setPrivateRelayUrls = useContext(SetPrivateRelayUrlsContext);
  useEffect(() => {
    setPrivateRelayUrls?.(normalizedPreferences.privateRelays ?? []);
  }, [normalizedPreferences.privateRelays, setPrivateRelayUrls]);

  // For returning users with cleared browser cache:
  // We need to wait for Nostr sync to complete before showing the dashboard.
  // "hasLocalData" means the user has actually customized their preferences
  // (not just using defaults), OR we've already synced from remote.
  const hasRealLocalData = localPreferences.activeTabs.length > 0;
  
  // Loading if:
  // 1. User is logged in, AND
  // 2. No local tabs (needs to fetch from remote), AND
  // 3. Haven't synced from remote yet
  const needsRemoteSync = !!user?.pubkey && !hasRealLocalData;
  const isActuallyLoading = needsRemoteSync && !hasSyncedFromRemote;

  return (
    <UserPreferencesContext.Provider
      value={{
        preferences: normalizedPreferences,
        isLoading: isActuallyLoading,
        isSyncing: !!saveTimeoutRef.current,
        addTab,
        addTabs,
        removeTab,
        setActiveTab,
        reorderTabs,
        getTabDefinition,
        getAvailableTabs,
        reorderDashboardCards,
        getDashboardCardOrder,
        setAppliancesViewMode,
        setVehiclesViewMode,
        setCompaniesViewMode,
        addCustomRoom,
        removeCustomRoom,
        hideDefaultRoom,
        restoreDefaultRoom,
        addCustomVehicleType,
        removeCustomVehicleType,
        hideDefaultVehicleType,
        restoreDefaultVehicleType,
        addCustomCompanyType,
        removeCustomCompanyType,
        hideDefaultCompanyType,
        restoreDefaultCompanyType,
        addCustomHomeFeature,
        removeCustomHomeFeature,
        hideDefaultHomeFeature,
        restoreDefaultHomeFeature,
        addCustomWarrantyType,
        removeCustomWarrantyType,
        hideDefaultWarrantyType,
        restoreDefaultWarrantyType,
        addCustomPetType,
        removeCustomPetType,
        hideDefaultPetType,
        restoreDefaultPetType,
        setPetsViewMode,
        setProjectsViewMode,
        addBlossomServer,
        removeBlossomServer,
        toggleBlossomServer,
        toggleBlossomServerPrivate,
        reorderBlossomServers,
        getEnabledBlossomServers,
        getPrivateBlossomServers,
        hasPrivateBlossomServer,
        setPrivateRelay,
        setColorTheme,
        setEntryCurrency,
        setDisplayCurrency,
        setExchangeRates,
        setEntryWeightUnit,
        setDisplayWeightUnit,
      }}
    >
      {children}
    </UserPreferencesContext.Provider>
  );
}

export function useUserPreferences() {
  const context = useContext(UserPreferencesContext);
  if (!context) {
    throw new Error('useUserPreferences must be used within a UserPreferencesProvider');
  }
  return context;
}

// Alias for backward compatibility with useTabPreferences
export function useTabPreferences() {
  return useUserPreferences();
}
