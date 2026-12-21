/**
 * HomeTab - Dashboard/Home Tab
 * 
 * NOTE: The "My Stuff" widget (previously "Appliances") uses "appliance" 
 * terminology in the code/data model for backwards compatibility.
 * 
 * UI Label: "My Stuff"
 * Code/Data: "appliance" / "appliances"
 */
import { useMemo, useState, useRef, useEffect, useCallback } from 'react';
import { 
  Home, 
  Package, 
  Wrench, 
  Car, 
  Shield, 
  Users, 
  FolderKanban,
  PawPrint,
  ArrowRight,
  Sparkles,
  GripVertical,
  Pencil,
  Check,
  CheckCircle2,
  Tag,
  EyeOff,
  Eye
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { useCompanies } from '@/hooks/useCompanies';
import { useWarranties, isWarrantyExpired, isWarrantyExpiringSoon, formatWarrantyTimeRemaining, parseWarrantyEndDate } from '@/hooks/useWarranties';
import { useMaintenance, useApplianceMaintenance, useVehicleMaintenance, formatDueDate, resolveMaintenanceDueStatus } from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useTabPreferences, type TabId } from '@/hooks/useTabPreferences';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useDataSyncStatus } from '@/hooks/useDataSyncStatus';
import { usePets } from '@/hooks/usePets';
import { useProjects } from '@/hooks/useProjects';
import { PropertyProfileCard } from '@/components/PropertyProfileCard';
import type { MaintenanceSchedule, Warranty } from '@/lib/types';

const _TAB_ICONS: Record<TabId, React.ComponentType<{ className?: string }>> = {
  home: Home,
  appliances: Package,
  maintenance: Wrench,
  vehicles: Car,
  warranties: Shield,
  companies: Users,
  projects: FolderKanban,
  pets: PawPrint,
};

// Widget types for dashboard - each active tab can have one or more widgets
type WidgetId = 
  | 'appliances'
  | 'vehicles' 
  | 'companies'
  | 'home-maintenance'
  | 'vehicle-maintenance'
  | 'warranties'
  | 'projects'
  | 'pets';

// Widget configuration - defines size and which tab it belongs to
interface WidgetConfig {
  id: WidgetId;
  tabId: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  // Widget size: 1 = single column, 2 = double column (full width on md+)
  colSpan: 1 | 2;
}

const WIDGET_CONFIGS: WidgetConfig[] = [
  { id: 'appliances', tabId: 'appliances', label: 'My Stuff', icon: Package, colSpan: 1 },
  { id: 'vehicles', tabId: 'vehicles', label: 'Vehicles', icon: Car, colSpan: 1 },
  { id: 'companies', tabId: 'companies', label: 'Companies & Services', icon: Users, colSpan: 1 },
  { id: 'home-maintenance', tabId: 'maintenance', label: 'Upcoming Home Maintenance', icon: Home, colSpan: 1 },
  { id: 'vehicle-maintenance', tabId: 'maintenance', label: 'Upcoming Vehicle Maintenance', icon: Car, colSpan: 1 },
  { id: 'warranties', tabId: 'warranties', label: 'Warranties', icon: Shield, colSpan: 1 },
  { id: 'projects', tabId: 'projects', label: 'Projects', icon: FolderKanban, colSpan: 1 },
  { id: 'pets', tabId: 'pets', label: 'Pets & Animals', icon: PawPrint, colSpan: 1 },
];

const getWidgetConfig = (widgetId: WidgetId): WidgetConfig | undefined => {
  return WIDGET_CONFIGS.find(w => w.id === widgetId);
};

interface HomeTabProps {
  onNavigateToTab: (tabId: TabId, scrollTarget?: string) => void;
  onAddTab: () => void;
}

