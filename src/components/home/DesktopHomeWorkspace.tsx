import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarPlus,
  Car,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Copy,
  ExternalLink,
  FolderKanban,
  FolderPlus,
  Inbox,
  Lightbulb,
  Loader2,
  PawPrint,
  Phone,
  Plus,
  Receipt,
  Shield,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { PropertyAnchorBar } from '@/components/home/PropertyAnchorBar';
import { GettingStartedCard } from '@/components/home/GettingStartedCard';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { PetCareDialog } from '@/components/pets/PetCareDialog';
import { LogMaintenanceDialog } from '@/components/LogMaintenanceDialog';
import { LogHomeMaintenanceDialog } from '@/components/LogHomeMaintenanceDialog';
import { ProjectDialog } from '@/components/ProjectDialog';
import { MaintenanceReceiptThumb } from '@/components/MaintenanceReceiptThumb';
import { QuickCompleteButton } from '@/components/maintenance/QuickCompleteButton';
import { ProjectSpend } from '@/components/payments/ProjectSpend';
import { useDrafts } from '@/hooks/server/useDrafts';
import { useTabPreferences, type TabId } from '@/hooks/useTabPreferences';
import {
  useAttentionItems,
  type AttentionCategory,
  type AttentionItem,
} from '@/hooks/useAttentionItems';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { usePets } from '@/hooks/usePets';
import { useCompanies } from '@/hooks/useCompanies';
import {
  formatDueDate,
  formatUsageReading,
  parseFlexDate,
  useMaintenance,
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
import { useActiveProjects } from '@/hooks/useProjects';
import { useAllProjectTasks, useProjectTaskActions } from '@/hooks/useProjectTasks';
import { useAllProjectMaterials } from '@/hooks/useProjectMaterials';
import { useCurrency } from '@/hooks/useCurrency';
import { isEmergencyCompany } from '@/lib/quickReference';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import type {
  Company,
  MaintenanceCompletion,
  MaintenanceSchedule,
  Project,
  ProjectTask,
} from '@/lib/types';

type HomeLedgerTab = 'attention' | 'logbook' | 'recommendations' | 'projects';
type AttentionFilter = 'all' | 'overdue' | 'maintenance' | 'expiries' | 'pets' | 'projects';

type InspectorSelection =
  | { kind: 'attention'; id: string }
  | { kind: 'completion'; id: string }
  | { kind: 'recommendation'; completionId: string; recommendationId: string }
  | { kind: 'project'; id: string }
  | null;

interface LogbookEntry {
  completion: MaintenanceCompletion;
  maintenance: MaintenanceSchedule;
  subjectName: string;
  subjectRoute: string;
  maintenanceRoute: string;
  companyName?: string;
  usageUnit?: 'miles' | 'hours';
  sortTime: number;
}

interface ProjectSummary {
  project: Project;
  tasks: ProjectTask[];
  openTasks: ProjectTask[];
  totalTasks: number;
  completedTasks: number;
  percentComplete: number;
  spentAmount: number;
  budgetAmount: number;
}

const DEFAULT_LOGBOOK_LIMIT = 25;

const ATTENTION_ICONS: Record<AttentionCategory, React.ComponentType<{ className?: string }>> = {
  'home-maintenance': Wrench,
  'vehicle-maintenance': Car,
  'maintenance-recommendation': ClipboardList,
  warranty: Shield,
  'vehicle-expiry': Car,
  'pet-followup': PawPrint,
  'pet-care': PawPrint,
  'project-task': FolderKanban,
  'project-target': FolderKanban,
};

const PROJECT_STATUS_META: Record<
  NonNullable<Project['status']>,
  { label: string; badgeClass: string }
> = {
  planning: {
    label: 'Planning',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700',
  },
  in_progress: {
    label: 'In Progress',
    badgeClass: 'bg-primary/15 text-primary border-primary/30',
  },
  on_hold: {
    label: 'On Hold',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-800',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900/40 dark:text-green-300 dark:border-green-800',
  },
};

function matchesAttentionFilter(item: AttentionItem, filter: AttentionFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'overdue':
      return item.severity === 'overdue';
    case 'maintenance':
      return (
        item.category === 'home-maintenance' ||
        item.category === 'vehicle-maintenance' ||
        item.category === 'maintenance-recommendation'
      );
    case 'expiries':
      return item.category === 'warranty' || item.category === 'vehicle-expiry';
    case 'pets':
      return item.category === 'pet-followup' || item.category === 'pet-care';
    case 'projects':
      return item.category === 'project-task' || item.category === 'project-target';
  }
}

