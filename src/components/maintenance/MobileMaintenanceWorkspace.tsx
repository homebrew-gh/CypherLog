import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  CalendarPlus,
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FolderPlus,
  Home,
  Lightbulb,
  Loader2,
  Package,
  Pencil,
  Plus,
  Receipt,
  Search,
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

interface ResolvedSchedule {
  maintenance: MaintenanceSchedule;
  scope: 'home' | 'vehicle';
  subjectName: string;
  companyName?: string;
  vehicle?: Vehicle;
  appliance?: Appliance;
  usageUnit?: 'miles' | 'hours';
  status: CombinedMaintenanceStatus;
  completions: MaintenanceCompletion[];
}

interface ResolvedCompletion {
  completion: MaintenanceCompletion;
  maintenance: MaintenanceSchedule;
  scope: 'home' | 'vehicle';
  subjectName: string;
  companyName?: string;
  usageUnit?: 'miles' | 'hours';
}

const DEFAULT_LOGBOOK_LIMIT = 20;

interface MobileMaintenanceWorkspaceProps {
  scrollTarget?: string;
}

export function MobileMaintenanceWorkspace({ scrollTarget }: MobileMaintenanceWorkspaceProps) {
  const { data: appliances = [] } = useAppliances();
  const { data: vehicles = [] } = useVehicles();
  const { data: companies = [] } = useCompanies();
  const { data: allMaintenance = [], isLoading } = useMaintenance();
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
      let usageUnit: 'miles' | 'hours' | undefined;

      if (isVehicle) {
        subjectName = vehicle?.name ?? 'Unknown Vehicle';
        usageUnit = getVehicleUsageUnit(vehicle, m);
      } else if (appliance) {
        subjectName = m.homeFeature ? `${appliance.model} · ${m.homeFeature}` : appliance.model;
      } else if (m.homeFeature) {
        subjectName = m.homeFeature;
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
        companyName: m.companyId ? compById.get(m.companyId) : undefined,
        vehicle,
        appliance,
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

  const handleRecommendationStatus = async (
    completionId: string,
    recommendationId: string,
    text: string,
    status: 'done' | 'dismissed',
  ) => {
    const key = `${completionId}:${recommendationId}`;
    if (busyRecKeys.has(key)) return;
    setBusyRecKeys((prev) => new Set(prev).add(key));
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

  const visibleLogbook = logbookExpanded
    ? filteredCompletions
    : filteredCompletions.slice(0, DEFAULT_LOGBOOK_LIMIT);

  const scopeChips: { id: ScopeFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: scopeCounts.all },
    { id: 'home', label: 'Home', count: scopeCounts.home },
    { id: 'vehicle', label: 'Vehicle', count: scopeCounts.vehicle },
  ];

  const subTabs: { id: MaintSubTab; label: string; count: number; alert?: boolean }[] = [
    {
      id: 'schedules',
      label: 'Schedules',
      count: filteredSchedules.length,
      alert: !showArchived && statusCounts.overdue > 0,
    },
    { id: 'logbook', label: 'Logbook', count: filteredCompletions.length },
    { id: 'recommendations', label: 'Shop Recs', count: filteredRecs.length },
    { id: 'assets', label: 'Assets', count: assetDirectory.totalCount },
  ];

  const statusChips: { id: StatusFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: statusCounts.all },
    ...(statusCounts.overdue > 0
      ? [{ id: 'overdue' as StatusFilter, label: 'Overdue', count: statusCounts.overdue }]
      : []),
    ...(statusCounts.dueSoon > 0
      ? [{ id: 'due-soon' as StatusFilter, label: 'Due Soon', count: statusCounts.dueSoon }]
      : []),
    ...(statusCounts.logOnly > 0
      ? [{ id: 'log-only' as StatusFilter, label: 'Log-Only', count: statusCounts.logOnly }]
      : []),
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {/* Compact flush toolbar */}
      <div className="px-3 py-2.5 border-b border-border bg-card/75 space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks, assets, notes..."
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

          {!showArchived && scopeSchedules.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setExportDialogOpen(true)}
              aria-label="Export to Calendar"
              title="Export to Calendar"
              className="h-8 w-8 shrink-0"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
            </Button>
          )}

          {(archiveCount > 0 || showArchived) && (
            <Button
              type="button"
              variant={showArchived ? 'outline' : 'ghost'}
              size="sm"
              onClick={() => setShowArchived((prev) => !prev)}
              className={cn(
                'h-8 px-2 text-xs shrink-0 gap-1',
                !showArchived && 'text-muted-foreground',
              )}
              aria-label={showArchived ? 'Back to active schedules' : 'Show archived schedules'}
            >
              {showArchived ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Active</span>
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  <span className="font-mono">{archiveCount}</span>
                </>
              )}
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                className="h-8 px-2.5 text-xs gap-1 shrink-0 bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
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
                <ClipboardCheck className="h-4 w-4 mr-2" />
                Log Home Maintenance
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setLogVehicleTarget({ open: true })}>
                <Wrench className="h-4 w-4 mr-2" />
                Log Vehicle Maintenance
              </DropdownMenuItem>
              {assetDirectory.untrackedVehicles.length > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setTrackVehicleOpen(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Track Another Vehicle
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Scope chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
          {scopeChips.map((chip) => {
            const active = scope === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setScope(chip.id)}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background/60 text-muted-foreground border-border/60',
                )}
              >
                {chip.id === 'home' && <Home className="h-3 w-3" />}
                {chip.id === 'vehicle' && <Car className="h-3 w-3" />}
                <span>{chip.label}</span>
                <span className="font-mono text-[10px] opacity-80">{chip.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sticky underline sub-tabs (flush below h-14 header) */}
      <div
        className="sticky z-30 border-b border-border bg-card/95 backdrop-blur-md px-3 flex items-center gap-4 overflow-x-auto scrollbar-hide"
        style={{ top: 'calc(3.5rem + var(--safe-area-top))' }}
      >
        {subTabs.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={cn(
                'py-2.5 border-b-2 text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors shrink-0',
                active
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <span>{t.label}</span>
              <span
                className={cn(
                  'font-mono text-[10px] px-1.5 py-0.5 rounded-full leading-none',
                  t.alert
                    ? 'bg-destructive/15 text-destructive'
                    : active
                      ? 'bg-primary/15 text-primary'
                      : 'bg-muted text-muted-foreground',
                )}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main full-page-scroll body (ZERO nested ScrollAreas) */}
      <div className="flex-1 bg-card/45">
        {isLoading ? (
          <div className="divide-y divide-border">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="px-4 py-3.5 flex items-center gap-3">
                <Skeleton className="h-2.5 w-2.5 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-32" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
            ))}
          </div>
        ) : subTab === 'schedules' ? (
          <>
            {!showArchived && scopeSchedules.length > 0 && statusChips.length > 1 && (
              <div className="border-b border-border/70 px-3 py-2 bg-muted/20 flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
                {statusChips.map((chip) => {
                  const active = effectiveStatusFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setStatusFilter(chip.id)}
                      className={cn(
                        'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                        active
                          ? chip.id === 'overdue'
                            ? 'bg-destructive text-destructive-foreground border-destructive'
                            : 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background/60 text-muted-foreground border-border/60',
                      )}
                    >
                      <span>{chip.label}</span>
                      <span className="font-mono text-[10px] opacity-80">{chip.count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {filteredSchedules.length === 0 ? (() => {
              const hasAnySchedules = allResolvedSchedules.some((s) => !s.maintenance.isArchived);
              const hasScheduleFilters =
                showArchived ||
                scope !== 'all' ||
                statusFilter !== 'all' ||
                searchQuery.trim().length > 0;
              return (
                <div className="px-6 py-12 flex flex-col items-center justify-center text-center gap-3">
                  <Wrench className="h-9 w-9 text-muted-foreground/40" />
                  {!hasAnySchedules && !hasScheduleFilters ? (
                    <>
                      <p className="text-sm text-muted-foreground">
                        No maintenance tasks yet. Schedule recurring home or vehicle upkeep or log past work.
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-primary/30 hover:bg-primary/10"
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
              <div className="divide-y divide-border border-b border-border/60">
                {filteredSchedules.map((s) => {
                  const { maintenance: m, status } = s;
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
                          m.mileageInterval
                            ? `Every ${m.mileageInterval.toLocaleString()} ${m.intervalType === 'hours' ? 'hrs' : 'mi'}`
                            : undefined,
                        ]
                          .filter(Boolean)
                          .join(' / '),
                    s.companyName,
                  ].filter(Boolean);

                  return (
                    <div
                      key={m.id}
                      className="px-4 py-3 flex items-center gap-2.5 active:bg-muted/40 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setDetailTarget({ maintenance: m })}
                        className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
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
                                'font-mono text-[10px] whitespace-nowrap',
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
                            <p className="font-mono text-[10px] text-muted-foreground whitespace-nowrap">
                              Needs baseline
                            </p>
                          ) : null)}
                        </div>
                      </button>

                      {!m.isLogOnly && !m.isArchived && (
                        <QuickCompleteButton
                          maintenance={m}
                          vehicle={s.vehicle}
                          lastCompletion={status.lastCompletion}
                          compact
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : subTab === 'logbook' ? (
          filteredCompletions.length === 0 ? (
            <div className="px-6 py-12 flex flex-col items-center justify-center text-center gap-2">
              <ClipboardList className="h-9 w-9 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">No maintenance completions logged yet.</p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-border border-b border-border/60">
                {visibleLogbook.map((entry) => {
                  const { completion, maintenance: maint } = entry;
                  const usageStr = completion.mileageAtCompletion
                    ? formatUsageReading(
                        completion.mileageAtCompletion,
                        entry.usageUnit ?? 'miles',
                        true,
                      )
                    : undefined;
                  const metaParts = [entry.subjectName, completion.completedDate, usageStr].filter(
                    Boolean,
                  );

                  return (
                    <div key={completion.id} className="px-4 py-3 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDetailTarget({
                              maintenance: maint,
                              initialEditCompletionId: completion.id,
                            })
                          }
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="text-sm font-medium text-foreground truncate">
                            {maint.description}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground truncate mt-0.5">
                            {metaParts.join(' · ')}
                          </p>
                        </button>
                        {completion.cost && (
                          <span className="font-mono text-xs font-medium text-foreground shrink-0">
                            {formatForDisplay(completion.cost, completion.currency)}
                          </span>
                        )}
                      </div>

                      {completion.notes && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {completion.notes}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          {completion.receiptUrl ? (
                            <>
                              <MaintenanceReceiptThumb completion={completion} />
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailTarget({
                                    maintenance: maint,
                                    initialEditCompletionId: completion.id,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-border bg-background/60 text-muted-foreground hover:text-foreground text-xs font-medium"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setDetailTarget({
                                  maintenance: maint,
                                  initialEditCompletionId: completion.id,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-primary/35 bg-primary/10 text-primary text-xs font-medium"
                            >
                              <Receipt className="h-3 w-3" />
                              + Receipt
                            </button>
                          )}
                        </div>
                        {entry.companyName && (
                          <span className="text-xs text-muted-foreground truncate">
                            {entry.companyName}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {filteredCompletions.length > DEFAULT_LOGBOOK_LIMIT && (
                <div className="p-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setLogbookExpanded((prev) => !prev)}
                    className="w-full text-xs text-muted-foreground"
                  >
                    {logbookExpanded ? 'Show fewer' : `Show all (${filteredCompletions.length})`}
                  </Button>
                </div>
              )}
            </>
          )
        ) : subTab === 'recommendations' ? (
          filteredRecs.length === 0 ? (
            <div className="px-6 py-12 flex flex-col items-center justify-center text-center gap-2">
              <Lightbulb className="h-9 w-9 text-muted-foreground/40" />
              <p className="text-sm font-medium text-foreground">No open recommendations</p>
              <p className="text-xs text-muted-foreground">
                Follow-ups recorded during maintenance show up here until logged, scheduled, or dismissed.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border border-b border-border/60">
              {filteredRecs.map((item) => {
                const { completion, maintenance: maint, recommendation: rec } = item;
                const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
                const key = `${completion.id}:${rec.id}`;
                const isBusy = busyRecKeys.has(key);
                const provenance = [
                  item.subjectName,
                  `from ${maint.description}`,
                  completion.completedDate,
                  rec.estimatedCost ? `Est. ${formatForDisplay(rec.estimatedCost)}` : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <div key={key} className="px-4 py-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm font-medium text-foreground">{rec.text}</p>
                        <p className="text-xs text-muted-foreground">{provenance}</p>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn('text-[10px] px-1.5 py-0 shrink-0', meta.badgeClass)}
                      >
                        {meta.shortLabel}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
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
                        onClick={() => setScheduleRecTarget(item)}
                        className="h-7 px-2 text-xs gap-1"
                      >
                        <CalendarPlus className="h-3 w-3" />
                        Schedule
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => setProjectRecTarget(item)}
                        className="h-7 px-2 text-xs gap-1"
                      >
                        <FolderPlus className="h-3 w-3" />
                        Project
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
                        aria-label="Dismiss recommendation"
                        onClick={() =>
                          void handleRecommendationStatus(completion.id, rec.id, rec.text, 'dismissed')
                        }
                        className="h-7 w-7 text-muted-foreground hover:text-foreground ml-auto"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* Assets sub-tab */
          assetDirectory.totalCount === 0 && assetDirectory.untrackedVehicles.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <Wrench className="h-9 w-9 text-muted-foreground/40 mx-auto" />
              <p className="text-sm text-muted-foreground">No tracked assets match this filter.</p>
            </div>
          ) : (
            <div>
              {assetDirectory.features.length > 0 && (
                <div>
                  <div className="px-4 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <TreePine className="h-3.5 w-3.5 text-primary" />
                      Home Features
                    </span>
                    <span className="font-mono">{assetDirectory.features.length}</span>
                  </div>
                  <div className="divide-y divide-border border-b border-border/60">
                    {assetDirectory.features.map((f) => (
                      <Link
                        key={f.name}
                        to={`/home-feature/${encodeURIComponent(f.name)}/maintenance`}
                        className="px-4 py-3 flex items-center gap-3 active:bg-muted/40"
                      >
                        <div className="h-8 w-8 rounded-md bg-green-500/10 flex items-center justify-center shrink-0">
                          <TreePine className="h-4 w-4 text-green-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{f.name}</p>
                          <p className="text-xs text-muted-foreground font-mono">
                            {f.count} task{f.count !== 1 ? 's' : ''}
                          </p>
                        </div>
                        {f.overdue > 0 && (
                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                            {f.overdue} overdue
                          </Badge>
                        )}
                        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {assetDirectory.trackedAppliances.length > 0 && (
                <div>
                  <div className="px-4 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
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
                        className="px-4 py-3 flex items-center gap-3 active:bg-muted/40"
                      >
                        <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                          <Package className="h-4 w-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{appliance.model}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {[appliance.room, `${count} task${count !== 1 ? 's' : ''}`]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        {overdue > 0 && (
                          <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                            {overdue} overdue
                          </Badge>
                        )}
                        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {assetDirectory.trackedVehicles.length > 0 && (
                <div>
                  <div className="px-4 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <Car className="h-3.5 w-3.5 text-primary" />
                      Vehicles
                    </span>
                    <span className="font-mono">{assetDirectory.trackedVehicles.length}</span>
                  </div>
                  <div className="divide-y divide-border border-b border-border/60">
                    {assetDirectory.trackedVehicles.map(({ vehicle, count, overdue }) => {
                      const VehIcon = getVehicleTypeIcon(vehicle.vehicleType);
                      return (
                        <Link
                          key={vehicle.id}
                          to={`/vehicle/${encodeURIComponent(vehicle.id)}/maintenance`}
                          className="px-4 py-3 flex items-center gap-3 active:bg-muted/40"
                        >
                          <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                            <VehIcon className="h-4 w-4 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{vehicle.name}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {[vehicle.vehicleType, `${count} task${count !== 1 ? 's' : ''}`]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                          {overdue > 0 && (
                            <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                              {overdue} overdue
                            </Badge>
                          )}
                          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {scope !== 'home' && assetDirectory.untrackedVehicles.length > 0 && (
                <div className="px-4 py-3.5 flex items-center justify-between gap-3 border-b border-border/60 bg-muted/20">
                  <p className="text-xs text-muted-foreground">
                    {assetDirectory.untrackedVehicles.length} vehicle
                    {assetDirectory.untrackedVehicles.length === 1 ? '' : 's'} without maintenance schedules yet.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setTrackVehicleOpen(true)}
                    className="h-7 px-2.5 text-xs shrink-0 gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    Track Vehicle
                  </Button>
                </div>
              )}
            </div>
          )
        )}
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
    </div>
  );
}
