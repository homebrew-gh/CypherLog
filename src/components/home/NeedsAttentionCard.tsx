import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FolderKanban,
  Loader2,
  PawPrint,
  Shield,
  Wrench,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAttentionItems, type AttentionCategory, type AttentionItem } from '@/hooks/useAttentionItems';
import { useMaintenanceCompletionActions } from '@/hooks/useMaintenanceCompletions';
import { formatDueDate } from '@/hooks/useMaintenance';
import { useProjectTaskActions } from '@/hooks/useProjectTasks';
import { toast } from '@/hooks/useToast';
import { QuickCompleteButton } from '@/components/maintenance/QuickCompleteButton';
import type { MaintenanceSchedule, ProjectTask } from '@/lib/types';

type FilterGroup = 'all' | 'overdue' | 'maintenance' | 'expiries' | 'pets' | 'projects';

const DEFAULT_VISIBLE_COUNT = 6;

const CATEGORY_ICONS: Record<AttentionCategory, React.ComponentType<{ className?: string }>> = {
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

function matchesFilter(item: AttentionItem, filter: FilterGroup): boolean {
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

interface NeedsAttentionCardProps {
  onViewMaintenance: (maintenance: MaintenanceSchedule) => void;
}

export function NeedsAttentionCard({ onViewMaintenance }: NeedsAttentionCardProps) {
  const { items, overdueCount, dueSoonCount, isLoading } = useAttentionItems();
  const { toggleTaskComplete } = useProjectTaskActions();
  const { updateRecommendationStatus } = useMaintenanceCompletionActions();
  const [selectedFilter, setSelectedFilter] = useState<FilterGroup>('all');
  const [expanded, setExpanded] = useState(false);
  const [completingTaskIds, setCompletingTaskIds] = useState<Set<string>>(() => new Set());
  const [completingRecKeys, setCompletingRecKeys] = useState<Set<string>>(() => new Set());

  const groupCounts = useMemo(() => ({
    maintenance: items.filter((i) => matchesFilter(i, 'maintenance')).length,
    expiries: items.filter((i) => matchesFilter(i, 'expiries')).length,
    pets: items.filter((i) => matchesFilter(i, 'pets')).length,
    projects: items.filter((i) => matchesFilter(i, 'projects')).length,
  }), [items]);

  const filterChips = useMemo(() => {
    const nonZeroGroups = Object.values(groupCounts).filter((c) => c > 0).length;
    if (nonZeroGroups <= 1 && overdueCount === 0) return [];

    const chips: { id: FilterGroup; label: string; count: number }[] = [
      { id: 'all', label: 'All', count: items.length },
    ];
    if (overdueCount > 0) chips.push({ id: 'overdue', label: 'Overdue', count: overdueCount });
    if (groupCounts.maintenance > 0) chips.push({ id: 'maintenance', label: 'Maintenance', count: groupCounts.maintenance });
    if (groupCounts.expiries > 0) chips.push({ id: 'expiries', label: 'Expiries', count: groupCounts.expiries });
    if (groupCounts.pets > 0) chips.push({ id: 'pets', label: 'Pets', count: groupCounts.pets });
    if (groupCounts.projects > 0) chips.push({ id: 'projects', label: 'Projects', count: groupCounts.projects });
    return chips;
  }, [groupCounts, items.length, overdueCount]);

  const activeFilter: FilterGroup = filterChips.some((c) => c.id === selectedFilter)
    ? selectedFilter
    : 'all';

  const filteredItems = useMemo(
    () => items.filter((item) => matchesFilter(item, activeFilter)),
    [items, activeFilter],
  );

  const visibleItems = expanded ? filteredItems : filteredItems.slice(0, DEFAULT_VISIBLE_COUNT);
  const hiddenCount = filteredItems.length - visibleItems.length;

  const handleToggleTask = async (task: ProjectTask) => {
    if (completingTaskIds.has(task.id)) return;
    setCompletingTaskIds((prev) => {
      const next = new Set(prev);
      next.add(task.id);
      return next;
    });
    try {
      await toggleTaskComplete(task);
      toast({
        title: 'Task completed',
        description: `"${task.description}" marked done.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update task. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setCompletingTaskIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });
    }
  };

  const handleCompleteRecommendation = async (rec: NonNullable<AttentionItem['recommendation']>) => {
    const key = `${rec.completionId}:${rec.recommendationId}`;
    if (completingRecKeys.has(key)) return;
    setCompletingRecKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    try {
      await updateRecommendationStatus(rec.completionId, rec.recommendationId, 'done');
      toast({
        title: 'Recommendation completed',
        description: `"${rec.text}" marked done.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update recommendation. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setCompletingRecKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  if (isLoading && items.length === 0) {
    return (
      <Card className="bg-card border-border">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-36" />
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg bg-muted/40">
              <Skeleton className="h-8 w-8 rounded-full shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-32" />
              </div>
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl border border-green-200 dark:border-green-900 bg-green-50/70 dark:bg-green-950/30 text-green-800 dark:text-green-200">
        <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400 shrink-0" />
        <p className="text-sm font-medium">
          All caught up — nothing overdue or expiring soon.
        </p>
      </div>
    );
  }

  return (
    <Card className="bg-card border-border">
      <CardHeader className="pb-3 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary shrink-0" />
            <span>Needs Attention</span>
          </CardTitle>
          <div className="flex items-center gap-1.5 flex-wrap">
            {overdueCount > 0 && (
              <Badge variant="destructive" className="text-xs">
                {overdueCount} overdue
              </Badge>
            )}
            {dueSoonCount > 0 && (
              <Badge className="text-xs bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200">
                {dueSoonCount} due soon
              </Badge>
            )}
          </div>
        </div>

        {filterChips.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {filterChips.map((chip) => {
              const isSelected = activeFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setSelectedFilter(chip.id);
                    setExpanded(false);
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                    isSelected
                      ? chip.id === 'overdue'
                        ? 'bg-destructive text-destructive-foreground border-destructive'
                        : 'bg-primary text-primary-foreground border-primary'
                      : 'bg-muted/50 text-muted-foreground border-transparent hover:bg-muted hover:text-foreground',
                  )}
                >
                  <span>{chip.label}</span>
                  <span className={cn(
                    'text-[10px] px-1.5 py-0 rounded-full',
                    isSelected ? 'bg-background/20' : 'bg-background/70',
                  )}>
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </CardHeader>

      <CardContent className="pt-0 space-y-2">
        {visibleItems.map((item) => {
          const Icon = CATEGORY_ICONS[item.category];
          const rowTone = item.severity === 'overdue'
            ? 'bg-red-50/80 dark:bg-red-950/30 border-red-200/80 dark:border-red-900/70'
            : item.severity === 'due-soon'
              ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-900/70'
              : 'bg-muted/40 border-border/60';
          const iconTone = item.severity === 'overdue'
            ? 'bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-400'
            : item.severity === 'due-soon'
              ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/50 dark:text-amber-400'
              : 'bg-primary/10 text-primary';
          const statusTone = item.severity === 'overdue'
            ? 'text-red-700 dark:text-red-400'
            : item.severity === 'due-soon'
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-muted-foreground';

          const isTaskCompleting = item.task ? completingTaskIds.has(item.task.id) : false;

          const body = (
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className={cn('flex items-center justify-center h-8 w-8 rounded-full shrink-0', iconTone)}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
              </div>
              <div className="text-right shrink-0">
                <p className={cn('text-xs font-semibold whitespace-nowrap', statusTone)}>
                  {item.statusLabel}
                </p>
                {item.dueDate && (
                  <p className="text-[11px] text-muted-foreground whitespace-nowrap">
                    {formatDueDate(item.dueDate)}
                  </p>
                )}
              </div>
            </div>
          );

          return (
            <div
              key={item.id}
              className={cn(
                'flex items-center gap-2 p-2.5 rounded-lg border transition-colors',
                rowTone,
              )}
            >
              {item.maintenance ? (
                <button
                  type="button"
                  onClick={() => onViewMaintenance(item.maintenance!)}
                  className="flex items-center flex-1 min-w-0 text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:opacity-90"
                >
                  {body}
                </button>
              ) : item.route ? (
                <Link
                  to={item.route}
                  className="flex items-center gap-2 flex-1 min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:opacity-90"
                >
                  {body}
                  {!item.task && !item.recommendation && (
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                </Link>
              ) : (
                <div className="flex items-center flex-1 min-w-0">{body}</div>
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
                  disabled={isTaskCompleting}
                  aria-label={`Mark ${item.task.description} done`}
                  title="Mark task done"
                  onClick={() => void handleToggleTask(item.task!)}
                  className="h-8 w-8 p-0 rounded-full shrink-0 border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white hover:border-green-600 dark:border-green-500/40 dark:text-green-400 dark:hover:bg-green-600 dark:hover:text-white"
                >
                  {isTaskCompleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                </Button>
              )}

              {item.recommendation && (() => {
                const rec = item.recommendation;
                const isRecCompleting = completingRecKeys.has(`${rec.completionId}:${rec.recommendationId}`);
                return (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={isRecCompleting}
                    aria-label={`Mark ${rec.text} done`}
                    title="Mark recommendation done"
                    onClick={() => void handleCompleteRecommendation(rec)}
                    className="h-8 w-8 p-0 rounded-full shrink-0 border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white hover:border-green-600 dark:border-green-500/40 dark:text-green-400 dark:hover:bg-green-600 dark:hover:text-white"
                  >
                    {isRecCompleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                  </Button>
                );
              })()}
            </div>
          );
        })}

        {filteredItems.length > DEFAULT_VISIBLE_COUNT && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setExpanded((prev) => !prev)}
            className="w-full text-xs text-muted-foreground hover:text-foreground"
          >
            {expanded ? 'Show fewer' : `Show all (${filteredItems.length})`}
            {!expanded && hiddenCount > 0 && <span className="sr-only"> — {hiddenCount} more</span>}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
