import { useMemo, useState } from 'react';
import { Gauge, Plus, Receipt } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDueDate, formatScheduleInterval } from '@/hooks/useMaintenance';
import {
  computeVehicleServiceSnapshot,
  type VehicleServiceCategoryDef,
} from '@/lib/vehicleServiceCategories';
import { cn } from '@/lib/utils';
import type { MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

interface VehicleServiceSnapshotCardProps {
  vehicle: Vehicle;
  maintenance: MaintenanceSchedule[];
  completions: MaintenanceCompletion[];
  variant?: 'card' | 'inspector';
  onSelectEntry: (maintenance: MaintenanceSchedule, editCompletionId?: string | null) => void;
  onQuickLogCategory: (category: VehicleServiceCategoryDef) => void;
}

export function VehicleServiceSnapshotCard({
  vehicle,
  maintenance,
  completions,
  variant = 'card',
  onSelectEntry,
  onQuickLogCategory,
}: VehicleServiceSnapshotCardProps) {
  const [showAll, setShowAll] = useState(false);

  const rows = useMemo(
    () => computeVehicleServiceSnapshot(vehicle, maintenance, completions),
    [vehicle, maintenance, completions],
  );

  const defaultRows = useMemo(
    () => rows.filter((row) => row.category.core || row.lastCompletion || row.lastSchedule),
    [rows],
  );
  const hiddenCount = rows.length - defaultRows.length;
  const visibleRows = showAll ? rows : defaultRows;

  const isInspector = variant === 'inspector';

  const listContent = (
    <div className="divide-y divide-border/50">
      {visibleRows.map((row) => {
        const overdue = row.scheduleStatus?.overdue ?? false;
        const dueSoon = !overdue && (row.scheduleStatus?.dueSoon ?? false);
        const unitLabel = row.usageUnit === 'hours' ? 'hrs' : 'mi';
        const sublineParts = row.lastCompletion
          ? [
              row.lastCompletion.completedDate,
              row.usageSince !== null
                ? `${row.usageSince.toLocaleString()} ${unitLabel} ago`
                : undefined,
            ].filter(Boolean)
          : row.lastSchedule
            ? [
                row.scheduleStatus?.nextDue
                  ? `Next ${formatDueDate(row.scheduleStatus.nextDue)}`
                  : formatScheduleInterval(row.lastSchedule, { shortUsage: true }),
              ].filter(Boolean)
            : [];

        return (
          <div
            key={row.category.id}
            className={cn(
              'flex items-center justify-between gap-3',
              isInspector ? 'py-2 first:pt-0 last:pb-0' : 'py-2.5 first:pt-0 last:pb-0',
            )}
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className={cn('font-medium text-foreground', isInspector ? 'text-xs' : 'text-sm')}>
                {row.category.label}
              </span>
              {overdue && (
                <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                  Overdue
                </Badge>
              )}
              {dueSoon && (
                <Badge className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200">
                  Due Soon
                </Badge>
              )}
              {row.hasReceipt && (
                <Receipt
                  className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                  aria-label="Receipt attached"
                />
              )}
            </div>

            {row.lastCompletion && row.lastSchedule ? (
              <button
                type="button"
                onClick={() =>
                  onSelectEntry(
                    row.lastSchedule!,
                    row.lastSchedule!.isLogOnly ? row.lastCompletion!.id : null,
                  )
                }
                className="text-right shrink-0 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1 -mr-1"
              >
                <p className={cn('font-semibold text-foreground leading-tight', isInspector ? 'text-xs' : 'text-sm')}>
                  {row.ageLabel}
                </p>
                {sublineParts.length > 0 && (
                  <p className="text-[11px] text-muted-foreground font-mono leading-tight mt-0.5">
                    {sublineParts.join(' · ')}
                  </p>
                )}
              </button>
            ) : row.lastSchedule ? (
              <button
                type="button"
                onClick={() => onSelectEntry(row.lastSchedule!, null)}
                className="text-right shrink-0 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded px-1 -mr-1"
              >
                <p className={cn('font-semibold text-foreground leading-tight', isInspector ? 'text-xs' : 'text-sm')}>
                  Scheduled
                </p>
                {sublineParts.length > 0 && (
                  <p className="text-[11px] text-muted-foreground leading-tight mt-0.5">
                    {sublineParts.join(' · ')}
                  </p>
                )}
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-muted-foreground">Not logged</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`Log ${row.category.label}`}
                  onClick={() => onQuickLogCategory(row.category)}
                  className={cn(isInspector ? 'h-6 px-2 text-[11px]' : 'h-7 px-2.5 text-xs', 'gap-1')}
                >
                  <Plus className="h-3 w-3" />
                  Log
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  if (isInspector) {
    return (
      <section className="px-6 py-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Service Snapshot
          </h3>
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="text-[11px] font-medium text-primary hover:underline"
            >
              {showAll ? 'Show less' : `Show all (+${hiddenCount})`}
            </button>
          )}
        </div>
        {listContent}
      </section>
    );
  }

  return (
    <section>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2 space-y-0 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Gauge className="h-5 w-5 text-primary" />
              Service Snapshot
            </CardTitle>
            <CardDescription>
              Age and mileage since last service, updated automatically from your logs
            </CardDescription>
          </div>
          {hiddenCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowAll((prev) => !prev)}
              className="h-8 px-2.5 text-xs text-primary shrink-0"
            >
              {showAll ? 'Show less' : `Show all (+${hiddenCount})`}
            </Button>
          )}
        </CardHeader>
        <CardContent>{listContent}</CardContent>
      </Card>
    </section>
  );
}
