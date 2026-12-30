import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarPlus,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Copy,
  FolderKanban,
  FolderPlus,
  Inbox,
  Lightbulb,
  Loader2,
  PawPrint,
  Pencil,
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
import { MobilePropertyAnchor } from '@/components/home/MobilePropertyAnchor';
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

type MobileHomeTabId = 'attention' | 'logbook' | 'recommendations' | 'contacts' | 'projects';
type AttentionFilter = 'all' | 'overdue' | 'maintenance' | 'expiries' | 'pets' | 'projects';

interface LogbookEntry {
  completion: MaintenanceCompletion;
  maintenance: MaintenanceSchedule;
  subjectName: string;
  companyName?: string;
  usageUnit?: 'miles' | 'hours';
  sortTime: number;
}

interface ProjectSummary {
  project: Project;
  totalTasks: number;
  completedTasks: number;
  percentComplete: number;
  spentAmount: number;
  budgetAmount: number;
}

const DEFAULT_LOGBOOK_LIMIT = 15;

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

interface MobileHomeWorkspaceProps {
  onNavigateToTab: (tabId: TabId, scrollTarget?: string) => void;
  onAddTab: () => void;
}

export function MobileHomeWorkspace({ onNavigateToTab, onAddTab }: MobileHomeWorkspaceProps) {
  const { preferences } = useTabPreferences();
  const { data: drafts = [] } = useDrafts();
  const {
    items: attentionItems,
    overdueCount,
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

  const [activeTab, setActiveTab] = useState<MobileHomeTabId>('attention');
  const [attentionFilter, setAttentionFilter] = useState<AttentionFilter>('all');
  const [logbookExpanded, setLogbookExpanded] = useState(false);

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
      let usageUnit: 'miles' | 'hours' | undefined;

      if (maint.vehicleId) {
        const veh = vehById.get(maint.vehicleId);
        if (!veh || veh.isArchived) continue;
        subjectName = veh.name;
        usageUnit = maint.intervalType ?? 'miles';
      } else if (maint.petId) {
        const pet = petById.get(maint.petId);
        if (!pet || pet.isArchived) continue;
        subjectName = pet.name;
      } else if (maint.applianceId) {
        const app = appById.get(maint.applianceId);
        if (!app || app.isArchived) continue;
        subjectName = app.model;
      } else if (maint.homeFeature) {
        subjectName = maint.homeFeature;
      }

      const sortTime = parseFlexDate(completion.completedDate)?.getTime() ?? 0;
      entries.push({
        completion,
        maintenance: maint,
        subjectName,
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
        const totalTasks = tasks.length;
        const percentComplete = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
        return {
          project,
          totalTasks,
          completedTasks,
          percentComplete,
          spentAmount: spentByProject.get(project.id) ?? 0,
          budgetAmount: parseMoney(project.budget),
        };
      });
  }, [activeProjects, allTasks, allMaterials]);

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
      .slice(0, 8);
  }, [companies]);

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

  const visibleLogbook = logbookExpanded
    ? recentLogbook
    : recentLogbook.slice(0, DEFAULT_LOGBOOK_LIMIT);

  const handleToggleTask = async (task: ProjectTask) => {
    if (busyTaskIds.has(task.id)) return;
    setBusyTaskIds((prev) => new Set(prev).add(task.id));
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

  const ledgerTabs: { id: MobileHomeTabId; label: string; count: number; alert?: boolean }[] = [
    { id: 'attention', label: 'Attention', count: attentionItems.length, alert: overdueCount > 0 },
    { id: 'logbook', label: 'Logbook', count: recentLogbook.length },
    { id: 'recommendations', label: 'Shop Recs', count: openRecommendations.length },
    { id: 'contacts', label: 'Contacts', count: goToContacts.length },
    { id: 'projects', label: 'Projects', count: activeProjectSummaries.length },
  ];

  return (
    <div className="flex-1 flex flex-col min-w-0">
      <MobilePropertyAnchor />

      {drafts.length > 0 && (
        <div className="border-b border-border bg-primary/5 px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Inbox className="h-4 w-4 text-primary shrink-0" />
            <p className="text-xs font-medium text-foreground truncate">
              {drafts.length} pending draft{drafts.length !== 1 ? 's' : ''} waiting for review
            </p>
          </div>
          <Button variant="outline" size="sm" asChild className="h-7 px-2.5 text-xs shrink-0">
            <Link to="/household?tab=drafts">Review</Link>
          </Button>
        </div>
      )}

      <GettingStartedCard />

      {!hasActiveTabs ? (
        <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-4">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary/15">
            <Sparkles className="h-7 w-7 text-primary" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-foreground">Add sections to your workspace</h2>
            <p className="text-sm text-muted-foreground max-w-xs">
              Add sections to track your appliances, vehicles, maintenance schedules, warranties, and more.
            </p>
          </div>
          <Button onClick={onAddTab} className="bg-primary hover:bg-primary/90 text-primary-foreground">
            Add Your First Section
          </Button>
        </div>
      ) : (
        <>
          {/* Sticky underline tab bar (sits flush below h-14 top header) */}
          <div
            className="sticky z-30 border-b border-border bg-card/95 backdrop-blur-md px-3 flex items-center gap-4 overflow-x-auto scrollbar-hide"
            style={{ top: 'calc(3.5rem + var(--safe-area-top))' }}
          >
            {ledgerTabs.map((t) => {
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={cn(
                    'py-2.5 border-b-2 text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors shrink-0',
                    isActive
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
                        : isActive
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

          {/* Tab content (box-free hairline-divided rows, full-page scroll) */}
          <div className="flex-1 bg-card/45">
            {/* Attention tab */}
            {activeTab === 'attention' && (
              <>
                {attentionFilterChips.length > 0 && (
                  <div className="border-b border-border/70 px-3 py-2 flex items-center gap-1.5 overflow-x-auto scrollbar-hide bg-muted/20">
                    {attentionFilterChips.map((chip) => {
                      const active = activeAttentionFilter === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setAttentionFilter(chip.id)}
                          className={cn(
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border shrink-0 whitespace-nowrap',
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

                {loadingAttention && attentionItems.length === 0 ? (
                  <div className="divide-y divide-border">
                    {[1, 2, 3, 4].map((i) => (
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
                ) : filteredAttention.length === 0 ? (
                  <div className="px-6 py-12 flex flex-col items-center justify-center text-center gap-2">
                    <CheckCircle2 className="h-8 w-8 text-green-600 dark:text-green-400" />
                    <p className="text-sm font-medium text-foreground">
                      {activeAttentionFilter === 'all'
                        ? 'All caught up — nothing overdue or expiring soon.'
                        : 'Nothing in this filter.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border border-b border-border/60">
                    {filteredAttention.map((item) => {
                      const Icon = ATTENTION_ICONS[item.category];
                      const isTaskBusy = item.task ? busyTaskIds.has(item.task.id) : false;
                      const recKey = item.recommendation
                        ? `${item.recommendation.completionId}:${item.recommendation.recommendationId}`
                        : null;
                      const isRecBusy = recKey ? busyRecKeys.has(recKey) : false;

                      const rowContent = (
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <span
                            className={cn(
                              'h-2 w-2 rounded-full shrink-0',
                              severityDotClass(item.severity),
                            )}
                          />
                          <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">
                              {item.title}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {item.subtitle}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className={cn(
                                'font-mono text-xs font-semibold whitespace-nowrap',
                                severityTextClass(item.severity),
                              )}
                            >
                              {item.statusLabel}
                            </p>
                            {item.dueDate && (
                              <p className="font-mono text-[10px] text-muted-foreground whitespace-nowrap">
                                {formatDueDate(item.dueDate)}
                              </p>
                            )}
                          </div>
                        </div>
                      );

                      return (
                        <div
                          key={item.id}
                          className="px-4 py-3 flex items-center gap-2 active:bg-muted/40 transition-colors"
                        >
                          {item.maintenance ? (
                            <button
                              type="button"
                              onClick={() => setDetailTarget({ maintenance: item.maintenance! })}
                              className="flex items-center flex-1 min-w-0 text-left"
                            >
                              {rowContent}
                            </button>
                          ) : item.route ? (
                            <Link
                              to={item.route}
                              className="flex items-center gap-1.5 flex-1 min-w-0"
                            >
                              {rowContent}
                              {!item.task && !item.recommendation && (
                                <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                              )}
                            </Link>
                          ) : (
                            <div className="flex items-center flex-1 min-w-0">{rowContent}</div>
                          )}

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
                              onClick={() => void handleToggleTask(item.task!)}
                              className="h-8 w-8 p-0 rounded-full shrink-0 border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:border-green-500/40 dark:text-green-400"
                            >
                              {isTaskBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}

                          {item.recommendation && (
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              disabled={isRecBusy}
                              aria-label={`Mark ${item.recommendation.text} done`}
                              onClick={() =>
                                void handleRecommendationStatus(
                                  item.recommendation!.completionId,
                                  item.recommendation!.recommendationId,
                                  item.recommendation!.text,
                                  'done',
                                )
                              }
                              className="h-8 w-8 p-0 rounded-full shrink-0 border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:border-green-500/40 dark:text-green-400"
                            >
                              {isRecBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* Logbook tab */}
            {activeTab === 'logbook' && (
              <>
                <div className="px-4 py-2 border-b border-border/70 bg-muted/20 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Recent Completions
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setQuickLogMode('home')}
                      className="h-7 px-2 text-xs gap-1"
                    >
                      <Plus className="h-3 w-3" />
                      Home Log
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setQuickLogMode('vehicle')}
                      className="h-7 px-2 text-xs gap-1"
                    >
                      <Plus className="h-3 w-3" />
                      Vehicle Log
                    </Button>
                  </div>
                </div>

                {recentLogbook.length === 0 ? (
                  <div className="px-6 py-12 text-center space-y-2">
                    <ClipboardCheck className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                    <p className="text-sm text-muted-foreground">No maintenance completions logged yet.</p>
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-border border-b border-border/60">
                      {visibleLogbook.map((entry) => {
                        const { completion, maintenance: maint } = entry;
                        const hasReceipt = Boolean(completion.receiptUrl);
                        const metaParts = [
                          entry.subjectName,
                          completion.completedDate,
                          completion.mileageAtCompletion
                            ? formatUsageReading(completion.mileageAtCompletion, entry.usageUnit ?? 'miles', true)
                            : undefined,
                        ].filter(Boolean);

                        return (
                          <div
                            key={completion.id}
                            className="px-4 py-3 space-y-1.5 active:bg-muted/35"
                          >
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
                                <p className="text-xs text-muted-foreground truncate font-mono mt-0.5">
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
                                {hasReceipt ? (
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
                    {recentLogbook.length > DEFAULT_LOGBOOK_LIMIT && (
                      <div className="p-3 text-center">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setLogbookExpanded((prev) => !prev)}
                          className="w-full text-xs text-muted-foreground"
                        >
                          {logbookExpanded ? 'Show fewer' : `Show all (${recentLogbook.length})`}
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {/* Shop Recs tab */}
            {activeTab === 'recommendations' && (
              openRecommendations.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <Lightbulb className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                  <p className="text-sm font-medium text-foreground">No open recommendations</p>
                  <p className="text-xs text-muted-foreground">
                    Notes from mechanics or technicians appear here until you log, schedule, or dismiss them.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border border-b border-border/60">
                  {openRecommendations.map((item) => {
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
            )}

            {/* Contacts tab */}
            {activeTab === 'contacts' && (
              <>
                <div className="px-4 py-2 border-b border-border/70 bg-muted/20 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Go-To Contacts
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateToTab('companies')}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    All Companies →
                  </button>
                </div>
                {goToContacts.length === 0 ? (
                  <div className="px-6 py-12 text-center text-sm text-muted-foreground">
                    No service providers saved yet.
                  </div>
                ) : (
                  <div className="divide-y divide-border border-b border-border/60">
                    {goToContacts.map((company) => {
                      const isCopied = copiedPhoneId === company.id;
                      return (
                        <div key={company.id} className="px-4 py-3 flex items-center justify-between gap-2">
                          <Link
                            to={`/asset/company/${encodeURIComponent(company.id)}`}
                            className="min-w-0 flex-1"
                          >
                            <p className="text-sm font-medium text-foreground truncate">
                              {company.name}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {[company.serviceType, company.phone].filter(Boolean).join(' · ')}
                            </p>
                          </Link>
                          {company.phone && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => void handleCopyPhone(company)}
                                aria-label={`Copy phone for ${company.name}`}
                              >
                                {isCopied ? (
                                  <Check className="h-3.5 w-3.5 text-green-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </Button>
                              <Button
                                asChild
                                size="icon"
                                className="h-8 w-8 bg-primary text-primary-foreground hover:bg-primary/90"
                              >
                                <a href={`tel:${company.phone}`} aria-label={`Call ${company.name}`}>
                                  <Phone className="h-3.5 w-3.5" />
                                </a>
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* Projects tab */}
            {activeTab === 'projects' && (
              <>
                <div className="px-4 py-2 border-b border-border/70 bg-muted/20 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Active Projects
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateToTab('projects')}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    All Projects →
                  </button>
                </div>
                {activeProjectSummaries.length === 0 ? (
                  <div className="px-6 py-12 text-center space-y-2">
                    <FolderKanban className="h-8 w-8 text-muted-foreground/40 mx-auto" />
                    <p className="text-sm text-muted-foreground">No active projects right now.</p>
                    <Button variant="outline" size="sm" onClick={() => onNavigateToTab('projects')}>
                      Go to Projects
                    </Button>
                  </div>
                ) : (
                  <div className="divide-y divide-border border-b border-border/60">
                    {activeProjectSummaries.map((summary) => {
                      const {
                        project,
                        completedTasks,
                        totalTasks,
                        percentComplete,
                        spentAmount,
                        budgetAmount,
                      } = summary;
                      const statusMeta = PROJECT_STATUS_META[project.status ?? 'planning'];
                      return (
                        <Link
                          key={project.id}
                          to={`/project/${encodeURIComponent(project.id)}`}
                          className="block px-4 py-3.5 space-y-2 active:bg-muted/35"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-foreground truncate">
                              {project.name}
                            </p>
                            <Badge
                              variant="outline"
                              className={cn('text-[10px] px-1.5 py-0 shrink-0', statusMeta.badgeClass)}
                            >
                              {statusMeta.label}
                            </Badge>
                          </div>
                          <Progress value={percentComplete} className="h-1.5" />
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
                            <span>
                              {completedTasks}/{totalTasks} tasks
                              {project.targetCompletionDate ? ` · Target ${project.targetCompletionDate}` : ''}
                            </span>
                            <ProjectSpend projectId={project.id} materials={spentAmount} budget={budgetAmount} />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </>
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
