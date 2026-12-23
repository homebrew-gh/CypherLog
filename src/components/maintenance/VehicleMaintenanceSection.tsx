import { forwardRef, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  Car,
  CheckCircle2,
  ChevronRight,
  Clock,
  DollarSign,
  Gauge,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { LogMaintenanceDialog } from '@/components/LogMaintenanceDialog';
import { MaintenanceReceiptThumb } from '@/components/MaintenanceReceiptThumb';
import { useCurrency } from '@/hooks/useCurrency';
import {
  formatDueDate,
  formatUsageReading,
  formatUsageRemaining,
  getVehicleUsageUnit,
  resolveCombinedMaintenanceStatus,
} from '@/hooks/useMaintenance';
import { QuickCompleteButton } from './QuickCompleteButton';
import { OpenRecommendationsCard } from './OpenRecommendationsCard';
import { VehicleMaintenanceItem } from './MaintenanceRowItems';
import { AddVehicleMaintenanceDialog, AddVehicleToMaintenanceDialog } from './MaintenanceAddDialogs';
import { getVehicleTypeIcon, sortCompletionsNewestFirst } from './maintenanceHelpers';
import type { MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

interface VehicleMaintenanceSectionProps {
  vehicles: Vehicle[];
  vehicleMaintenance: MaintenanceSchedule[];
  completions: MaintenanceCompletion[];
  showArchived: boolean;
  onViewMaintenance: (maint: MaintenanceSchedule) => void;
}

export const VehicleMaintenanceSection = forwardRef<HTMLDivElement, VehicleMaintenanceSectionProps>(
  ({ vehicles, vehicleMaintenance, completions, showArchived, onViewMaintenance }, ref) => {
    const { formatForDisplay } = useCurrency();
    const [addVehicleDialogOpen, setAddVehicleDialogOpen] = useState(false);
    const [addMaintenanceDialogOpen, setAddMaintenanceDialogOpen] = useState(false);
    const [logDialogOpen, setLogDialogOpen] = useState(false);
    const [recurringDialogOpen, setRecurringDialogOpen] = useState(false);
    const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

    const upcomingMaintenance = useMemo(() => {
      const sixMonthsFromNow = new Date();
      sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);
      const vehicleById = new Map(vehicles.map((v) => [v.id, v]));

      return vehicleMaintenance
        .filter((maint) => !maint.isLogOnly && !maint.isArchived)
        .map((maint) => {
          const vehicle = maint.vehicleId ? vehicleById.get(maint.vehicleId) : undefined;
          const status = resolveCombinedMaintenanceStatus(maint, {
            fallbackReferenceDate: vehicle?.purchaseDate,
            completions,
            vehicle,
          });
          return { maintenance: maint, vehicle, status };
        })
        .filter(({ status }) => status.overdue || status.dueSoon || (status.nextDue !== null && status.nextDue <= sixMonthsFromNow))
        .sort((a, b) => {
          if (a.status.overdue && !b.status.overdue) return -1;
          if (!a.status.overdue && b.status.overdue) return 1;
          if (!a.status.nextDue && !b.status.nextDue) return 0;
          if (!a.status.nextDue) return 1;
          if (!b.status.nextDue) return -1;
          return a.status.nextDue.getTime() - b.status.nextDue.getTime();
        });
    }, [vehicleMaintenance, vehicles, completions]);

    const overdueTotal = upcomingMaintenance.filter((m) => m.status.overdue).length;
    const dueSoonTotal = upcomingMaintenance.filter((m) => m.status.dueSoon).length;

    const recentlyCompleted = useMemo(() => {
      const vehicleMaintenanceIds = new Set(vehicleMaintenance.map((m) => m.id));
      const vehicleCompletions = sortCompletionsNewestFirst(
        completions.filter((c) => vehicleMaintenanceIds.has(c.maintenanceId)),
      ).slice(0, 5);

      return vehicleCompletions.map((completion) => {
        const maint = vehicleMaintenance.find((m) => m.id === completion.maintenanceId);
        const vehicle = maint ? vehicles.find((v) => v.id === maint.vehicleId) : undefined;
        return { completion, maintenance: maint, vehicle };
      });
    }, [vehicleMaintenance, vehicles, completions]);

    const trackedVehicleIds = new Set(vehicleMaintenance.filter((m) => !m.isArchived).map((m) => m.vehicleId));
    const trackedVehicles = vehicles.filter((v) => !v.isArchived && trackedVehicleIds.has(v.id));
    const untrackedVehicles = vehicles.filter((v) => !v.isArchived && !trackedVehicleIds.has(v.id));
    const activeVehicles = vehicles.filter((v) => !v.isArchived);

    if (vehicles.length === 0) {
      return (
        <Card ref={ref} className="bg-card border-border">
          <CardContent className="py-12 text-center">
            <Car className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-muted-foreground">Add a vehicle first to create maintenance schedules.</p>
          </CardContent>
        </Card>
      );
    }

    if (showArchived) {
      const archivedMaintenance = vehicleMaintenance.filter((m) => m.isArchived);
      return (
        <Card ref={ref} className="bg-card border-border">
          <div className="p-4 pb-3 border-b flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-muted">
              <Archive className="h-4 w-4 text-muted-foreground" />
            </div>
            <span className="text-lg font-semibold text-foreground">Archived Vehicle Maintenance</span>
          </div>
          <CardContent className="pt-4">
            {archivedMaintenance.length === 0 ? (
              <p className="text-center text-muted-foreground py-6">No archived vehicle maintenance.</p>
            ) : (
              <div className="space-y-2">
                {archivedMaintenance.map((maint) => (
                  <VehicleMaintenanceItem
                    key={maint.id}
                    maintenance={maint}
                    vehicle={vehicles.find((v) => v.id === maint.vehicleId)}
                    completions={completions.filter((c) => c.maintenanceId === maint.id)}
                    onClick={() => onViewMaintenance(maint)}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      );
    }

    return (
      <div ref={ref} className="space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-primary/10">
              <Car className="h-5 w-5 text-primary" />
            </div>
            <span className="text-lg font-semibold text-foreground">Vehicle Maintenance</span>
          </div>
          {activeVehicles.length > 0 && (
            <Button
              onClick={() => setAddMaintenanceDialogOpen(true)}
              size="sm"
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="h-4 w-4 mr-1" />
              Add
            </Button>
          )}
        </div>

        <OpenRecommendationsCard
          scope="vehicle"
          title="Open Vehicle Recommendations"
          compact
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="min-w-0 space-y-4">
            <Card className="bg-card border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center justify-between gap-2 flex-wrap">
                  <span className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-amber-500" />
                    Upcoming Maintenance
                  </span>
                  <div className="flex items-center gap-1.5">
                    {overdueTotal > 0 && (
                      <Badge variant="destructive" className="text-xs">
                        {overdueTotal} overdue
                      </Badge>
                    )}
                    {dueSoonTotal > 0 && (
                      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200 text-xs">
                        {dueSoonTotal} due soon
                      </Badge>
                    )}
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                {upcomingMaintenance.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">
                    No maintenance due within 6 months
                  </p>
                ) : (
                  <ScrollArea className="h-[180px]">
                    <div className="space-y-2 pr-4">
                      {upcomingMaintenance.map(({ maintenance: maint, vehicle, status }) => {
                        const usageLabel = formatUsageRemaining(status.usage);
                        return (
                          <div
                            key={maint.id}
                            className={`flex items-center gap-2 p-2.5 rounded-lg transition-colors ${
                              status.overdue
                                ? 'bg-red-50 dark:bg-red-950/30'
                                : status.dueSoon
                                  ? 'bg-amber-50 dark:bg-amber-950/30'
                                  : 'bg-muted/50'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onViewMaintenance(maint)}
                              className="flex items-start justify-between gap-2 flex-1 min-w-0 text-left hover:opacity-80"
                            >
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium truncate">{maint.description}</p>
                                <p className="text-xs text-muted-foreground truncate">{vehicle?.name || 'Unknown'}</p>
                              </div>
                              <div className="text-right shrink-0 space-y-0.5">
                                {status.overdue ? (
                                  <Badge variant="destructive" className="text-xs">Overdue</Badge>
                                ) : status.dueSoon ? (
                                  <Badge className="bg-amber-100 text-amber-700 text-xs">Due Soon</Badge>
                                ) : status.nextDue ? (
                                  <span className="text-xs text-muted-foreground block">{formatDueDate(status.nextDue)}</span>
                                ) : null}
                                {usageLabel && (
                                  <p
                                    className={`text-[11px] ${
                                      status.usage.overdue
                                        ? 'text-red-600 dark:text-red-400 font-medium'
                                        : status.usage.dueSoon
                                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                                          : 'text-muted-foreground'
                                    }`}
                                  >
                                    {usageLabel}
                                  </p>
                                )}
                              </div>
                            </button>
                            <QuickCompleteButton
                              maintenance={maint}
                              vehicle={vehicle}
                              lastCompletion={status.lastCompletion}
                              compact
                            />
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  Completed Maintenance
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                {recentlyCompleted.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">
                    No completed maintenance yet
                  </p>
                ) : (
                  <ScrollArea className="h-[180px]">
                    <div className="space-y-2 pr-4">
                      {recentlyCompleted.map(({ completion, maintenance: maint, vehicle }) => {
                        const openRecCount = completion.recommendations?.filter((r) => r.status === 'open').length ?? 0;
                        const rowBody = (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium truncate text-green-800 dark:text-green-200">
                                  {maint?.description || 'Unknown'}
                                </p>
                                <p className="text-xs text-green-600 dark:text-green-400 truncate">
                                  {vehicle?.name || 'Unknown'}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="text-xs text-green-700 dark:text-green-300">{completion.completedDate}</span>
                                {completion.mileageAtCompletion && (
                                  <p className="text-xs text-green-600 dark:text-green-400 flex items-center justify-end gap-1">
                                    <Gauge className="h-3 w-3" />
                                    {formatUsageReading(completion.mileageAtCompletion, getVehicleUsageUnit(vehicle, maint), true)}
                                  </p>
                                )}
                              </div>
                            </div>
                            {(completion.cost || openRecCount > 0) && (
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                {completion.cost && (
                                  <span className="text-[11px] font-medium text-green-700 dark:text-green-300 inline-flex items-center gap-0.5">
                                    <DollarSign className="h-3 w-3" />
                                    {formatForDisplay(completion.cost, completion.currency)}
                                  </span>
                                )}
                                {openRecCount > 0 && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-800"
                                  >
                                    {openRecCount} follow-up{openRecCount !== 1 ? 's' : ''}
                                  </Badge>
                                )}
                              </div>
                            )}
                            {completion.notes && (
                              <p className="text-xs text-green-700/80 dark:text-green-400/80 mt-1 truncate">
                                {completion.notes}
                              </p>
                            )}
                            <MaintenanceReceiptThumb completion={completion} className="mt-1" />
                          </>
                        );

                        return maint ? (
                          <button
                            key={completion.id}
                            type="button"
                            onClick={() => onViewMaintenance(maint)}
                            className="w-full p-3 rounded-lg bg-green-50 dark:bg-green-950/30 hover:bg-green-100/80 dark:hover:bg-green-950/50 text-left transition-colors"
                          >
                            {rowBody}
                          </button>
                        ) : (
                          <div
                            key={completion.id}
                            className="p-3 rounded-lg bg-green-50 dark:bg-green-950/30"
                          >
                            {rowBody}
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="min-w-0 bg-card border-border">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Car className="h-4 w-4 text-primary" />
                  Vehicles
                </CardTitle>
                {untrackedVehicles.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAddVehicleDialogOpen(true)}
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add Vehicle
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {trackedVehicles.length === 0 ? (
                <div className="text-center py-8">
                  <Car className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground mb-3">No vehicles added yet</p>
                  {untrackedVehicles.length > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAddVehicleDialogOpen(true)}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Add Vehicle
                    </Button>
                  )}
                </div>
              ) : (
                <ScrollArea className="h-[400px]">
                  <div className="space-y-2 pr-4">
                    {trackedVehicles.map((vehicle) => {
                      const vehicleTasks = vehicleMaintenance.filter((m) => m.vehicleId === vehicle.id && !m.isArchived);
                      const overdueCount = vehicleTasks.filter((m) => {
                        if (m.isLogOnly) return false;
                        return resolveCombinedMaintenanceStatus(m, {
                          fallbackReferenceDate: vehicle.purchaseDate,
                          completions,
                          vehicle,
                        }).overdue;
                      }).length;

                      const VehicleIcon = getVehicleTypeIcon(vehicle.vehicleType);

                      return (
                        <Link
                          key={vehicle.id}
                          to={`/vehicle/${encodeURIComponent(vehicle.id)}/maintenance`}
                          className="block p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                              <VehicleIcon className="h-5 w-5 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate">{vehicle.name}</p>
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <span>{vehicleTasks.length} task{vehicleTasks.length !== 1 ? 's' : ''}</span>
                                {(vehicle.mileage || vehicle.engineHours || vehicle.hobbsTime) && (
                                  <>
                                    <span>•</span>
                                    <span className="flex items-center gap-1">
                                      <Gauge className="h-3 w-3" />
                                      {formatUsageReading(
                                        vehicle.engineHours || vehicle.hobbsTime || vehicle.mileage,
                                        getVehicleUsageUnit(vehicle),
                                        true,
                                      )}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            {overdueCount > 0 && (
                              <Badge variant="destructive" className="shrink-0">
                                {overdueCount} overdue
                              </Badge>
                            )}
                            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>

        <AddVehicleToMaintenanceDialog
          isOpen={addVehicleDialogOpen}
          onClose={() => setAddVehicleDialogOpen(false)}
          untrackedVehicles={untrackedVehicles}
        />

        <AddVehicleMaintenanceDialog
          isOpen={addMaintenanceDialogOpen}
          onClose={() => setAddMaintenanceDialogOpen(false)}
          vehicles={vehicles}
          onLogTask={(vehicleId) => {
            setSelectedVehicleId(vehicleId);
            setLogDialogOpen(true);
          }}
          onAddRecurring={(vehicleId) => {
            setSelectedVehicleId(vehicleId);
            setRecurringDialogOpen(true);
          }}
        />

        <LogMaintenanceDialog
          isOpen={logDialogOpen}
          onClose={() => {
            setLogDialogOpen(false);
            setSelectedVehicleId('');
          }}
          preselectedVehicleId={selectedVehicleId}
        />

        <MaintenanceDialog
          isOpen={recurringDialogOpen}
          onClose={() => {
            setRecurringDialogOpen(false);
            setSelectedVehicleId('');
          }}
          mode="vehicle"
          preselectedVehicleId={selectedVehicleId}
        />
      </div>
    );
  },
);

VehicleMaintenanceSection.displayName = 'VehicleMaintenanceSection';
