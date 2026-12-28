import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CalendarPlus,
  Car,
  Check,
  Copy,
  Edit,
  FileText,
  Gauge,
  Image,
  Lightbulb,
  Plus,
  Receipt,
  Search,
  Shield,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ArchiveConfirmDialog } from '@/components/ArchiveConfirmDialog';
import { MediaDocumentLink } from '@/components/MediaDisplay';
import { LogMaintenanceDialog } from '@/components/LogMaintenanceDialog';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { VehicleDialog } from '@/components/VehicleDialog';
import { VehicleServiceSnapshotCard } from '@/components/vehicles/VehicleServiceSnapshotCard';
import { OpenRecommendationsCard } from '@/components/maintenance/OpenRecommendationsCard';
import { QuickCompleteButton } from '@/components/maintenance/QuickCompleteButton';
import {
  getVehicleTypeIcon,
  sortCompletionsNewestFirst,
  sortMaintenanceByDueDate,
} from '@/components/maintenance/maintenanceHelpers';
import { useVehicles, useVehicleActions } from '@/hooks/useVehicles';
import {
  daysFromToday,
  formatDueDate,
  formatScheduleInterval,
  formatUsageReading,
  formatUsageRemaining,
  getVehicleUsageUnit,
  parseFlexDate,
  resolveCombinedMaintenanceStatus,
  useMaintenance,
} from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useMaintenanceRecommendations } from '@/hooks/useMaintenanceRecommendations';
import {
  useWarranties,
  formatWarrantyTimeRemaining,
  isWarrantyExpired,
  isWarrantyExpiringSoon,
} from '@/hooks/useWarranties';
import { useCompanies } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import type { VehicleServiceCategoryDef } from '@/lib/vehicleServiceCategories';
import { FUEL_TYPES, type MaintenanceSchedule, type Vehicle, type VehicleServiceCategoryId } from '@/lib/types';

function getFuelTypeLabel(value: string): string {
  return FUEL_TYPES.find((f) => f.value === value)?.label ?? value;
}

function getVehicleUsageBadge(vehicle: Vehicle): string | null {
  if (vehicle.hobbsTime) return `${vehicle.hobbsTime} hrs`;
  if (vehicle.engineHours) return `${vehicle.engineHours} hrs`;
  if (vehicle.mileage) return `${vehicle.mileage} mi`;
  return null;
}

function getExpiryAlert(dateStr?: string): { status: 'expired' | 'soon'; label: string } | null {
  const parsed = parseFlexDate(dateStr);
  if (!parsed) return null;
  const days = daysFromToday(parsed);
  if (days < 0) return { status: 'expired', label: `Expired ${Math.abs(days)}d ago` };
  if (days <= 60) return { status: 'soon', label: days === 0 ? 'Expires today' : `Expires in ${days}d` };
  return null;
}

interface DesktopVehiclesWorkspaceProps {
  scrollTarget?: string;
}

