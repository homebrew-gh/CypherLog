import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  CalendarPlus,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  FolderPlus,
  Home,
  Lightbulb,
  Loader2,
  Package,
  Plus,
  Receipt,
  Search,
  Trash2,
  TreePine,
  Wrench,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { CalendarExportDialog } from '@/components/CalendarExportDialog';
import { LogHomeMaintenanceDialog } from '@/components/LogHomeMaintenanceDialog';
import { LogMaintenanceDialog } from '@/components/LogMaintenanceDialog';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { MaintenanceReceiptThumb } from '@/components/MaintenanceReceiptThumb';
import { ProjectDialog } from '@/components/ProjectDialog';
import { QuickCompleteButton } from '@/components/maintenance/QuickCompleteButton';
import {
  AddHomeMaintenanceDialog,
  AddVehicleMaintenanceDialog,
  AddVehicleToMaintenanceDialog,
} from '@/components/maintenance/MaintenanceAddDialogs';
import {
  getVehicleTypeIcon,
  sortCompletionsNewestFirst,
  sortMaintenanceByDueDate,
} from '@/components/maintenance/maintenanceHelpers';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { useCompanies } from '@/hooks/useCompanies';
import { useCustomHomeFeatures } from '@/hooks/useCustomHomeFeatures';
import { useCurrency } from '@/hooks/useCurrency';
import {
  formatDueDate,
  formatUsageReading,
  formatUsageRemaining,
  getTodayFormatted,
  getVehicleUsageUnit,
  resolveCombinedMaintenanceStatus,
  useMaintenance,
  useMaintenanceActions,
  type CombinedMaintenanceStatus,
} from '@/hooks/useMaintenance';
import {
  useMaintenanceCompletionActions,
  useMaintenanceCompletions,
} from '@/hooks/useMaintenanceCompletions';
import {
  useMaintenanceRecommendations,
  type ResolvedRecommendation,
} from '@/hooks/useMaintenanceRecommendations';
import { RECOMMENDATION_URGENCY_META } from '@/hooks/useRecommendationDrafts';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import type {
  Appliance,
  MaintenanceCompletion,
  MaintenanceSchedule,
  Vehicle,
} from '@/lib/types';

type ScopeFilter = 'all' | 'home' | 'vehicle';
type MaintSubTab = 'schedules' | 'logbook' | 'recommendations' | 'assets';
type StatusFilter = 'all' | 'overdue' | 'due-soon' | 'log-only';

type MaintenanceInspectorSelection =
  | { kind: 'schedule'; id: string }
  | { kind: 'completion'; id: string }
  | { kind: 'recommendation'; completionId: string; recommendationId: string }
  | null;

interface ResolvedSchedule {
  maintenance: MaintenanceSchedule;
  scope: 'home' | 'vehicle';
  subjectName: string;
  subjectRoute: string;
  maintenanceRoute: string;
  vehicle?: Vehicle;
  appliance?: Appliance;
  companyName?: string;
  companyId?: string;
  usageUnit?: 'miles' | 'hours';
  status: CombinedMaintenanceStatus;
  completions: MaintenanceCompletion[];
}

interface ResolvedCompletion {
  completion: MaintenanceCompletion;
  maintenance: MaintenanceSchedule;
  scope: 'home' | 'vehicle';
  subjectName: string;
  subjectRoute: string;
  maintenanceRoute: string;
  companyName?: string;
  usageUnit?: 'miles' | 'hours';
}

const DEFAULT_LOGBOOK_LIMIT = 30;

interface DesktopMaintenanceWorkspaceProps {
  scrollTarget?: string;
}

