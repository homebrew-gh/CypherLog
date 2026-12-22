import { forwardRef, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  CheckCircle2,
  ChevronRight,
  Clock,
  DollarSign,
  Home,
  Package,
  Plus,
  TreePine,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { LogHomeMaintenanceDialog } from '@/components/LogHomeMaintenanceDialog';
import { MaintenanceReceiptThumb } from '@/components/MaintenanceReceiptThumb';
import { useCurrency } from '@/hooks/useCurrency';
import { useCustomHomeFeatures } from '@/hooks/useCustomHomeFeatures';
import {
  formatDueDate,
  getTodayFormatted,
  resolveCombinedMaintenanceStatus,
} from '@/hooks/useMaintenance';
import { QuickCompleteButton } from './QuickCompleteButton';
import { OpenRecommendationsCard } from './OpenRecommendationsCard';
import { MaintenanceItem } from './MaintenanceRowItems';
import { AddHomeMaintenanceDialog } from './MaintenanceAddDialogs';
import { sortCompletionsNewestFirst } from './maintenanceHelpers';
import type { Appliance, MaintenanceCompletion, MaintenanceSchedule } from '@/lib/types';

interface HomeMaintenanceSectionProps {
  appliances: Appliance[];
  homeMaintenance: MaintenanceSchedule[];
  completions: MaintenanceCompletion[];
  showArchived: boolean;
  onViewMaintenance: (maint: MaintenanceSchedule) => void;
}

export const HomeMaintenanceSection = forwardRef<HTMLDivElement, HomeMaintenanceSectionProps>(
  ({ appliances, homeMaintenance, completions, showArchived, onViewMaintenance }, ref) => {
    const { formatForDisplay } = useCurrency();
    const { allHomeFeatures } = useCustomHomeFeatures();
    const [addMaintenanceDialogOpen, setAddMaintenanceDialogOpen] = useState(false);
    const [logDialogOpen, setLogDialogOpen] = useState(false);
    const [recurringDialogOpen, setRecurringDialogOpen] = useState(false);
    const [selectedApplianceId, setSelectedApplianceId] = useState<string>('');
    const [selectedHomeFeature, setSelectedHomeFeature] = useState<string>('');
    const [rightPanelView, setRightPanelView] = useState<'features' | 'appliances'>('features');

    const upcomingMaintenance = useMemo(() => {
      const sixMonthsFromNow = new Date();
      sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);
      const today = getTodayFormatted();
      const applianceById = new Map(appliances.map((a) => [a.id, a]));

      return homeMaintenance
        .filter((maint) => !maint.isLogOnly && !maint.isArchived)
        .map((maint) => {
          const appliance = maint.applianceId ? applianceById.get(maint.applianceId) : undefined;
          const purchaseDate = appliance?.purchaseDate || '';
          const status = resolveCombinedMaintenanceStatus(maint, {
            fallbackReferenceDate: purchaseDate || (maint.homeFeature && !maint.applianceId ? today : ''),
            completions,
          });
          return { maintenance: maint, appliance, status };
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
    }, [homeMaintenance, appliances, completions]);

    const overdueTotal = upcomingMaintenance.filter((m) => m.status.overdue).length;
    const dueSoonTotal = upcomingMaintenance.filter((m) => m.status.dueSoon).length;

    const recentlyCompleted = useMemo(() => {
      const homeMaintenanceIds = new Set(homeMaintenance.map((m) => m.id));
      const homeCompletions = sortCompletionsNewestFirst(
        completions.filter((c) => homeMaintenanceIds.has(c.maintenanceId)),
      ).slice(0, 5);

      return homeCompletions.map((completion) => {
        const maint = homeMaintenance.find((m) => m.id === completion.maintenanceId);
        const appliance = maint?.applianceId ? appliances.find((a) => a.id === maint.applianceId) : undefined;
        return { completion, maintenance: maint, appliance };
      });
    }, [homeMaintenance, appliances, completions]);

    const trackedHomeFeatures = useMemo(() => {
      const features = new Set<string>();
      homeMaintenance
        .filter((m) => !m.isArchived && m.homeFeature && !m.applianceId)
        .forEach((m) => {
          if (m.homeFeature) features.add(m.homeFeature);
        });
      return Array.from(features).sort();
    }, [homeMaintenance]);

    const trackedAppliances = useMemo(() => {
      const trackedIds = new Set(homeMaintenance.filter((m) => !m.isArchived && m.applianceId).map((m) => m.applianceId));
      return appliances.filter((a) => !a.isArchived && trackedIds.has(a.id));
    }, [homeMaintenance, appliances]);

    const activeAppliances = appliances.filter((a) => !a.isArchived);

    if (showArchived) {
      const archivedMaintenance = homeMaintenance.filter((m) => m.isArchived);
      return (
        <Card ref={ref} className="bg-card border-border">
          <div className="p-4 pb-3 border-b flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-muted">
              <Archive className="h-4 w-4 text-muted-foreground" />
            </div>
            <span className="text-lg font-semibold text-foreground">Archived Home Maintenance</span>
          </div>
          <CardContent className="pt-4">
            {archivedMaintenance.length === 0 ? (
              <p className="text-center text-muted-foreground py-6">No archived home maintenance.</p>
            ) : (
              <div className="space-y-2">
                {archivedMaintenance.map((maint) => (
                  <MaintenanceItem
                    key={maint.id}
                    maintenance={maint}
                    appliance={appliances.find((a) => a.id === maint.applianceId)}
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
              <Home className="h-5 w-5 text-primary" />
            </div>
            <span className="text-lg font-semibold text-foreground">Home Maintenance</span>
          </div>
          <Button
            onClick={() => setAddMaintenanceDialogOpen(true)}
            size="sm"
            className="bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </div>

        <OpenRecommendationsCard
          scope="home"
          title="Open Home Recommendations"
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
                      {upcomingMaintenance.map(({ maintenance: maint, appliance, status }) => (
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
                              <p className="text-xs text-muted-foreground truncate">
                                {appliance?.model || maint.homeFeature || 'Unknown'}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              {status.overdue ? (
                                <Badge variant="destructive" className="text-xs">Overdue</Badge>
                              ) : status.dueSoon ? (
                                <Badge className="bg-amber-100 text-amber-700 text-xs">Due Soon</Badge>
                              ) : (
                                <span className="text-xs text-muted-foreground">{formatDueDate(status.nextDue)}</span>
                              )}
                            </div>
                          </button>
                          <QuickCompleteButton
                            maintenance={maint}
                            lastCompletion={status.lastCompletion}
                            compact
                          />
                        </div>
                      ))}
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
                      {recentlyCompleted.map(({ completion, maintenance: maint, appliance }) => {
                        const openRecCount = completion.recommendations?.filter((r) => r.status === 'open').length ?? 0;
                        const rowBody = (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium truncate text-green-800 dark:text-green-200">
                                  {maint?.description || 'Unknown'}
                                </p>
                                <p className="text-xs text-green-600 dark:text-green-400 truncate">
                                  {appliance?.model || maint?.homeFeature || 'Unknown'}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="text-xs text-green-700 dark:text-green-300">{completion.completedDate}</span>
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
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  {rightPanelView === 'features' ? (
                    <>
                      <TreePine className="h-4 w-4 text-green-600" />
                      Home Features
                    </>
                  ) : (
                    <>
                      <Package className="h-4 w-4 text-primary" />
                      My Stuff
                    </>
                  )}
                </CardTitle>
                <ToggleGroup
                  type="single"
                  value={rightPanelView}
                  onValueChange={(value) => value && setRightPanelView(value as 'features' | 'appliances')}
                  className="bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5"
                >
                  <ToggleGroupItem
                    value="features"
                    aria-label="Home Features"
                    className="data-[state=on]:bg-white dark:data-[state=on]:bg-slate-700 data-[state=on]:shadow-sm rounded-md px-2.5 py-1.5 text-xs"
                  >
                    <TreePine className="h-3.5 w-3.5" />
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="appliances"
                    aria-label="My Stuff"
                    className="data-[state=on]:bg-white dark:data-[state=on]:bg-slate-700 data-[state=on]:shadow-sm rounded-md px-2.5 py-1.5 text-xs"
                  >
                    <Package className="h-3.5 w-3.5" />
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {rightPanelView === 'features' ? (
                trackedHomeFeatures.length === 0 ? (
                  <div className="text-center py-8">
                    <TreePine className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground mb-3">No home features with maintenance</p>
                    <p className="text-xs text-muted-foreground">Add maintenance for a home feature like Chimney, Gutters, or Pool</p>
                  </div>
                ) : (
                  <ScrollArea className="h-[400px]">
                    <div className="space-y-2 pr-4">
                      {trackedHomeFeatures.map((feature) => {
                        const featureTasks = homeMaintenance.filter((m) => m.homeFeature === feature && !m.applianceId && !m.isArchived);
                        const today = getTodayFormatted();
                        const overdueCount = featureTasks.filter((m) => {
                          if (m.isLogOnly) return false;
                          return resolveCombinedMaintenanceStatus(m, {
                            fallbackReferenceDate: today,
                            completions,
                          }).overdue;
                        }).length;

                        return (
                          <Link
                            key={feature}
                            to={`/home-feature/${encodeURIComponent(feature)}/maintenance`}
                            className="block p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-lg bg-green-500/10 shrink-0">
                                <TreePine className="h-5 w-5 text-green-600" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium truncate">{feature}</p>
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <span>{featureTasks.length} task{featureTasks.length !== 1 ? 's' : ''}</span>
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
                )
              ) : trackedAppliances.length === 0 ? (
                <div className="text-center py-8">
                  <Package className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-sm text-muted-foreground mb-3">No appliances with maintenance</p>
                  <p className="text-xs text-muted-foreground">Add maintenance for items from My Stuff</p>
                </div>
              ) : (
                <ScrollArea className="h-[400px]">
                  <div className="space-y-2 pr-4">
                    {trackedAppliances.map((appliance) => {
                      const applianceTasks = homeMaintenance.filter((m) => m.applianceId === appliance.id && !m.isArchived);
                      const overdueCount = applianceTasks.filter((m) => {
                        if (m.isLogOnly) return false;
                        return resolveCombinedMaintenanceStatus(m, {
                          fallbackReferenceDate: appliance.purchaseDate,
                          completions,
                        }).overdue;
                      }).length;

                      return (
                        <Link
                          key={appliance.id}
                          to={`/appliance/${encodeURIComponent(appliance.id)}/maintenance`}
                          className="block p-3 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                              <Package className="h-5 w-5 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate">{appliance.model}</p>
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <span>{applianceTasks.length} task{applianceTasks.length !== 1 ? 's' : ''}</span>
                                {appliance.room && (
                                  <>
                                    <span>•</span>
                                    <span className="flex items-center gap-1">
                                      <Home className="h-3 w-3" />
                                      {appliance.room}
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

        <AddHomeMaintenanceDialog
          isOpen={addMaintenanceDialogOpen}
          onClose={() => setAddMaintenanceDialogOpen(false)}
          appliances={activeAppliances}
          homeFeatures={allHomeFeatures}
          onLogTask={(applianceId, homeFeature) => {
            setSelectedApplianceId(applianceId || '');
            setSelectedHomeFeature(homeFeature || '');
            setLogDialogOpen(true);
          }}
          onAddRecurring={(applianceId, homeFeature) => {
            setSelectedApplianceId(applianceId || '');
            setSelectedHomeFeature(homeFeature || '');
            setRecurringDialogOpen(true);
          }}
        />

        <LogHomeMaintenanceDialog
          isOpen={logDialogOpen}
          onClose={() => {
            setLogDialogOpen(false);
            setSelectedApplianceId('');
            setSelectedHomeFeature('');
          }}
          preselectedApplianceId={selectedApplianceId}
          preselectedHomeFeature={selectedHomeFeature}
        />

        <MaintenanceDialog
          isOpen={recurringDialogOpen}
          onClose={() => {
            setRecurringDialogOpen(false);
            setSelectedApplianceId('');
            setSelectedHomeFeature('');
          }}
          mode="appliance"
          preselectedApplianceId={selectedApplianceId}
          preselectedHomeFeature={selectedHomeFeature}
        />
      </div>
    );
  },
);

HomeMaintenanceSection.displayName = 'HomeMaintenanceSection';