export function DesktopVehiclesWorkspace({ scrollTarget }: DesktopVehiclesWorkspaceProps) {
  const { data: vehicles = [], isLoading } = useVehicles();
  const { archiveVehicle, deleteVehicle } = useVehicleActions();
  const { data: allMaintenance = [] } = useMaintenance();
  const { data: completions = [] } = useMaintenanceCompletions();
  const { data: openRecommendations } = useMaintenanceRecommendations({ scope: 'vehicle', status: 'open' });
  const { data: allWarranties = [] } = useWarranties();
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Dialog states
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | undefined>();
  const [archiveTarget, setArchiveTarget] = useState<Vehicle | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Vehicle | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [logServiceTarget, setLogServiceTarget] = useState<{
    vehicleId?: string;
    initialDescription?: string;
    initialServiceCategories?: VehicleServiceCategoryId[];
  }>({});
  const [logServiceOpen, setLogServiceOpen] = useState(false);
  const [scheduleVehicleId, setScheduleVehicleId] = useState<string | null>(null);
  const [detailMaintenance, setDetailMaintenance] = useState<{
    maintenance: MaintenanceSchedule;
    initialEditCompletionId?: string | null;
  } | null>(null);
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceSchedule | null>(null);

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
      setTypeFilter(typeCounts.has(typeName) ? typeName : 'all');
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

  const orderedVehicles = useMemo(
    () => vehiclesByType.sortedTypes.flatMap((t) => vehiclesByType.grouped[t]),
    [vehiclesByType],
  );

  const selected = useMemo<Vehicle | null>(() => {
    if (orderedVehicles.length === 0) return null;
    if (selectedId) {
      const match = orderedVehicles.find((v) => v.id === selectedId);
      if (match) return match;
    }
    return orderedVehicles[0];
  }, [orderedVehicles, selectedId]);

  useEffect(() => {
    setCopiedField(null);
  }, [selected?.id]);

  // Per-vehicle maintenance & recommendation stats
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

  // Selected vehicle related data
  const selectedMaintenance = useMemo(() => {
    if (!selected) return [];
    const list = allMaintenance.filter((m) => m.vehicleId === selected.id && !m.isArchived);
    return sortMaintenanceByDueDate(list, [], vehicles, completions);
  }, [selected, allMaintenance, vehicles, completions]);

  const selectedRecentCompletions = useMemo(() => {
    if (!selected) return [];
    const maintById = new Map(
      allMaintenance.filter((m) => m.vehicleId === selected.id).map((m) => [m.id, m]),
    );
    return sortCompletionsNewestFirst(completions.filter((c) => maintById.has(c.maintenanceId)))
      .slice(0, 4)
      .map((completion) => ({
        completion,
        maintenance: maintById.get(completion.maintenanceId)!,
      }));
  }, [selected, allMaintenance, completions]);

  const selectedWarranties = useMemo(() => {
    if (!selected) return [];
    return allWarranties.filter((w) => w.linkedType === 'vehicle' && w.linkedItemId === selected.id);
  }, [selected, allWarranties]);

  const selectedCompanies = useMemo(() => {
    if (!selected) return [];
    const ids = new Set<string>();
    for (const m of selectedMaintenance) {
      if (m.companyId) ids.add(m.companyId);
    }
    for (const w of selectedWarranties) {
      if (w.companyId) ids.add(w.companyId);
    }
    return companies.filter((c) => ids.has(c.id));
  }, [selected, selectedMaintenance, selectedWarranties, companies]);

  const selectedOpenRecCount = selected ? (openRecCountByVehicle.get(selected.id) ?? 0) : 0;
  const hasFilters = Boolean(searchQuery.trim()) || effectiveType !== 'all';

  const handleCopy = async (fieldKey: string, label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      toast({ title: 'Copied', description: `${label} copied to clipboard.` });
      setTimeout(() => setCopiedField((cur) => (cur === fieldKey ? null : cur)), 1800);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy to clipboard.',
        variant: 'destructive',
      });
    }
  };

  const handleRestore = async (vehicle: Vehicle) => {
    setIsRestoring(true);
    try {
      await archiveVehicle(vehicle.id, false);
      toast({
        title: 'Vehicle restored',
        description: `"${vehicle.name}" has been restored.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to restore vehicle. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteVehicle(deleteTarget.id);
      toast({
        title: 'Vehicle deleted',
        description: `"${deleteTarget.name}" has been deleted.`,
      });
      setDeleteTarget(null);
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete vehicle. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const attachedDocuments = selected
    ? selected.documents && selected.documents.length > 0
      ? selected.documents
      : selected.documentsUrls?.map((url) => ({ url, name: undefined })) ?? []
    : [];

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Flush desktop toolbar */}
      <div className="border-b border-border bg-card/65 backdrop-blur-sm px-6 py-3 flex items-center justify-between gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search vehicles, plate, VIN..."
              className="h-8 w-56 pl-8 pr-7 text-xs bg-background/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {typeCounts.size >= 2 && (
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                  effectiveType === 'all'
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background/50 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted',
                )}
              >
                <span>All</span>
                <span className="font-mono text-[10px] opacity-80">{archiveFiltered.length}</span>
              </button>
              {sortedTypeEntries.map(([type, count]) => {
                const active = effectiveType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTypeFilter(type)}
                    className={cn(
                      'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                      active
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background/50 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted',
                    )}
                  >
                    <span>{type}</span>
                    <span className="font-mono text-[10px] opacity-80">{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showArchived ? (
            <Button variant="outline" size="sm" onClick={() => setShowArchived(false)} className="h-8 text-xs">
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
              Back to Active
            </Button>
          ) : (
            archivedVehicles.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowArchived(true)}
                className="h-8 text-xs text-muted-foreground"
              >
                <Archive className="h-3.5 w-3.5 mr-1.5" />
                Archived ({archivedVehicles.length})
              </Button>
            )
          )}
          {activeVehicles.length > 0 && !showArchived && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setLogServiceTarget({ vehicleId: selected?.id });
                setLogServiceOpen(true);
              }}
              className="h-8 text-xs"
            >
              <Wrench className="h-3.5 w-3.5 mr-1.5" />
              Log Service
            </Button>
          )}
          <Button
            size="sm"
            onClick={() => {
              setEditingVehicle(undefined);
              setDialogOpen(true);
            }}
            className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Add Vehicle
          </Button>
        </div>
      </div>

      {/* Box-free 12-col split workspace */}
      <div className="flex-1 grid grid-cols-12 items-stretch min-h-0">
        {/* Left Master List */}
        <div className="col-span-7 border-r border-border bg-card/45 flex flex-col min-w-0 overflow-y-auto">
          {isLoading ? (
            <div className="divide-y divide-border">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="px-6 py-3.5 flex items-center gap-3">
                  <Skeleton className="h-8 w-8 rounded-md shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
              ))}
            </div>
          ) : orderedVehicles.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-3">
              {showArchived ? (
                <>
                  <Archive className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No archived vehicles.</p>
                  <Button variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                    <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                    Back to Active
                  </Button>
                </>
              ) : hasFilters ? (
                <>
                  <Search className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No vehicles match the current filters.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setTypeFilter('all');
                    }}
                  >
                    Clear filters
                  </Button>
                </>
              ) : (
                <>
                  <Car className="h-10 w-10 text-primary/40" />
                  <p className="text-sm text-muted-foreground">
                    No vehicles added yet. Track cars, boats, planes, or equipment with mileage and service logs.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingVehicle(undefined);
                      setDialogOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Add Your First Vehicle
                  </Button>
                </>
              )}
            </div>
          ) : (
            vehiclesByType.sortedTypes.map((type) => {
              const items = vehiclesByType.grouped[type];
              const TypeIcon = getVehicleTypeIcon(type);
              return (
                <div key={type}>
                  <div className="px-6 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <TypeIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{type}</span>
                    </span>
                    <span className="font-mono text-[11px]">{items.length}</span>
                  </div>
                  <div className="divide-y divide-border border-b border-border/60">
                    {items.map((vehicle) => {
                      const isSelected = selected?.id === vehicle.id;
                      const usage = getVehicleUsageBadge(vehicle);
                      const maintStats = maintStatsByVehicle.get(vehicle.id);
                      const recCount = openRecCountByVehicle.get(vehicle.id) ?? 0;
                      const regAlert = getExpiryAlert(vehicle.registrationExpiry);
                      const warAlert = getExpiryAlert(vehicle.warrantyExpiry);
                      const subtitleParts = [
                        [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' '),
                        vehicle.licensePlate || vehicle.tailNumber,
                      ].filter(Boolean);

                      return (
                        <div
                          key={vehicle.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedId(vehicle.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedId(vehicle.id);
                            }
                          }}
                          className={cn(
                            'px-6 py-3 flex items-center gap-3 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring border-l-2 border-l-transparent',
                            isSelected && 'bg-primary/10 hover:bg-primary/10 border-l-primary',
                          )}
                        >
                          <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                            <TypeIcon className="h-4 w-4 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{vehicle.name}</p>
                            {subtitleParts.length > 0 && (
                              <p className="text-xs text-muted-foreground truncate">
                                {subtitleParts.join(' · ')}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            {usage && (
                              <span className="font-mono text-xs text-foreground/80 bg-muted/70 px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                                <Gauge className="h-3 w-3 text-muted-foreground" />
                                {usage}
                              </span>
                            )}
                            {maintStats && maintStats.overdue > 0 && (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                {maintStats.overdue} overdue
                              </Badge>
                            )}
                            {maintStats && maintStats.overdue === 0 && maintStats.dueSoon > 0 && (
                              <Badge className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200">
                                {maintStats.dueSoon} due soon
                              </Badge>
                            )}
                            {(regAlert || warAlert) && (
                              <Badge
                                variant={
                                  regAlert?.status === 'expired' || warAlert?.status === 'expired'
                                    ? 'destructive'
                                    : 'outline'
                                }
                                className={cn(
                                  'text-[10px] px-1.5 py-0',
                                  regAlert?.status !== 'expired' &&
                                    warAlert?.status !== 'expired' &&
                                    'border-amber-300 text-amber-700 dark:text-amber-300',
                                )}
                              >
                                {regAlert ? 'Reg' : 'Warranty'}
                              </Badge>
                            )}
                            {recCount > 0 && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 gap-0.5 border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                              >
                                <Lightbulb className="h-2.5 w-2.5" />
                                {recCount}
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Live Inspector */}
        <aside className="col-span-5 bg-background/35 flex flex-col min-w-0">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-2 text-muted-foreground">
              <Car className="h-8 w-8 opacity-40" />
              <p className="text-sm">Select a vehicle to inspect specs, registration, and service history.</p>
            </div>
          ) : (() => {
            const SelectedIcon = getVehicleTypeIcon(selected.vehicleType);
            const usageBadge = getVehicleUsageBadge(selected);
            const regAlert = getExpiryAlert(selected.registrationExpiry);
            const warAlert = getExpiryAlert(selected.warrantyExpiry);
            return (
              <>
                {/* Inspector Header */}
                <div className="px-6 py-4 border-b border-border bg-card/60 space-y-3 shrink-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 gap-1">
                          <SelectedIcon className="h-2.5 w-2.5" />
                          {selected.vehicleType}
                        </Badge>
                        {usageBadge && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-mono gap-1">
                            <Gauge className="h-2.5 w-2.5" />
                            {usageBadge}
                          </Badge>
                        )}
                        {selected.isArchived && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            Archived
                          </Badge>
                        )}
                      </div>
                      <h2 className="text-lg font-bold text-foreground leading-snug break-words">
                        {selected.name}
                      </h2>
                      {(selected.make || selected.model || selected.year) && (
                        <p className="text-xs text-muted-foreground">
                          {[selected.year, selected.make, selected.model].filter(Boolean).join(' ')}
                        </p>
                      )}
                    </div>
                    <Link
                      to={`/asset/vehicle/${encodeURIComponent(selected.id)}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
                    >
                      Full Page
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingVehicle(selected);
                        setDialogOpen(true);
                      }}
                      className="h-7 text-xs gap-1"
                    >
                      <Edit className="h-3 w-3" />
                      Edit
                    </Button>
                    {!selected.isArchived && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => {
                            setLogServiceTarget({ vehicleId: selected.id });
                            setLogServiceOpen(true);
                          }}
                          className="h-7 text-xs gap-1"
                        >
                          <Wrench className="h-3 w-3" />
                          Log Service
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setScheduleVehicleId(selected.id)}
                          className="h-7 text-xs gap-1"
                        >
                          <CalendarPlus className="h-3 w-3" />
                          Schedule
                        </Button>
                      </>
                    )}
                    {selected.isArchived ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isRestoring}
                        onClick={() => void handleRestore(selected)}
                        className="h-7 text-xs gap-1"
                      >
                        <ArchiveRestore className="h-3 w-3" />
                        {isRestoring ? 'Restoring...' : 'Restore'}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setArchiveTarget(selected)}
                        className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
                      >
                        <Archive className="h-3 w-3" />
                        Archive
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTarget(selected)}
                      className="h-7 text-xs gap-1 text-destructive hover:text-destructive hover:bg-destructive/10 ml-auto"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </Button>
                  </div>
                </div>

                {/* Inspector Body */}
                <div className="flex-1 overflow-y-auto divide-y divide-border">
                  {/* Specs & Registration */}
                  <section className="px-6 py-4 space-y-3 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Specs &amp; Registration
                    </h3>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                      {selected.licensePlate && (
                        <div>
                          <dt className="text-muted-foreground">License Plate</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {selected.licensePlate}
                          </dd>
                        </div>
                      )}
                      {selected.fuelType && (
                        <div>
                          <dt className="text-muted-foreground">Fuel Type</dt>
                          <dd className="text-foreground font-medium mt-0.5">
                            {getFuelTypeLabel(selected.fuelType)}
                          </dd>
                        </div>
                      )}
                      {selected.mileage && (
                        <div>
                          <dt className="text-muted-foreground">Mileage</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {selected.mileage} mi
                          </dd>
                        </div>
                      )}
                      {selected.engineHours && (
                        <div>
                          <dt className="text-muted-foreground">Engine Hours</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {selected.engineHours} hrs
                          </dd>
                        </div>
                      )}
                      {selected.hobbsTime && (
                        <div>
                          <dt className="text-muted-foreground">Hobbs Time</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {selected.hobbsTime} hrs
                          </dd>
                        </div>
                      )}
                      {selected.serialNumber && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">Serial / VIN</dt>
                          <dd className="flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono text-foreground font-medium break-all">
                              {selected.serialNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy('serial', 'Serial / VIN', selected.serialNumber!)}
                              aria-label="Copy serial or VIN"
                              className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                            >
                              {copiedField === 'serial' ? (
                                <Check className="h-3.5 w-3.5 text-green-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </dd>
                        </div>
                      )}
                      {selected.hullId && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">Hull ID (HIN)</dt>
                          <dd className="flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono text-foreground font-medium break-all">
                              {selected.hullId}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy('hull', 'Hull ID', selected.hullId!)}
                              aria-label="Copy Hull ID"
                              className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                            >
                              {copiedField === 'hull' ? (
                                <Check className="h-3.5 w-3.5 text-green-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </dd>
                        </div>
                      )}
                      {selected.tailNumber && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">Tail Number</dt>
                          <dd className="flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono text-foreground font-medium break-all">
                              {selected.tailNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy('tail', 'Tail number', selected.tailNumber!)}
                              aria-label="Copy tail number"
                              className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                            >
                              {copiedField === 'tail' ? (
                                <Check className="h-3.5 w-3.5 text-green-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </dd>
                        </div>
                      )}
                      {selected.registrationNumber && (
                        <div>
                          <dt className="text-muted-foreground">Registration #</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {selected.registrationNumber}
                          </dd>
                        </div>
                      )}
                      {selected.registrationExpiry && (
                        <div>
                          <dt className="text-muted-foreground">Registration Expiry</dt>
                          <dd className="mt-0.5 space-y-0.5">
                            <span className="font-mono text-foreground font-medium block">
                              {selected.registrationExpiry}
                            </span>
                            {regAlert && (
                              <span
                                className={cn(
                                  'text-[11px] font-medium',
                                  regAlert.status === 'expired'
                                    ? 'text-destructive'
                                    : 'text-amber-600 dark:text-amber-400',
                                )}
                              >
                                {regAlert.label}
                              </span>
                            )}
                          </dd>
                        </div>
                      )}
                      {selected.warrantyExpiry && (
                        <div>
                          <dt className="text-muted-foreground">Warranty Expiry</dt>
                          <dd className="mt-0.5 space-y-0.5">
                            <span className="font-mono text-foreground font-medium block">
                              {selected.warrantyExpiry}
                            </span>
                            {warAlert && (
                              <span
                                className={cn(
                                  'text-[11px] font-medium',
                                  warAlert.status === 'expired'
                                    ? 'text-destructive'
                                    : 'text-amber-600 dark:text-amber-400',
                                )}
                              >
                                {warAlert.label}
                              </span>
                            )}
                          </dd>
                        </div>
                      )}
                      {selected.purchaseDate && (
                        <div>
                          <dt className="text-muted-foreground">Purchase Date</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {selected.purchaseDate}
                          </dd>
                        </div>
                      )}
                      {selected.purchasePrice && (
                        <div>
                          <dt className="text-muted-foreground">Purchase Price</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {formatForDisplay(selected.purchasePrice)}
                          </dd>
                        </div>
                      )}
                      {selected.purchaseLocation && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">Where Bought</dt>
                          <dd className="text-foreground font-medium mt-0.5">{selected.purchaseLocation}</dd>
                        </div>
                      )}
                    </dl>
                    {selected.notes && (
                      <div className="pt-2 border-t border-border/60">
                        <p className="text-muted-foreground mb-0.5">Notes</p>
                        <p className="text-foreground whitespace-pre-wrap">{selected.notes}</p>
                      </div>
                    )}
                  </section>

                  {/* Documents */}
                  {(selected.receiptUrl || selected.warrantyUrl || attachedDocuments.length > 0) && (
                    <section className="px-6 py-4 space-y-2.5 text-xs">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Documents
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selected.receiptUrl && (
                          <MediaDocumentLink
                            href={selected.receiptUrl}
                            showIcon={false}
                            className="flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-muted/50 transition-colors text-foreground"
                          >
                            <Image className="h-4 w-4 text-primary shrink-0" />
                            <span>View Receipt</span>
                          </MediaDocumentLink>
                        )}
                        {selected.warrantyUrl && (
                          <MediaDocumentLink
                            href={selected.warrantyUrl}
                            showIcon={false}
                            className="flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-muted/50 transition-colors text-foreground"
                          >
                            <Shield className="h-4 w-4 text-primary shrink-0" />
                            <span>Warranty Document</span>
                          </MediaDocumentLink>
                        )}
                        {attachedDocuments.map((doc, idx) => (
                          <MediaDocumentLink
                            key={idx}
                            href={doc.url}
                            showIcon={false}
                            className="flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-muted/50 transition-colors text-foreground"
                          >
                            <FileText className="h-4 w-4 text-primary shrink-0" />
                            <span className="truncate">{doc.name || `Document ${idx + 1}`}</span>
                          </MediaDocumentLink>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Open Shop Recommendations */}
                  {selectedOpenRecCount > 0 && (
                    <section className="px-6 py-4">
                      <OpenRecommendationsCard vehicleId={selected.id} compact />
                    </section>
                  )}

                  {/* At-a-Glance Service Snapshot */}
                  <VehicleServiceSnapshotCard
                    vehicle={selected}
                    maintenance={selectedMaintenance}
                    completions={completions}
                    variant="inspector"
                    onSelectEntry={(sched, editCompletionId) =>
                      setDetailMaintenance({
                        maintenance: sched,
                        initialEditCompletionId: editCompletionId ?? null,
                      })
                    }
                    onQuickLogCategory={(cat: VehicleServiceCategoryDef) => {
                      setLogServiceTarget({
                        vehicleId: selected.id,
                        initialDescription: cat.defaultTitle,
                        initialServiceCategories: [cat.id],
                      });
                      setLogServiceOpen(true);
                    }}
                  />

                  {/* Maintenance Schedules & Recent Logbook */}
                  <section className="px-6 py-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Maintenance ({selectedMaintenance.length})
                      </h3>
                      <Link
                        to={`/vehicle/${encodeURIComponent(selected.id)}/maintenance`}
                        className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-0.5"
                      >
                        Manage Maintenance
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>

                    {selectedMaintenance.length === 0 ? (
                      <p className="text-muted-foreground">No maintenance schedules yet.</p>
                    ) : (
                      <div className="divide-y divide-border/50">
                        {selectedMaintenance.map((sched) => {
                          const status = resolveCombinedMaintenanceStatus(sched, {
                            fallbackReferenceDate: selected.purchaseDate,
                            completions,
                            vehicle: selected,
                          });
                          const usageRemaining = formatUsageRemaining(status.usage);
                          return (
                            <div
                              key={sched.id}
                              role="button"
                              tabIndex={0}
                              onClick={() =>
                                setDetailMaintenance({ maintenance: sched, initialEditCompletionId: null })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setDetailMaintenance({ maintenance: sched, initialEditCompletionId: null });
                                }
                              }}
                              className="py-2 first:pt-0 last:pb-0 flex items-center gap-2.5 cursor-pointer hover:opacity-85"
                            >
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-foreground truncate">{sched.description}</p>
                                <p className="text-[11px] text-muted-foreground">
                                  {sched.isLogOnly
                                    ? 'Log only'
                                    : [
                                        formatScheduleInterval(sched, { shortUsage: true }),
                                        status.nextDue ? formatDueDate(status.nextDue) : undefined,
                                        usageRemaining ?? (!status.nextDue && sched.mileageInterval ? 'Needs baseline' : undefined),
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </p>
                              </div>
                              {status.overdue && (
                                <Badge variant="destructive" className="text-[10px] px-1.5 py-0 shrink-0">
                                  Overdue
                                </Badge>
                              )}
                              {!status.overdue && status.dueSoon && (
                                <Badge className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200 shrink-0">
                                  Due Soon
                                </Badge>
                              )}
                              {!sched.isLogOnly && !sched.isArchived && (
                                <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                                  <QuickCompleteButton
                                    maintenance={sched}
                                    vehicle={selected}
                                    lastCompletion={status.lastCompletion}
                                    compact
                                    className="h-7 w-7"
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {selectedRecentCompletions.length > 0 && (
                      <div className="pt-3 border-t border-border/60 space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Recent Logbook
                        </p>
                        <div className="divide-y divide-border/50">
                          {selectedRecentCompletions.map(({ completion, maintenance: maint }) => (
                            <div
                              key={completion.id}
                              className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailMaintenance({
                                    maintenance: maint,
                                    initialEditCompletionId: completion.id,
                                  })
                                }
                                className="min-w-0 flex-1 text-left hover:opacity-80"
                              >
                                <p className="font-medium text-foreground truncate">{maint.description}</p>
                                <p className="text-[11px] text-muted-foreground font-mono">
                                  {[
                                    completion.completedDate,
                                    completion.mileageAtCompletion
                                      ? formatUsageReading(
                                          completion.mileageAtCompletion,
                                          getVehicleUsageUnit(selected, maint),
                                          true,
                                        )
                                      : undefined,
                                    completion.cost
                                      ? formatForDisplay(completion.cost, completion.currency)
                                      : undefined,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              </button>
                              {completion.receiptUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailMaintenance({
                                      maintenance: maint,
                                      initialEditCompletionId: completion.id,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-green-600/30 bg-green-50/70 text-green-700 dark:bg-green-950/30 dark:text-green-400 text-[10px] font-medium shrink-0 hover:opacity-85"
                                >
                                  <Receipt className="h-3 w-3" />
                                  Receipt
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailMaintenance({
                                      maintenance: maint,
                                      initialEditCompletionId: completion.id,
                                    })
                                  }
                                  className="text-[11px] font-medium text-primary hover:underline shrink-0"
                                >
                                  + Add receipt
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Warranties & Service Providers */}
                  {(selectedWarranties.length > 0 || selectedCompanies.length > 0) && (
                    <section className="px-6 py-4 space-y-3 text-xs">
                      {selectedWarranties.length > 0 && (
                        <div className="space-y-2">
                          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Warranties ({selectedWarranties.length})
                          </h3>
                          <div className="divide-y divide-border/50">
                            {selectedWarranties.map((w) => {
                              const expired = isWarrantyExpired(w);
                              const expiring = isWarrantyExpiringSoon(w);
                              return (
                                <Link
                                  key={w.id}
                                  to={`/asset/warranty/${encodeURIComponent(w.id)}`}
                                  className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 hover:text-primary"
                                >
                                  <span className="flex items-center gap-1.5 min-w-0 font-medium">
                                    <Shield className="h-3.5 w-3.5 text-primary shrink-0" />
                                    <span className="truncate">{w.name}</span>
                                  </span>
                                  <span
                                    className={cn(
                                      'font-mono text-[11px] shrink-0',
                                      expired
                                        ? 'text-destructive'
                                        : expiring
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-muted-foreground',
                                    )}
                                  >
                                    {formatWarrantyTimeRemaining(w)}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {selectedCompanies.length > 0 && (
                        <div className={cn('space-y-2', selectedWarranties.length > 0 && 'pt-3 border-t border-border/60')}>
                          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Service Providers ({selectedCompanies.length})
                          </h3>
                          <div className="divide-y divide-border/50">
                            {selectedCompanies.map((c) => (
                              <Link
                                key={c.id}
                                to={`/asset/company/${encodeURIComponent(c.id)}`}
                                className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 hover:text-primary"
                              >
                                <span className="flex items-center gap-1.5 min-w-0 font-medium">
                                  <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                                  <span className="truncate">{c.name}</span>
                                </span>
                                <span className="text-[11px] text-muted-foreground shrink-0">
                                  {c.phone || c.serviceType}
                                </span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>
                  )}
                </div>
              </>
            );
          })()}
        </aside>
      </div>

      {/* Dialogs */}
      <VehicleDialog
        isOpen={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingVehicle(undefined);
        }}
        vehicle={editingVehicle}
      />

      {archiveTarget && (
        <ArchiveConfirmDialog
          isOpen
          onClose={() => setArchiveTarget(null)}
          assetType="vehicle"
          asset={archiveTarget}
          onConfirm={async () => {
            await archiveVehicle(archiveTarget.id, true);
            setArchiveTarget(null);
          }}
        />
      )}

      <LogMaintenanceDialog
        isOpen={logServiceOpen}
        onClose={() => {
          setLogServiceOpen(false);
          setLogServiceTarget({});
        }}
        preselectedVehicleId={logServiceTarget.vehicleId}
        initialDescription={logServiceTarget.initialDescription}
        initialServiceCategories={logServiceTarget.initialServiceCategories}
      />

      {scheduleVehicleId && (
        <MaintenanceDialog
          isOpen
          onClose={() => setScheduleVehicleId(null)}
          mode="vehicle"
          preselectedVehicleId={scheduleVehicleId}
        />
      )}

      {detailMaintenance && (
        <MaintenanceDetailDialog
          isOpen
          onClose={() => setDetailMaintenance(null)}
          maintenance={detailMaintenance.maintenance}
          initialEditCompletionId={detailMaintenance.initialEditCompletionId ?? null}
          onEdit={() => {
            const target = detailMaintenance.maintenance;
            setDetailMaintenance(null);
            setEditingMaintenance(target);
          }}
        />
      )}

      {editingMaintenance && (
        <MaintenanceDialog
          isOpen
          onClose={() => setEditingMaintenance(null)}
          maintenance={editingMaintenance}
          mode={editingMaintenance.vehicleId ? 'vehicle' : 'appliance'}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Vehicle?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deleteTarget?.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