export function DesktopMaintenanceWorkspace({ scrollTarget }: DesktopMaintenanceWorkspaceProps) {
  const { data: appliances = [] } = useAppliances();
  const { data: vehicles = [] } = useVehicles();
  const { data: companies = [] } = useCompanies();
  const { data: allMaintenance = [], isLoading } = useMaintenance();
  const { archiveMaintenance, deleteMaintenance } = useMaintenanceActions();
  const { data: completions = [] } = useMaintenanceCompletions();
  const { updateRecommendationStatus } = useMaintenanceCompletionActions();
  const { allHomeFeatures } = useCustomHomeFeatures();
  const { formatForDisplay } = useCurrency();

  const [scope, setScope] = useState<ScopeFilter>('all');
  const [subTab, setSubTab] = useState<MaintSubTab>('schedules');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [logbookExpanded, setLogbookExpanded] = useState(false);
  const [selection, setSelection] = useState<MaintenanceInspectorSelection>(null);
  const [busyRecKeys, setBusyRecKeys] = useState<Set<string>>(() => new Set());

  // Dialog states
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [addHomeOpen, setAddHomeOpen] = useState(false);
  const [addVehicleOpen, setAddVehicleOpen] = useState(false);
  const [trackVehicleOpen, setTrackVehicleOpen] = useState(false);
  const [logHomeTarget, setLogHomeTarget] = useState<{
    open: boolean;
    applianceId?: string;
    homeFeature?: string;
  }>({ open: false });
  const [logVehicleTarget, setLogVehicleTarget] = useState<{
    open: boolean;
    vehicleId?: string;
  }>({ open: false });
  const [recurringTarget, setRecurringTarget] = useState<{
    open: boolean;
    mode: 'appliance' | 'vehicle';
    applianceId?: string;
    homeFeature?: string;
    vehicleId?: string;
    maintenance?: MaintenanceSchedule;
    allowModeSwitch?: boolean;
  }>({ open: false, mode: 'appliance' });
  const [detailTarget, setDetailTarget] = useState<{
    maintenance: MaintenanceSchedule;
    initialEditCompletionId?: string | null;
  } | null>(null);
  const [deleteScheduleTarget, setDeleteScheduleTarget] = useState<MaintenanceSchedule | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Recommendation promotion targets
  const [logRecTarget, setLogRecTarget] = useState<ResolvedRecommendation | null>(null);
  const [scheduleRecTarget, setScheduleRecTarget] = useState<ResolvedRecommendation | null>(null);
  const [projectRecTarget, setProjectRecTarget] = useState<ResolvedRecommendation | null>(null);

  const { data: openRecommendations } = useMaintenanceRecommendations({
    scope,
    status: 'open',
  });

  useEffect(() => {
    if (scrollTarget === 'home-maintenance') {
      setScope('home');
    } else if (scrollTarget === 'vehicle-maintenance') {
      setScope('vehicle');
    }
  }, [scrollTarget]);

  const activeAppliances = useMemo(() => appliances.filter((a) => !a.isArchived), [appliances]);
  const activeVehicles = useMemo(() => vehicles.filter((v) => !v.isArchived), [vehicles]);

  // Enrich every schedule once
  const allResolvedSchedules = useMemo<ResolvedSchedule[]>(() => {
    const appById = new Map(appliances.map((a) => [a.id, a]));
    const vehById = new Map(vehicles.map((v) => [v.id, v]));
    const compById = new Map(companies.map((c) => [c.id, c.name]));
    const compsByMaint = new Map<string, MaintenanceCompletion[]>();
    for (const c of completions) {
      const list = compsByMaint.get(c.maintenanceId);
      if (list) list.push(c);
      else compsByMaint.set(c.maintenanceId, [c]);
    }
    const today = getTodayFormatted();

    const ordered = sortMaintenanceByDueDate(allMaintenance, appliances, vehicles, completions);
    const out: ResolvedSchedule[] = [];

    for (const m of ordered) {
      const isVehicle = !!m.vehicleId && !m.applianceId;
      const isHome = (!!m.applianceId || !!m.homeFeature) && !m.vehicleId;
      if (!isVehicle && !isHome) continue;

      const vehicle = m.vehicleId ? vehById.get(m.vehicleId) : undefined;
      const appliance = m.applianceId ? appById.get(m.applianceId) : undefined;

      let subjectName = 'Home';
      let subjectRoute = '/?tab=maintenance';
      let maintenanceRoute = '/?tab=maintenance';
      let usageUnit: 'miles' | 'hours' | undefined;

      if (isVehicle) {
        subjectName = vehicle?.name ?? 'Unknown Vehicle';
        if (vehicle) {
          subjectRoute = `/asset/vehicle/${encodeURIComponent(vehicle.id)}`;
          maintenanceRoute = `/vehicle/${encodeURIComponent(vehicle.id)}/maintenance`;
        }
        usageUnit = getVehicleUsageUnit(vehicle, m);
      } else if (appliance) {
        subjectName = m.homeFeature ? `${appliance.model} · ${m.homeFeature}` : appliance.model;
        subjectRoute = `/asset/appliance/${encodeURIComponent(appliance.id)}`;
        maintenanceRoute = `/appliance/${encodeURIComponent(appliance.id)}/maintenance`;
      } else if (m.homeFeature) {
        subjectName = m.homeFeature;
        subjectRoute = `/asset/home-feature/${encodeURIComponent(m.homeFeature)}`;
        maintenanceRoute = `/home-feature/${encodeURIComponent(m.homeFeature)}/maintenance`;
      }

      const fallbackReferenceDate =
        vehicle?.purchaseDate ||
        appliance?.purchaseDate ||
        (m.homeFeature && !m.applianceId ? today : '');

      const status = resolveCombinedMaintenanceStatus(m, {
        fallbackReferenceDate,
        completions,
        vehicle,
      });

      const scheduleCompletions = sortCompletionsNewestFirst(compsByMaint.get(m.id) ?? []);

      out.push({
        maintenance: m,
        scope: isVehicle ? 'vehicle' : 'home',
        subjectName,
        subjectRoute,
        maintenanceRoute,
        vehicle,
        appliance,
        companyName: m.companyId ? compById.get(m.companyId) : undefined,
        companyId: m.companyId,
        usageUnit,
        status,
        completions: scheduleCompletions,
      });
    }
    return out;
  }, [allMaintenance, appliances, vehicles, companies, completions]);

  const archiveCount = useMemo(
    () => allResolvedSchedules.filter((s) => s.maintenance.isArchived).length,
    [allResolvedSchedules],
  );

  const scopeCounts = useMemo(() => {
    const base = allResolvedSchedules.filter((s) => Boolean(s.maintenance.isArchived) === showArchived);
    return {
      all: base.length,
      home: base.filter((s) => s.scope === 'home').length,
      vehicle: base.filter((s) => s.scope === 'vehicle').length,
    };
  }, [allResolvedSchedules, showArchived]);

  const scopeSchedules = useMemo(
    () =>
      allResolvedSchedules.filter(
        (s) =>
          Boolean(s.maintenance.isArchived) === showArchived &&
          (scope === 'all' || s.scope === scope),
      ),
    [allResolvedSchedules, showArchived, scope],
  );

  const statusCounts = useMemo(() => ({
    all: scopeSchedules.length,
    overdue: scopeSchedules.filter((s) => !s.maintenance.isLogOnly && s.status.overdue).length,
    dueSoon: scopeSchedules.filter((s) => !s.maintenance.isLogOnly && !s.status.overdue && s.status.dueSoon).length,
    logOnly: scopeSchedules.filter((s) => !!s.maintenance.isLogOnly).length,
  }), [scopeSchedules]);

  const effectiveStatusFilter: StatusFilter =
    !showArchived && statusFilter !== 'all' ? statusFilter : 'all';

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopeSchedules.filter((s) => {
      if (effectiveStatusFilter === 'overdue' && (s.maintenance.isLogOnly || !s.status.overdue)) return false;
      if (effectiveStatusFilter === 'due-soon' && (s.maintenance.isLogOnly || s.status.overdue || !s.status.dueSoon)) return false;
      if (effectiveStatusFilter === 'log-only' && !s.maintenance.isLogOnly) return false;
      if (!q) return true;
      return [s.maintenance.description, s.subjectName, s.companyName]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q));
    });
  }, [scopeSchedules, effectiveStatusFilter, searchQuery]);

  // Enrich & filter completions for Logbook tab
  const filteredCompletions = useMemo<ResolvedCompletion[]>(() => {
    const schedById = new Map(allResolvedSchedules.map((s) => [s.maintenance.id, s]));
    const q = searchQuery.trim().toLowerCase();
    const out: ResolvedCompletion[] = [];

    for (const c of sortCompletionsNewestFirst(completions)) {
      const sched = schedById.get(c.maintenanceId);
      if (!sched) continue;
      if (!showArchived && sched.maintenance.isArchived) continue;
      if (scope !== 'all' && sched.scope !== scope) continue;
      if (
        q &&
        ![sched.maintenance.description, sched.subjectName, c.notes, sched.companyName]
          .filter(Boolean)
          .some((field) => field!.toLowerCase().includes(q))
      ) {
        continue;
      }
      out.push({
        completion: c,
        maintenance: sched.maintenance,
        scope: sched.scope,
        subjectName: sched.subjectName,
        subjectRoute: sched.subjectRoute,
        maintenanceRoute: sched.maintenanceRoute,
        companyName: sched.companyName,
        usageUnit: sched.usageUnit,
      });
    }
    return out;
  }, [completions, allResolvedSchedules, showArchived, scope, searchQuery]);

  const filteredRecs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return openRecommendations;
    return openRecommendations.filter((rec) =>
      [rec.recommendation.text, rec.subjectName, rec.maintenance.description, rec.companyName]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q)),
    );
  }, [openRecommendations, searchQuery]);

  // By Asset directory
  const assetDirectory = useMemo(() => {
    const activeScheds = allResolvedSchedules.filter((s) => !s.maintenance.isArchived);
    const q = searchQuery.trim().toLowerCase();

    const homeFeatures = new Map<string, { name: string; count: number; overdue: number }>();
    const appStats = new Map<string, { appliance: Appliance; count: number; overdue: number }>();
    const vehStats = new Map<string, { vehicle: Vehicle; count: number; overdue: number }>();

    for (const s of activeScheds) {
      const isOverdue = !s.maintenance.isLogOnly && s.status.overdue;
      if (s.scope === 'home' && s.maintenance.homeFeature && !s.maintenance.applianceId) {
        const cur = homeFeatures.get(s.maintenance.homeFeature) ?? {
          name: s.maintenance.homeFeature,
          count: 0,
          overdue: 0,
        };
        cur.count += 1;
        if (isOverdue) cur.overdue += 1;
        homeFeatures.set(s.maintenance.homeFeature, cur);
      } else if (s.scope === 'home' && s.appliance && !s.appliance.isArchived) {
        const cur = appStats.get(s.appliance.id) ?? {
          appliance: s.appliance,
          count: 0,
          overdue: 0,
        };
        cur.count += 1;
        if (isOverdue) cur.overdue += 1;
        appStats.set(s.appliance.id, cur);
      } else if (s.scope === 'vehicle' && s.vehicle && !s.vehicle.isArchived) {
        const cur = vehStats.get(s.vehicle.id) ?? {
          vehicle: s.vehicle,
          count: 0,
          overdue: 0,
        };
        cur.count += 1;
        if (isOverdue) cur.overdue += 1;
        vehStats.set(s.vehicle.id, cur);
      }
    }

    const trackedVehicleIds = new Set(vehStats.keys());
    const untrackedVehicles = activeVehicles.filter((v) => !trackedVehicleIds.has(v.id));

    const match = (text: string) => !q || text.toLowerCase().includes(q);
    const features = scope === 'vehicle'
      ? []
      : Array.from(homeFeatures.values())
          .filter((f) => match(f.name))
          .sort((a, b) => a.name.localeCompare(b.name));
    const trackedAppliances = scope === 'vehicle'
      ? []
      : Array.from(appStats.values())
          .filter((a) => match(a.appliance.model) || (a.appliance.room ? match(a.appliance.room) : false))
          .sort((a, b) => a.appliance.model.localeCompare(b.appliance.model));
    const trackedVehicles = scope === 'home'
      ? []
      : Array.from(vehStats.values())
          .filter((v) => match(v.vehicle.name))
          .sort((a, b) => a.vehicle.name.localeCompare(b.vehicle.name));

    return {
      features,
      trackedAppliances,
      trackedVehicles,
      untrackedVehicles,
      totalCount: features.length + trackedAppliances.length + trackedVehicles.length,
    };
  }, [allResolvedSchedules, activeVehicles, scope, searchQuery]);

  // Live inspector resolution (auto-selects first visible row on active list sub-tab)
  const resolvedInspector = useMemo(() => {
    if (subTab === 'schedules') {
      if (filteredSchedules.length === 0) return null;
      if (selection?.kind === 'schedule') {
        const found = filteredSchedules.find((s) => s.maintenance.id === selection.id);
        if (found) return { kind: 'schedule' as const, sched: found };
      }
      return { kind: 'schedule' as const, sched: filteredSchedules[0] };
    }

    if (subTab === 'logbook') {
      if (filteredCompletions.length === 0) return null;
      if (selection?.kind === 'completion') {
        const found = filteredCompletions.find((c) => c.completion.id === selection.id);
        if (found) return { kind: 'completion' as const, entry: found };
      }
      return { kind: 'completion' as const, entry: filteredCompletions[0] };
    }

    if (subTab === 'recommendations') {
      if (filteredRecs.length === 0) return null;
      if (selection?.kind === 'recommendation') {
        const found = filteredRecs.find(
          (r) =>
            r.completion.id === selection.completionId &&
            r.recommendation.id === selection.recommendationId,
        );
        if (found) return { kind: 'recommendation' as const, rec: found };
      }
      return { kind: 'recommendation' as const, rec: filteredRecs[0] };
    }

    // On 'assets' sub-tab, keep any explicitly selected schedule/completion/rec live, else show first schedule
    if (selection?.kind === 'schedule') {
      const found = allResolvedSchedules.find((s) => s.maintenance.id === selection.id);
      if (found) return { kind: 'schedule' as const, sched: found };
    }
    if (selection?.kind === 'completion') {
      const found = filteredCompletions.find((c) => c.completion.id === selection.id);
      if (found) return { kind: 'completion' as const, entry: found };
    }
    if (selection?.kind === 'recommendation') {
      const found = openRecommendations.find(
        (r) =>
          r.completion.id === selection.completionId &&
          r.recommendation.id === selection.recommendationId,
      );
      if (found) return { kind: 'recommendation' as const, rec: found };
    }
    return filteredSchedules[0] ? { kind: 'schedule' as const, sched: filteredSchedules[0] } : null;
  }, [
    subTab,
    selection,
    filteredSchedules,
    filteredCompletions,
    filteredRecs,
    allResolvedSchedules,
    openRecommendations,
  ]);

  const handleRecommendationStatus = async (
    completionId: string,
    recommendationId: string,
    text: string,
    status: 'done' | 'dismissed',
  ) => {
    const key = `${completionId}:${recommendationId}`;
    if (busyRecKeys.has(key)) return;
    setBusyRecKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    try {
      await updateRecommendationStatus(completionId, recommendationId, status);
      toast({
        title: status === 'done' ? 'Recommendation completed' : 'Recommendation dismissed',
        description: `"${text}" ${status === 'done' ? 'marked done' : 'dismissed'}.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update recommendation. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBusyRecKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const handleToggleArchive = async (maint: MaintenanceSchedule) => {
    try {
      await archiveMaintenance(maint.id, !maint.isArchived);
      toast({
        title: maint.isArchived ? 'Schedule restored' : 'Schedule archived',
        description: `"${maint.description}" ${maint.isArchived ? 'restored' : 'archived'}.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update schedule. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleDeleteSchedule = async () => {
    if (!deleteScheduleTarget) return;
    setIsDeleting(true);
    try {
      await deleteMaintenance(deleteScheduleTarget.id);
      toast({
        title: 'Schedule deleted',
        description: `"${deleteScheduleTarget.description}" has been deleted.`,
      });
      setDeleteScheduleTarget(null);
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete schedule. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const visibleLogbook = logbookExpanded
    ? filteredCompletions
    : filteredCompletions.slice(0, DEFAULT_LOGBOOK_LIMIT);

  const canExport = !showArchived && scopeSchedules.length > 0;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Top Flush Toolbar */}
      <div className="border-b border-border bg-card/65 backdrop-blur-sm px-6 py-3 flex items-center justify-between gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-3 flex-wrap min-w-0">
          {/* Scope pills */}
          <div className="inline-flex items-center rounded-md border border-border bg-background/60 p-0.5">
            {(
              [
                { id: 'all', label: 'All', count: scopeCounts.all },
                { id: 'home', label: 'Home', count: scopeCounts.home },
                { id: 'vehicle', label: 'Vehicles', count: scopeCounts.vehicle },
              ] as const
            ).map((opt) => {
              const active = scope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{opt.label}</span>
                  <span className="font-mono text-[10px] opacity-80">{opt.count}</span>
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks, assets, notes..."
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
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showArchived ? (
            <Button variant="outline" size="sm" onClick={() => setShowArchived(false)} className="h-8 text-xs">
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
              Back to Active
            </Button>
          ) : (
            archiveCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowArchived(true)}
                className="h-8 text-xs text-muted-foreground"
              >
                <Archive className="h-3.5 w-3.5 mr-1.5" />
                Archived ({archiveCount})
              </Button>
            )
          )}

          {canExport && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setExportDialogOpen(true)}
              className="h-8 text-xs gap-1.5"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Export Calendar
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="h-8 text-xs gap-1 bg-primary hover:bg-primary/90 text-primary-foreground">
                <Plus className="h-3.5 w-3.5" />
                Add / Log
                <ChevronDown className="h-3 w-3 opacity-80" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem onClick={() => setAddHomeOpen(true)}>
                <Home className="h-4 w-4 mr-2" />
                Add Home Maintenance
              </DropdownMenuItem>
              {activeVehicles.length > 0 && (
                <DropdownMenuItem onClick={() => setAddVehicleOpen(true)}>
                  <Car className="h-4 w-4 mr-2" />
                  Add Vehicle Maintenance
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setLogHomeTarget({ open: true })}>
                <Wrench className="h-4 w-4 mr-2" />
                Log Home Service
              </DropdownMenuItem>
              {activeVehicles.length > 0 && (
                <DropdownMenuItem onClick={() => setLogVehicleTarget({ open: true })}>
                  <Car className="h-4 w-4 mr-2" />
                  Log Vehicle Service
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Box-free 12-col split workspace */}
      <div className="flex-1 grid grid-cols-12 items-stretch min-h-0">
        {/* Left Master Pane */}
        <div className="col-span-7 border-r border-border bg-card/45 flex flex-col min-w-0">
          {/* Underline sub-tab bar */}
          <div className="border-b border-border px-6 flex items-center justify-between gap-4 bg-card/60 shrink-0">
            <div className="flex items-center gap-5 overflow-x-auto scrollbar-hide">
              {(
                [
                  { id: 'schedules', label: 'Schedules', count: filteredSchedules.length },
                  { id: 'logbook', label: 'Logbook', count: filteredCompletions.length },
                  { id: 'recommendations', label: 'Shop Recs', count: filteredRecs.length },
                  { id: 'assets', label: 'By Asset', count: assetDirectory.totalCount },
                ] as const
              ).map((t) => {
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={cn(
                      'py-3 border-b-2 text-sm font-medium whitespace-nowrap flex items-center gap-2 transition-colors',
                      active
                        ? 'border-primary text-foreground'
                        : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span>{t.label}</span>
                    <span
                      className={cn(
                        'font-mono text-[11px] px-1.5 py-0.5 rounded-full leading-none',
                        active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {t.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status filter strip for Schedules */}
          {subTab === 'schedules' && !showArchived && scopeSchedules.length > 0 && (
            <div className="border-b border-border/60 px-6 py-2 bg-muted/20 flex items-center gap-1.5 flex-wrap shrink-0">
              {([
                { id: 'all', label: 'All', count: statusCounts.all },
                ...(statusCounts.overdue > 0 ? [{ id: 'overdue', label: 'Overdue', count: statusCounts.overdue }] : []),
                ...(statusCounts.dueSoon > 0 ? [{ id: 'due-soon', label: 'Due Soon', count: statusCounts.dueSoon }] : []),
                ...(statusCounts.logOnly > 0 ? [{ id: 'log-only', label: 'Log-Only', count: statusCounts.logOnly }] : []),
              ] as { id: StatusFilter; label: string; count: number }[]).map((chip) => {
                const active = effectiveStatusFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setStatusFilter(chip.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                      active
                        ? chip.id === 'overdue'
                          ? 'bg-destructive text-destructive-foreground border-destructive'
                          : 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background/60 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted',
                    )}
                  >
                    <span>{chip.label}</span>
                    <span className="font-mono text-[10px] opacity-80">{chip.count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* List rows */}
          <div className="flex-1 divide-y divide-border overflow-y-auto">
            {isLoading ? (
              <div className="divide-y divide-border">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="px-6 py-3.5 flex items-center gap-3">
                    <Skeleton className="h-2.5 w-2.5 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-52" />
                      <Skeleton className="h-3 w-36" />
                    </div>
                    <Skeleton className="h-5 w-20" />
                  </div>
                ))}
              </div>
            ) : subTab === 'schedules' ? (
              filteredSchedules.length === 0 ? (() => {
                const hasAnySchedules = allResolvedSchedules.some((s) => !s.maintenance.isArchived);
                const hasScheduleFilters =
                  showArchived ||
                  scope !== 'all' ||
                  statusFilter !== 'all' ||
                  searchQuery.trim().length > 0;
                return (
                  <div className="px-6 py-16 flex flex-col items-center justify-center text-center gap-3">
                    <Wrench className="h-9 w-9 text-muted-foreground/40" />
                    {!hasAnySchedules && !hasScheduleFilters ? (
                      <>
                        <p className="text-sm text-muted-foreground">
                          No maintenance tasks yet. Schedule recurring home or vehicle upkeep or log past work.
                        </p>
                        <Button
                          size="sm"
                          onClick={() =>
                            setRecurringTarget({
                              open: true,
                              mode: 'appliance',
                              allowModeSwitch: true,
                            })
                          }
                        >
                          <Plus className="h-3.5 w-3.5 mr-1.5" />
                          Add maintenance
                        </Button>
                      </>
                    ) : (
                      <>
                        <p className="text-sm text-muted-foreground">
                          No maintenance tasks match your filters.
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setScope('all');
                            setStatusFilter('all');
                            setSearchQuery('');
                            setShowArchived(false);
                          }}
                        >
                          Clear filters
                        </Button>
                      </>
                    )}
                  </div>
                );
              })() : (
                filteredSchedules.map((s) => {
                  const { maintenance: m, status } = s;
                  const isSelected =
                    resolvedInspector?.kind === 'schedule' &&
                    resolvedInspector.sched.maintenance.id === m.id;
                  const Icon = s.scope === 'vehicle' ? Car : m.applianceId ? Package : TreePine;
                  const dotClass = m.isLogOnly
                    ? 'bg-muted-foreground/40'
                    : status.overdue
                      ? 'bg-destructive'
                      : status.dueSoon
                        ? 'bg-amber-500'
                        : 'bg-primary/60';
                  const usageLabel = s.scope === 'vehicle' ? formatUsageRemaining(status.usage) : null;
                  const intervalParts = [
                    s.subjectName,
                    m.isLogOnly
                      ? 'Log only'
                      : [
                          m.frequency && m.frequencyUnit ? `Every ${m.frequency} ${m.frequencyUnit}` : undefined,
                          m.mileageInterval ? `Every ${m.mileageInterval.toLocaleString()} ${m.intervalType === 'hours' ? 'hrs' : 'mi'}` : undefined,
                        ]
                          .filter(Boolean)
                          .join(' / '),
                    s.companyName,
                  ].filter(Boolean);

                  return (
                    <div
                      key={m.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelection({ kind: 'schedule', id: m.id })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelection({ kind: 'schedule', id: m.id });
                        }
                      }}
                      className={cn(
                        'px-6 py-3.5 flex items-center gap-3 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring border-l-2 border-l-transparent',
                        isSelected && 'bg-primary/10 hover:bg-primary/10 border-l-primary',
                      )}
                    >
                      <span className={cn('h-2 w-2 rounded-full shrink-0', dotClass)} />
                      <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{m.description}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {intervalParts.join(' · ')}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        {m.isArchived ? (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            Archived
                          </Badge>
                        ) : m.isLogOnly ? (
                          <span className="font-mono text-xs text-muted-foreground">
                            {s.completions.length} log{s.completions.length !== 1 ? 's' : ''}
                          </span>
                        ) : status.overdue ? (
                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                            Overdue
                          </Badge>
                        ) : status.dueSoon ? (
                          <Badge className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200">
                            Due Soon
                          </Badge>
                        ) : (
                          status.nextDue && (
                            <p className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                              {formatDueDate(status.nextDue)}
                            </p>
                          )
                        )}
                        {!m.isLogOnly && !m.isArchived && usageLabel ? (
                          <p
                            className={cn(
                              'font-mono text-[11px] whitespace-nowrap',
                              status.usage.overdue
                                ? 'text-destructive font-medium'
                                : status.usage.dueSoon
                                  ? 'text-amber-600 dark:text-amber-400 font-medium'
                                  : 'text-muted-foreground',
                            )}
                          >
                            {usageLabel}
                          </p>
                        ) : (!m.isLogOnly && !m.isArchived && !status.overdue && !status.dueSoon && !status.nextDue && m.mileageInterval ? (
                          <p className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                            Needs baseline
                          </p>
                        ) : null)}
                      </div>
                      {!m.isLogOnly && !m.isArchived && (
                        <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                          <QuickCompleteButton
                            maintenance={m}
                            vehicle={s.vehicle}
                            lastCompletion={status.lastCompletion}
                            compact
                          />
                        </div>
                      )}
                    </div>
                  );
                })
              )
            ) : subTab === 'logbook' ? (
              filteredCompletions.length === 0 ? (
                <div className="px-6 py-16 flex flex-col items-center justify-center text-center gap-3">
                  <ClipboardList className="h-9 w-9 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No maintenance completions logged yet.</p>
                </div>
              ) : (
                <>
                  {visibleLogbook.map((entry) => {
                    const isSelected =
                      resolvedInspector?.kind === 'completion' &&
                      resolvedInspector.entry.completion.id === entry.completion.id;
                    const usageStr = entry.completion.mileageAtCompletion
                      ? formatUsageReading(
                          entry.completion.mileageAtCompletion,
                          entry.usageUnit ?? 'miles',
                          true,
                        )
                      : undefined;
                    const subtitle = [
                      entry.subjectName,
                      usageStr,
                      entry.completion.notes?.replace(/\s+/g, ' ').trim(),
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <div
                        key={entry.completion.id}
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          setSelection({ kind: 'completion', id: entry.completion.id })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelection({ kind: 'completion', id: entry.completion.id });
                          }
                        }}
                        className={cn(
                          'px-6 py-3.5 flex items-center gap-4 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring border-l-2 border-l-transparent',
                          isSelected && 'bg-primary/10 hover:bg-primary/10 border-l-primary',
                        )}
                      >
                        <span className="font-mono text-xs text-muted-foreground w-24 shrink-0">
                          {entry.completion.completedDate}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {entry.maintenance.description}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">{subtitle}</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {entry.completion.cost && (
                            <span className="font-mono text-xs font-medium text-foreground">
                              {formatForDisplay(entry.completion.cost, entry.completion.currency)}
                            </span>
                          )}
                          {entry.completion.receiptUrl ? (
                            <Badge
                              variant="outline"
                              className="text-[11px] gap-1 border-green-600/30 text-green-700 bg-green-50/70 dark:bg-green-950/30 dark:text-green-400 dark:border-green-800"
                            >
                              <Receipt className="h-3 w-3" />
                              Receipt
                            </Badge>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDetailTarget({
                                  maintenance: entry.maintenance,
                                  initialEditCompletionId: entry.completion.id,
                                });
                              }}
                              className="h-7 px-2 text-xs text-primary hover:bg-primary/10"
                            >
                              + Add receipt
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {filteredCompletions.length > DEFAULT_LOGBOOK_LIMIT && (
                    <div className="px-6 py-3">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setLogbookExpanded((v) => !v)}
                        className="w-full text-xs text-muted-foreground hover:text-foreground"
                      >
                        {logbookExpanded
                          ? 'Show fewer'
                          : `Show all (${filteredCompletions.length} entries)`}
                      </Button>
                    </div>
                  )}
                </>
              )
            ) : subTab === 'recommendations' ? (
              filteredRecs.length === 0 ? (
                <div className="px-6 py-16 flex flex-col items-center justify-center text-center gap-2">
                  <Lightbulb className="h-9 w-9 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No open recommendations in this scope.</p>
                </div>
              ) : (
                filteredRecs.map((item) => {
                  const { recommendation: rec, completion, maintenance: maint } = item;
                  const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
                  const key = `${completion.id}:${rec.id}`;
                  const isBusy = busyRecKeys.has(key);
                  const isSelected =
                    resolvedInspector?.kind === 'recommendation' &&
                    resolvedInspector.rec.completion.id === completion.id &&
                    resolvedInspector.rec.recommendation.id === rec.id;
                  const provenance = [
                    item.subjectName,
                    `from ${maint.description}`,
                    completion.completedDate,
                    rec.estimatedCost ? `Est. ${formatForDisplay(rec.estimatedCost)}` : undefined,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <div
                      key={key}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        setSelection({
                          kind: 'recommendation',
                          completionId: completion.id,
                          recommendationId: rec.id,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelection({
                            kind: 'recommendation',
                            completionId: completion.id,
                            recommendationId: rec.id,
                          });
                        }
                      }}
                      className={cn(
                        'px-6 py-3.5 flex items-center gap-3 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring border-l-2 border-l-transparent',
                        isSelected && 'bg-primary/10 hover:bg-primary/10 border-l-primary',
                      )}
                    >
                      <Badge
                        variant="outline"
                        className={cn('text-[10px] px-1.5 py-0 shrink-0', meta.badgeClass)}
                      >
                        {meta.shortLabel}
                      </Badge>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{rec.text}</p>
                        <p className="text-xs text-muted-foreground truncate">{provenance}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => setLogRecTarget(item)}
                          className="h-7 px-2 text-xs gap-1"
                        >
                          <ClipboardCheck className="h-3 w-3" />
                          Log
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() =>
                            void handleRecommendationStatus(completion.id, rec.id, rec.text, 'done')
                          }
                          className="h-7 px-2 text-xs gap-1 border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:text-green-400"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                          Done
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={isBusy}
                          onClick={() =>
                            void handleRecommendationStatus(completion.id, rec.id, rec.text, 'dismissed')
                          }
                          aria-label="Dismiss recommendation"
                          title="Dismiss"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              /* By Asset tab */
              <div>
                {assetDirectory.totalCount === 0 && assetDirectory.untrackedVehicles.length === 0 ? (
                  <div className="px-6 py-16 text-center text-sm text-muted-foreground">
                    No tracked assets with maintenance schedules in this scope.
                  </div>
                ) : (
                  <>
                    {assetDirectory.features.length > 0 && (
                      <div>
                        <div className="px-6 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            <TreePine className="h-3.5 w-3.5 text-green-600" />
                            Home Features
                          </span>
                          <span className="font-mono">{assetDirectory.features.length}</span>
                        </div>
                        <div className="divide-y divide-border border-b border-border/60">
                          {assetDirectory.features.map((f) => (
                            <Link
                              key={f.name}
                              to={`/home-feature/${encodeURIComponent(f.name)}/maintenance`}
                              className="px-6 py-3 flex items-center gap-3 hover:bg-muted/35 transition-colors"
                            >
                              <div className="h-8 w-8 rounded-md bg-green-500/10 flex items-center justify-center shrink-0">
                                <TreePine className="h-4 w-4 text-green-600" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{f.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {f.count} schedule{f.count !== 1 ? 's' : ''}
                                </p>
                              </div>
                              {f.overdue > 0 && (
                                <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                  {f.overdue} overdue
                                </Badge>
                              )}
                              <ArrowUpRight className="h-4 w-4 text-muted-foreground shrink-0" />
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {assetDirectory.trackedAppliances.length > 0 && (
                      <div>
                        <div className="px-6 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            <Package className="h-3.5 w-3.5 text-primary" />
                            My Stuff
                          </span>
                          <span className="font-mono">{assetDirectory.trackedAppliances.length}</span>
                        </div>
                        <div className="divide-y divide-border border-b border-border/60">
                          {assetDirectory.trackedAppliances.map(({ appliance, count, overdue }) => (
                            <Link
                              key={appliance.id}
                              to={`/appliance/${encodeURIComponent(appliance.id)}/maintenance`}
                              className="px-6 py-3 flex items-center gap-3 hover:bg-muted/35 transition-colors"
                            >
                              <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                                <Package className="h-4 w-4 text-primary" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{appliance.model}</p>
                                <p className="text-xs text-muted-foreground">
                                  {count} schedule{count !== 1 ? 's' : ''}
                                  {appliance.room ? ` · ${appliance.room}` : ''}
                                </p>
                              </div>
                              {overdue > 0 && (
                                <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                  {overdue} overdue
                                </Badge>
                              )}
                              <ArrowUpRight className="h-4 w-4 text-muted-foreground shrink-0" />
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {scope !== 'home' && (assetDirectory.trackedVehicles.length > 0 || assetDirectory.untrackedVehicles.length > 0) && (
                      <div>
                        <div className="px-6 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            <Car className="h-3.5 w-3.5 text-primary" />
                            Vehicles
                          </span>
                          <div className="flex items-center gap-3">
                            {assetDirectory.untrackedVehicles.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setTrackVehicleOpen(true)}
                                className="text-xs font-medium text-primary hover:underline normal-case tracking-normal"
                              >
                                + Track Vehicle
                              </button>
                            )}
                            <span className="font-mono">{assetDirectory.trackedVehicles.length}</span>
                          </div>
                        </div>
                        <div className="divide-y divide-border">
                          {assetDirectory.trackedVehicles.map(({ vehicle, count, overdue }) => {
                            const VIcon = getVehicleTypeIcon(vehicle.vehicleType);
                            return (
                              <Link
                                key={vehicle.id}
                                to={`/vehicle/${encodeURIComponent(vehicle.id)}/maintenance`}
                                className="px-6 py-3 flex items-center gap-3 hover:bg-muted/35 transition-colors"
                              >
                                <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                                  <VIcon className="h-4 w-4 text-primary" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-foreground truncate">{vehicle.name}</p>
                                  <p className="text-xs text-muted-foreground">
                                    {count} schedule{count !== 1 ? 's' : ''}
                                    {(vehicle.engineHours || vehicle.hobbsTime || vehicle.mileage) &&
                                      ` · ${formatUsageReading(
                                        vehicle.engineHours || vehicle.hobbsTime || vehicle.mileage,
                                        getVehicleUsageUnit(vehicle),
                                        true,
                                      )}`}
                                  </p>
                                </div>
                                {overdue > 0 && (
                                  <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                    {overdue} overdue
                                  </Badge>
                                )}
                                <ArrowUpRight className="h-4 w-4 text-muted-foreground shrink-0" />
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Live Inspector */}
        <aside className="col-span-5 bg-background/35 flex flex-col min-w-0">
          {!resolvedInspector ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-2 text-muted-foreground">
              <CheckCircle2 className="h-8 w-8 opacity-40" />
              <p className="text-sm">Select a schedule, completion, or recommendation to inspect.</p>
            </div>
          ) : resolvedInspector.kind === 'schedule' ? (() => {
            const s = resolvedInspector.sched;
            const { maintenance: m, status } = s;
            const usageRemaining = s.scope === 'vehicle' ? formatUsageRemaining(status.usage) : null;
            return (
              <>
                <div className="px-6 py-4 border-b border-border bg-card/60 space-y-3 shrink-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 capitalize">
                          {s.scope}
                        </Badge>
                        {m.isArchived ? (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            Archived
                          </Badge>
                        ) : m.isLogOnly ? (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            Log Only
                          </Badge>
                        ) : status.overdue ? (
                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                            Overdue
                          </Badge>
                        ) : status.dueSoon ? (
                          <Badge className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200">
                            Due Soon
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-green-700 border-green-600/30 dark:text-green-400">
                            On Track
                          </Badge>
                        )}
                      </div>
                      <h2 className="text-lg font-bold text-foreground leading-snug break-words">
                        {m.description}
                      </h2>
                      <div className="flex items-center gap-3 text-xs flex-wrap">
                        <Link
                          to={s.subjectRoute}
                          className="font-medium text-primary hover:underline inline-flex items-center gap-0.5"
                        >
                          {s.subjectName}
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                        <Link
                          to={s.maintenanceRoute}
                          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5"
                        >
                          Asset Maintenance
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {!m.isLogOnly && !m.isArchived && (
                      <QuickCompleteButton
                        maintenance={m}
                        vehicle={s.vehicle}
                        lastCompletion={status.lastCompletion}
                      />
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDetailTarget({ maintenance: m, initialEditCompletionId: null })
                      }
                      className="h-8 text-xs gap-1"
                    >
                      <ClipboardList className="h-3.5 w-3.5" />
                      Log / History
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setRecurringTarget({
                          open: true,
                          mode: m.vehicleId ? 'vehicle' : 'appliance',
                          maintenance: m,
                        })
                      }
                      className="h-8 text-xs"
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleToggleArchive(m)}
                      className="h-8 text-xs gap-1 text-muted-foreground hover:text-foreground"
                    >
                      {m.isArchived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteScheduleTarget(m)}
                      className="h-8 text-xs gap-1 text-destructive hover:text-destructive hover:bg-destructive/10 ml-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-border">
                  {/* Schedule Specs */}
                  <section className="px-6 py-4 space-y-3 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Schedule Specs
                    </h3>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                      {(m.isLogOnly || (m.frequency && m.frequencyUnit)) && (
                        <div>
                          <dt className="text-muted-foreground">Frequency</dt>
                          <dd className="text-foreground font-medium mt-0.5">
                            {m.isLogOnly ? 'Log only' : `Every ${m.frequency} ${m.frequencyUnit}`}
                          </dd>
                        </div>
                      )}
                      {!m.isLogOnly && status.nextDue && (
                        <div>
                          <dt className="text-muted-foreground">Next Due</dt>
                          <dd className={cn('font-mono font-medium mt-0.5', status.overdue ? 'text-destructive' : 'text-foreground')}>
                            {formatDueDate(status.nextDue)}
                          </dd>
                        </div>
                      )}
                      {m.mileageInterval && (
                        <div>
                          <dt className="text-muted-foreground">Usage Interval</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            Every {m.mileageInterval.toLocaleString()} {m.intervalType === 'hours' ? 'hrs' : 'mi'}
                          </dd>
                        </div>
                      )}
                      {usageRemaining ? (
                        <div>
                          <dt className="text-muted-foreground">Usage Status</dt>
                          <dd
                            className={cn(
                              'font-mono font-medium mt-0.5',
                              status.usage.overdue
                                ? 'text-destructive'
                                : status.usage.dueSoon
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-foreground',
                            )}
                          >
                            {usageRemaining}
                          </dd>
                        </div>
                      ) : (!m.isLogOnly && status.usage.hasUsageSchedule ? (
                        <div>
                          <dt className="text-muted-foreground">Usage Status</dt>
                          <dd className="text-muted-foreground mt-0.5">
                            Needs baseline reading
                          </dd>
                        </div>
                      ) : null)}
                      {s.companyName && s.companyId && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">Service Provider</dt>
                          <dd className="mt-0.5">
                            <Link
                              to={`/asset/company/${encodeURIComponent(s.companyId)}`}
                              className="font-medium text-primary hover:underline"
                            >
                              {s.companyName}
                            </Link>
                          </dd>
                        </div>
                      )}
                    </dl>

                    {m.parts && m.parts.length > 0 && (
                      <div className="pt-2 border-t border-border/60 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Parts Needed
                        </p>
                        <ul className="space-y-1">
                          {m.parts.map((part, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-2">
                              <span className="text-foreground truncate">
                                {part.name}
                                {part.partNumber ? ` (#${part.partNumber})` : ''}
                              </span>
                              {part.cost && (
                                <span className="font-mono text-muted-foreground shrink-0">
                                  {formatForDisplay(part.cost)}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>

                  {/* Completion History */}
                  <section className="px-6 py-4 space-y-3 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Completion History ({s.completions.length})
                    </h3>
                    {s.completions.length === 0 ? (
                      <p className="text-muted-foreground">No completions recorded yet.</p>
                    ) : (
                      <div className="divide-y divide-border/60">
                        {s.completions.map((comp) => (
                          <div key={comp.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-mono font-medium text-foreground">
                                  {comp.completedDate}
                                  {comp.mileageAtCompletion
                                    ? ` · ${formatUsageReading(comp.mileageAtCompletion, s.usageUnit ?? 'miles', true)}`
                                    : ''}
                                </p>
                                {comp.cost && (
                                  <p className="font-mono text-[11px] text-muted-foreground mt-0.5">
                                    {formatForDisplay(comp.cost, comp.currency)}
                                  </p>
                                )}
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setDetailTarget({
                                    maintenance: m,
                                    initialEditCompletionId: comp.id,
                                  })
                                }
                                className="h-7 px-2 text-xs text-primary hover:bg-primary/10 shrink-0"
                              >
                                {comp.receiptUrl ? 'Edit / Receipt' : '+ Add receipt'}
                              </Button>
                            </div>
                            {comp.notes && (
                              <p className="text-muted-foreground whitespace-pre-wrap">{comp.notes}</p>
                            )}
                            {comp.receiptUrl && (
                              <MaintenanceReceiptThumb completion={comp} compact={false} />
                            )}
                            {comp.recommendations && comp.recommendations.length > 0 && (
                              <ul className="space-y-1 pt-1">
                                {comp.recommendations.map((rec) => {
                                  const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
                                  return (
                                    <li key={rec.id} className="flex items-start gap-1.5">
                                      <Badge variant="outline" className={cn('text-[10px] px-1 py-0 mt-0.5 shrink-0', meta.badgeClass)}>
                                        {rec.status === 'open' ? meta.shortLabel : rec.status}
                                      </Badge>
                                      <span className={cn(rec.status !== 'open' && 'line-through text-muted-foreground')}>
                                        {rec.text}
                                      </span>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              </>
            );
          })() : resolvedInspector.kind === 'completion' ? (() => {
            const { entry } = resolvedInspector;
            const { completion, maintenance: maint } = entry;
            const usageStr = completion.mileageAtCompletion
              ? formatUsageReading(completion.mileageAtCompletion, entry.usageUnit ?? 'miles', true)
              : undefined;
            return (
              <>
                <div className="px-6 py-4 border-b border-border bg-card/60 space-y-2 shrink-0">
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    Logbook Entry
                  </Badge>
                  <h2 className="text-lg font-bold text-foreground leading-snug">
                    {maint.description}
                  </h2>
                  <Link
                    to={entry.subjectRoute}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    {entry.subjectName}
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs">
                  <dl className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-muted-foreground">Date</dt>
                      <dd className="font-mono font-medium text-foreground mt-0.5">{completion.completedDate}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Cost</dt>
                      <dd className="font-mono font-medium text-foreground mt-0.5">
                        {completion.cost ? formatForDisplay(completion.cost, completion.currency) : '—'}
                      </dd>
                    </div>
                    {usageStr && (
                      <div>
                        <dt className="text-muted-foreground">Reading</dt>
                        <dd className="font-mono font-medium text-foreground mt-0.5">{usageStr}</dd>
                      </div>
                    )}
                    {entry.companyName && (
                      <div>
                        <dt className="text-muted-foreground">Service Provider</dt>
                        <dd className="font-medium text-foreground mt-0.5">{entry.companyName}</dd>
                      </div>
                    )}
                  </dl>
                  {completion.parts && completion.parts.length > 0 && (
                    <div className="pt-3 border-t border-border/60 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Parts Used
                      </p>
                      <ul className="space-y-1">
                        {completion.parts.map((part, idx) => (
                          <li key={idx} className="flex items-center justify-between gap-2">
                            <span className="truncate">
                              {part.name}
                              {part.partNumber ? ` (#${part.partNumber})` : ''}
                            </span>
                            {part.cost && (
                              <span className="font-mono text-muted-foreground shrink-0">
                                {formatForDisplay(part.cost)}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {completion.notes && (
                    <div className="pt-3 border-t border-border/60 space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Service Notes
                      </p>
                      <p className="whitespace-pre-wrap text-foreground">{completion.notes}</p>
                    </div>
                  )}
                  {completion.receiptUrl && (
                    <div className="pt-3 border-t border-border/60 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Receipt
                      </p>
                      <MaintenanceReceiptThumb completion={completion} compact={false} />
                    </div>
                  )}
                  {completion.recommendations && completion.recommendations.length > 0 && (
                    <div className="pt-3 border-t border-border/60 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Recommendations Logged
                      </p>
                      <ul className="space-y-1">
                        {completion.recommendations.map((rec) => {
                          const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
                          return (
                            <li key={rec.id} className="flex items-start gap-1.5">
                              <Badge variant="outline" className={cn('text-[10px] px-1 py-0 mt-0.5 shrink-0', meta.badgeClass)}>
                                {rec.status === 'open' ? meta.shortLabel : rec.status}
                              </Badge>
                              <span className={cn(rec.status !== 'open' && 'line-through text-muted-foreground')}>
                                {rec.text}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  <div className="pt-4 border-t border-border/60 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() =>
                        setDetailTarget({
                          maintenance: maint,
                          initialEditCompletionId: completion.id,
                        })
                      }
                      className="h-8 text-xs gap-1.5"
                    >
                      <Receipt className="h-3.5 w-3.5" />
                      {completion.receiptUrl ? 'Edit Entry / Receipt' : '+ Add Receipt'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDetailTarget({ maintenance: maint, initialEditCompletionId: null })
                      }
                      className="h-8 text-xs"
                    >
                      View Schedule &amp; History
                    </Button>
                  </div>
                </div>
              </>
            );
          })() : (() => {
            const item = resolvedInspector.rec;
            const { recommendation: rec, completion, maintenance: maint } = item;
            const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
            const isBusy = busyRecKeys.has(`${completion.id}:${rec.id}`);
            const unitShort = item.usageUnit === 'hours' ? 'hrs' : 'mi';
            return (
              <>
                <div className="px-6 py-4 border-b border-border bg-card/60 space-y-2 shrink-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', meta.badgeClass)}>
                      {meta.shortLabel}
                    </Badge>
                    <Link
                      to={item.subjectRoute}
                      className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-0.5"
                    >
                      {item.subjectName}
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </div>
                  <h2 className="text-lg font-bold text-foreground leading-snug">{rec.text}</h2>
                </div>
                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs">
                  <dl className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <dt className="text-muted-foreground">Flagged during</dt>
                      <dd className="font-medium text-foreground mt-0.5">
                        {maint.description} · <span className="font-mono">{completion.completedDate}</span>
                      </dd>
                    </div>
                    {item.companyName && (
                      <div>
                        <dt className="text-muted-foreground">Shop / Provider</dt>
                        <dd className="font-medium text-foreground mt-0.5">{item.companyName}</dd>
                      </div>
                    )}
                    {rec.estimatedCost && (
                      <div>
                        <dt className="text-muted-foreground">Estimated cost</dt>
                        <dd className="font-mono font-medium text-foreground mt-0.5">
                          {formatForDisplay(rec.estimatedCost)}
                        </dd>
                      </div>
                    )}
                    {rec.targetDate && (
                      <div>
                        <dt className="text-muted-foreground">Target date</dt>
                        <dd className="font-mono font-medium text-foreground mt-0.5">{rec.targetDate}</dd>
                      </div>
                    )}
                    {rec.targetUsage !== undefined && (
                      <div>
                        <dt className="text-muted-foreground">Target usage</dt>
                        <dd className="font-mono font-medium text-foreground mt-0.5">
                          {rec.targetUsage.toLocaleString()} {unitShort}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="pt-4 border-t border-border/60 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={isBusy}
                      onClick={() => setLogRecTarget(item)}
                      className="h-8 text-xs gap-1.5"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Log &amp; Done
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() =>
                        void handleRecommendationStatus(completion.id, rec.id, rec.text, 'done')
                      }
                      className="h-8 text-xs gap-1.5 border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:text-green-400"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Mark Done
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => setScheduleRecTarget(item)}
                      className="h-8 text-xs gap-1.5"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      Schedule
                    </Button>
                    {(item.subjectType === 'appliance' || item.subjectType === 'home_feature') && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => setProjectRecTarget(item)}
                        className="h-8 text-xs gap-1.5"
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        Start Project
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() =>
                        void handleRecommendationStatus(completion.id, rec.id, rec.text, 'dismissed')
                      }
                      className="h-8 text-xs gap-1 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                      Dismiss
                    </Button>
                  </div>
                </div>
              </>
            );
          })()}
        </aside>
      </div>

      {/* Dialogs */}
      <AddHomeMaintenanceDialog
        isOpen={addHomeOpen}
        onClose={() => setAddHomeOpen(false)}
        appliances={activeAppliances}
        homeFeatures={allHomeFeatures}
        onLogTask={(applianceId, homeFeature) =>
          setLogHomeTarget({ open: true, applianceId, homeFeature })
        }
        onAddRecurring={(applianceId, homeFeature) =>
          setRecurringTarget({ open: true, mode: 'appliance', applianceId, homeFeature })
        }
      />

      <AddVehicleMaintenanceDialog
        isOpen={addVehicleOpen}
        onClose={() => setAddVehicleOpen(false)}
        vehicles={vehicles}
        onLogTask={(vehicleId) => setLogVehicleTarget({ open: true, vehicleId })}
        onAddRecurring={(vehicleId) =>
          setRecurringTarget({ open: true, mode: 'vehicle', vehicleId })
        }
      />

      <AddVehicleToMaintenanceDialog
        isOpen={trackVehicleOpen}
        onClose={() => setTrackVehicleOpen(false)}
        untrackedVehicles={assetDirectory.untrackedVehicles}
      />

      <LogHomeMaintenanceDialog
        isOpen={logHomeTarget.open}
        onClose={() => setLogHomeTarget({ open: false })}
        preselectedApplianceId={logHomeTarget.applianceId}
        preselectedHomeFeature={logHomeTarget.homeFeature}
      />

      <LogMaintenanceDialog
        isOpen={logVehicleTarget.open}
        onClose={() => setLogVehicleTarget({ open: false })}
        preselectedVehicleId={logVehicleTarget.vehicleId}
      />

      <MaintenanceDialog
        isOpen={recurringTarget.open}
        onClose={() => setRecurringTarget({ open: false, mode: 'appliance' })}
        mode={recurringTarget.mode}
        maintenance={recurringTarget.maintenance}
        preselectedApplianceId={recurringTarget.applianceId}
        preselectedHomeFeature={recurringTarget.homeFeature}
        preselectedVehicleId={recurringTarget.vehicleId}
        allowModeSwitch={recurringTarget.allowModeSwitch}
      />

      {detailTarget && (
        <MaintenanceDetailDialog
          isOpen
          onClose={() => setDetailTarget(null)}
          maintenance={detailTarget.maintenance}
          initialEditCompletionId={detailTarget.initialEditCompletionId ?? null}
          onEdit={() => {
            const target = detailTarget.maintenance;
            setDetailTarget(null);
            setRecurringTarget({
              open: true,
              mode: target.vehicleId ? 'vehicle' : 'appliance',
              maintenance: target,
            });
          }}
        />
      )}

      <CalendarExportDialog
        isOpen={exportDialogOpen}
        onClose={() => setExportDialogOpen(false)}
        filter={scope === 'all' ? undefined : scope}
      />

      {logRecTarget && logRecTarget.subjectType === 'vehicle' && (
        <LogMaintenanceDialog
          isOpen
          onClose={() => setLogRecTarget(null)}
          preselectedVehicleId={logRecTarget.vehicle?.id}
          initialDescription={logRecTarget.recommendation.text}
          initialCost={logRecTarget.recommendation.estimatedCost}
          onLogged={async (maintenanceId) => {
            await updateRecommendationStatus(
              logRecTarget.completion.id,
              logRecTarget.recommendation.id,
              'done',
              { resolvedMaintenanceId: maintenanceId },
            );
          }}
        />
      )}

      {logRecTarget && logRecTarget.subjectType !== 'vehicle' && (
        <LogHomeMaintenanceDialog
          isOpen
          onClose={() => setLogRecTarget(null)}
          preselectedApplianceId={logRecTarget.appliance?.id}
          preselectedHomeFeature={logRecTarget.homeFeature}
          initialDescription={logRecTarget.recommendation.text}
          initialCost={logRecTarget.recommendation.estimatedCost}
          onLogged={async (maintenanceId) => {
            await updateRecommendationStatus(
              logRecTarget.completion.id,
              logRecTarget.recommendation.id,
              'done',
              { resolvedMaintenanceId: maintenanceId },
            );
          }}
        />
      )}

      {scheduleRecTarget && (
        <MaintenanceDialog
          isOpen
          onClose={() => setScheduleRecTarget(null)}
          mode={scheduleRecTarget.subjectType === 'vehicle' ? 'vehicle' : 'appliance'}
          preselectedVehicleId={scheduleRecTarget.vehicle?.id}
          preselectedApplianceId={scheduleRecTarget.appliance?.id}
          preselectedHomeFeature={scheduleRecTarget.homeFeature}
          initialDescription={scheduleRecTarget.recommendation.text}
          onSaved={async (maintenanceId) => {
            await updateRecommendationStatus(
              scheduleRecTarget.completion.id,
              scheduleRecTarget.recommendation.id,
              'done',
              { resolvedMaintenanceId: maintenanceId },
            );
            toast({
              title: 'Scheduled and resolved',
              description: `"${scheduleRecTarget.recommendation.text}" moved to a maintenance schedule.`,
            });
          }}
        />
      )}

      {projectRecTarget && (
        <ProjectDialog
          isOpen
          onClose={() => setProjectRecTarget(null)}
          initialName={projectRecTarget.recommendation.text}
          initialDescription={`Recommended during "${projectRecTarget.maintenance.description}" on ${projectRecTarget.completion.completedDate} (${projectRecTarget.subjectName})${projectRecTarget.companyName ? ` by ${projectRecTarget.companyName}` : ''}.`}
          initialBudget={projectRecTarget.recommendation.estimatedCost}
          onSaved={async (projectId) => {
            await updateRecommendationStatus(
              projectRecTarget.completion.id,
              projectRecTarget.recommendation.id,
              'done',
              { resolvedProjectId: projectId },
            );
            toast({
              title: 'Project started',
              description: `"${projectRecTarget.recommendation.text}" promoted to a project.`,
            });
          }}
        />
      )}

      <AlertDialog
        open={!!deleteScheduleTarget}
        onOpenChange={(open) => !open && setDeleteScheduleTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Maintenance Schedule?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deleteScheduleTarget?.description}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDeleteSchedule()}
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
