import { useState } from 'react';
import { Check, Lightbulb, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useMaintenanceRecommendations } from '@/hooks/useMaintenanceRecommendations';
import { useMaintenanceCompletionActions } from '@/hooks/useMaintenanceCompletions';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import { RECOMMENDATION_URGENCY_META } from '@/hooks/useRecommendationDrafts';

interface OpenRecommendationsBannerProps {
  vehicleId?: string;
  applianceId?: string;
  homeFeature?: string;
  className?: string;
}

export function OpenRecommendationsBanner({
  vehicleId,
  applianceId,
  homeFeature,
  className,
}: OpenRecommendationsBannerProps) {
  const hasSubject = !!(vehicleId || applianceId || homeFeature);
  const { data: openRecs } = useMaintenanceRecommendations({
    vehicleId,
    applianceId,
    homeFeature,
    status: 'open',
  });
  const { updateRecommendationStatus } = useMaintenanceCompletionActions();
  const { formatForDisplay } = useCurrency();
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());

  if (!hasSubject || openRecs.length === 0) {
    return null;
  }

  const handleMarkDone = async (completionId: string, recommendationId: string, text: string) => {
    const key = `${completionId}:${recommendationId}`;
    if (busyIds.has(key)) return;
    setBusyIds((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    try {
      await updateRecommendationStatus(completionId, recommendationId, 'done');
      toast({
        title: 'Recommendation completed',
        description: `"${text}" marked done.`,
      });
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
    <div
      className={cn(
        'rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2',
        className,
      )}
    >
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
        <Lightbulb className="h-3.5 w-3.5 shrink-0" />
        <span>
          {openRecs.length === 1
            ? '1 open recommendation from a previous visit'
            : `${openRecs.length} open recommendations from previous visits`}
        </span>
      </div>
      <div className="space-y-1.5">
        {openRecs.map(({ recommendation: rec, completion, usageUnit }) => {
          const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
          const key = `${completion.id}:${rec.id}`;
          const isBusy = busyIds.has(key);
          const unitShort = usageUnit === 'hours' ? 'hrs' : 'mi';
          const details = [
            `Noted on ${completion.completedDate}`,
            rec.targetDate ? `Target ${rec.targetDate}` : undefined,
            rec.targetUsage ? `Target ${rec.targetUsage.toLocaleString()} ${unitShort}` : undefined,
            rec.estimatedCost ? `Est. ${formatForDisplay(rec.estimatedCost)}` : undefined,
          ].filter(Boolean);

          return (
            <div
              key={key}
              className="flex items-start justify-between gap-2 rounded-md bg-background/80 border border-amber-200/70 dark:border-amber-800/70 p-2"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', meta.badgeClass)}>
                    {meta.shortLabel}
                  </Badge>
                  <span className="text-xs font-medium text-foreground break-words">{rec.text}</span>
                </div>
                <p className="text-[11px] text-muted-foreground">{details.join(' · ')}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isBusy}
                onClick={() => void handleMarkDone(completion.id, rec.id, rec.text)}
                className="h-7 px-2 text-xs shrink-0 border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white dark:text-green-400"
              >
                {isBusy ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <>
                    <Check className="h-3 w-3 mr-1" />
                    Mark Done
                  </>
                )}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
