/**
 * MobileVehiclesWorkspace - Full-page-scroll hairline directory for Vehicles (< 1024px)
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Car,
  ChevronDown,
  ChevronRight,
  Gauge,
  Lightbulb,
  Plus,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { VehicleDialog } from '@/components/VehicleDialog';
import { getVehicleTypeIcon } from '@/components/maintenance/maintenanceHelpers';
import { useVehicles } from '@/hooks/useVehicles';
import {
  daysFromToday,
  parseFlexDate,
  resolveCombinedMaintenanceStatus,
  useMaintenance,
} from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useMaintenanceRecommendations } from '@/hooks/useMaintenanceRecommendations';
import { cn } from '@/lib/utils';
import type { Vehicle } from '@/lib/types';

function getVehicleUsageBadge(vehicle: Vehicle): string | null {
  if (vehicle.hobbsTime) return `${vehicle.hobbsTime} hrs`;
  if (vehicle.engineHours) return `${vehicle.engineHours} hrs`;
  if (vehicle.mileage) return `${vehicle.mileage} mi`;
  return null;
}

function getExpiryAlert(
  prefix: string,
  dateStr?: string,
): { status: 'expired' | 'soon'; label: string } | null {
  const parsed = parseFlexDate(dateStr);
  if (!parsed) return null;
  const days = daysFromToday(parsed);
  if (days < 0) return { status: 'expired', label: `${prefix} expired` };
  if (days <= 60) {
    return {
      status: 'soon',
      label: days === 0 ? `${prefix} today` : `${prefix} in ${days}d`,
    };
  }
  return null;
}

interface MobileVehiclesWorkspaceProps {
  scrollTarget?: string;
}

export function MobileVehiclesWorkspace({ scrollTarget }: MobileVehiclesWorkspaceProps) {
  const { data: vehicles = [], isLoading } = useVehicles();
  const { data: allMaintenance = [] } = useMaintenance();
  const { data: completions = [] } = useMaintenanceCompletions();
  const { data: openRecommendations } = useMaintenanceRecommendations({ scope: 'vehicle', status: 'open' });

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [collapsedTypes, setCollapsedTypes] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);

  const activeVehicles = useMemo(() => vehicles.filter((v) => !v.isArchived), [vehicles]);
  const archivedVehicles = useMemo(() => vehicles.filter((v) => v.isArchived), [vehicles]);
  const archiveFiltered = showArchived ? archivedVehicles : activeVehicles;

  const typeCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of archiveFiltered) {
      const t = v.vehicleType || 'Uncategorized';
      map.set(t, (map.get(t) ?? 0) + 1);
    }
    return map;
  }, [archiveFiltered]);

  const sortedTypeEntries = useMemo(
    () =>
      Array.from(typeCounts.entries()).sort(([a], [b]) => {
        if (a === 'Uncategorized') return 1;
        if (b === 'Uncategorized') return -1;
        return a.localeCompare(b);
      }),
    [typeCounts],
  );

  // Honor scrollTarget="type-<name>"
  useEffect(() => {
    if (scrollTarget && scrollTarget.startsWith('type-') && !isLoading) {
      const typeName = scrollTarget.replace('type-', '');
      const hasType = typeCounts.has(typeName);
      setTypeFilter(hasType ? typeName : 'all');
      if (hasType) {
        setCollapsedTypes((prev) => {
          if (!prev.has(typeName)) return prev;
          const next = new Set(prev);
          next.delete(typeName);
          return next;
        });
      }
    }
  }, [scrollTarget, isLoading, typeCounts]);

  const effectiveType = typeFilter !== 'all' && typeCounts.has(typeFilter) ? typeFilter : 'all';

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return archiveFiltered.filter((v) => {
      if (effectiveType !== 'all' && (v.vehicleType || 'Uncategorized') !== effectiveType) return false;
      if (!q) return true;
      return [
        v.name,
        v.make,
        v.model,
        v.year ? String(v.year) : undefined,
        v.vehicleType,
        v.licensePlate,
        v.serialNumber,
        v.hullId,
        v.tailNumber,
        v.registrationNumber,
        v.notes,
      ]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q));
    });
  }, [archiveFiltered, effectiveType, searchQuery]);

  const vehiclesByType = useMemo(() => {
    const grouped: Record<string, Vehicle[]> = {};
    for (const v of filteredVehicles) {
      const t = v.vehicleType || 'Uncategorized';
      if (!grouped[t]) grouped[t] = [];
      grouped[t].push(v);
    }
    const sortedTypes = Object.keys(grouped).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
    return { grouped, sortedTypes };
  }, [filteredVehicles]);

  const maintStatsByVehicle = useMemo(() => {
    const vehById = new Map(vehicles.map((v) => [v.id, v]));
    const stats = new Map<string, { count: number; overdue: number; dueSoon: number }>();
    for (const m of allMaintenance) {
      if (!m.vehicleId || m.isArchived) continue;
      const veh = vehById.get(m.vehicleId);
      const cur = stats.get(m.vehicleId) ?? { count: 0, overdue: 0, dueSoon: 0 };
      cur.count += 1;
      if (!m.isLogOnly) {
        const status = resolveCombinedMaintenanceStatus(m, {
          fallbackReferenceDate: veh?.purchaseDate,
          completions,
          vehicle: veh,
        });
        if (status.overdue) cur.overdue += 1;
        else if (status.dueSoon) cur.dueSoon += 1;
      }
      stats.set(m.vehicleId, cur);
    }
    return stats;
  }, [allMaintenance, vehicles, completions]);

  const openRecCountByVehicle = useMemo(() => {
    const map = new Map<string, number>();
    for (const rec of openRecommendations) {
      if (rec.vehicle?.id) {
        map.set(rec.vehicle.id, (map.get(rec.vehicle.id) ?? 0) + 1);
      }
    }
    return map;
  }, [openRecommendations]);

  const toggleType = (type: string) => {
    setCollapsedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || effectiveType !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
  };

  return (
    <section className="flex flex-col flex-1 min-w-0">
      {/* Compact flush toolbar */}
      <div className="px-3 py-2.5 border-b border-border bg-card/75 space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vehicles, plate, VIN..."
              className="h-8 pl-8 pr-7 text-xs bg-background/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {(archivedVehicles.length > 0 || showArchived) && (
            <Button
              type="button"
              variant={showArchived ? 'outline' : 'ghost'}
              size="sm"
              onClick={() => setShowArchived((prev) => !prev)}
              className={cn(
                'h-8 px-2 text-xs shrink-0 gap-1',
                !showArchived && 'text-muted-foreground',
              )}
              aria-label={showArchived ? 'Back to active vehicles' : 'Show archived vehicles'}
            >
              {showArchived ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Active</span>
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  <span className="font-mono">{archivedVehicles.length}</span>
                </>
              )}
            </Button>
          )}

          {!showArchived && (
            <Button
              type="button"
              size="sm"
              onClick={() => setDialogOpen(true)}
              className="h-8 px-2.5 text-xs gap-1 shrink-0 bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </Button>
          )}
        </div>

        {/* Type filter chips */}
        {!isLoading && sortedTypeEntries.length >= 2 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                effectiveType === 'all'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background/60 text-muted-foreground border-border/60',
              )}
            >
              <span>All</span>
              <span className="font-mono text-[10px] opacity-80">{archiveFiltered.length}</span>
            </button>
            {sortedTypeEntries.map(([type, count]) => {
              const TypeIcon = getVehicleTypeIcon(type);
              const active = effectiveType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeFilter(type)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                    active
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background/60 text-muted-foreground border-border/60',
                  )}
                >
                  <TypeIcon className="h-3 w-3" />
                  <span>{type}</span>
                  <span className="font-mono text-[10px] opacity-80">{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Full-page-scroll hairline directory */}
      <div className="flex-1 bg-card/45">
        {isLoading ? (
          <div className="divide-y divide-border/70">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="px-3 py-3 flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-32" />
                </div>
                <Skeleton className="h-4 w-4 shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredVehicles.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            {hasActiveFilters ? (
              <>
                <Search className="h-10 w-10 text-muted-foreground/35 mx-auto" />
                <p className="text-sm text-muted-foreground">No vehicles match your filters.</p>
                <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              </>
            ) : showArchived ? (
              <>
                <Archive className="h-10 w-10 text-muted-foreground/35 mx-auto" />
                <p className="text-sm text-muted-foreground">No archived vehicles.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Back to Vehicles
                </Button>
              </>
            ) : (
              <>
                <Car className="h-10 w-10 text-primary/35 mx-auto" />
                <p className="text-sm text-muted-foreground">
                  No vehicles yet. Track cars, boats, or equipment with mileage and service history.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDialogOpen(true)}
                  className="border-primary/30 hover:bg-primary/10"
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  Add a vehicle
                </Button>
              </>
            )}
          </div>
        ) : (
          <div>
            {vehiclesByType.sortedTypes.map((type, groupIdx) => {
              const items = vehiclesByType.grouped[type];
              const TypeIcon = getVehicleTypeIcon(type);
              const isCollapsed = collapsedTypes.has(type);
              return (
                <div key={type}>
                  <button
                    type="button"
                    onClick={() => toggleType(type)}
                    className={cn(
                      'w-full px-3 py-1.5 bg-muted/40 border-y border-border/60 flex items-center gap-2 text-left hover:bg-muted/60 transition-colors',
                      groupIdx === 0 && 'border-t-0',
                    )}
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    )}
                    <TypeIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                      {type}
                    </span>
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                      {items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-border/70">
                      {items.map((vehicle) => {
                        const usage = getVehicleUsageBadge(vehicle);
                        const yMM = [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ');
                        const maintStats = maintStatsByVehicle.get(vehicle.id);
                        const recCount = openRecCountByVehicle.get(vehicle.id) ?? 0;
                        const regAlert = !vehicle.isArchived
                          ? getExpiryAlert('Reg', vehicle.registrationExpiry)
                          : null;
                        const warAlert = !vehicle.isArchived
                          ? getExpiryAlert('Warranty', vehicle.warrantyExpiry)
                          : null;
                        const hasBadges =
                          Boolean(maintStats?.overdue) ||
                          Boolean(maintStats?.dueSoon) ||
                          recCount > 0 ||
                          Boolean(regAlert) ||
                          Boolean(warAlert);

                        return (
                          <Link
                            key={vehicle.id}
                            to={`/asset/vehicle/${encodeURIComponent(vehicle.id)}`}
                            className="flex items-center gap-3 px-3 py-3 hover:bg-primary/5 active:bg-primary/10 transition-colors min-w-0"
                          >
                            <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                              <TypeIcon className="h-4 w-4 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-sm font-medium text-foreground truncate">
                                  {vehicle.name}
                                </span>
                                {usage && (
                                  <span className="inline-flex items-center gap-0.5 font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                                    <Gauge className="h-2.5 w-2.5" />
                                    {usage}
                                  </span>
                                )}
                              </div>
                              {(yMM || vehicle.licensePlate) && (
                                <p className="text-xs text-muted-foreground truncate mt-0.5">
                                  {yMM}
                                  {yMM && vehicle.licensePlate ? ' · ' : ''}
                                  {vehicle.licensePlate && (
                                    <span className="font-mono">{vehicle.licensePlate}</span>
                                  )}
                                </p>
                              )}
                              {hasBadges && (
                                <div className="flex items-center gap-1 flex-wrap mt-1.5">
                                  {maintStats && maintStats.overdue > 0 && (
                                    <Badge variant="destructive" className="text-[10px] px-1.5 py-0 gap-1">
                                      <Wrench className="h-2.5 w-2.5" />
                                      {maintStats.overdue} overdue
                                    </Badge>
                                  )}
                                  {maintStats && maintStats.overdue === 0 && maintStats.dueSoon > 0 && (
                                    <Badge
                                      variant="secondary"
                                      className="text-[10px] px-1.5 py-0 gap-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                    >
                                      <Wrench className="h-2.5 w-2.5" />
                                      {maintStats.dueSoon} due soon
                                    </Badge>
                                  )}
                                  {recCount > 0 && (
                                    <Badge
                                      variant="secondary"
                                      className="text-[10px] px-1.5 py-0 gap-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                    >
                                      <Lightbulb className="h-2.5 w-2.5" />
                                      {recCount} rec{recCount === 1 ? '' : 's'}
                                    </Badge>
                                  )}
                                  {regAlert && (
                                    <Badge
                                      variant={regAlert.status === 'expired' ? 'destructive' : 'secondary'}
                                      className={cn(
                                        'text-[10px] px-1.5 py-0 gap-1',
                                        regAlert.status === 'soon' &&
                                          'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
                                      )}
                                    >
                                      <AlertTriangle className="h-2.5 w-2.5" />
                                      {regAlert.label}
                                    </Badge>
                                  )}
                                  {warAlert && (
                                    <Badge
                                      variant={warAlert.status === 'expired' ? 'destructive' : 'secondary'}
                                      className={cn(
                                        'text-[10px] px-1.5 py-0 gap-1',
                                        warAlert.status === 'soon' &&
                                          'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
                                      )}
                                    >
                                      <AlertTriangle className="h-2.5 w-2.5" />
                                      {warAlert.label}
                                    </Badge>
                                  )}
                                </div>
                              )}
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground/60 shrink-0" />
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <VehicleDialog isOpen={dialogOpen} onClose={() => setDialogOpen(false)} />
    </section>
  );
}
