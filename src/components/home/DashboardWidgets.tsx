import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Car,
  CheckCircle2,
  FolderKanban,
  Home,
  Package,
  PawPrint,
  Shield,
  Tag,
  Users,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { useCompanies } from '@/hooks/useCompanies';
import {
  useWarranties,
  isWarrantyExpired,
  isWarrantyExpiringSoon,
  formatWarrantyTimeRemaining,
  parseWarrantyEndDate,
} from '@/hooks/useWarranties';
import {
  useApplianceMaintenance,
  useVehicleMaintenance,
  useMaintenance,
  formatDueDate,
  formatUsageRemaining,
  resolveCombinedMaintenanceStatus,
} from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useDataSyncStatus } from '@/hooks/useDataSyncStatus';
import { usePets } from '@/hooks/usePets';
import { useProjects } from '@/hooks/useProjects';
import { QuickCompleteButton } from '@/components/maintenance/QuickCompleteButton';
import type { TabId } from '@/hooks/useTabPreferences';
import type { MaintenanceSchedule, Warranty } from '@/lib/types';
import type { WidgetId } from './widgetConfig';

interface WidgetCardProps {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  isLoading?: boolean;
  badge?: { text: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' };
  clickable?: boolean;
  children: React.ReactNode;
}

export function WidgetCard({
  title,
  icon: Icon,
  onClick,
  isLoading,
  badge,
  clickable = true,
  children,
}: WidgetCardProps) {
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

const getWarrantyTypeIcon = (warranty: Warranty) => {
  if (warranty.linkedType === 'appliance') return Package;
  if (warranty.linkedType === 'vehicle') return Car;
  if (warranty.linkedType === 'home_feature') return Home;
  if (warranty.linkedType === 'custom') return Tag;
  return Shield;
};

interface DashboardWidgetContentProps {
  widgetId: WidgetId;
  isEditMode: boolean;
  onNavigateToTab: (tabId: TabId, scrollTarget?: string) => void;
  onViewMaintenance: (maintenance: MaintenanceSchedule) => void;
}

export function DashboardWidgetContent({
  widgetId,
  isEditMode,
  onNavigateToTab,
  onViewMaintenance,
}: DashboardWidgetContentProps) {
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

  const { isSyncing: isDataSyncing, categories: syncCategories } = useDataSyncStatus();

  const showAppliancesLoading = isLoadingAppliances || (isDataSyncing && appliances.length === 0 && !syncCategories.appliances.synced);
  const showVehiclesLoading = isLoadingVehicles || (isDataSyncing && vehicles.length === 0 && !syncCategories.vehicles.synced);
  const showCompaniesLoading = isLoadingCompanies || (isDataSyncing && companies.length === 0 && !syncCategories.companies.synced);
  const showMaintenanceLoading = isLoadingMaintenance || (isDataSyncing && maintenance.length === 0 && !syncCategories.maintenance.synced);
  const showWarrantiesLoading = isLoadingWarranties || (isDataSyncing && warranties.length === 0 && !syncCategories.warranties?.synced);
  const showPetsLoading = isLoadingPets || (isDataSyncing && pets.length === 0 && !syncCategories.pets?.synced);
  const showProjectsLoading = isLoadingProjects || (isDataSyncing && projects.length === 0 && !syncCategories.projects?.synced);

  const activeWarranties = useMemo(() => warranties.filter((w) => !w.isArchived), [warranties]);

  const activeDatedWarranties = useMemo(() => {
    return activeWarranties
      .map((warranty) => ({
        warranty,
        endDate: parseWarrantyEndDate(warranty),
        expired: isWarrantyExpired(warranty),
        expiringSoon: isWarrantyExpiringSoon(warranty),
      }))
      .filter((w) => w.endDate !== null && !w.expired)
      .sort((a, b) => {
        if (!a.endDate) return 1;
        if (!b.endDate) return -1;
        return a.endDate.getTime() - b.endDate.getTime();
      });
  }, [activeWarranties]);

  const nextExpiringWarranties = useMemo(
    () => activeDatedWarranties.slice(0, 3),
    [activeDatedWarranties],
  );

  const expiredWarrantiesCount = useMemo(
    () => activeWarranties.filter((w) => isWarrantyExpired(w)).length,
    [activeWarranties],
  );

  const usedRooms = useMemo(() => {
    const rooms = new Set<string>();
    appliances.forEach((appliance) => {
      if (appliance.room) rooms.add(appliance.room);
    });
    return Array.from(rooms).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
  }, [appliances]);

  const usedVehicleTypes = useMemo(() => {
    const types = new Set<string>();
    vehicles.forEach((vehicle) => {
      if (vehicle.vehicleType) types.add(vehicle.vehicleType);
    });
    return Array.from(types).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
  }, [vehicles]);

  const upcomingHomeMaintenance = useMemo(() => {
    const sixMonthsFromNow = new Date();
    sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);

    const applianceById = new Map(appliances.map((a) => [a.id, a]));
    return applianceMaintenance
      .filter((maint) => !maint.isArchived && !maint.isLogOnly)
      .map((maint) => {
        const appliance = maint.applianceId ? applianceById.get(maint.applianceId) : undefined;
        const status = resolveCombinedMaintenanceStatus(maint, {
          fallbackReferenceDate: appliance?.purchaseDate,
          completions,
        });
        return { maint, appliance, status };
      })
      .filter(({ status }) => status.overdue || status.dueSoon || (status.nextDue !== null && status.nextDue <= sixMonthsFromNow))
      .sort((a, b) => {
        if (a.status.overdue && !b.status.overdue) return -1;
        if (!a.status.overdue && b.status.overdue) return 1;
        if (!a.status.nextDue && !b.status.nextDue) return 0;
        if (!a.status.nextDue) return 1;
        if (!b.status.nextDue) return -1;
        return a.status.nextDue.getTime() - b.status.nextDue.getTime();
      })
      .slice(0, 5);
  }, [applianceMaintenance, appliances, completions]);

  const upcomingVehicleMaintenance = useMemo(() => {
    const sixMonthsFromNow = new Date();
    sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);

    const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
    return vehicleMaintenance
      .filter((maint) => !maint.isArchived && !maint.isLogOnly)
      .map((maint) => {
        const vehicle = maint.vehicleId ? vehicleById.get(maint.vehicleId) : undefined;
        const status = resolveCombinedMaintenanceStatus(maint, {
          fallbackReferenceDate: vehicle?.purchaseDate,
          completions,
          vehicle,
        });
        return { maint, vehicle, status };
      })
      .filter(({ status }) => status.overdue || status.dueSoon || (status.nextDue !== null && status.nextDue <= sixMonthsFromNow))
      .sort((a, b) => {
        if (a.status.overdue && !b.status.overdue) return -1;
        if (!a.status.overdue && b.status.overdue) return 1;
        if (!a.status.nextDue && !b.status.nextDue) return 0;
        if (!a.status.nextDue) return 1;
        if (!b.status.nextDue) return -1;
        return a.status.nextDue.getTime() - b.status.nextDue.getTime();
      })
      .slice(0, 5);
  }, [vehicleMaintenance, vehicles, completions]);