export function HomeTab({ onNavigateToTab, onAddTab }: HomeTabProps) {
  const { preferences } = useTabPreferences();
  const { data: appliances = [], isLoading: isLoadingAppliances } = useAppliances();
  const { data: vehicles = [], isLoading: isLoadingVehicles } = useVehicles();
  const { data: companies = [], isLoading: isLoadingCompanies } = useCompanies();
  const { data: warranties = [], isLoading: isLoadingWarranties } = useWarranties();
  const { data: pets = [], isLoading: isLoadingPets } = usePets();
  const { data: projects = [], isLoading: isLoadingProjects } = useProjects();
  const { data: maintenance = [], isLoading: isLoadingMaintenance } = useMaintenance();
  const { data: completions = [] } = useMaintenanceCompletions();
  const applianceMaintenance = useApplianceMaintenance();
  const vehicleMaintenance = useVehicleMaintenance();
  
  // Track data sync status for showing loading states
  const { isSyncing: isDataSyncing, isSynced: _isDataSynced, categories: syncCategories } = useDataSyncStatus();
  
  // Show loading if:
  // 1. TanStack query is loading, OR
  // 2. Data sync is in progress AND we have no data yet AND sync hasn't completed
  const showAppliancesLoading = isLoadingAppliances || (isDataSyncing && appliances.length === 0 && !syncCategories.appliances.synced);
  const showVehiclesLoading = isLoadingVehicles || (isDataSyncing && vehicles.length === 0 && !syncCategories.vehicles.synced);
  const showCompaniesLoading = isLoadingCompanies || (isDataSyncing && companies.length === 0 && !syncCategories.companies.synced);
  const showMaintenanceLoading = isLoadingMaintenance || (isDataSyncing && maintenance.length === 0 && !syncCategories.maintenance.synced);
  const showWarrantiesLoading = isLoadingWarranties || (isDataSyncing && warranties.length === 0 && !syncCategories.warranties?.synced);
  const showPetsLoading = isLoadingPets || (isDataSyncing && pets.length === 0 && !syncCategories.pets?.synced);
  const showProjectsLoading = isLoadingProjects || (isDataSyncing && projects.length === 0 && !syncCategories.projects?.synced);
  
  // Active (non-archived) warranties
  const activeWarranties = useMemo(() => warranties.filter(w => !w.isArchived), [warranties]);

  // All active warranties with end dates that have not expired, sorted by expiration
  const activeDatedWarranties = useMemo(() => {
    return activeWarranties
      .map(warranty => ({
        warranty,
        endDate: parseWarrantyEndDate(warranty),
        expired: isWarrantyExpired(warranty),
        expiringSoon: isWarrantyExpiringSoon(warranty),
      }))
      .filter(w => w.endDate !== null && !w.expired)
      .sort((a, b) => {
        if (!a.endDate) return 1;
        if (!b.endDate) return -1;
        return a.endDate.getTime() - b.endDate.getTime();
      });
  }, [activeWarranties]);

  // Get next 3 warranties about to expire
  const nextExpiringWarranties = useMemo(
    () => activeDatedWarranties.slice(0, 3),
    [activeDatedWarranties]
  );
  
  // Get count of expired active warranties
  const expiredWarrantiesCount = useMemo(() => {
    return activeWarranties.filter(w => isWarrantyExpired(w)).length;
  }, [activeWarranties]);
  
  // Helper to get warranty icon based on linked type
  const getWarrantyTypeIcon = (warranty: Warranty) => {
    if (warranty.linkedType === 'appliance') return Package;
    if (warranty.linkedType === 'vehicle') return Car;
    if (warranty.linkedType === 'home_feature') return Home;
    if (warranty.linkedType === 'custom') return Tag;
    return Shield;
  };
  
  // Get linked item name for warranty
  const getWarrantyLinkedItemName = (warranty: Warranty): string | null => {
    if (warranty.linkedType === 'appliance' && warranty.linkedItemId) {
      const appliance = appliances.find(a => a.id === warranty.linkedItemId);
      return appliance?.model || warranty.linkedItemName || null;
    }
    if (warranty.linkedType === 'vehicle' && warranty.linkedItemId) {
      const vehicle = vehicles.find(v => v.id === warranty.linkedItemId);
      return vehicle?.name || warranty.linkedItemName || null;
    }
    if (warranty.linkedType === 'home_feature' || warranty.linkedType === 'custom') {
      return warranty.linkedItemName || null;
    }
    return null;
  };

  // Edit mode for reordering dashboard cards
  const [isEditMode, setIsEditMode] = useState(false);
  const [draggedWidget, setDraggedWidget] = useState<WidgetId | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null); // Index where the card will be inserted
  const [dragPosition, setDragPosition] = useState<{ x: number; y: number } | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [draggedWidgetSize, setDraggedWidgetSize] = useState<{ width: number; height: number } | null>(null);
  const widgetRefs = useRef<Map<WidgetId, HTMLDivElement>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Hysteresis state to prevent flickering when cursor is between columns
  const lastDropIndexRef = useRef<number | null>(null);
  const lastDropTimeRef = useRef<number>(0);
  const _DROP_INDEX_HYSTERESIS_THRESHOLD = 50; // Minimum distance (px) to switch drop zones
  const DROP_INDEX_DEBOUNCE_MS = 100; // Minimum time between drop index changes
  
  // Long press state for touch drag (allows scrolling with quick swipes)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const pendingDragWidgetRef = useRef<WidgetId | null>(null);
  const [isLongPressing, setIsLongPressing] = useState(false);
  const LONG_PRESS_DURATION = 300; // ms to hold before drag starts
  const LONG_PRESS_MOVE_THRESHOLD = 10; // px movement allowed during long press
  
  // Widget order state - stored separately from tab order
  const [widgetOrder, setWidgetOrder] = useLocalStorage<WidgetId[]>('cypherlog-widget-order', []);
  
  // Hidden widgets state - widgets user has chosen to hide
  const [hiddenWidgets, setHiddenWidgets] = useLocalStorage<WidgetId[]>('cypherlog-hidden-widgets', []);
  
  // Generate random animation parameters for each widget (persist across renders)
  // This creates the iOS-style "fake randomness" effect
  const [animationParams] = useState<Map<WidgetId, { delay: number; duration: number }>>(() => {
    const params = new Map<WidgetId, { delay: number; duration: number }>();
    const allWidgets: WidgetId[] = ['appliances', 'vehicles', 'companies', 'home-maintenance', 'vehicle-maintenance', 'warranties', 'projects', 'pets'];
    allWidgets.forEach(widget => {
      // Random negative delay (-0.06s to -0.94s) to offset animation start
      // Random duration (0.275s to 0.41s) for slight speed variation (25% slower than original)
      params.set(widget, {
        delay: -(Math.random() * 0.88 + 0.06), // -0.06s to -0.94s
        duration: Math.random() * 0.135 + 0.275, // 0.275s to 0.41s
      });
    });
    return params;
  });

  const hasActiveTabs = preferences.activeTabs.length > 0;

  // Get unique rooms from appliances
  const usedRooms = useMemo(() => {
    const rooms = new Set<string>();
    appliances.forEach(appliance => {
      if (appliance.room) {
        rooms.add(appliance.room);
      }
    });
    // Sort alphabetically, but put "Uncategorized" at the end
    return Array.from(rooms).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
  }, [appliances]);

  // Get unique vehicle types from vehicles
  const usedVehicleTypes = useMemo(() => {
    const types = new Set<string>();
    vehicles.forEach(vehicle => {
      if (vehicle.vehicleType) {
        types.add(vehicle.vehicleType);
      }
    });
    return Array.from(types).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
  }, [vehicles]);

  // Helper to get last completion date for a maintenance item
  const getLastCompletionDate = (maintenanceId: string): string | undefined => {
    const maintenanceCompletions = completions.filter(c => c.maintenanceId === maintenanceId);
    if (maintenanceCompletions.length === 0) return undefined;
    return maintenanceCompletions[0].completedDate;
  };

  // Calculate maintenance with due dates for sorting
  const getMaintenanceWithDueDate = (
    maint: MaintenanceSchedule,
    referenceDate: string | undefined
  ): { maint: MaintenanceSchedule; dueDate: Date | null; isOverdue: boolean; isDueSoon: boolean } => {
    const lastCompletion = getLastCompletionDate(maint.id);
    const { nextDue: dueDate, overdue, dueSoon } = resolveMaintenanceDueStatus(
      maint,
      referenceDate,
      lastCompletion
    );
    return { maint, dueDate, isOverdue: overdue, isDueSoon: dueSoon };
  };

  // Get home maintenance tasks due within 6 months, sorted by due date
  const upcomingHomeMaintenance = useMemo(() => {
    const sixMonthsFromNow = new Date();
    sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);
    
    const tasks = applianceMaintenance
      .filter(maint => !maint.isArchived)
      .map(maint => {
        const appliance = appliances.find(a => a.id === maint.applianceId);
        return {
          ...getMaintenanceWithDueDate(maint, appliance?.purchaseDate),
          appliance,
        };
      });
    
    // Filter to only include tasks due within 6 months (or overdue), then sort
    return tasks
      .filter(task => {
        if (!task.dueDate) return false;
        // Include if overdue or within 6 months
        return task.dueDate <= sixMonthsFromNow;
      })
      .sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.getTime() - b.dueDate.getTime();
      })
      .slice(0, 5);
  }, [applianceMaintenance, appliances, completions]);

  // Get vehicle maintenance tasks due within 6 months, sorted by due date
  const upcomingVehicleMaintenance = useMemo(() => {
    const sixMonthsFromNow = new Date();
    sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);
    
    const tasks = vehicleMaintenance
      .filter(maint => !maint.isArchived)
      .map(maint => {
        const vehicle = vehicles.find(v => v.id === maint.vehicleId);
        return {
          ...getMaintenanceWithDueDate(maint, vehicle?.purchaseDate),
          vehicle,
        };
      });
    
    // Filter to only include tasks due within 6 months (or overdue), then sort
    return tasks
      .filter(task => {
        if (!task.dueDate) return false;
        // Include if overdue or within 6 months
        return task.dueDate <= sixMonthsFromNow;
      })
      .sort((a, b) => {
        if (!a.dueDate && !b.dueDate) return 0;
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.getTime() - b.dueDate.getTime();
      })
      .slice(0, 5);
  }, [vehicleMaintenance, vehicles, completions]);

