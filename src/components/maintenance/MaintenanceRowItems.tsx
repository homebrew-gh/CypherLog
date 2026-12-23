import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Car,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Gauge,
  Package,
  TreePine,
  Wrench,
} from 'lucide-react';
import { MaintenanceReceiptThumb } from '@/components/MaintenanceReceiptThumb';
import {
  formatDueDate,
  formatUsageReading,
  formatUsageRemaining,
  getVehicleUsageUnit,
  resolveCombinedMaintenanceStatus,
} from '@/hooks/useMaintenance';
import { sortCompletionsNewestFirst } from './maintenanceHelpers';
import type { Appliance, MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

export function MaintenanceItem({
  maintenance,
  appliance,
  completions,
  onClick,
}: {
  maintenance: MaintenanceSchedule;
  appliance: Appliance | undefined;
  completions: MaintenanceCompletion[];
  onClick: () => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const sortedCompletions = sortCompletionsNewestFirst(completions);
  const purchaseDate = appliance?.purchaseDate || '';
  const isHomeFeatureOnly = maintenance.homeFeature && !maintenance.applianceId;
  const lastCompletion = sortedCompletions[0];

  const effectivePurchaseDate = purchaseDate || (
    lastCompletion?.completedDate
      ? ''
      : new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
  );

  const { nextDue: nextDueDate, overdue, dueSoon } = resolveCombinedMaintenanceStatus(maintenance, {
    fallbackReferenceDate: effectivePurchaseDate,
    lastCompletion,
  });

  const hasCompletions = sortedCompletions.length > 0;
  const displayName = appliance?.model
    ? (maintenance.homeFeature ? `${appliance.model} - ${maintenance.homeFeature}` : appliance.model)
    : (maintenance.homeFeature || 'Unknown Item');

  return (
    <div className="space-y-1">
      <div
        className={`flex items-center gap-2 rounded-lg transition-colors ${
          overdue
            ? 'bg-red-50 dark:bg-red-900'
            : dueSoon
              ? 'bg-amber-50 dark:bg-amber-900'
              : 'bg-white dark:bg-slate-800'
        }`}
      >
        {hasCompletions && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowHistory(!showHistory);
            }}
            className="p-2 hover:bg-primary/10 rounded-lg transition-colors"
            aria-label={showHistory ? 'Hide completion history' : 'Show completion history'}
          >
            {showHistory ? (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronRight className="h-4 w-4 text-slate-500" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onClick}
          className={`flex items-center gap-4 flex-1 p-3 rounded-lg text-left transition-colors ${
            hasCompletions ? '' : 'ml-2'
          } ${
            overdue
              ? 'hover:bg-red-100 dark:hover:bg-red-800'
              : dueSoon
                ? 'hover:bg-amber-100 dark:hover:bg-amber-800'
                : 'hover:bg-primary/5'
          }`}
        >
          <div
            className={`flex items-center justify-center w-10 h-10 rounded-full shrink-0 ${
              overdue
                ? 'bg-red-200 dark:bg-red-900'
                : dueSoon
                  ? 'bg-amber-200 dark:bg-amber-900'
                  : isHomeFeatureOnly
                    ? 'bg-green-200 dark:bg-green-900'
                    : 'bg-primary/20'
            }`}
          >
            {overdue ? (
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
            ) : dueSoon ? (
              <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            ) : isHomeFeatureOnly ? (
              <TreePine className="h-5 w-5 text-green-600 dark:text-green-400" />
            ) : (
              <Wrench className="h-5 w-5 text-primary" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <p className="font-medium text-foreground truncate">{displayName}</p>
            <p className="text-sm text-slate-500 dark:text-slate-400 truncate">
              {maintenance.description}
            </p>
          </div>

          <div className="text-right shrink-0">
            <p
              className={`text-sm font-medium ${
                overdue
                  ? 'text-red-600 dark:text-red-400'
                  : dueSoon
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {overdue ? 'Overdue' : dueSoon ? 'Due Soon' : 'Due'}
            </p>
            <p
              className={`text-sm ${
                overdue
                  ? 'text-red-500 dark:text-red-500'
                  : dueSoon
                    ? 'text-amber-500 dark:text-amber-500'
                    : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {formatDueDate(nextDueDate)}
            </p>
          </div>
        </button>
      </div>

      {hasCompletions && showHistory && (
        <div className="ml-8 pl-4 border-l-2 border-green-200 dark:border-green-800 space-y-1 bg-white dark:bg-slate-800 rounded-r-lg py-2 pr-2">
          <p className="text-xs font-medium text-green-700 dark:text-green-300 py-1">
            Completion History
          </p>
          {sortedCompletions.map((completion) => (
            <div
              key={completion.id}
              className="flex flex-col gap-1 p-2 rounded bg-green-50 dark:bg-green-900 text-sm"
            >
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
                <span className="text-green-800 dark:text-green-200">
                  Completed on {completion.completedDate}
                </span>
              </div>
              <MaintenanceReceiptThumb completion={completion} className="pl-6" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function VehicleMaintenanceItem({
  maintenance,
  vehicle,
  completions,
  onClick,
}: {
  maintenance: MaintenanceSchedule;
  vehicle: Vehicle | undefined;
  completions: MaintenanceCompletion[];
  onClick: () => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const sortedCompletions = sortCompletionsNewestFirst(completions);
  const purchaseDate = vehicle?.purchaseDate || '';
  const lastCompletion = sortedCompletions[0];
  const isLogOnly = maintenance.isLogOnly;

  const { nextDue: nextDueDate, overdue, dueSoon, usage } = resolveCombinedMaintenanceStatus(maintenance, {
    fallbackReferenceDate: purchaseDate,
    lastCompletion,
    vehicle,
  });

  const usageLabel = formatUsageRemaining(usage);
  const hasCompletions = sortedCompletions.length > 0;

  return (
    <div className="space-y-1">
      <div
        className={`flex items-center gap-2 rounded-lg transition-colors ${
          isLogOnly
            ? 'bg-blue-50 dark:bg-blue-950'
            : overdue
              ? 'bg-red-50 dark:bg-red-900'
              : dueSoon
                ? 'bg-amber-50 dark:bg-amber-900'
                : 'bg-white dark:bg-slate-800'
        }`}
      >
        {hasCompletions && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowHistory(!showHistory);
            }}
            className="p-2 hover:bg-primary/10 rounded-lg transition-colors"
            aria-label={showHistory ? 'Hide completion history' : 'Show completion history'}
          >
            {showHistory ? (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronRight className="h-4 w-4 text-slate-500" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onClick}
          className={`flex items-center gap-4 flex-1 p-3 rounded-lg text-left transition-colors ${
            hasCompletions ? '' : 'ml-2'
          } ${
            isLogOnly
              ? 'hover:bg-blue-100 dark:hover:bg-blue-900'
              : overdue
                ? 'hover:bg-red-100 dark:hover:bg-red-800'
                : dueSoon
                  ? 'hover:bg-amber-100 dark:hover:bg-amber-800'
                  : 'hover:bg-primary/5'
          }`}
        >
          <div
            className={`flex items-center justify-center w-10 h-10 rounded-full shrink-0 ${
              isLogOnly
                ? 'bg-blue-200 dark:bg-blue-900'
                : overdue
                  ? 'bg-red-200 dark:bg-red-900'
                  : dueSoon
                    ? 'bg-amber-200 dark:bg-amber-900'
                    : 'bg-primary/20'
            }`}
          >
            {isLogOnly ? (
              <ClipboardList className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            ) : overdue ? (
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
            ) : dueSoon ? (
              <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            ) : (
              <Car className="h-5 w-5 text-primary" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <p className="font-medium text-foreground truncate">
              {vehicle?.name || 'Unknown Vehicle'}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 truncate">
              {maintenance.description}
            </p>
          </div>

          <div className="text-right shrink-0">
            {isLogOnly ? (
              <>
                <p className="text-sm font-medium text-blue-600 dark:text-blue-400">
                  Log Only
                </p>
                {lastCompletion?.completedDate ? (
                  <p className="text-sm text-blue-500 dark:text-blue-500">
                    Last: {lastCompletion.completedDate}
                  </p>
                ) : (
                  <p className="text-sm text-slate-400 dark:text-slate-500">
                    No records yet
                  </p>
                )}
              </>
            ) : (
              <>
                <p
                  className={`text-sm font-medium ${
                    overdue
                      ? 'text-red-600 dark:text-red-400'
                      : dueSoon
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {overdue ? 'Overdue' : dueSoon ? 'Due Soon' : nextDueDate || usageLabel ? 'Due' : 'Scheduled'}
                </p>
                {nextDueDate && (
                  <p
                    className={`text-sm ${
                      overdue
                        ? 'text-red-500 dark:text-red-500'
                        : dueSoon
                          ? 'text-amber-500 dark:text-amber-500'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {formatDueDate(nextDueDate)}
                  </p>
                )}
                {usageLabel ? (
                  <p
                    className={`text-xs ${
                      usage.overdue
                        ? 'text-red-600 dark:text-red-400 font-medium'
                        : usage.dueSoon
                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                          : 'text-muted-foreground'
                    }`}
                  >
                    {usageLabel}
                  </p>
                ) : (!nextDueDate && maintenance.mileageInterval ? (
                  <p className="text-xs text-muted-foreground">
                    Needs baseline
                  </p>
                ) : null)}
              </>
            )}
          </div>
        </button>
      </div>

      {hasCompletions && showHistory && (
        <div className="ml-8 pl-4 border-l-2 border-green-200 dark:border-green-800 space-y-1 bg-white dark:bg-slate-800 rounded-r-lg py-2 pr-2">
          <p className="text-xs font-medium text-green-700 dark:text-green-300 py-1">
            Completion History
          </p>
          {sortedCompletions.map((completion) => (
            <div
              key={completion.id}
              className="p-2 rounded bg-green-50 dark:bg-green-900 text-sm space-y-1"
            >
              <div className="flex items-center gap-2 flex-wrap">
                <Calendar className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
                <span className="text-green-800 dark:text-green-200">
                  {completion.completedDate}
                </span>
                {completion.mileageAtCompletion && (
                  <>
                    <span className="text-green-600 dark:text-green-400">•</span>
                    <Gauge className="h-4 w-4 text-green-600 dark:text-green-400 shrink-0" />
                    <span className="text-green-800 dark:text-green-200">
                      {formatUsageReading(completion.mileageAtCompletion, getVehicleUsageUnit(vehicle, maintenance), true)}
                    </span>
                  </>
                )}
              </div>
              {completion.parts && completion.parts.length > 0 && (
                <div className="flex items-start gap-2 pt-1 pl-6 flex-wrap">
                  <Package className="h-3 w-3 text-green-500 dark:text-green-400 shrink-0 mt-0.5" />
                  <span className="text-xs text-green-700 dark:text-green-300">
                    Parts: {completion.parts.map((p) => p.name).join(', ')}
                  </span>
                </div>
              )}
              <div className="pl-6">
                <MaintenanceReceiptThumb completion={completion} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