function parseMoney(value?: string): number {
  if (!value) return 0;
  const cleaned = value.replace(/[^0-9.-]/g, '');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function severityDotClass(severity: AttentionItem['severity']): string {
  if (severity === 'overdue') return 'bg-destructive';
  if (severity === 'due-soon') return 'bg-amber-500';
  return 'bg-primary/60';
}

function severityTextClass(severity: AttentionItem['severity']): string {
  if (severity === 'overdue') return 'text-destructive';
  if (severity === 'due-soon') return 'text-amber-700 dark:text-amber-400';
  return 'text-muted-foreground';
}

interface DesktopHomeWorkspaceProps {
  onNavigateToTab: (tabId: TabId, scrollTarget?: string) => void;
  onAddTab: () => void;
}

export function DesktopHomeWorkspace({ onNavigateToTab, onAddTab }: DesktopHomeWorkspaceProps) {
  const { preferences } = useTabPreferences();
  const { data: drafts = [] } = useDrafts();
  const {
    items: attentionItems,
    overdueCount,
    dueSoonCount,
    isLoading: loadingAttention,
  } = useAttentionItems();
  const { data: appliances = [] } = useAppliances();
  const { data: vehicles = [] } = useVehicles();
  const { data: pets = [] } = usePets();
  const { data: companies = [] } = useCompanies();
  const { data: maintenance = [] } = useMaintenance();
  const { data: completions = [] } = useMaintenanceCompletions();
  const { updateRecommendationStatus } = useMaintenanceCompletionActions();
  const { data: openRecommendations } = useMaintenanceRecommendations({ status: 'open' });
  const activeProjects = useActiveProjects();
  const { data: allTasks = [] } = useAllProjectTasks();
  const { toggleTaskComplete } = useProjectTaskActions();
  const { data: allMaterials = [] } = useAllProjectMaterials();
  const { formatForDisplay } = useCurrency();

  const [ledgerTab, setLedgerTab] = useState<HomeLedgerTab>('attention');
  const [attentionFilter, setAttentionFilter] = useState<AttentionFilter>('all');
  const [logbookExpanded, setLogbookExpanded] = useState(false);
  const [selection, setSelection] = useState<InspectorSelection>(null);

  const [busyTaskIds, setBusyTaskIds] = useState<Set<string>>(() => new Set());
  const [busyRecKeys, setBusyRecKeys] = useState<Set<string>>(() => new Set());
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);

  // Dialog states
  const [detailTarget, setDetailTarget] = useState<{
    maintenance: MaintenanceSchedule;
    initialEditCompletionId?: string | null;
  } | null>(null);
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceSchedule | null>(null);
  const [quickLogMode, setQuickLogMode] = useState<'home' | 'vehicle' | null>(null);
  const [logRecTarget, setLogRecTarget] = useState<ResolvedRecommendation | null>(null);
  const [scheduleRecTarget, setScheduleRecTarget] = useState<ResolvedRecommendation | null>(null);
  const [projectRecTarget, setProjectRecTarget] = useState<ResolvedRecommendation | null>(null);

  const hasActiveTabs = preferences.activeTabs.length > 0;

  // Derived logbook entries (newest completions first)
  const recentLogbook = useMemo<LogbookEntry[]>(() => {
    const maintById = new Map(maintenance.map((m) => [m.id, m]));
    const vehById = new Map(vehicles.map((v) => [v.id, v]));
    const appById = new Map(appliances.map((a) => [a.id, a]));
    const petById = new Map(pets.map((p) => [p.id, p]));
    const compById = new Map(companies.map((c) => [c.id, c.name]));

    const entries: LogbookEntry[] = [];
    for (const completion of completions) {
      const maint = maintById.get(completion.maintenanceId);
      if (!maint || maint.isArchived) continue;

      let subjectName = 'Home';
      let subjectRoute = '/?tab=maintenance';
      let maintenanceRoute = '/?tab=maintenance';
      let usageUnit: 'miles' | 'hours' | undefined;

      if (maint.vehicleId) {
        const veh = vehById.get(maint.vehicleId);
        if (!veh || veh.isArchived) continue;
        subjectName = veh.name;
        subjectRoute = `/asset/vehicle/${encodeURIComponent(veh.id)}`;
        maintenanceRoute = `/vehicle/${encodeURIComponent(veh.id)}/maintenance`;
        usageUnit = maint.intervalType ?? 'miles';
      } else if (maint.petId) {
        const pet = petById.get(maint.petId);
        if (!pet || pet.isArchived) continue;
        subjectName = pet.name;
        subjectRoute = `/pet/${encodeURIComponent(pet.id)}`;
        maintenanceRoute = `/pet/${encodeURIComponent(pet.id)}`;
      } else if (maint.applianceId) {
        const app = appById.get(maint.applianceId);
        if (!app || app.isArchived) continue;
        subjectName = app.model;
        subjectRoute = `/asset/appliance/${encodeURIComponent(app.id)}`;
        maintenanceRoute = `/appliance/${encodeURIComponent(app.id)}/maintenance`;
      } else if (maint.homeFeature) {
        subjectName = maint.homeFeature;
        subjectRoute = `/asset/home-feature/${encodeURIComponent(maint.homeFeature)}`;
        maintenanceRoute = `/home-feature/${encodeURIComponent(maint.homeFeature)}/maintenance`;
      }

      const sortTime = parseFlexDate(completion.completedDate)?.getTime() ?? 0;
      entries.push({
        completion,
        maintenance: maint,
        subjectName,
        subjectRoute,
        maintenanceRoute,
        companyName: maint.companyId ? compById.get(maint.companyId) : undefined,
        usageUnit,
        sortTime,
      });
    }

    entries.sort((a, b) => {
      if (b.sortTime !== a.sortTime) return b.sortTime - a.sortTime;
      return b.completion.createdAt - a.completion.createdAt;
    });
    return entries;
  }, [completions, maintenance, vehicles, appliances, pets, companies]);

  // Derived active projects with task & budget progress
  const activeProjectSummaries = useMemo<ProjectSummary[]>(() => {
    const tasksByProject = new Map<string, ProjectTask[]>();
    for (const task of allTasks) {
      const list = tasksByProject.get(task.projectId);
      if (list) list.push(task);
      else tasksByProject.set(task.projectId, [task]);
    }

    const spentByProject = new Map<string, number>();
    for (const mat of allMaterials) {
      if (!mat.isPurchased) continue;
      const amount = parseMoney(mat.actualPrice ?? mat.estimatedPrice ?? mat.totalPrice);
      spentByProject.set(mat.projectId, (spentByProject.get(mat.projectId) ?? 0) + amount);
    }

    return activeProjects
      .filter((p) => p.status !== 'completed')
      .map((project) => {
        const tasks = tasksByProject.get(project.id) ?? [];
        const completedTasks = tasks.filter((t) => t.isCompleted).length;
        const openTasks = tasks.filter((t) => !t.isCompleted);
        const totalTasks = tasks.length;
        const percentComplete = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
        return {
          project,
          tasks,
          openTasks,
          totalTasks,
          completedTasks,
          percentComplete,
          spentAmount: spentByProject.get(project.id) ?? 0,
          budgetAmount: parseMoney(project.budget),
        };
      });
  }, [activeProjects, allTasks, allMaterials]);

  // Prioritized go-to contacts
  const goToContacts = useMemo<Company[]>(() => {
    return [...companies]
      .sort((a, b) => {
        const aEmerg = Number(isEmergencyCompany(a));
        const bEmerg = Number(isEmergencyCompany(b));
        if (bEmerg !== aEmerg) return bEmerg - aEmerg;
        const aRating = a.rating ?? 0;
        const bRating = b.rating ?? 0;
        if (bRating !== aRating) return bRating - aRating;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 5);
  }, [companies]);

  // Attention filter chips
  const attentionFilterChips = useMemo(() => {
    const groups = {
      maintenance: attentionItems.filter((i) => matchesAttentionFilter(i, 'maintenance')).length,
      expiries: attentionItems.filter((i) => matchesAttentionFilter(i, 'expiries')).length,
      pets: attentionItems.filter((i) => matchesAttentionFilter(i, 'pets')).length,
      projects: attentionItems.filter((i) => matchesAttentionFilter(i, 'projects')).length,
    };
    const nonZero = Object.values(groups).filter((c) => c > 0).length;
    if (nonZero <= 1 && overdueCount === 0) return [];
    const chips: { id: AttentionFilter; label: string; count: number }[] = [
      { id: 'all', label: 'All', count: attentionItems.length },
    ];
    if (overdueCount > 0) chips.push({ id: 'overdue', label: 'Overdue', count: overdueCount });
    if (groups.maintenance > 0) chips.push({ id: 'maintenance', label: 'Maintenance', count: groups.maintenance });
    if (groups.expiries > 0) chips.push({ id: 'expiries', label: 'Expiries', count: groups.expiries });
    if (groups.pets > 0) chips.push({ id: 'pets', label: 'Pets', count: groups.pets });
    if (groups.projects > 0) chips.push({ id: 'projects', label: 'Projects', count: groups.projects });
    return chips;
  }, [attentionItems, overdueCount]);

  const activeAttentionFilter: AttentionFilter = attentionFilterChips.some((c) => c.id === attentionFilter)
    ? attentionFilter
    : 'all';

  const filteredAttention = useMemo(
    () => attentionItems.filter((item) => matchesAttentionFilter(item, activeAttentionFilter)),
    [attentionItems, activeAttentionFilter],
  );

  // Live inspector resolution (always reads from fresh query results)
  const resolvedInspector = useMemo(() => {
    if (!selection) return null;
    if (selection.kind === 'attention') {
      const item = attentionItems.find((i) => i.id === selection.id);
      return item ? { kind: 'attention' as const, item } : null;
    }
    if (selection.kind === 'completion') {
      const entry = recentLogbook.find((e) => e.completion.id === selection.id);
      return entry ? { kind: 'completion' as const, entry } : null;
    }
    if (selection.kind === 'recommendation') {
      const rec = openRecommendations.find(
        (r) =>
          r.completion.id === selection.completionId &&
          r.recommendation.id === selection.recommendationId,
      );
      return rec ? { kind: 'recommendation' as const, rec } : null;
    }
    const summary = activeProjectSummaries.find((s) => s.project.id === selection.id);
    return summary ? { kind: 'project' as const, summary } : null;
  }, [selection, attentionItems, recentLogbook, openRecommendations, activeProjectSummaries]);

  const handleToggleTask = async (task: ProjectTask) => {
    if (busyTaskIds.has(task.id)) return;
    setBusyTaskIds((prev) => {
      const next = new Set(prev);
      next.add(task.id);
      return next;
    });
    try {
      await toggleTaskComplete(task);
      toast({
        title: task.isCompleted ? 'Task reopened' : 'Task completed',
        description: `"${task.description}" updated.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update task. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBusyTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  };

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

  const handleCopyPhone = async (company: Company) => {
    if (!company.phone) return;
    try {
      await navigator.clipboard.writeText(company.phone);
      setCopiedPhoneId(company.id);
      toast({ title: 'Copied', description: `${company.name} phone copied.` });
      setTimeout(() => setCopiedPhoneId((cur) => (cur === company.id ? null : cur)), 1800);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy to clipboard.',
        variant: 'destructive',
      });
    }
  };

  const visibleLogbook = logbookExpanded
    ? recentLogbook
    : recentLogbook.slice(0, DEFAULT_LOGBOOK_LIMIT);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Pinned full-width expandable Property Anchor Bar */}
      <PropertyAnchorBar />

      {/* Optional pending drafts flush strip */}
      {drafts.length > 0 && (
        <div className="border-b border-border bg-primary/5 px-6 py-2.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Inbox className="h-4 w-4 text-primary shrink-0" />
            <p className="text-sm font-medium text-foreground truncate">
              {drafts.length} pending draft{drafts.length !== 1 ? 's' : ''} waiting for your approval
            </p>
          </div>
          <Button variant="outline" size="sm" asChild className="h-7 text-xs shrink-0">
            <Link to="/household?tab=drafts">Review drafts</Link>
          </Button>
        </div>
      )}

      {/* Web-only Getting started checklist */}
      <GettingStartedCard />

      {/* No active sections yet */}
      {!hasActiveTabs ? (
        <div className="flex-1 flex items-center justify-center px-6 py-16">
          <div className="max-w-md text-center space-y-4">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary/15">
              <Sparkles className="h-7 w-7 text-primary" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-xl font-semibold text-foreground">Add sections to your workspace</h3>
              <p className="text-sm text-muted-foreground">
                Add sections to start tracking your home appliances, vehicles, maintenance schedules, warranties, and more.
              </p>
            </div>
            <Button onClick={onAddTab} className="bg-primary hover:bg-primary/90 text-primary-foreground">
              Add Your First Section
            </Button>
          </div>
        </div>
      ) : (
        /* Box-free full-height 12-col hairline-divided split workspace */
        <div className="flex-1 grid grid-cols-12 items-stretch min-h-0">
          {/* Left pane: Tabbed edge-to-edge ledger */}
          <div className="col-span-8 border-r border-border bg-card/45 flex flex-col min-w-0">
            {/* Underline tab bar */}
            <div className="border-b border-border px-6 flex items-center justify-between gap-4 bg-card/60 shrink-0">
              <div className="flex items-center gap-5 overflow-x-auto scrollbar-hide">
                {(
                  [
                    { id: 'attention', label: 'Schedule & Attention', count: attentionItems.length },
                    { id: 'logbook', label: 'Recent Logbook', count: recentLogbook.length },
                    { id: 'recommendations', label: 'Shop Recs', count: openRecommendations.length },
                    { id: 'projects', label: 'Active Projects', count: activeProjectSummaries.length },
                  ] as const
                ).map((t) => {
                  const isActive = ledgerTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setLedgerTab(t.id)}
                      className={cn(
                        'py-3 border-b-2 text-sm font-medium whitespace-nowrap flex items-center gap-2 transition-colors',
                        isActive
                          ? 'border-primary text-foreground'
                          : 'border-transparent text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <span>{t.label}</span>
                      <span
                        className={cn(
                          'font-mono text-[11px] px-1.5 py-0.5 rounded-full leading-none',
                          isActive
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

              <div className="flex items-center gap-1.5 shrink-0">
                {ledgerTab === 'logbook' && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setQuickLogMode('home')}
                      className="h-7 text-xs gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Home Log
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setQuickLogMode('vehicle')}
                      className="h-7 text-xs gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Vehicle Log
                    </Button>
                  </>
                )}
                {ledgerTab === 'projects' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onNavigateToTab('projects')}
                    className="h-7 text-xs text-primary"
                  >
                    All Projects →
                  </Button>
                )}
              </div>
            </div>

            {/* Optional attention filter strip */}
            {ledgerTab === 'attention' && attentionFilterChips.length > 0 && (
              <div className="border-b border-border/60 px-6 py-2 flex items-center gap-1.5 flex-wrap bg-muted/20 shrink-0">
                {attentionFilterChips.map((chip) => {
                  const active = activeAttentionFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setAttentionFilter(chip.id)}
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
                      <span
                        className={cn(
                          'font-mono text-[10px] px-1 py-0 rounded-full',
                          active ? 'bg-background/20' : 'bg-muted',
                        )}
                      >
                        {chip.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Ledger rows */}
            <div className="flex-1 divide-y divide-border overflow-y-auto">
              {/* Tab 1: Schedule & Attention */}
              {ledgerTab === 'attention' && (
                loadingAttention && attentionItems.length === 0 ? (
                  <div className="divide-y divide-border">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className="px-6 py-3.5 flex items-center gap-3">
                        <Skeleton className="h-2.5 w-2.5 rounded-full" />
                        <div className="flex-1 space-y-1.5">
                          <Skeleton className="h-4 w-56" />
                          <Skeleton className="h-3 w-36" />
                        </div>
                        <Skeleton className="h-4 w-24" />
                      </div>
                    ))}
                  </div>
                ) : filteredAttention.length === 0 ? (
                  <div className="px-6 py-12 flex flex-col items-center justify-center text-center gap-2">
                    <CheckCircle2 className="h-8 w-8 text-green-600 dark:text-green-400" />
                    <p className="text-sm font-medium text-foreground">All caught up</p>
                    <p className="text-xs text-muted-foreground">
                      Nothing overdue, expiring, or due in this view right now.
                    </p>
                  </div>
                ) : (
                  filteredAttention.map((item) => {
                    const Icon = ATTENTION_ICONS[item.category];
                    const isSelected = selection?.kind === 'attention' && selection.id === item.id;
                    const isTaskBusy = item.task ? busyTaskIds.has(item.task.id) : false;
                    return (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelection({ kind: 'attention', id: item.id })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelection({ kind: 'attention', id: item.id });
                          }
                        }}
                        className={cn(
                          'px-6 py-3.5 flex items-center gap-3 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                          isSelected && 'bg-primary/10 hover:bg-primary/10',
                        )}
                      >
                        <span className={cn('h-2 w-2 rounded-full shrink-0', severityDotClass(item.severity))} />
                        <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                          <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className={cn('text-xs font-mono font-semibold whitespace-nowrap', severityTextClass(item.severity))}>
                            {item.statusLabel}
                          </p>
                          {item.dueDate && (
                            <p className="text-[11px] font-mono text-muted-foreground whitespace-nowrap">
                              {formatDueDate(item.dueDate)}
                            </p>
                          )}
                        </div>
                        <div
                          className="shrink-0 flex items-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.maintenance && (
                            <QuickCompleteButton
                              maintenance={item.maintenance}
                              vehicle={item.vehicle}
                              lastCompletion={item.lastCompletion}
                              compact
                            />
                          )}
                          {item.task && (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              disabled={isTaskBusy}
                              aria-label={`Mark ${item.task.description} done`}
                              title="Mark task done"
                              onClick={() => void handleToggleTask(item.task!)}
                              className="h-8 w-8 p-0 rounded-full border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:border-green-500/40 dark:text-green-400"
                            >
                              {isTaskBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                          {item.recommendation && (() => {
                            const rec = item.recommendation;
                            const isRecBusy = busyRecKeys.has(`${rec.completionId}:${rec.recommendationId}`);
                            return (
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                disabled={isRecBusy}
                                aria-label={`Mark ${rec.text} done`}
                                title="Mark recommendation done"
                                onClick={() =>
                                  void handleRecommendationStatus(
                                    rec.completionId,
                                    rec.recommendationId,
                                    rec.text,
                                    'done',
                                  )
                                }
                                className="h-8 w-8 p-0 rounded-full border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:border-green-500/40 dark:text-green-400"
                              >
                                {isRecBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })
                )
              )}

              {/* Tab 2: Recent Logbook */}
              {ledgerTab === 'logbook' && (
                recentLogbook.length === 0 ? (
                  <div className="px-6 py-12 flex flex-col items-center justify-center text-center gap-3">
                    <ClipboardList className="h-8 w-8 text-muted-foreground/60" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground">No maintenance logged yet</p>
                      <p className="text-xs text-muted-foreground">
                        Completed home and vehicle services will appear here with costs, notes, and receipts.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setQuickLogMode('home')}>
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Log Home Service
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setQuickLogMode('vehicle')}>
                        <Plus className="h-3.5 w-3.5 mr-1" />
                        Log Vehicle Service
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    {visibleLogbook.map((entry) => {
                      const isSelected =
                        selection?.kind === 'completion' && selection.id === entry.completion.id;
                      const usageStr = entry.completion.mileageAtCompletion
                        ? formatUsageReading(
                            entry.completion.mileageAtCompletion,
                            entry.usageUnit ?? 'miles',
                            true,
                          )
                        : undefined;
                      const subtitleParts = [
                        entry.subjectName,
                        usageStr,
                        entry.completion.notes?.replace(/\s+/g, ' ').trim(),
                      ].filter(Boolean);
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
                            'px-6 py-3.5 flex items-center gap-4 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                            isSelected && 'bg-primary/10 hover:bg-primary/10',
                          )}
                        >
                          <span className="font-mono text-xs text-muted-foreground w-24 shrink-0">
                            {entry.completion.completedDate}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              {entry.maintenance.description}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {subtitleParts.join(' · ')}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            {entry.completion.cost && (
                              <span className="font-mono text-xs font-medium text-foreground">
                                {formatForDisplay(entry.completion.cost)}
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
                    {recentLogbook.length > DEFAULT_LOGBOOK_LIMIT && (
                      <div className="px-6 py-3">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setLogbookExpanded((v) => !v)}
                          className="w-full text-xs text-muted-foreground hover:text-foreground"
                        >
                          {logbookExpanded
                            ? 'Show fewer'
                            : `Show all (${recentLogbook.length} entries)`}
                        </Button>
                      </div>
                    )}
                  </>
                )
              )}

              {/* Tab 3: Shop Recs */}
              {ledgerTab === 'recommendations' && (
                openRecommendations.length === 0 ? (
                  <div className="px-6 py-12 flex flex-col items-center justify-center text-center gap-2">
                    <Lightbulb className="h-8 w-8 text-muted-foreground/60" />
                    <p className="text-sm font-medium text-foreground">No open recommendations</p>
                    <p className="text-xs text-muted-foreground">
                      Follow-ups noted during service visits will show up here for triage.
                    </p>
                  </div>
                ) : (
                  openRecommendations.map((item) => {
                    const { recommendation: rec, completion, maintenance: maint } = item;
                    const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
                    const key = `${completion.id}:${rec.id}`;
                    const isBusy = busyRecKeys.has(key);
                    const isSelected =
                      selection?.kind === 'recommendation' &&
                      selection.completionId === completion.id &&
                      selection.recommendationId === rec.id;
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
                          'px-6 py-3.5 flex items-center gap-3 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                          isSelected && 'bg-primary/10 hover:bg-primary/10',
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
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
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
                            title="Mark done"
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
                              void handleRecommendationStatus(
                                completion.id,
                                rec.id,
                                rec.text,
                                'dismissed',
                              )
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
              )}

              {/* Tab 4: Active Projects */}
              {ledgerTab === 'projects' && (
                activeProjectSummaries.length === 0 ? (
                  <div className="px-6 py-12 flex flex-col items-center justify-center text-center gap-3">
                    <FolderKanban className="h-8 w-8 text-muted-foreground/60" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground">No active projects</p>
                      <p className="text-xs text-muted-foreground">
                        Open the Projects section to plan renovations, repairs, tasks, and budgets.
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => onNavigateToTab('projects')}>
                      Go to Projects
                    </Button>
                  </div>
                ) : (
                  activeProjectSummaries.map((summary) => {
                    const { project, completedTasks, totalTasks, percentComplete, spentAmount, budgetAmount } = summary;
                    const statusMeta = PROJECT_STATUS_META[project.status ?? 'planning'];
                    const isSelected =
                      selection?.kind === 'project' && selection.id === project.id;

                    return (
                      <div
                        key={project.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelection({ kind: 'project', id: project.id })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelection({ kind: 'project', id: project.id });
                          }
                        }}
                        className={cn(
                          'px-6 py-4 flex items-center gap-4 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                          isSelected && 'bg-primary/10 hover:bg-primary/10',
                        )}
                      >
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-medium text-foreground truncate">
                              {project.name}
                            </p>
                            <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', statusMeta.badgeClass)}>
                              {statusMeta.label}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-3">
                            <Progress value={percentComplete} className="h-1.5 flex-1 max-w-[200px]" />
                            <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                              {completedTasks}/{totalTasks} tasks
                            </span>
                            {project.targetCompletionDate && (
                              <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                                Target {project.targetCompletionDate}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0 flex items-center gap-3">
                          <div className="font-mono text-xs font-medium text-foreground">
                            <ProjectSpend projectId={project.id} materials={spentAmount} budget={budgetAmount} />
                          </div>
                          <Link
                            to={`/project/${encodeURIComponent(project.id)}`}
                            onClick={(e) => e.stopPropagation()}
                            title="Open Project Page"
                            className="p-1.5 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                          >
                            <ArrowUpRight className="h-4 w-4" />
                          </Link>
                        </div>
                      </div>
                    );
                  })
                )
              )}
            </div>
          </div>

          {/* Right pane: Full-height Home Summary Rail or Live Inspector */}
          <aside className="col-span-4 bg-background/35 flex flex-col min-w-0">
            {resolvedInspector ? (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="px-5 py-3 border-b border-border bg-card/60 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelection(null)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Summary
                  </button>
                  <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
                    {resolvedInspector.kind === 'attention' && 'Attention'}
                    {resolvedInspector.kind === 'completion' && 'Logbook Entry'}
                    {resolvedInspector.kind === 'recommendation' && 'Recommendation'}
                    {resolvedInspector.kind === 'project' && 'Project'}
                  </Badge>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                  {/* Inspector: Attention Item */}
                  {resolvedInspector.kind === 'attention' && (() => {
                    const { item } = resolvedInspector;
                    const Icon = ATTENTION_ICONS[item.category];
                    const isTaskBusy = item.task ? busyTaskIds.has(item.task.id) : false;
                    return (
                      <>
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <span className={cn('h-2.5 w-2.5 rounded-full shrink-0', severityDotClass(item.severity))} />
                            <span className={cn('text-xs font-mono font-semibold', severityTextClass(item.severity))}>
                              {item.statusLabel}
                            </span>
                            {item.dueDate && (
                              <span className="text-xs font-mono text-muted-foreground">
                                · {formatDueDate(item.dueDate)}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-semibold text-foreground leading-snug">
                            {item.title}
                          </h3>
                          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                            <Icon className="h-3.5 w-3.5 shrink-0" />
                            <span>{item.subtitle}</span>
                          </p>
                        </div>

                        {item.usageStatus?.hasUsageSchedule && (
                          <div className="border-t border-border/60 pt-3 grid grid-cols-2 gap-3 text-xs">
                            {item.usageStatus.currentReading !== null && (
                              <div>
                                <p className="text-muted-foreground">Current</p>
                                <p className="font-mono font-medium text-foreground mt-0.5">
                                  {formatUsageReading(
                                    String(item.usageStatus.currentReading),
                                    item.usageStatus.unit,
                                    true,
                                  )}
                                </p>
                              </div>
                            )}
                            {item.usageStatus.nextDueReading !== null && (
                              <div>
                                <p className="text-muted-foreground">Next due</p>
                                <p className="font-mono font-medium text-foreground mt-0.5">
                                  {formatUsageReading(
                                    String(item.usageStatus.nextDueReading),
                                    item.usageStatus.unit,
                                    true,
                                  )}
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {item.lastCompletion && (
                          <div className="border-t border-border/60 pt-3 space-y-1 text-xs">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Last Completed
                            </p>
                            <p className="font-mono text-foreground">
                              {item.lastCompletion.completedDate}
                              {item.lastCompletion.cost ? ` · ${formatForDisplay(item.lastCompletion.cost)}` : ''}
                            </p>
                            {item.lastCompletion.notes && (
                              <p className="text-muted-foreground whitespace-pre-wrap">
                                {item.lastCompletion.notes}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="border-t border-border/60 pt-4 flex flex-wrap gap-2">
                          {item.maintenance && (
                            <>
                              <QuickCompleteButton
                                maintenance={item.maintenance}
                                vehicle={item.vehicle}
                                lastCompletion={item.lastCompletion}
                              />
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setDetailTarget({ maintenance: item.maintenance!, initialEditCompletionId: null })
                                }
                                className="h-8 text-xs"
                              >
                                Full Details &amp; History
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setEditingMaintenance(item.maintenance!)}
                                className="h-8 text-xs"
                              >
                                Edit Schedule
                              </Button>
                            </>
                          )}
                          {item.task && (
                            <Button
                              size="sm"
                              disabled={isTaskBusy}
                              onClick={() => void handleToggleTask(item.task!)}
                              className="h-8 text-xs gap-1.5"
                            >
                              {isTaskBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              Mark Task Done
                            </Button>
                          )}
                          {item.recommendation && (() => {
                            const rec = item.recommendation;
                            const isRecBusy = busyRecKeys.has(`${rec.completionId}:${rec.recommendationId}`);
                            return (
                              <Button
                                size="sm"
                                disabled={isRecBusy}
                                onClick={() =>
                                  void handleRecommendationStatus(
                                    rec.completionId,
                                    rec.recommendationId,
                                    rec.text,
                                    'done',
                                  )
                                }
                                className="h-8 text-xs gap-1.5"
                              >
                                {isRecBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                Mark Done
                              </Button>
                            );
                          })()}
                          {item.route && (
                            <Button size="sm" variant="outline" asChild className="h-8 text-xs gap-1">
                              <Link to={item.route}>
                                Open Record
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            </Button>
                          )}
                        </div>
                      </>
                    );
                  })()}

                  {/* Inspector: Logbook Completion */}
                  {resolvedInspector.kind === 'completion' && (() => {
                    const { entry } = resolvedInspector;
                    const { completion, maintenance: maint } = entry;
                    const usageStr = completion.mileageAtCompletion
                      ? formatUsageReading(completion.mileageAtCompletion, entry.usageUnit ?? 'miles', true)
                      : undefined;
                    return (
                      <>
                        <div className="space-y-1">
                          <h3 className="text-base font-semibold text-foreground leading-snug">
                            {maint.description}
                          </h3>
                          <Link
                            to={entry.subjectRoute}
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            {entry.subjectName}
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </div>

                        <dl className="border-t border-border/60 pt-3 grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <dt className="text-muted-foreground">Date</dt>
                            <dd className="font-mono font-medium text-foreground mt-0.5">
                              {completion.completedDate}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-muted-foreground">Cost</dt>
                            <dd className="font-mono font-medium text-foreground mt-0.5">
                              {completion.cost ? formatForDisplay(completion.cost) : '—'}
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
                          <div className="border-t border-border/60 pt-3 space-y-1.5 text-xs">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Parts Used
                            </p>
                            <ul className="space-y-1">
                              {completion.parts.map((part, idx) => (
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

                        {completion.notes && (
                          <div className="border-t border-border/60 pt-3 space-y-1 text-xs">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Service Notes
                            </p>
                            <p className="text-foreground whitespace-pre-wrap">{completion.notes}</p>
                          </div>
                        )}

                        {completion.receiptUrl && (
                          <div className="border-t border-border/60 pt-3 space-y-1.5 text-xs">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Receipt
                            </p>
                            <MaintenanceReceiptThumb completion={completion} compact={false} />
                          </div>
                        )}

                        {completion.recommendations && completion.recommendations.length > 0 && (
                          <div className="border-t border-border/60 pt-3 space-y-1.5 text-xs">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Recommendations Logged
                            </p>
                            <ul className="space-y-1.5">
                              {completion.recommendations.map((rec) => {
                                const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
                                return (
                                  <li key={rec.id} className="flex items-start gap-2">
                                    <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 mt-0.5 shrink-0', meta.badgeClass)}>
                                      {rec.status === 'open' ? meta.shortLabel : rec.status}
                                    </Badge>
                                    <span className={cn('text-foreground', rec.status !== 'open' && 'line-through text-muted-foreground')}>
                                      {rec.text}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}

                        <div className="border-t border-border/60 pt-4 flex flex-wrap gap-2">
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
                      </>
                    );
                  })()}

                  {/* Inspector: Recommendation */}
                  {resolvedInspector.kind === 'recommendation' && (() => {
                    const item = resolvedInspector.rec;
                    const { recommendation: rec, completion, maintenance: maint } = item;
                    const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
                    const isBusy = busyRecKeys.has(`${completion.id}:${rec.id}`);
                    const unitShort = item.usageUnit === 'hours' ? 'hrs' : 'mi';
                    return (
                      <>
                        <div className="space-y-2">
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
                          <h3 className="text-base font-semibold text-foreground leading-snug">
                            {rec.text}
                          </h3>
                        </div>

                        <dl className="border-t border-border/60 pt-3 grid grid-cols-2 gap-3 text-xs">
                          <div className="col-span-2">
                            <dt className="text-muted-foreground">Flagged during</dt>
                            <dd className="text-foreground font-medium mt-0.5">
                              {maint.description} · <span className="font-mono">{completion.completedDate}</span>
                            </dd>
                          </div>
                          {item.companyName && (
                            <div>
                              <dt className="text-muted-foreground">Shop / Provider</dt>
                              <dd className="text-foreground font-medium mt-0.5">{item.companyName}</dd>
                            </div>
                          )}
                          {rec.estimatedCost && (
                            <div>
                              <dt className="text-muted-foreground">Estimated cost</dt>
                              <dd className="font-mono text-foreground font-medium mt-0.5">
                                {formatForDisplay(rec.estimatedCost)}
                              </dd>
                            </div>
                          )}
                          {rec.targetDate && (
                            <div>
                              <dt className="text-muted-foreground">Target date</dt>
                              <dd className="font-mono text-foreground font-medium mt-0.5">{rec.targetDate}</dd>
                            </div>
                          )}
                          {rec.targetUsage !== undefined && (
                            <div>
                              <dt className="text-muted-foreground">Target usage</dt>
                              <dd className="font-mono text-foreground font-medium mt-0.5">
                                {rec.targetUsage.toLocaleString()} {unitShort}
                              </dd>
                            </div>
                          )}
                        </dl>

                        <div className="border-t border-border/60 pt-4 flex flex-wrap gap-2">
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
                              void handleRecommendationStatus(
                                completion.id,
                                rec.id,
                                rec.text,
                                'dismissed',
                              )
                            }
                            className="h-8 text-xs gap-1 text-muted-foreground hover:text-foreground"
                          >
                            <X className="h-3.5 w-3.5" />
                            Dismiss
                          </Button>
                        </div>
                      </>
                    );
                  })()}

                  {/* Inspector: Project */}
                  {resolvedInspector.kind === 'project' && (() => {
                    const { summary } = resolvedInspector;
                    const { project, openTasks, completedTasks, totalTasks, percentComplete, spentAmount, budgetAmount } = summary;
                    const statusMeta = PROJECT_STATUS_META[project.status ?? 'planning'];
                    return (
                      <>
                        <div className="space-y-1.5">
                          <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', statusMeta.badgeClass)}>
                            {statusMeta.label}
                          </Badge>
                          <h3 className="text-base font-semibold text-foreground leading-snug">
                            {project.name}
                          </h3>
                          {project.description && (
                            <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                              {project.description}
                            </p>
                          )}
                        </div>

                        <div className="border-t border-border/60 pt-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">Progress</span>
                            <span className="font-mono text-foreground font-medium">
                              {completedTasks}/{totalTasks} tasks ({percentComplete}%)
                            </span>
                          </div>
                          <Progress value={percentComplete} className="h-1.5" />
                        </div>

                        <dl className="grid grid-cols-2 gap-3 text-xs">
                          {project.startDate && (
                            <div>
                              <dt className="text-muted-foreground">Started</dt>
                              <dd className="font-mono text-foreground mt-0.5">{project.startDate}</dd>
                            </div>
                          )}
                          {project.targetCompletionDate && (
                            <div>
                              <dt className="text-muted-foreground">Target</dt>
                              <dd className="font-mono text-foreground mt-0.5">{project.targetCompletionDate}</dd>
                            </div>
                          )}
                          <ProjectSpend projectId={project.id} materials={spentAmount} budget={budgetAmount} label="Spent / Budget" />
                        </dl>

                        {openTasks.length > 0 && (
                          <div className="border-t border-border/60 pt-3 space-y-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                              Open Tasks ({openTasks.length})
                            </p>
                            <div className="divide-y divide-border/50">
                              {openTasks.slice(0, 6).map((task) => {
                                const busy = busyTaskIds.has(task.id);
                                return (
                                  <div key={task.id} className="py-1.5 flex items-start gap-2 text-xs">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleToggleTask(task)}
                                      aria-label={`Mark ${task.description} done`}
                                      className="mt-0.5 h-4 w-4 rounded border border-border flex items-center justify-center shrink-0 hover:border-primary hover:bg-primary/10 transition-colors"
                                    >
                                      {busy && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                                    </button>
                                    <span className="flex-1 min-w-0 text-foreground">{task.description}</span>
                                    {task.dueDate && (
                                      <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                                        {task.dueDate}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div className="border-t border-border/60 pt-4">
                          <Button size="sm" asChild className="h-8 text-xs gap-1.5">
                            <Link to={`/project/${encodeURIComponent(project.id)}`}>
                              Open Project Page →
                            </Link>
                          </Button>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
            ) : (
              /* Mode A: Default flush Home Summary Rail */
              <div className="divide-y divide-border flex-1 overflow-y-auto">
                {/* Rail Section 1: Needs Attention */}
                <section className="px-5 py-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Needs Attention
                      </h3>
                      {overdueCount > 0 && (
                        <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                          {overdueCount}
                        </Badge>
                      )}
                      {overdueCount === 0 && dueSoonCount > 0 && (
                        <Badge className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200">
                          {dueSoonCount}
                        </Badge>
                      )}
                    </div>
                    {attentionItems.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setLedgerTab('attention')}
                        className="text-xs font-medium text-primary hover:underline shrink-0"
                      >
                        View all
                      </button>
                    )}
                  </div>

                  {attentionItems.length === 0 ? (
                    <div className="flex items-center gap-2 py-2 text-xs text-green-700 dark:text-green-400">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>All caught up — nothing overdue or expiring soon.</span>
                    </div>
                  ) : (
                    <div className="divide-y divide-border/50">
                      {attentionItems.slice(0, 4).map((item) => {
                        const isTaskBusy = item.task ? busyTaskIds.has(item.task.id) : false;
                        return (
                          <div
                            key={item.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelection({ kind: 'attention', id: item.id })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelection({ kind: 'attention', id: item.id });
                              }
                            }}
                            className="py-2 first:pt-0 last:pb-0 flex items-center gap-2.5 cursor-pointer hover:opacity-85 transition-opacity"
                          >
                            <span className={cn('h-2 w-2 rounded-full shrink-0', severityDotClass(item.severity))} />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-medium text-foreground truncate">{item.title}</p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                <span className={severityTextClass(item.severity)}>{item.statusLabel}</span>
                                {' · '}
                                {item.subtitle}
                              </p>
                            </div>
                            <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                              {item.maintenance && (
                                <QuickCompleteButton
                                  maintenance={item.maintenance}
                                  vehicle={item.vehicle}
                                  lastCompletion={item.lastCompletion}
                                  compact
                                  className="h-7 w-7"
                                />
                              )}
                              {item.task && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  disabled={isTaskBusy}
                                  onClick={() => void handleToggleTask(item.task!)}
                                  aria-label={`Mark ${item.task.description} done`}
                                  className="h-7 w-7 p-0 rounded-full border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:text-green-400"
                                >
                                  {isTaskBusy ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Check className="h-3 w-3" />
                                  )}
                                </Button>
                              )}
                              {item.recommendation && (() => {
                                const rec = item.recommendation;
                                const isRecBusy = busyRecKeys.has(`${rec.completionId}:${rec.recommendationId}`);
                                return (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="icon"
                                    disabled={isRecBusy}
                                    onClick={() =>
                                      void handleRecommendationStatus(
                                        rec.completionId,
                                        rec.recommendationId,
                                        rec.text,
                                        'done',
                                      )
                                    }
                                    aria-label={`Mark ${rec.text} done`}
                                    className="h-7 w-7 p-0 rounded-full border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:text-green-400"
                                  >
                                    {isRecBusy ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Check className="h-3 w-3" />
                                    )}
                                  </Button>
                                );
                              })()}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Rail Section 2: Active Projects */}
                {(activeProjectSummaries.length > 0 || preferences.activeTabs.includes('projects')) && (
                  <section className="px-5 py-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Active Projects
                      </h3>
                      <button
                        type="button"
                        onClick={() => onNavigateToTab('projects')}
                        className="text-xs font-medium text-primary hover:underline shrink-0"
                      >
                        View all
                      </button>
                    </div>
                    {activeProjectSummaries.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-1">No active projects yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {activeProjectSummaries.slice(0, 3).map((summary) => (
                          <div
                            key={summary.project.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelection({ kind: 'project', id: summary.project.id })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelection({ kind: 'project', id: summary.project.id });
                              }
                            }}
                            className="space-y-1.5 cursor-pointer hover:opacity-85 transition-opacity"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-foreground truncate">
                                {summary.project.name}
                              </span>
                              <Link
                                to={`/project/${encodeURIComponent(summary.project.id)}`}
                                onClick={(e) => e.stopPropagation()}
                                title="Open Project Page"
                                className="text-muted-foreground hover:text-primary shrink-0"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </Link>
                            </div>
                            <Progress value={summary.percentComplete} className="h-1.5" />
                            <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                              <span>
                                {summary.completedTasks}/{summary.totalTasks} tasks
                              </span>
                              <ProjectSpend projectId={summary.project.id} materials={summary.spentAmount} budget={0} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Rail Section 3: Go-To Contacts */}
                {(goToContacts.length > 0 || preferences.activeTabs.includes('companies')) && (
                  <section className="px-5 py-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Go-To Contacts
                      </h3>
                      <button
                        type="button"
                        onClick={() => onNavigateToTab('companies')}
                        className="text-xs font-medium text-primary hover:underline shrink-0"
                      >
                        All
                      </button>
                    </div>
                    {goToContacts.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-1">No service providers saved yet.</p>
                    ) : (
                      <div className="divide-y divide-border/50">
                        {goToContacts.map((company) => {
                          const isCopied = copiedPhoneId === company.id;
                          return (
                            <div key={company.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <Link
                                  to={`/asset/company/${encodeURIComponent(company.id)}`}
                                  className="text-xs font-medium text-foreground hover:text-primary truncate block"
                                >
                                  {company.name}
                                </Link>
                                <p className="text-[11px] text-muted-foreground truncate">
                                  {company.serviceType}
                                </p>
                              </div>
                              {company.phone && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyPhone(company)}
                                  title="Copy phone number"
                                  className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground hover:text-primary px-1.5 py-0.5 rounded hover:bg-muted/70 shrink-0 transition-colors"
                                >
                                  <Phone className="h-3 w-3" />
                                  <span>{company.phone}</span>
                                  {isCopied ? (
                                    <Check className="h-3 w-3 text-green-600" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Dialogs */}
      {detailTarget && (
        <MaintenanceDetailDialog
          isOpen
          onClose={() => setDetailTarget(null)}
          maintenance={detailTarget.maintenance}
          initialEditCompletionId={detailTarget.initialEditCompletionId ?? null}
          onEdit={() => {
            const target = detailTarget.maintenance;
            setDetailTarget(null);
            setEditingMaintenance(target);
          }}
        />
      )}

      {editingMaintenance && (
        editingMaintenance.petId ? (
          <PetCareDialog
            isOpen
            onClose={() => setEditingMaintenance(null)}
            petId={editingMaintenance.petId}
            maintenance={editingMaintenance}
          />
        ) : (
          <MaintenanceDialog
            isOpen
            onClose={() => setEditingMaintenance(null)}
            maintenance={editingMaintenance}
            mode={editingMaintenance.vehicleId ? 'vehicle' : 'appliance'}
          />
        )
      )}

      {quickLogMode === 'home' && (
        <LogHomeMaintenanceDialog isOpen onClose={() => setQuickLogMode(null)} />
      )}

      {quickLogMode === 'vehicle' && (
        <LogMaintenanceDialog isOpen onClose={() => setQuickLogMode(null)} />
      )}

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
