import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarPlus,
  Check,
  ClipboardCheck,
  FolderPlus,
  Lightbulb,
  Loader2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  useMaintenanceRecommendations,
  type ResolvedRecommendation,
} from '@/hooks/useMaintenanceRecommendations';
import { useMaintenanceCompletionActions } from '@/hooks/useMaintenanceCompletions';
import { useCurrency } from '@/hooks/useCurrency';
import { formatUsageReading } from '@/hooks/useMaintenance';
import { toast } from '@/hooks/useToast';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { ProjectDialog } from '@/components/ProjectDialog';
import { LogMaintenanceDialog } from '@/components/LogMaintenanceDialog';
import { LogHomeMaintenanceDialog } from '@/components/LogHomeMaintenanceDialog';
import { RECOMMENDATION_URGENCY_META } from '@/hooks/useRecommendationDrafts';

interface OpenRecommendationsCardProps {
  vehicleId?: string;
  applianceId?: string;
  homeFeature?: string;
  scope?: 'vehicle' | 'home' | 'all';
  title?: string;
  compact?: boolean;
}

export function OpenRecommendationsCard({
  vehicleId,
  applianceId,
  homeFeature,
  scope = 'all',
  title = 'Open Recommendations',
  compact = false,
}: OpenRecommendationsCardProps) {
  const { data: openRecs } = useMaintenanceRecommendations({
    vehicleId,
    applianceId,
    homeFeature,
    scope,
    status: 'open',
  });
  const { updateRecommendationStatus } = useMaintenanceCompletionActions();
  const { formatForDisplay } = useCurrency();

  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [logTarget, setLogTarget] = useState<ResolvedRecommendation | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<ResolvedRecommendation | null>(null);
  const [projectTarget, setProjectTarget] = useState<ResolvedRecommendation | null>(null);

  if (openRecs.length === 0) {
    return null;
  }

  const showSubjectLink = !(vehicleId || applianceId || homeFeature);

  const runStatusUpdate = async (
    item: ResolvedRecommendation,
    status: 'done' | 'dismissed',
    toastTitle: string,
    toastDescription: string,
    extra?: { resolvedMaintenanceId?: string; resolvedProjectId?: string },
  ) => {
    const key = `${item.completion.id}:${item.recommendation.id}`;
    if (busyIds.has(key)) return;
    setBusyIds((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    try {
      await updateRecommendationStatus(item.completion.id, item.recommendation.id, status, extra);
      toast({ title: toastTitle, description: toastDescription });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update recommendation. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  return (
    <>
      <Card className="border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20">
        <CardHeader className={cn(compact ? 'pb-2' : 'pb-3')}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className={cn('flex items-center gap-2', compact ? 'text-base' : 'text-lg')}>
              <Lightbulb className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{title}</span>
            </CardTitle>
            <Badge
              variant="outline"
              className="bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-800"
            >
              {openRecs.length} open
            </Badge>
          </div>
          {!compact && (
            <CardDescription>
              Follow-ups flagged during previous service visits
            </CardDescription>
          )}
        </CardHeader>
        <CardContent className={cn(compact ? 'pt-0 space-y-2' : 'space-y-3')}>
          {openRecs.map((item) => {
            const { recommendation: rec, completion, maintenance } = item;
            const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
            const key = `${completion.id}:${rec.id}`;
            const isBusy = busyIds.has(key);
            const unitShort = item.usageUnit === 'hours' ? 'hrs' : 'mi';

            const provenanceParts = [
              `Noted during ${maintenance.description} on ${completion.completedDate}`,
              completion.mileageAtCompletion
                ? formatUsageReading(completion.mileageAtCompletion, item.usageUnit ?? 'miles', true)
                : undefined,
              item.companyName,
              rec.estimatedCost ? `Est. ${formatForDisplay(rec.estimatedCost)}` : undefined,
            ].filter(Boolean);

            const targetBadges: { label: string; overdue: boolean }[] = [];
            if (rec.targetDate) {
              const overdueDate = item.daysUntilTarget !== null && item.daysUntilTarget !== undefined && item.daysUntilTarget < 0;
              const dateHint = item.daysUntilTarget === 0
                ? 'today'
                : item.daysUntilTarget === 1
                  ? 'tomorrow'
                  : item.daysUntilTarget !== null && item.daysUntilTarget !== undefined
                    ? overdueDate
                      ? `${Math.abs(item.daysUntilTarget)}d past`
                      : `in ${item.daysUntilTarget}d`
                    : '';
              targetBadges.push({
                label: `Target: ${rec.targetDate}${dateHint ? ` (${dateHint})` : ''}`,
                overdue: overdueDate,
              });
            }
            if (rec.targetUsage !== undefined) {
              const overdueUsage = item.usageRemaining !== null && item.usageRemaining !== undefined && item.usageRemaining <= 0;
              const usageHint = item.usageRemaining === null || item.usageRemaining === undefined
                ? ''
                : overdueUsage
                  ? `past by ${Math.abs(item.usageRemaining).toLocaleString()} ${unitShort}`
                  : `${item.usageRemaining.toLocaleString()} ${unitShort} left`;
              targetBadges.push({
                label: `Target: ${rec.targetUsage.toLocaleString()} ${unitShort}${usageHint ? ` (${usageHint})` : ''}`,
                overdue: overdueUsage,
              });
            }

            return (
              <div
                key={key}
                className={cn(
                  'rounded-lg border p-3 space-y-2.5 bg-background/90',
                  item.isOverdueTarget
                    ? 'border-red-300 dark:border-red-800'
                    : rec.urgency === 'urgent'
                      ? 'border-red-200 dark:border-red-900'
                      : 'border-amber-200/80 dark:border-amber-900/80',
                )}
              >
                <div className="space-y-1">
                  <div className="flex items-start gap-2 flex-wrap">
                    <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 mt-0.5 shrink-0', meta.badgeClass)}>
                      {meta.shortLabel}
                    </Badge>
                    <p className="text-sm font-medium text-foreground flex-1 min-w-0 break-words">
                      {rec.text}
                    </p>
                    {showSubjectLink && (
                      <Link
                        to={item.subjectRoute}
                        className="text-xs px-2 py-0.5 rounded-full bg-muted hover:bg-muted/80 text-foreground shrink-0 transition-colors"
                      >
                        {item.subjectName}
                      </Link>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{provenanceParts.join(' · ')}</p>
                  {targetBadges.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {targetBadges.map((tb, idx) => (
                        <Badge
                          key={idx}
                          variant={tb.overdue ? 'destructive' : 'secondary'}
                          className="text-[11px] font-normal"
                        >
                          {tb.label}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    disabled={isBusy}
                    onClick={() => setLogTarget(item)}
                    className="h-7 px-2.5 text-xs"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5 mr-1" />
                    Log &amp; Done
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() =>
                      void runStatusUpdate(
                        item,
                        'done',
                        'Recommendation completed',
                        `"${rec.text}" marked done.`,
                      )
                    }
                    className="h-7 px-2.5 text-xs border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:text-green-400"
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                    ) : (
                      <Check className="h-3.5 w-3.5 mr-1" />
                    )}
                    Mark Done
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => setScheduleTarget(item)}
                    className="h-7 px-2.5 text-xs"
                  >
                    <CalendarPlus className="h-3.5 w-3.5 mr-1" />
                    Schedule
                  </Button>
                  {(item.subjectType === 'appliance' || item.subjectType === 'home_feature') && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => setProjectTarget(item)}
                      className="h-7 px-2.5 text-xs"
                    >
                      <FolderPlus className="h-3.5 w-3.5 mr-1" />
                      Start Project
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isBusy}
                    onClick={() =>
                      void runStatusUpdate(
                        item,
                        'dismissed',
                        'Recommendation dismissed',
                        `"${rec.text}" dismissed.`,
                      )
                    }
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground ml-auto"
                  >
                    <X className="h-3.5 w-3.5 mr-1" />
                    Dismiss
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Lazy promotion dialogs */}
      {logTarget && logTarget.subjectType === 'vehicle' && (
        <LogMaintenanceDialog
          isOpen
          onClose={() => setLogTarget(null)}
          preselectedVehicleId={logTarget.vehicle?.id}
          initialDescription={logTarget.recommendation.text}
          initialCost={logTarget.recommendation.estimatedCost}
          onLogged={async (maintenanceId) => {
            await updateRecommendationStatus(
              logTarget.completion.id,
              logTarget.recommendation.id,
              'done',
              { resolvedMaintenanceId: maintenanceId },
            );
          }}
        />
      )}

      {logTarget && logTarget.subjectType !== 'vehicle' && (
        <LogHomeMaintenanceDialog
          isOpen
          onClose={() => setLogTarget(null)}
          preselectedApplianceId={logTarget.appliance?.id}
          preselectedHomeFeature={logTarget.homeFeature}
          initialDescription={logTarget.recommendation.text}
          initialCost={logTarget.recommendation.estimatedCost}
          onLogged={async (maintenanceId) => {
            await updateRecommendationStatus(
              logTarget.completion.id,
              logTarget.recommendation.id,
              'done',
              { resolvedMaintenanceId: maintenanceId },
            );
          }}
        />
      )}

      {scheduleTarget && (
        <MaintenanceDialog
          isOpen
          onClose={() => setScheduleTarget(null)}
          mode={scheduleTarget.subjectType === 'vehicle' ? 'vehicle' : 'appliance'}
          preselectedVehicleId={scheduleTarget.vehicle?.id}
          preselectedApplianceId={scheduleTarget.appliance?.id}
          preselectedHomeFeature={scheduleTarget.homeFeature}
          initialDescription={scheduleTarget.recommendation.text}
          onSaved={async (maintenanceId) => {
            await updateRecommendationStatus(
              scheduleTarget.completion.id,
              scheduleTarget.recommendation.id,
              'done',
              { resolvedMaintenanceId: maintenanceId },
            );
            toast({
              title: 'Scheduled and resolved',
              description: `"${scheduleTarget.recommendation.text}" moved to a maintenance schedule.`,
            });
          }}
        />
      )}

      {projectTarget && (
        <ProjectDialog
          isOpen
          onClose={() => setProjectTarget(null)}
          initialName={projectTarget.recommendation.text}
          initialDescription={`Recommended during "${projectTarget.maintenance.description}" on ${projectTarget.completion.completedDate} (${projectTarget.subjectName})${projectTarget.companyName ? ` by ${projectTarget.companyName}` : ''}.`}
          initialBudget={projectTarget.recommendation.estimatedCost}
          onSaved={async (projectId) => {
            await updateRecommendationStatus(
              projectTarget.completion.id,
              projectTarget.recommendation.id,
              'done',
              { resolvedProjectId: projectId },
            );
            toast({
              title: 'Project started',
              description: `"${projectTarget.recommendation.text}" promoted to a project.`,
            });
          }}
        />
      )}
    </>
  );
}