  const usedCompanyTypes = useMemo(() => {
    const types = new Set<string>();
    companies.forEach((company) => {
      if (company.serviceType) types.add(company.serviceType);
    });
    return Array.from(types).sort((a, b) => {
      if (a === 'Uncategorized' || a === 'Other') return 1;
      if (b === 'Uncategorized' || b === 'Other') return -1;
      return a.localeCompare(b);
    });
  }, [companies]);

  const usedWarrantyTypes = useMemo(() => {
    const types = new Set<string>();
    activeWarranties.forEach((warranty) => {
      if (warranty.warrantyType) types.add(warranty.warrantyType);
    });
    return Array.from(types).sort((a, b) => {
      if (a === 'Uncategorized' || a === 'Other') return 1;
      if (b === 'Uncategorized' || b === 'Other') return -1;
      return a.localeCompare(b);
    });
  }, [activeWarranties]);

  const activePets = useMemo(() => pets.filter((p) => !p.isArchived), [pets]);
  const usedPetTypes = useMemo(() => {
    const types = new Set<string>();
    activePets.forEach((pet) => {
      if (pet.petType) types.add(pet.petType);
    });
    return Array.from(types).sort((a, b) => {
      if (a === 'Uncategorized' || a === 'Other') return 1;
      if (b === 'Uncategorized' || b === 'Other') return -1;
      return a.localeCompare(b);
    });
  }, [activePets]);

