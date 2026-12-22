import { Calendar, DollarSign, Gauge, Lightbulb, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { DateInput } from '@/components/ui/date-input';
import { cn } from '@/lib/utils';
import { useCurrency } from '@/hooks/useCurrency';
import {
  RECOMMENDATION_URGENCY_META,
  type RecommendationDraftState,
} from '@/hooks/useRecommendationDrafts';
import type { RecommendationUrgency } from '@/lib/types';

interface RecommendationDraftEditorProps {
  draftState: RecommendationDraftState;
  isVehicle?: boolean;
  usageUnit?: 'miles' | 'hours';
  currentUsage?: number | null;
  disabled?: boolean;
  idPrefix?: string;
}

const URGENCY_OPTIONS: { value: RecommendationUrgency; label: string }[] = [
  { value: 'watch', label: 'Watch / Next visit' },
  { value: 'soon', label: 'Soon' },
  { value: 'urgent', label: 'Urgent' },
];

export function RecommendationDraftEditor({
  draftState,
  isVehicle = false,
  usageUnit = 'miles',
  currentUsage,
  disabled = false,
  idPrefix = 'rec',
}: RecommendationDraftEditorProps) {
  const { formatForDisplay } = useCurrency();
  const { items, showForm, setShowForm, draft, setDraft, addDraft, removeItem, cancelDraft } = draftState;
  const unitShort = usageUnit === 'hours' ? 'hrs' : 'mi';
  const unitLabel = usageUnit === 'hours' ? 'Hours' : 'Mileage';

  return (
    <div className="space-y-2">
      <Label className="flex items-center gap-2 text-sm">
        <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        Recommendations / Follow-Ups
      </Label>

      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((rec) => {
            const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
            return (
              <div
                key={rec.id}
                className={cn('flex items-start gap-2 p-2.5 rounded-lg border', meta.cardClass)}
              >
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0', meta.badgeClass)}>
                      {meta.shortLabel}
                    </Badge>
                    {rec.status !== 'open' && (
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 capitalize">
                        {rec.status}
                      </Badge>
                    )}
                    <span className="text-sm font-medium text-foreground break-words">{rec.text}</span>
                  </div>
                  {(rec.targetDate || rec.targetUsage || rec.estimatedCost) && (
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      {rec.targetDate && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          By {rec.targetDate}
                        </span>
                      )}
                      {rec.targetUsage && (
                        <span className="inline-flex items-center gap-1">
                          <Gauge className="h-3 w-3" />
                          At {rec.targetUsage.toLocaleString()} {unitShort}
                        </span>
                      )}
                      {rec.estimatedCost && (
                        <span className="inline-flex items-center gap-1">
                          <DollarSign className="h-3 w-3" />
                          Est. {formatForDisplay(rec.estimatedCost)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  disabled={disabled}
                  onClick={() => removeItem(rec.id)}
                  aria-label={`Remove recommendation ${rec.text}`}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {showForm ? (
        <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-text`} className="text-xs">
              What was recommended? *
            </Label>
            <Input
              id={`${idPrefix}-text`}
              value={draft.text}
              onChange={(e) => setDraft((prev) => ({ ...prev, text: e.target.value }))}
              placeholder={
                isVehicle
                  ? 'e.g., Replace all 4 tires (front tread low)'
                  : 'e.g., Replace anode rod next service'
              }
              disabled={disabled}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Urgency</Label>
            <div className="flex flex-wrap gap-1.5">
              {URGENCY_OPTIONS.map((opt) => {
                const selected = draft.urgency === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabled}
                    onClick={() => setDraft((prev) => ({ ...prev, urgency: opt.value }))}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-xs font-medium border transition-colors',
                      selected
                        ? opt.value === 'urgent'
                          ? 'bg-destructive text-destructive-foreground border-destructive'
                          : opt.value === 'soon'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-sky-600 text-white border-sky-600'
                        : 'bg-background text-muted-foreground border-border hover:bg-muted',
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DateInput
              id={`${idPrefix}-target-date`}
              label="Target Date (optional)"
              value={draft.targetDate}
              onChange={(value) => setDraft((prev) => ({ ...prev, targetDate: value }))}
              disabled={disabled}
            />
            {isVehicle && (
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-target-usage`} className="text-sm flex items-center gap-1.5">
                  <Gauge className="h-3.5 w-3.5" />
                  Target {unitLabel} (optional)
                </Label>
                <Input
                  id={`${idPrefix}-target-usage`}
                  type="number"
                  min="0"
                  step="any"
                  value={draft.targetUsage}
                  onChange={(e) => setDraft((prev) => ({ ...prev, targetUsage: e.target.value }))}
                  placeholder={
                    currentUsage !== null && currentUsage !== undefined
                      ? `Current: ${currentUsage.toLocaleString()}`
                      : usageUnit === 'hours'
                        ? 'e.g., 300'
                        : 'e.g., 65000'
                  }
                  disabled={disabled}
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor={`${idPrefix}-est-cost`} className="text-sm flex items-center gap-1.5">
                <DollarSign className="h-3.5 w-3.5" />
                Estimated Cost (optional)
              </Label>
              <Input
                id={`${idPrefix}-est-cost`}
                value={draft.estimatedCost}
                onChange={(e) => setDraft((prev) => ({ ...prev, estimatedCost: e.target.value }))}
                placeholder="e.g., $850"
                disabled={disabled}
              />
            </div>
          </div>

          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={() => addDraft()} disabled={disabled}>
              Add Recommendation
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={cancelDraft} disabled={disabled}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowForm(true)}
          className="w-full"
          disabled={disabled}
        >
          <Plus className="h-4 w-4 mr-2" />
          Add recommendation / follow-up
        </Button>
      )}
    </div>
  );
}
