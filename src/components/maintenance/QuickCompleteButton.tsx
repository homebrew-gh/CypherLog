import { useState } from 'react';
import { Check, Gauge, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import {
  formatUsageReading,
  getVehicleCurrentUsage,
  parseUsageReading,
} from '@/hooks/useMaintenance';
import { useQuickCompleteMaintenance } from '@/hooks/useQuickCompleteMaintenance';
import type { MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

interface QuickCompleteButtonProps {
  maintenance: MaintenanceSchedule;
  vehicle?: Vehicle;
  lastCompletion?: MaintenanceCompletion;
  compact?: boolean;
  className?: string;
}

export function QuickCompleteButton({
  maintenance,
  vehicle,
  lastCompletion,
  compact = false,
  className,
}: QuickCompleteButtonProps) {
  const { completeMaintenance, completingIds } = useQuickCompleteMaintenance();
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState('');
  const [note, setNote] = useState('');

  if (maintenance.isLogOnly || maintenance.isArchived) {
    return null;
  }

  const isCompleting = completingIds.has(maintenance.id);
  const needsUsagePrompt = !!maintenance.vehicleId && !!maintenance.mileageInterval && maintenance.mileageInterval > 0;
  const currentUsage = getVehicleCurrentUsage(vehicle, maintenance);
  const lastReading = parseUsageReading(lastCompletion?.mileageAtCompletion);
  const unitLabel = currentUsage.unit === 'hours' ? 'Hours' : 'Mileage';

  const buttonClasses = cn(
    'shrink-0 border-green-600/30 text-green-700 hover:bg-green-600 hover:text-white hover:border-green-600 dark:border-green-500/40 dark:text-green-400 dark:hover:bg-green-600 dark:hover:text-white',
    compact ? 'h-8 w-8 p-0 rounded-full' : 'h-8 px-2.5 gap-1.5 text-xs',
    className,
  );

  const buttonContent = isCompleting ? (
    <Loader2 className="h-3.5 w-3.5 animate-spin" />
  ) : (
    <>
      <Check className="h-3.5 w-3.5" />
      {!compact && <span>Done</span>}
    </>
  );

  if (!needsUsagePrompt) {
    return (
      <Button
        type="button"
        variant="outline"
        size={compact ? 'icon' : 'sm'}
        disabled={isCompleting}
        aria-label={`Mark ${maintenance.description} done today`}
        title="Mark done today"
        className={buttonClasses}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          void completeMaintenance({ maintenance, vehicle });
        }}
      >
        {buttonContent}
      </Button>
    );
  }

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setReading('');
      setNote('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = await completeMaintenance({
      maintenance,
      vehicle,
      usageReading: reading.trim() || undefined,
      notes: note.trim() || undefined,
    });
    if (ok) {
      setOpen(false);
      setReading('');
      setNote('');
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={compact ? 'icon' : 'sm'}
          disabled={isCompleting}
          aria-label={`Mark ${maintenance.description} done today`}
          title="Mark done today"
          className={buttonClasses}
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          {buttonContent}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-72"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-medium leading-tight">
              Mark &ldquo;{maintenance.description}&rdquo; done today
            </p>
            <p className="text-xs text-muted-foreground">
              Record the current reading to keep the next interval accurate.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`quick-reading-${maintenance.id}`} className="text-xs flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5" />
              Current {unitLabel} (optional)
            </Label>
            <Input
              id={`quick-reading-${maintenance.id}`}
              type="number"
              min="0"
              step="any"
              value={reading}
              onChange={(e) => setReading(e.target.value)}
              placeholder={currentUsage.value !== null ? String(currentUsage.value) : 'e.g. 50000'}
              autoFocus
              disabled={isCompleting}
            />
            {(lastReading !== null || currentUsage.value !== null) && (
              <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5 text-[11px] text-muted-foreground">
                <div className="space-y-0.5">
                  {lastReading !== null && (
                    <p>Last: {formatUsageReading(lastReading, currentUsage.unit, true)}</p>
                  )}
                  {currentUsage.value !== null && (
                    <p>Current: {formatUsageReading(currentUsage.value, currentUsage.unit, true)}</p>
                  )}
                </div>
                {currentUsage.value !== null && (
                  <button
                    type="button"
                    onClick={() => setReading(String(currentUsage.value))}
                    className="px-2 py-0.5 rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition-colors font-medium"
                  >
                    Use {currentUsage.value.toLocaleString()}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`quick-note-${maintenance.id}`} className="text-xs">
              Note (optional)
            </Label>
            <Input
              id={`quick-note-${maintenance.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Shop recommended new tires"
              disabled={isCompleting}
            />
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={isCompleting}
              className="flex-1 bg-green-600 hover:bg-green-700 text-white"
            >
              {isCompleting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Saving...
                </>
              ) : (
                'Done Today'
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isCompleting}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