// Get unique company types from companies
  const usedCompanyTypes = useMemo(() => {
    const types = new Set<string>();
    companies.forEach(company => {
      if (company.serviceType) {
        types.add(company.serviceType);
      }
    });
    return Array.from(types).sort((a, b) => {
      if (a === 'Uncategorized' || a === 'Other') return 1;
      if (b === 'Uncategorized' || b === 'Other') return -1;
      return a.localeCompare(b);
    });
  }, [companies]);

  // Get unique warranty types from active warranties
  const usedWarrantyTypes = useMemo(() => {
    const types = new Set<string>();
    activeWarranties.forEach(warranty => {
      if (warranty.warrantyType) {
        types.add(warranty.warrantyType);
      }
    });
    return Array.from(types).sort((a, b) => {
      if (a === 'Uncategorized' || a === 'Other') return 1;
      if (b === 'Uncategorized' || b === 'Other') return -1;
      return a.localeCompare(b);
    });
  }, [activeWarranties]);

  // Get unique pet types from pets (filter out archived)
  const activePets = useMemo(() => pets.filter(p => !p.isArchived), [pets]);
  const usedPetTypes = useMemo(() => {
    const types = new Set<string>();
    activePets.forEach(pet => {
      if (pet.petType) {
        types.add(pet.petType);
      }
    });
    return Array.from(types).sort((a, b) => {
      if (a === 'Uncategorized' || a === 'Other') return 1;
      if (b === 'Uncategorized' || b === 'Other') return -1;
      return a.localeCompare(b);
    });
  }, [activePets]);

  // Get active (non-archived) projects
  const activeProjects = useMemo(() => projects.filter(p => !p.isArchived), [projects]);

  // Get ordered list of active widgets based on active tabs (excluding hidden)
  const activeWidgets = useMemo((): WidgetId[] => {
    // Get all widgets for active tabs
    const widgetsFromTabs: WidgetId[] = [];
    preferences.activeTabs.forEach(tabId => {
      if (tabId === 'maintenance') {
        // Maintenance tab has two widgets
        widgetsFromTabs.push('home-maintenance', 'vehicle-maintenance');
      } else {
        widgetsFromTabs.push(tabId as WidgetId);
      }
    });
    
    // If we have a stored order, use it but filter to only active widgets
    let orderedWidgets: WidgetId[];
    if (widgetOrder.length > 0) {
      orderedWidgets = widgetOrder.filter(w => widgetsFromTabs.includes(w));
      // Add any new widgets not in the stored order
      const missingWidgets = widgetsFromTabs.filter(w => !widgetOrder.includes(w));
      orderedWidgets = [...orderedWidgets, ...missingWidgets];
    } else {
      orderedWidgets = widgetsFromTabs;
    }
    
    // Filter out hidden widgets
    return orderedWidgets.filter(w => !hiddenWidgets.includes(w));
  }, [preferences.activeTabs, widgetOrder, hiddenWidgets]);

  // Get list of hidden widgets that could be shown (from active tabs)
  const hiddenActiveWidgets = useMemo((): WidgetId[] => {
    const widgetsFromTabs: WidgetId[] = [];
    preferences.activeTabs.forEach(tabId => {
      if (tabId === 'maintenance') {
        widgetsFromTabs.push('home-maintenance', 'vehicle-maintenance');
      } else {
        widgetsFromTabs.push(tabId as WidgetId);
      }
    });
    return hiddenWidgets.filter(w => widgetsFromTabs.includes(w));
  }, [preferences.activeTabs, hiddenWidgets]);

  // Auto-scroll: only in top/bottom 12.5% of viewport; middle 75% is no-scroll so the screen stays still
  const EDGE_ZONE_FRACTION = 0.125; // 12.5% from top and bottom
  const AUTO_SCROLL_PX_PER_FRAME = 2; // slow, deliberate autoscroll
  const autoScrollRef = useRef<number | null>(null);
  const currentPointerY = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const scrollLockRef = useRef<string | null>(null); // restore overflow when drag ends

  // Keep the ref in sync with state
  useEffect(() => {
    isDraggingRef.current = !!draggedWidget;
  }, [draggedWidget]);

  // Auto-scroll only when pointer is in the top or bottom edge zones; middle 75% = no scroll
  const performAutoScroll = useCallback(() => {
    if (!isDraggingRef.current) {
      autoScrollRef.current = null;
      return;
    }

    const viewportHeight = window.innerHeight;
    const y = currentPointerY.current;

    const topBound = viewportHeight * EDGE_ZONE_FRACTION;
    const bottomBound = viewportHeight * (1 - EDGE_ZONE_FRACTION);

    let scrollAmount = 0;

    if (y < topBound) {
      // Top 12.5%: scroll up slowly (closer to top = same speed, keep it simple)
      scrollAmount = -AUTO_SCROLL_PX_PER_FRAME;
    } else if (y > bottomBound) {
      // Bottom 12.5%: scroll down slowly
      scrollAmount = AUTO_SCROLL_PX_PER_FRAME;
    }
    // Middle 75%: scrollAmount stays 0, screen does not move

    if (scrollAmount !== 0) {
      window.scrollBy(0, scrollAmount);
    }

    if (isDraggingRef.current) {
      autoScrollRef.current = requestAnimationFrame(performAutoScroll);
    }
  }, []);

  // When dragging: lock body scroll (so PWA doesn't scroll on touch/mouse move) and start edge-only autoscroll loop
  useEffect(() => {
    if (draggedWidget) {
      // Prevent page from scrolling with the finger/mouse; only our edge autoscroll will move the page
      scrollLockRef.current = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      if (!autoScrollRef.current) {
        autoScrollRef.current = requestAnimationFrame(performAutoScroll);
      }
    } else {
      if (scrollLockRef.current !== null) {
        document.body.style.overflow = scrollLockRef.current;
        scrollLockRef.current = null;
      }
      if (autoScrollRef.current) {
        cancelAnimationFrame(autoScrollRef.current);
        autoScrollRef.current = null;
      }
    }

    return () => {
      if (scrollLockRef.current !== null) {
        document.body.style.overflow = scrollLockRef.current;
        scrollLockRef.current = null;
      }
      if (autoScrollRef.current) {
        cancelAnimationFrame(autoScrollRef.current);
        autoScrollRef.current = null;
      }
    };
  }, [draggedWidget, performAutoScroll]);

  // Shared drag start logic for both mouse and touch
  const startDrag = useCallback((clientX: number, clientY: number, widgetId: WidgetId) => {
    const widgetElement = widgetRefs.current.get(widgetId);
    if (!widgetElement) return;
    
    const rect = widgetElement.getBoundingClientRect();
    
    // Calculate offset from pointer to widget's top-left corner
    setDragOffset({
      x: clientX - rect.left,
      y: clientY - rect.top
    });
    
    // Store the widget's size for the floating element
    setDraggedWidgetSize({
      width: rect.width,
      height: rect.height
    });
    
    setDraggedWidget(widgetId);
    setDragPosition({ x: clientX, y: clientY });
    currentPointerY.current = clientY;
  }, []);

  // Shared drag move logic for both mouse and touch
  const moveDrag = useCallback((clientX: number, clientY: number) => {
    if (!draggedWidget) return;
    
    setDragPosition({ x: clientX, y: clientY });
    currentPointerY.current = clientY; // Update for auto-scroll
    
    // Find the best drop position based on cursor location
    const draggedIndex = activeWidgets.indexOf(draggedWidget);
    
    // Find the widget whose bounding box contains the cursor
    // This provides more stable behavior than just checking Y position
    let hoveredWidgetIndex: number | null = null;
    let hoveredRect: DOMRect | null = null;
    
    activeWidgets.forEach((widgetId, index) => {
      if (widgetId === draggedWidget) return;
      
      const element = widgetRefs.current.get(widgetId);
      if (!element) return;
      
      const rect = element.getBoundingClientRect();
      
      // Check if cursor is within the horizontal bounds of this widget
      // This helps when there are two columns - we only consider widgets in the same column
      if (clientX >= rect.left && clientX <= rect.right) {
        // Check if cursor overlaps vertically with this widget
        if (clientY >= rect.top - 20 && clientY <= rect.bottom + 20) {
          hoveredWidgetIndex = index;
          hoveredRect = rect;
        }
      }
    });
    
    let bestDropIndex: number | null = null;
    
    if (hoveredWidgetIndex !== null && hoveredRect !== null) {
      const rect: DOMRect = hoveredRect;
      const midY = rect.top + rect.height / 2;
      // Determine if we should insert before or after the hovered widget
      if (clientY < midY) {
        bestDropIndex = hoveredWidgetIndex;
      } else {
        bestDropIndex = hoveredWidgetIndex + 1;
      }
    } else {
      // Fallback: find the closest widget by combined distance
      let bestDistance = Infinity;
      
      activeWidgets.forEach((widgetId, index) => {
        if (widgetId === draggedWidget) return;
        
        const element = widgetRefs.current.get(widgetId);
        if (!element) return;
        
        const rect = element.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        
        // Use combined distance (weighted towards Y for vertical list feel)
        const distX = Math.abs(clientX - centerX);
        const distY = Math.abs(clientY - centerY);
        const distance = distY + distX * 0.3; // Weight X less than Y
        
        if (distance < bestDistance) {
          bestDistance = distance;
          const midY = rect.top + rect.height / 2;
          if (clientY < midY) {
            bestDropIndex = index;
          } else {
            bestDropIndex = index + 1;
          }
        }
      });
    }
    
    // Adjust drop index if we're dragging from before the drop point
    if (bestDropIndex !== null && draggedIndex < bestDropIndex) {
      bestDropIndex = bestDropIndex - 1;
    }
    
    // Don't show drop indicator at the dragged item's current position
    if (bestDropIndex === draggedIndex) {
      bestDropIndex = null;
    }
    
    // Apply hysteresis to prevent flickering
    // Only change the drop index if:
    // 1. This is a new drag (no previous index), or
    // 2. Enough time has passed since last change, or
    // 3. The change is to/from null (starting/ending a valid drop zone)
    const now = Date.now();
    const timeSinceLastChange = now - lastDropTimeRef.current;
    const previousIndex = lastDropIndexRef.current;
    
    const shouldUpdate = 
      previousIndex === null || // No previous index
      bestDropIndex === null || // Moving to invalid zone
      previousIndex !== bestDropIndex && timeSinceLastChange > DROP_INDEX_DEBOUNCE_MS; // Debounce check
    
    if (shouldUpdate && bestDropIndex !== previousIndex) {
      lastDropIndexRef.current = bestDropIndex;
      lastDropTimeRef.current = now;
      setDropIndex(bestDropIndex);
    }
  }, [draggedWidget, activeWidgets]);

  // Shared drag end logic for both mouse and touch
  const endDrag = useCallback(() => {
    if (!draggedWidget) return;
    
    // Stop auto-scroll
    if (autoScrollRef.current) {
      cancelAnimationFrame(autoScrollRef.current);
      autoScrollRef.current = null;
    }
    
    // If we have a valid drop index, perform the reorder
    if (dropIndex !== null) {
      const currentOrder = [...activeWidgets];
      const draggedIndex = currentOrder.indexOf(draggedWidget);

      if (draggedIndex !== -1 && dropIndex !== draggedIndex) {
        // Remove dragged item
        currentOrder.splice(draggedIndex, 1);
        // Insert at new position (adjust if needed after removal)
        const insertIndex = dropIndex > draggedIndex ? dropIndex : dropIndex;
        currentOrder.splice(insertIndex, 0, draggedWidget);
        setWidgetOrder(currentOrder);
      }
    }
    
    // Reset drag state
    setDraggedWidget(null);
    setDropIndex(null);
    setDragPosition(null);
    setDraggedWidgetSize(null);
    
    // Reset hysteresis tracking
    lastDropIndexRef.current = null;
    lastDropTimeRef.current = 0;
  }, [draggedWidget, dropIndex, activeWidgets, setWidgetOrder]);

  // Mouse-based drag and drop handlers
  const handleMouseDown = useCallback((e: React.MouseEvent, widgetId: WidgetId) => {
    if (!isEditMode) return;
    startDrag(e.clientX, e.clientY, widgetId);
    e.preventDefault();
  }, [isEditMode, startDrag]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    moveDrag(e.clientX, e.clientY);
  }, [moveDrag]);

  const handleMouseUp = useCallback(() => {
    endDrag();
  }, [endDrag]);

  // Cancel any pending long press
  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartPosRef.current = null;
    pendingDragWidgetRef.current = null;
    setIsLongPressing(false);
  }, []);

  // Touch-based drag and drop handlers for mobile
  // Uses long-press to initiate drag, allowing normal scrolling with quick swipes
  const handleTouchStart = useCallback((e: React.TouchEvent, widgetId: WidgetId) => {
    if (!isEditMode) return;
    
    const touch = e.touches[0];
    if (!touch) return;
    
    // Store touch start position and widget for potential long press
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    pendingDragWidgetRef.current = widgetId;
    
    // Start long press timer
    longPressTimerRef.current = setTimeout(() => {
      // Long press detected - start dragging
      if (touchStartPosRef.current && pendingDragWidgetRef.current) {
        setIsLongPressing(false);
        startDrag(touchStartPosRef.current.x, touchStartPosRef.current.y, pendingDragWidgetRef.current);
        // Trigger haptic feedback if available
        if (navigator.vibrate) {
          navigator.vibrate(50);
        }
      }
      longPressTimerRef.current = null;
    }, LONG_PRESS_DURATION);
    
    setIsLongPressing(true);
    
    // Don't prevent default here - allow scrolling until long press is confirmed
  }, [isEditMode, startDrag]);

  // Prevent context menu on touch devices when in edit mode
  // This stops the browser's native "save image / share" menu from appearing on long press
  const handleContextMenu = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (isEditMode) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, [isEditMode]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    
    // If we're actively dragging, handle the drag
    if (draggedWidget) {
      moveDrag(touch.clientX, touch.clientY);
      // Prevent scrolling while dragging
      e.preventDefault();
      return;
    }
    
    // If we're waiting for long press, check if user moved too much (they want to scroll)
    if (touchStartPosRef.current && longPressTimerRef.current) {
      const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
      const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
      
      if (dx > LONG_PRESS_MOVE_THRESHOLD || dy > LONG_PRESS_MOVE_THRESHOLD) {
        // User moved too much - they want to scroll, cancel long press
        cancelLongPress();
      }
    }
  }, [draggedWidget, moveDrag, cancelLongPress]);

  const handleTouchEnd = useCallback(() => {
    // Cancel any pending long press
    cancelLongPress();
    // End any active drag
    endDrag();
  }, [cancelLongPress, endDrag]);

  // Add and remove global mouse event listeners
  useEffect(() => {
    if (draggedWidget) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      // Prevent text selection while dragging
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'grabbing';
    }
    
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [draggedWidget, handleMouseMove, handleMouseUp]);

  // Add and remove global touch event listeners
  // Listen when dragging OR when waiting for long press (to detect scroll attempts)
  useEffect(() => {
    const shouldListen = draggedWidget || isLongPressing;
    
    if (shouldListen) {
      // Use passive: false to allow preventDefault on touchmove when actively dragging
      document.addEventListener('touchmove', handleTouchMove, { passive: false });
      document.addEventListener('touchend', handleTouchEnd);
      document.addEventListener('touchcancel', handleTouchEnd);
    }
    
    return () => {
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [draggedWidget, isLongPressing, handleTouchMove, handleTouchEnd]);
  
  // Cleanup long press timer on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  // Prevent context menu globally when in edit mode (prevents iOS "save image" dialog)
  useEffect(() => {
    if (!isEditMode) return;
    
    const preventContextMenu = (e: Event) => {
      // Only prevent when we're in edit mode and interacting with the widget area
      if (containerRef.current?.contains(e.target as Node)) {
        e.preventDefault();
      }
    };
    
    document.addEventListener('contextmenu', preventContextMenu);
    
    return () => {
      document.removeEventListener('contextmenu', preventContextMenu);
    };
  }, [isEditMode]);

  // Hide a widget
  const hideWidget = useCallback((widgetId: WidgetId) => {
    if (!hiddenWidgets.includes(widgetId)) {
      setHiddenWidgets([...hiddenWidgets, widgetId]);
    }
  }, [hiddenWidgets, setHiddenWidgets]);

  // Unhide a widget
  const unhideWidget = useCallback((widgetId: WidgetId) => {
    setHiddenWidgets(hiddenWidgets.filter(w => w !== widgetId));
  }, [hiddenWidgets, setHiddenWidgets]);

  // Get animation styles for a specific widget (iOS-style random parameters)
  const getAnimationStyle = (widgetId: WidgetId): React.CSSProperties => {
    const params = animationParams.get(widgetId) ?? { delay: -0.3, duration: 0.25 };
    return {
      animationDelay: `${params.delay}s`,
      animationDuration: `${params.duration}s`,
    };
  };
  
  // Get the appropriate wiggle class based on widget index (alternating even/odd)
  const getWiggleClass = (index: number): string => {
    return index % 2 === 0 ? 'animate-wiggle-card-even' : 'animate-wiggle-card-odd';
  };

  return (
    <section className="space-y-6 relative">
      {/* Floating Reorder/Done Button - fixed in right margin near top */}
      {/* Show if: has tabs AND (more than 1 visible widget OR has hidden widgets to potentially restore) */}
      {hasActiveTabs && (activeWidgets.length > 1 || hiddenActiveWidgets.length > 0) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsEditMode(!isEditMode)}
          className={cn(
            "fixed right-4 top-40 z-40 gap-1.5 px-3 py-2 h-auto rounded-lg shadow-lg",
            isEditMode
              ? "bg-rose-600 text-white hover:bg-rose-700 border border-rose-700"
              : "bg-card text-muted-foreground hover:bg-primary/10 hover:text-primary border border-border"
          )}
        >
          {isEditMode ? (
            <>
              <Check className="h-4 w-4" />
              <span className="text-sm font-medium">Done</span>
            </>
          ) : (
            <Pencil className="h-4 w-4" />
          )}
        </Button>
      )}

      {/* Welcome / Dashboard Header */}
      <div className="flex items-center justify-center py-4">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-foreground flex items-center justify-center gap-2">
            <Home className="h-6 w-6 text-primary" />
            Dashboard
          </h2>
          <p className="text-muted-foreground mt-1">
            Overview of your Home
          </p>
        </div>
      </div>

      {/* Property Profile - single property for now; see docs/MULTI_PROPERTY_PLAN.md */}
      <PropertyProfileCard />

      {/* No tabs added yet */}
      {!hasActiveTabs && (
        <Card className="bg-theme-gradient-card border-border">
          <CardContent className="py-12 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/20 mb-4">
              <Sparkles className="h-8 w-8 text-primary" />
            </div>
            <h3 className="text-xl font-semibold text-foreground mb-2">
              Get Started
            </h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Add sections to start tracking your home appliances, vehicles, maintenance schedules, and more.
            </p>
            <Button
              onClick={onAddTab}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              Add Your First Section
            </Button>
          </CardContent>
        </Card>
      )}

{/* Dashboard widgets - masonry layout with consistent spacing */}
      {hasActiveTabs && (
        <div ref={containerRef} className="columns-1 md:columns-2 gap-4 space-y-4">
          {activeWidgets.map((widgetId, index) => {
            const draggedIndex = draggedWidget ? activeWidgets.indexOf(draggedWidget) : -1;
            // Show drop indicator before this card if dropIndex matches
            // Account for the removed dragged item when calculating display position
            const showDropBefore = dropIndex !== null && draggedWidget && (
              draggedIndex < index 
                ? dropIndex === index - 1 
                : dropIndex === index
            );
            const config = getWidgetConfig(widgetId);
            if (!config) return null;
            
            const isDragging = draggedWidget === widgetId;
            
            // Render widget content based on type
            const renderWidgetContent = () => {
              switch (widgetId) {
                case 'appliances':
                  return (
                    <WidgetCard
                      title="My Stuff"
                      icon={Package}
                      onClick={() => !isEditMode && onNavigateToTab('appliances')}
                      isLoading={showAppliancesLoading}
                      clickable={!isEditMode}
                    >
                      {appliances.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No items tracked yet</p>
                      ) : usedRooms.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No rooms assigned yet</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {usedRooms.map(room => {
                            const count = appliances.filter(a => a.room === room).length;
                            return (
                              <button
                                key={room}
                                onClick={(e) => {
                                  if (isEditMode) {
                                    e.stopPropagation();
                                    return;
                                  }
                                  e.stopPropagation();
                                  onNavigateToTab('appliances', `room-${room}`);
                                }}
                                disabled={isEditMode}
                                className={cn(
                                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors",
                                  !isEditMode && "hover:bg-primary/20"
                                )}
                              >
                                <Home className="h-3.5 w-3.5" />
                                {room}
                                <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 bg-primary/20">
                                  {count}
                                </Badge>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </WidgetCard>
                  );
                  
                case 'vehicles':
                  return (
                    <WidgetCard
                      title="Vehicles"
                      icon={Car}
                      onClick={() => !isEditMode && onNavigateToTab('vehicles')}
                      isLoading={showVehiclesLoading}
                      clickable={!isEditMode}
                    >
                      {vehicles.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No vehicles tracked yet</p>
                      ) : usedVehicleTypes.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No vehicle types assigned yet</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {usedVehicleTypes.map(type => {
                            const count = vehicles.filter(v => v.vehicleType === type).length;
                            return (
                              <button
                                key={type}
                                onClick={(e) => {
                                  if (isEditMode) {
                                    e.stopPropagation();
                                    return;
                                  }
                                  e.stopPropagation();
                                  onNavigateToTab('vehicles', `type-${type}`);
                                }}
                                disabled={isEditMode}
                                className={cn(
                                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors",
                                  !isEditMode && "hover:bg-primary/20"
                                )}
                              >
                                <Car className="h-3.5 w-3.5" />
                                {type}
                                <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 bg-primary/20">
                                  {count}
                                </Badge>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </WidgetCard>
                  );
                  
                case 'companies':
                  return (
                    <WidgetCard
                      title="Companies & Services"
                      icon={Users}
                      onClick={() => !isEditMode && onNavigateToTab('companies')}
                      isLoading={showCompaniesLoading}
                      clickable={!isEditMode}
                    >
                      {companies.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No companies added yet</p>
                      ) : usedCompanyTypes.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No service types assigned yet</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {usedCompanyTypes.slice(0, 6).map(type => {
                            const count = companies.filter(c => c.serviceType === type).length;
                            return (
                              <button
                                key={type}
                                onClick={(e) => {
                                  if (isEditMode) {
                                    e.stopPropagation();
                                    return;
                                  }
                                  e.stopPropagation();
                                  onNavigateToTab('companies', `type-${type}`);
                                }}
                                disabled={isEditMode}
                                className={cn(
                                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors",
                                  !isEditMode && "hover:bg-primary/20"
                                )}
                              >
                                <Users className="h-3.5 w-3.5" />
                                {type}
                                <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 bg-primary/20">
                                  {count}
                                </Badge>
                              </button>
                            );
                          })}
                          {usedCompanyTypes.length > 6 && (
                            <span className="text-sm text-muted-foreground self-center">
                              +{usedCompanyTypes.length - 6} more
                            </span>
                          )}
                        </div>
                      )}
                    </WidgetCard>
                  );
                  
                case 'home-maintenance':
                  return (
                    <WidgetCard
                      title="Upcoming Home Maintenance"
                      icon={Home}
                      onClick={() => !isEditMode && onNavigateToTab('maintenance', 'home-maintenance')}
                      isLoading={showMaintenanceLoading}
                      clickable={!isEditMode}
                      badge={upcomingHomeMaintenance.filter(m => m.isOverdue).length > 0 ? {
                        text: `${upcomingHomeMaintenance.filter(m => m.isOverdue).length} overdue`,
                        variant: 'destructive' as const,
                      } : undefined}
                    >
                      {upcomingHomeMaintenance.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No maintenance needed in the next 6 months</p>
                      ) : (
                        <div className="space-y-2">
                          {upcomingHomeMaintenance.slice(0, 3).map(({ maint, dueDate, isOverdue: itemOverdue, isDueSoon: itemDueSoon, appliance }) => (
                            <div
                              key={maint.id}
                              className={cn(
                                "flex items-center justify-between text-sm p-2 rounded-lg",
                                itemOverdue 
                                  ? 'bg-red-50 dark:bg-red-900/30' 
                                  : itemDueSoon 
                                    ? 'bg-amber-50 dark:bg-amber-900/30' 
                                    : 'bg-slate-50 dark:bg-slate-700/30'
                              )}
                            >
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-slate-700 dark:text-slate-200 truncate">
                                  {maint.description}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {appliance?.model 
                                    ? (maint.homeFeature ? `${appliance.model} - ${maint.homeFeature}` : appliance.model)
                                    : (maint.homeFeature || 'Home')}
                                </p>
                              </div>
                              <div className="text-right shrink-0 ml-2">
                                <p className={cn(
                                  "text-xs font-medium",
                                  itemOverdue
                                    ? 'text-red-600 dark:text-red-400'
                                    : itemDueSoon
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-600 dark:text-slate-300'
                                )}>
                                  {formatDueDate(dueDate)}
                                </p>
                              </div>
                            </div>
                          ))}
                          {upcomingHomeMaintenance.length > 3 && (
                            <p className="text-xs text-muted-foreground text-center">
                              +{upcomingHomeMaintenance.length - 3} more tasks
                            </p>
                          )}
                        </div>
                      )}
                    </WidgetCard>
                  );
                  
                case 'vehicle-maintenance':
                  return (
                    <WidgetCard
                      title="Upcoming Vehicle Maintenance"
                      icon={Car}
                      onClick={() => !isEditMode && onNavigateToTab('maintenance', 'vehicle-maintenance')}
                      isLoading={showMaintenanceLoading || showVehiclesLoading}
                      clickable={!isEditMode}
                      badge={upcomingVehicleMaintenance.filter(m => m.isOverdue).length > 0 ? {
                        text: `${upcomingVehicleMaintenance.filter(m => m.isOverdue).length} overdue`,
                        variant: 'destructive' as const,
                      } : undefined}
                    >
                      {upcomingVehicleMaintenance.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No maintenance needed in the next 6 months</p>
                      ) : (
                        <div className="space-y-2">
                          {upcomingVehicleMaintenance.slice(0, 3).map(({ maint, dueDate, isOverdue: vehOverdue, isDueSoon: vehDueSoon, vehicle }) => (
                            <div
                              key={maint.id}
                              className={cn(
                                "flex items-center justify-between text-sm p-2 rounded-lg",
                                vehOverdue 
                                  ? 'bg-red-50 dark:bg-red-900/30' 
                                  : vehDueSoon 
                                    ? 'bg-amber-50 dark:bg-amber-900/30' 
                                    : 'bg-slate-50 dark:bg-slate-700/30'
                              )}
                            >
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-slate-700 dark:text-slate-200 truncate">
                                  {maint.description}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {vehicle?.name || 'Vehicle'}
                                </p>
                              </div>
                              <div className="text-right shrink-0 ml-2">
                                <p className={cn(
                                  "text-xs font-medium",
                                  vehOverdue
                                    ? 'text-red-600 dark:text-red-400'
                                    : vehDueSoon
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-600 dark:text-slate-300'
                                )}>
                                  {formatDueDate(dueDate)}
                                </p>
                              </div>
                            </div>
                          ))}
                          {upcomingVehicleMaintenance.length > 3 && (
                            <p className="text-xs text-muted-foreground text-center">
                              +{upcomingVehicleMaintenance.length - 3} more tasks
                            </p>
                          )}
                        </div>
                      )}
                    </WidgetCard>
                  );
                  
                case 'warranties':
                  return (
                    <WidgetCard
                      title="Warranties"
                      icon={Shield}
                      onClick={() => !isEditMode && onNavigateToTab('warranties')}
                      isLoading={showWarrantiesLoading}
                      clickable={!isEditMode}
                      badge={expiredWarrantiesCount > 0 ? {
                        text: `${expiredWarrantiesCount} expired`,
                        variant: 'destructive' as const,
                      } : undefined}
                    >
                      {activeWarranties.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No warranties tracked yet</p>
                      ) : (
                        <div className="space-y-3">
                          {/* Warranty status section */}
                          {nextExpiringWarranties.length === 0 ? (
                            <div className={cn(
                              "flex items-center gap-2 p-2 rounded-lg",
                              expiredWarrantiesCount > 0
                                ? "bg-amber-50 dark:bg-amber-900/30"
                                : "bg-muted/50"
                            )}>
                              <CheckCircle2 className={cn(
                                "h-4 w-4",
                                expiredWarrantiesCount > 0
                                  ? "text-amber-600 dark:text-amber-400"
                                  : "text-muted-foreground"
                              )} />
                              <span className={cn(
                                "text-sm",
                                expiredWarrantiesCount > 0
                                  ? "text-amber-800 dark:text-amber-200"
                                  : "text-muted-foreground"
                              )}>
                                No active warranties with upcoming expiration
                              </span>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {nextExpiringWarranties.map(({ warranty, expiringSoon }) => {
                                const WarrantyIcon = getWarrantyTypeIcon(warranty);
                                const linkedName = getWarrantyLinkedItemName(warranty);
                                const timeRemaining = formatWarrantyTimeRemaining(warranty);
                                
                                return (
                                  <div
                                    key={warranty.id}
                                    className={cn(
                                      "flex items-center justify-between text-sm p-2 rounded-lg",
                                      expiringSoon 
                                        ? 'bg-amber-50 dark:bg-amber-900/30' 
                                        : 'bg-slate-50 dark:bg-slate-700/30'
                                    )}
                                  >
                                    <div className="flex items-center gap-2 flex-1 min-w-0">
                                      <WarrantyIcon className={cn(
                                        "h-4 w-4 shrink-0",
                                        expiringSoon ? "text-amber-600 dark:text-amber-400" : "text-primary"
                                      )} />
                                      <div className="min-w-0">
                                        <p className="font-medium text-slate-700 dark:text-slate-200 truncate">
                                          {warranty.name}
                                        </p>
                                        {linkedName && (
                                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                            {linkedName}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    <div className="text-right shrink-0 ml-2">
                                      <p className={cn(
                                        "text-xs font-medium",
                                        expiringSoon
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-slate-600 dark:text-slate-300'
                                      )}>
                                        {timeRemaining}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                              {activeDatedWarranties.length > 3 && (
                                <p className="text-xs text-muted-foreground text-center">
                                  +{activeDatedWarranties.length - 3} more warranties
                                </p>
                              )}
                            </div>
                          )}
                          
                          {/* Warranty type buttons */}
                          {usedWarrantyTypes.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {usedWarrantyTypes.slice(0, 6).map(type => {
                                const count = activeWarranties.filter(w => w.warrantyType === type).length;
                                return (
                                  <button
                                    key={type}
                                    onClick={(e) => {
                                      if (isEditMode) {
                                        e.stopPropagation();
                                        return;
                                      }
                                      e.stopPropagation();
                                      onNavigateToTab('warranties', `type-${type}`);
                                    }}
                                    disabled={isEditMode}
                                    className={cn(
                                      "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors",
                                      !isEditMode && "hover:bg-primary/20"
                                    )}
                                  >
                                    <Shield className="h-3.5 w-3.5" />
                                    {type}
                                    <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 bg-primary/20">
                                      {count}
                                    </Badge>
                                  </button>
                                );
                              })}
                              {usedWarrantyTypes.length > 6 && (
                                <span className="text-sm text-muted-foreground self-center">
                                  +{usedWarrantyTypes.length - 6} more
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </WidgetCard>
                  );

                case 'pets':
                  return (
                    <WidgetCard
                      title="Pets & Animals"
                      icon={PawPrint}
                      onClick={() => !isEditMode && onNavigateToTab('pets')}
                      isLoading={showPetsLoading}
                      clickable={!isEditMode}
                    >
                      {activePets.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No pets added yet</p>
                      ) : usedPetTypes.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No pet types assigned yet</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {usedPetTypes.map(type => {
                            const count = activePets.filter(p => p.petType === type).length;
                            return (
                              <button
                                key={type}
                                onClick={(e) => {
                                  if (isEditMode) {
                                    e.stopPropagation();
                                    return;
                                  }
                                  e.stopPropagation();
                                  onNavigateToTab('pets', `type-${type}`);
                                }}
                                disabled={isEditMode}
                                className={cn(
                                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors",
                                  !isEditMode && "hover:bg-primary/20"
                                )}
                              >
                                <PawPrint className="h-3.5 w-3.5" />
                                {type}
                                <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0 bg-primary/20">
                                  {count}
                                </Badge>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </WidgetCard>
                  );

                case 'projects':
                  return (
                    <WidgetCard
                      title="Projects"
                      icon={FolderKanban}
                      onClick={() => !isEditMode && onNavigateToTab('projects')}
                      isLoading={showProjectsLoading}
                      clickable={!isEditMode}
                    >
                      {activeProjects.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No active projects</p>
                      ) : (
                        <div className="space-y-2">
                          {activeProjects.slice(0, 5).map(project => {
                            const statusColors: Record<string, string> = {
                              'in_progress': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
                              'planning': 'bg-slate-100 text-slate-700 dark:bg-slate-700/30 dark:text-slate-400',
                              'on_hold': 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
                              'completed': 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
                            };
                            const statusText: Record<string, string> = {
                              'in_progress': 'In Progress',
                              'planning': 'Planning',
                              'on_hold': 'On Hold',
                              'completed': 'Completed',
                            };
                            const status = project.status || 'planning';
                            
                            return (
                              <div
                                key={project.id}
                                className="flex items-center justify-between text-sm p-2 rounded-lg bg-slate-50 dark:bg-slate-700/30"
                              >
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                  <FolderKanban className="h-4 w-4 text-primary shrink-0" />
                                  <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                                    {project.name}
                                  </span>
                                </div>
                                <Badge className={cn("text-xs shrink-0 ml-2", statusColors[status])}>
                                  {statusText[status]}
                                </Badge>
                              </div>
                            );
                          })}
                          {activeProjects.length > 5 && (
                            <p className="text-xs text-muted-foreground text-center">
                              +{activeProjects.length - 5} more projects
                            </p>
                          )}
                        </div>
                      )}
                    </WidgetCard>
                  );
                  
                default:
                  return null;
              }
            };
            
            return (
              <div key={widgetId} className="break-inside-avoid">
                {/* Drop indicator before this card */}
                {showDropBefore && (
                  <div className="h-1 bg-primary rounded-full mb-4 mx-2 animate-pulse" />
                )}
                <div
                  ref={(el) => {
                    if (el) {
                      widgetRefs.current.set(widgetId, el);
                    } else {
                      widgetRefs.current.delete(widgetId);
                    }
                  }}
                  className={cn(
                    "relative transition-transform",
                    isDragging && "dashboard-card-placeholder",
                    isEditMode && !isDragging && getWiggleClass(index),
                    isEditMode && !isDragging && "cursor-grab",
                    // Only use touch-none when actively dragging to allow scrolling otherwise
                    draggedWidget && "touch-none",
                    // Prevent iOS callout menu when in edit mode
                    isEditMode && "select-none",
                    // Visual feedback when this widget is being long-pressed
                    isLongPressing && pendingDragWidgetRef.current === widgetId && "scale-[1.02] shadow-lg"
                  )}
                  style={{
                    ...(isEditMode && !isDragging ? getAnimationStyle(widgetId) : {}),
                    // Prevent iOS callout menu (save image, share, etc.) when in edit mode
                    ...(isEditMode ? { WebkitTouchCallout: 'none', WebkitUserSelect: 'none' } : {}),
                  }}
                  onMouseDown={(e) => handleMouseDown(e, widgetId)}
                  onTouchStart={(e) => handleTouchStart(e, widgetId)}
                  onContextMenu={handleContextMenu}
                >
                {/* Edit mode overlay with hide button and drag handle */}
                {isEditMode && (
                  <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
                    {/* Hide button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        hideWidget(widgetId);
                      }}
                      className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 active:bg-rose-500/30 transition-colors"
                      title="Hide widget"
                    >
                      <EyeOff className="h-4 w-4" />
                    </button>
                    {/* Drag handle */}
                    <div className="p-1.5 rounded-lg bg-primary/10">
                      <GripVertical className="h-4 w-4 text-primary" />
                    </div>
                  </div>
                )}
                {renderWidgetContent()}
              </div>
              </div>
            );
          })}
          {/* Drop indicator at the end of the list */}
          {dropIndex !== null && draggedWidget && dropIndex === activeWidgets.length - 1 && activeWidgets.indexOf(draggedWidget) < activeWidgets.length - 1 && (
            <div className="break-inside-avoid">
              <div className="h-1 bg-primary rounded-full mx-2 animate-pulse" />
            </div>
          )}
        </div>
      )}

      {/* Hidden widgets section - only shown in edit mode when there are hidden widgets */}
      {isEditMode && hiddenActiveWidgets.length > 0 && (
        <Card className="bg-card/50 border-dashed border-2 border-muted-foreground/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <EyeOff className="h-4 w-4" />
              Hidden Widgets
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-wrap gap-2">
              {hiddenActiveWidgets.map(widgetId => {
                const config = getWidgetConfig(widgetId);
                if (!config) return null;
                const IconComponent = config.icon;
                return (
                  <button
                    key={widgetId}
                    onClick={() => unhideWidget(widgetId)}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <IconComponent className="h-4 w-4" />
                    <span className="text-sm">{config.label}</span>
                    <Eye className="h-3.5 w-3.5 ml-1 text-primary" />
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Click a widget to show it again
            </p>
          </CardContent>
        </Card>
      )}

      {/* Floating dragged widget that follows cursor */}
      {draggedWidget && dragPosition && draggedWidgetSize && (
        <div
          className="dashboard-card-dragging rounded-xl bg-card border border-border overflow-hidden"
          style={{
            left: dragPosition.x - dragOffset.x,
            top: dragPosition.y - dragOffset.y,
            width: draggedWidgetSize.width,
            height: draggedWidgetSize.height,
          }}
        >
          {/* Clone of the widget content */}
          <div className="p-4 h-full flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              {(() => {
                const config = getWidgetConfig(draggedWidget);
                if (!config) return null;
                const IconComponent = config.icon;
                return (
                  <>
                    <IconComponent className="h-5 w-5 text-primary" />
                    <span className="font-semibold text-foreground">
                      {config.label}
                    </span>
                  </>
                );
              })()}
            </div>
            <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
              <GripVertical className="h-6 w-6 opacity-50" />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

interface WidgetCardProps {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  isLoading?: boolean;
  badge?: { text: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' };
  clickable?: boolean;
  children: React.ReactNode;
}

function WidgetCard({ title, icon: Icon, onClick, isLoading, badge, clickable = true, children }: WidgetCardProps) {
  return (
    <Card 
      className={`bg-card border-border transition-shadow break-inside-avoid ${
        clickable ? 'cursor-pointer hover:shadow-md group' : ''
      }`}
      onClick={clickable ? onClick : undefined}
    >
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-base">
          <div className="flex items-center gap-2 min-w-0">
            <Icon className="h-5 w-5 text-primary flex-shrink-0" />
            <span className="truncate">{title}</span>
            {badge && (
              <Badge variant={badge.variant} className="text-xs flex-shrink-0">
                {badge.text}
              </Badge>
            )}
          </div>
          {clickable && (
            <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors flex-shrink-0 ml-2" />
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {/* Skeleton that mimics the category pill buttons */}
            <div className="flex flex-wrap gap-2">
              <Skeleton className="h-8 w-24 rounded-full" />
              <Skeleton className="h-8 w-20 rounded-full" />
              <Skeleton className="h-8 w-28 rounded-full" />
            </div>
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