  const activeProjects = useMemo(() => projects.filter((p) => !p.isArchived), [projects]);

  const getWarrantyLinkedItemName = (warranty: Warranty): string | null => {
    if (warranty.linkedType === 'appliance' && warranty.linkedItemId) {
      const appliance = appliances.find((a) => a.id === warranty.linkedItemId);
      return appliance?.model || warranty.linkedItemName || null;
    }
    if (warranty.linkedType === 'vehicle' && warranty.linkedItemId) {
      const vehicle = vehicles.find((v) => v.id === warranty.linkedItemId);
      return vehicle?.name || warranty.linkedItemName || null;
    }
    if (warranty.linkedType === 'home_feature' || warranty.linkedType === 'custom') {
      return warranty.linkedItemName || null;
    }
    return null;
  };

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
              {usedRooms.map((room) => {
                const count = appliances.filter((a) => a.room === room).length;
                return (
                  <button
                    key={room}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isEditMode) onNavigateToTab('appliances', `room-${room}`);
                    }}
                    disabled={isEditMode}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors',
                      !isEditMode && 'hover:bg-primary/20',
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
              {usedVehicleTypes.map((type) => {
                const count = vehicles.filter((v) => v.vehicleType === type).length;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isEditMode) onNavigateToTab('vehicles', `type-${type}`);
                    }}
                    disabled={isEditMode}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors',
                      !isEditMode && 'hover:bg-primary/20',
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
              {usedCompanyTypes.slice(0, 6).map((type) => {
                const count = companies.filter((c) => c.serviceType === type).length;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isEditMode) onNavigateToTab('companies', `type-${type}`);
                    }}
                    disabled={isEditMode}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors',
                      !isEditMode && 'hover:bg-primary/20',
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

    case 'home-maintenance': {
      const overdueCount = upcomingHomeMaintenance.filter((m) => m.status.overdue).length;
      return (
        <WidgetCard
          title="Upcoming Home Maintenance"
          icon={Home}
          onClick={() => !isEditMode && onNavigateToTab('maintenance', 'home-maintenance')}
          isLoading={showMaintenanceLoading}
          clickable={!isEditMode}
          badge={overdueCount > 0 ? { text: `${overdueCount} overdue`, variant: 'destructive' } : undefined}
        >
          {upcomingHomeMaintenance.length === 0 ? (
            <p className="text-muted-foreground text-sm">No maintenance needed in the next 6 months</p>
          ) : (
            <div className="space-y-2">
              {upcomingHomeMaintenance.slice(0, 3).map(({ maint, appliance, status }) => (
                <div
                  key={maint.id}
                  onClick={(e) => e.stopPropagation()}
                  className={cn(
                    'flex items-center gap-2 text-sm p-2 rounded-lg',
                    status.overdue
                      ? 'bg-red-50 dark:bg-red-900/30'
                      : status.dueSoon
                        ? 'bg-amber-50 dark:bg-amber-900/30'
                        : 'bg-slate-50 dark:bg-slate-700/30',
                  )}
                >
                  <button
                    type="button"
                    disabled={isEditMode}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isEditMode) onViewMaintenance(maint);
                    }}
                    className="flex items-center justify-between flex-1 min-w-0 text-left gap-2 hover:opacity-80 disabled:pointer-events-none"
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
                    <div className="text-right shrink-0">
                      <p className={cn(
                        'text-xs font-medium',
                        status.overdue
                          ? 'text-red-600 dark:text-red-400'
                          : status.dueSoon
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-300',
                      )}>
                        {formatDueDate(status.nextDue)}
                      </p>
                    </div>
                  </button>
                  {!isEditMode && (
                    <QuickCompleteButton
                      maintenance={maint}
                      lastCompletion={status.lastCompletion}
                      compact
                    />
                  )}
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
    }

    case 'vehicle-maintenance': {
      const overdueCount = upcomingVehicleMaintenance.filter((m) => m.status.overdue).length;
      return (
        <WidgetCard
          title="Upcoming Vehicle Maintenance"
          icon={Car}
          onClick={() => !isEditMode && onNavigateToTab('maintenance', 'vehicle-maintenance')}
          isLoading={showMaintenanceLoading || showVehiclesLoading}
          clickable={!isEditMode}
          badge={overdueCount > 0 ? { text: `${overdueCount} overdue`, variant: 'destructive' } : undefined}
        >
          {upcomingVehicleMaintenance.length === 0 ? (
            <p className="text-muted-foreground text-sm">No maintenance needed in the next 6 months</p>
          ) : (
            <div className="space-y-2">
              {upcomingVehicleMaintenance.slice(0, 3).map(({ maint, vehicle, status }) => {
                const usageLabel = formatUsageRemaining(status.usage);
                return (
                  <div
                    key={maint.id}
                    onClick={(e) => e.stopPropagation()}
                    className={cn(
                      'flex items-center gap-2 text-sm p-2 rounded-lg',
                      status.overdue
                        ? 'bg-red-50 dark:bg-red-900/30'
                        : status.dueSoon
                          ? 'bg-amber-50 dark:bg-amber-900/30'
                          : 'bg-slate-50 dark:bg-slate-700/30',
                    )}
                  >
                    <button
                      type="button"
                      disabled={isEditMode}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isEditMode) onViewMaintenance(maint);
                      }}
                      className="flex items-center justify-between flex-1 min-w-0 text-left gap-2 hover:opacity-80 disabled:pointer-events-none"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-slate-700 dark:text-slate-200 truncate">
                          {maint.description}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {vehicle?.name || 'Vehicle'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {status.nextDue && (
                          <p className={cn(
                            'text-xs font-medium',
                            status.overdue
                              ? 'text-red-600 dark:text-red-400'
                              : status.dueSoon
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-600 dark:text-slate-300',
                          )}>
                            {formatDueDate(status.nextDue)}
                          </p>
                        )}
                        {usageLabel && (
                          <p className={cn(
                            'text-[11px]',
                            status.usage.overdue
                              ? 'text-red-600 dark:text-red-400 font-medium'
                              : status.usage.dueSoon
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'text-muted-foreground',
                          )}>
                            {usageLabel}
                          </p>
                        )}
                      </div>
                    </button>
                    {!isEditMode && (
                      <QuickCompleteButton
                        maintenance={maint}
                        vehicle={vehicle}
                        lastCompletion={status.lastCompletion}
                        compact
                      />
                    )}
                  </div>
                );
              })}
              {upcomingVehicleMaintenance.length > 3 && (
                <p className="text-xs text-muted-foreground text-center">
                  +{upcomingVehicleMaintenance.length - 3} more tasks
                </p>
              )}
            </div>
          )}
        </WidgetCard>
      );
    }

    case 'warranties':
      return (
        <WidgetCard
          title="Warranties"
          icon={Shield}
          onClick={() => !isEditMode && onNavigateToTab('warranties')}
          isLoading={showWarrantiesLoading}
          clickable={!isEditMode}
          badge={expiredWarrantiesCount > 0 ? { text: `${expiredWarrantiesCount} expired`, variant: 'destructive' } : undefined}
        >
          {activeWarranties.length === 0 ? (
            <p className="text-muted-foreground text-sm">No warranties tracked yet</p>
          ) : (
            <div className="space-y-3">
              {nextExpiringWarranties.length === 0 ? (
                <div className={cn(
                  'flex items-center gap-2 p-2 rounded-lg',
                  expiredWarrantiesCount > 0
                    ? 'bg-amber-50 dark:bg-amber-900/30'
                    : 'bg-muted/50',
                )}>
                  <CheckCircle2 className={cn(
                    'h-4 w-4',
                    expiredWarrantiesCount > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-muted-foreground',
                  )} />
                  <span className={cn(
                    'text-sm',
                    expiredWarrantiesCount > 0
                      ? 'text-amber-800 dark:text-amber-200'
                      : 'text-muted-foreground',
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
                    const rowInner = (
                      <>
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <WarrantyIcon className={cn(
                            'h-4 w-4 shrink-0',
                            expiringSoon ? 'text-amber-600 dark:text-amber-400' : 'text-primary',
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
                            'text-xs font-medium',
                            expiringSoon
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-600 dark:text-slate-300',
                          )}>
                            {timeRemaining}
                          </p>
                        </div>
                      </>
                    );
                    const rowClass = cn(
                      'flex items-center justify-between text-sm p-2 rounded-lg transition-colors',
                      expiringSoon
                        ? 'bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/50'
                        : 'bg-slate-50 dark:bg-slate-700/30 hover:bg-slate-100 dark:hover:bg-slate-700/50',
                    );

                    return isEditMode ? (
                      <div key={warranty.id} className={rowClass}>
                        {rowInner}
                      </div>
                    ) : (
                      <Link
                        key={warranty.id}
                        to={`/asset/warranty/${encodeURIComponent(warranty.id)}`}
                        onClick={(e) => e.stopPropagation()}
                        className={rowClass}
                      >
                        {rowInner}
                      </Link>
                    );
                  })}
                  {activeDatedWarranties.length > 3 && (
                    <p className="text-xs text-muted-foreground text-center">
                      +{activeDatedWarranties.length - 3} more warranties
                    </p>
                  )}
                </div>
              )}

              {usedWarrantyTypes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {usedWarrantyTypes.slice(0, 6).map((type) => {
                    const count = activeWarranties.filter((w) => w.warrantyType === type).length;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!isEditMode) onNavigateToTab('warranties', `type-${type}`);
                        }}
                        disabled={isEditMode}
                        className={cn(
                          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors',
                          !isEditMode && 'hover:bg-primary/20',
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
              {usedPetTypes.map((type) => {
                const count = activePets.filter((p) => p.petType === type).length;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isEditMode) onNavigateToTab('pets', `type-${type}`);
                    }}
                    disabled={isEditMode}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium bg-primary/10 text-primary transition-colors',
                      !isEditMode && 'hover:bg-primary/20',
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
              {activeProjects.slice(0, 5).map((project) => {
                const statusColors: Record<string, string> = {
                  in_progress: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
                  planning: 'bg-slate-100 text-slate-700 dark:bg-slate-700/30 dark:text-slate-400',
                  on_hold: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
                  completed: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
                };
                const statusText: Record<string, string> = {
                  in_progress: 'In Progress',
                  planning: 'Planning',
                  on_hold: 'On Hold',
                  completed: 'Completed',
                };
                const status = project.status || 'planning';
                const inner = (
                  <>
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <FolderKanban className="h-4 w-4 text-primary shrink-0" />
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {project.name}
                      </span>
                    </div>
                    <Badge className={cn('text-xs shrink-0 ml-2', statusColors[status])}>
                      {statusText[status]}
                    </Badge>
                  </>
                );
                const rowClass =
                  'flex items-center justify-between text-sm p-2 rounded-lg bg-slate-50 dark:bg-slate-700/30 hover:bg-slate-100 dark:hover:bg-slate-700/50 transition-colors';

                return isEditMode ? (
                  <div key={project.id} className={rowClass}>
                    {inner}
                  </div>
                ) : (
                  <Link
                    key={project.id}
                    to={`/project/${encodeURIComponent(project.id)}`}
                    onClick={(e) => e.stopPropagation()}
                    className={rowClass}
                  >
                    {inner}
                  </Link>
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
}
