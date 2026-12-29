import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  Bot,
  Building2,
  Edit,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { MediaDocumentLink } from '@/components/MediaDisplay';
import { UtilityReadingDialog } from '@/components/utilities/UtilityReadingDialog';
import { UtilityTrendChart, type UtilityRangeMonths } from '@/components/utilities/UtilityTrendChart';
import { getUtilityIcon } from '@/components/utilities/utilityIcon';
import { useCompanies } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import { useUtilityReadingActions, useUtilityReadings } from '@/hooks/useUtilityReadings';
import { UTILITY_TYPES, type UtilityReading, type UtilityType } from '@/lib/types';
import {
  UTILITY_TYPE_META,
  UTILITY_UNIT_LABELS,
  formatDeltaPct,
  formatPeriodSpan,
  formatUnitRate,
  formatUsageNumber,
  getBillingDays,
  getDailyUsage,
  getEffectiveUnitRate,
  parseUtilityDate,
  summarizeUtilityReadings,
} from '@/lib/utilityAnalytics';
import { cn } from '@/lib/utils';

function deltaToneClass(pct: number | null, utilityType: UtilityType): string {
  if (pct === null || pct === 0) return 'text-muted-foreground';
  // For solar generation, higher output is positive; for consumed utilities, lower is better.
  const isGood = utilityType === 'solar' ? pct > 0 : pct < 0;
  if (Math.abs(pct) < 1) return 'text-muted-foreground';
  return isGood
    ? 'text-emerald-600 dark:text-emerald-400'
    : pct >= 25 && utilityType !== 'solar'
      ? 'text-destructive'
      : 'text-amber-600 dark:text-amber-400';
}

function sortByPeriodDesc(a: UtilityReading, b: UtilityReading): number {
  const da = parseUtilityDate(a.periodEnd)?.getTime() ?? 0;
  const db = parseUtilityDate(b.periodEnd)?.getTime() ?? 0;
  return db - da || b.id.localeCompare(a.id);
}

interface DesktopUtilitiesWorkspaceProps {
  scrollTarget?: string;
}

export function DesktopUtilitiesWorkspace({ scrollTarget }: DesktopUtilitiesWorkspaceProps) {
  const { data: readings = [], isLoading } = useUtilityReadings();
  const { archiveUtilityReading, deleteUtilityReading } = useUtilityReadingActions();
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();

  const [selectedType, setSelectedType] = useState<UtilityType | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [rangeMonths, setRangeMonths] = useState<UtilityRangeMonths>(12);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingReading, setEditingReading] = useState<UtilityReading | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<UtilityReading | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const companyById = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);

  useEffect(() => {
    if (!scrollTarget) return;
    const normalized = scrollTarget.replace(/^type-/, '') as UtilityType;
    if (UTILITY_TYPES.includes(normalized)) {
      setSelectedType(normalized);
    }
  }, [scrollTarget]);

  const activeReadings = useMemo(
    () => readings.filter((r) => !r.isArchived).sort(sortByPeriodDesc),
    [readings],
  );
  const archivedReadings = useMemo(
    () => readings.filter((r) => r.isArchived).sort(sortByPeriodDesc),
    [readings],
  );
  const viewReadings = showArchived ? archivedReadings : activeReadings;

  const typeCounts = useMemo(() => {
    const map = new Map<UtilityType, number>();
    for (const r of viewReadings) {
      map.set(r.utilityType, (map.get(r.utilityType) ?? 0) + 1);
    }
    return UTILITY_TYPES.filter((t) => (map.get(t) ?? 0) > 0).map((t) => ({
      type: t,
      count: map.get(t) ?? 0,
    }));
  }, [viewReadings]);

  const effectiveType: UtilityType | 'all' =
    selectedType !== 'all' && typeCounts.some((tc) => tc.type === selectedType) ? selectedType : 'all';

  const activeSummaries = useMemo(() => {
    return UTILITY_TYPES.map((t) => summarizeUtilityReadings(activeReadings, t, rangeMonths)).filter(
      (s): s is NonNullable<typeof s> => s !== null,
    );
  }, [activeReadings, rangeMonths]);

  const selectedSummary = useMemo(
    () => (effectiveType === 'all' ? null : summarizeUtilityReadings(activeReadings, effectiveType, rangeMonths)),
    [activeReadings, effectiveType, rangeMonths],
  );

  const visibleRows = useMemo(
    () =>
      effectiveType === 'all'
        ? viewReadings
        : viewReadings.filter((r) => r.utilityType === effectiveType),
    [viewReadings, effectiveType],
  );

  const openCreate = () => {
    setEditingReading(undefined);
    setDialogOpen(true);
  };

  const openEdit = (reading: UtilityReading) => {
    setEditingReading(reading);
    setDialogOpen(true);
  };

  const openEditById = (id: string) => {
    const found = readings.find((r) => r.id === id);
    if (found) openEdit(found);
  };

  const handleToggleArchive = async (reading: UtilityReading) => {
    setIsBusy(true);
    try {
      await archiveUtilityReading(reading.id, !reading.isArchived);
      toast({ title: reading.isArchived ? 'Utility bill restored' : 'Utility bill archived' });
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsBusy(true);
    try {
      await deleteUtilityReading(deleteTarget.id);
      toast({ title: 'Utility bill deleted' });
      setDeleteTarget(null);
    } catch (err) {
      toast({
        title: 'Could not delete reading',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const rangeLabel = rangeMonths === 'all' ? 'All-Time' : `${rangeMonths}-Month`;

  return (
    <section className="flex flex-col flex-1 min-w-0">
      {/* Toolbar */}
      <div className="px-6 py-3 border-b border-border bg-card/75 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {effectiveType !== 'all' && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs mr-1"
              onClick={() => setSelectedType('all')}
            >
              <ArrowLeft className="h-3.5 w-3.5 mr-1" />
              All
            </Button>
          )}
          <button
            type="button"
            onClick={() => setSelectedType('all')}
            className={cn(
              'h-7 px-2.5 rounded-full text-xs font-medium border transition-colors',
              effectiveType === 'all'
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-background/60 text-muted-foreground border-border hover:text-foreground',
            )}
          >
            All <span className="ml-1 opacity-75 tabular-nums">{viewReadings.length}</span>
          </button>
          {typeCounts.map(({ type, count }) => {
            const meta = UTILITY_TYPE_META[type];
            const Icon = getUtilityIcon(type);
            const isSelected = effectiveType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className={cn(
                  'h-7 px-2.5 rounded-full text-xs font-medium border inline-flex items-center gap-1.5 transition-colors',
                  isSelected
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background/60 text-muted-foreground border-border hover:text-foreground',
                )}
              >
                <Icon className="h-3 w-3" />
                <span>{meta.label}</span>
                <span className="opacity-75 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(archivedReadings.length > 0 || showArchived) && (
            <Button
              type="button"
              variant={showArchived ? 'secondary' : 'outline'}
              size="sm"
              className="h-8 text-xs"
              onClick={() => setShowArchived((v) => !v)}
            >
              <Archive className="h-3.5 w-3.5 mr-1.5" />
              {showArchived ? 'Back to Active' : `Archived (${archivedReadings.length})`}
            </Button>
          )}
          <Button type="button" size="sm" className="h-8 gap-1.5" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" />
            Log Bill
          </Button>
        </div>
      </div>

      {/* Main workspace body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 max-w-6xl w-full mx-auto">
        {isLoading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Skeleton className="h-32 rounded-xl" />
              <Skeleton className="h-32 rounded-xl" />
              <Skeleton className="h-32 rounded-xl" />
            </div>
            <Skeleton className="h-64 rounded-xl" />
          </div>
        ) : readings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center space-y-4 max-w-xl mx-auto mt-6">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <Zap className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-foreground">Track your home utilities</h2>
              <p className="text-sm text-muted-foreground">
                Log electric, gas, water, propane, or solar meter readings to compare daily usage averages, catch spikes, and track optional bill totals for trend analysis.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4 mr-1.5" />
                Log First Bill
              </Button>
              <Button variant="outline" asChild>
                <Link to="/household?tab=drafts">
                  <Bot className="h-4 w-4 mr-1.5" />
                  Open Drafts Inbox
                </Link>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Connected AI assistants and Plop workflows submit utility bills to your Drafts Inbox for review before saving.
            </p>
          </div>
        ) : viewReadings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 p-8 text-center space-y-2">
            <p className="text-sm font-medium text-foreground">
              {showArchived ? 'No archived utility bills.' : 'No active utility bills yet.'}
            </p>
            {showArchived && (
              <Button variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                View Active Bills
              </Button>
            )}
          </div>
        ) : effectiveType === 'all' && !showArchived ? (
          <>
            {/* Per-utility summary cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeSummaries.map((s) => {
                const meta = UTILITY_TYPE_META[s.utilityType];
                const Icon = getUtilityIcon(s.utilityType);
                const unitLabel = UTILITY_UNIT_LABELS[s.unit];
                const priorDelta = formatDeltaPct(s.priorPeriodDailyPct);
                const yoyDelta = formatDeltaPct(s.yoyDailyPct);
                return (
                  <button
                    key={s.utilityType}
                    type="button"
                    onClick={() => setSelectedType(s.utilityType)}
                    className="group text-left rounded-xl border border-border bg-card/75 hover:bg-card hover:border-primary/40 transition-all p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${meta.color}20`, color: meta.color }}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                            <span>{meta.label}</span>
                            {s.isSpike && (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                Spike
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate">
                            Latest: {formatPeriodSpan(s.latest.periodStart, s.latest.periodEnd)}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <div className="tabular-nums">
                        <span className="text-2xl font-bold text-foreground">
                          {formatUsageNumber(s.latestDailyUsage)}
                        </span>
                        <span className="text-xs text-muted-foreground ml-1">{unitLabel}/day</span>
                      </div>
                      <div className="flex flex-col items-end text-[11px] tabular-nums">
                        {priorDelta && (
                          <span className={deltaToneClass(s.priorPeriodDailyPct, s.utilityType)}>
                            {priorDelta} vs prior
                          </span>
                        )}
                        {yoyDelta && (
                          <span className={deltaToneClass(s.yoyDailyPct, s.utilityType)}>
                            {yoyDelta} YoY
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                      <span>
                        {rangeLabel}: {formatUsageNumber(s.totalUsage)} {unitLabel}
                      </span>
                      {s.hasCost ? (
                        <span className="font-medium text-foreground">
                          {formatForDisplay(s.totalCost, s.currency)}
                        </span>
                      ) : (
                        <span>{s.readingCount} {s.readingCount === 1 ? 'bill' : 'bills'}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Recent bills */}
            <div className="rounded-xl border border-border bg-card/75 overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Recent Bills</h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {visibleRows.length} total
                </span>
              </div>
              <UtilityHistoryList
                readings={visibleRows}
                companyById={companyById}
                formatForDisplay={formatForDisplay}
                showTypeBadge
                onEdit={openEdit}
                onToggleArchive={handleToggleArchive}
                onDelete={setDeleteTarget}
                isBusy={isBusy}
              />
            </div>
          </>
        ) : (
          <>
            {/* Single-utility view */}
            {!showArchived && selectedSummary && (
              <>
                {selectedSummary.isSpike && (
                  <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 flex items-start gap-2.5 text-sm text-destructive">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold">Usage spike detected:</span>{' '}
                      Your latest {UTILITY_TYPE_META[selectedSummary.utilityType].label.toLowerCase()} period is 25% or more above your last-year rate or prior 3-bill average per day.
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-border bg-card/75 p-4 space-y-1">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      Latest Daily Avg
                    </p>
                    <p className="text-2xl font-bold text-foreground tabular-nums">
                      {formatUsageNumber(selectedSummary.latestDailyUsage)}{' '}
                      <span className="text-xs font-normal text-muted-foreground">
                        {UTILITY_UNIT_LABELS[selectedSummary.unit]}/day
                      </span>
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {formatPeriodSpan(selectedSummary.latest.periodStart, selectedSummary.latest.periodEnd)} ({selectedSummary.latestDays}d)
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-card/75 p-4 space-y-1">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      vs. Prior Period
                    </p>
                    <p
                      className={cn(
                        'text-2xl font-bold tabular-nums',
                        deltaToneClass(selectedSummary.priorPeriodDailyPct, selectedSummary.utilityType),
                      )}
                    >
                      {formatDeltaPct(selectedSummary.priorPeriodDailyPct) ?? '—'}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Daily average change
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-card/75 p-4 space-y-1">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      vs. Last Year
                    </p>
                    <p
                      className={cn(
                        'text-2xl font-bold tabular-nums',
                        deltaToneClass(selectedSummary.yoyDailyPct, selectedSummary.utilityType),
                      )}
                    >
                      {formatDeltaPct(selectedSummary.yoyDailyPct) ?? '—'}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Same period (±45 days)
                    </p>
                  </div>

                  <div className="rounded-xl border border-border bg-card/75 p-4 space-y-1">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      {rangeLabel} Spend &amp; Rate
                    </p>
                    {selectedSummary.hasCost ? (
                      <>
                        <p className="text-2xl font-bold text-foreground tabular-nums">
                          {formatForDisplay(selectedSummary.totalCost, selectedSummary.currency)}
                        </p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {selectedSummary.effectiveUnitRate !== null
                            ? `Avg ${formatUnitRate(selectedSummary.effectiveUnitRate, selectedSummary.unit)}`
                            : `${selectedSummary.readingCount} bills in range`}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-lg font-semibold text-muted-foreground">No costs logged</p>
                        <p className="text-[11px] text-muted-foreground">
                          Add optional bill amounts when editing
                        </p>
                      </>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card/75 p-4">
                  <UtilityTrendChart
                    readings={activeReadings}
                    utilityType={selectedSummary.utilityType}
                    rangeMonths={rangeMonths}
                    onRangeChange={setRangeMonths}
                    onSelectReading={openEditById}
                  />
                </div>
              </>
            )}

            <div className="rounded-xl border border-border bg-card/75 overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">
                  {showArchived ? 'Archived Bills' : 'Bill History'}
                </h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {visibleRows.length} {visibleRows.length === 1 ? 'reading' : 'readings'}
                </span>
              </div>
              <UtilityHistoryList
                readings={visibleRows}
                companyById={companyById}
                formatForDisplay={formatForDisplay}
                showTypeBadge={effectiveType === 'all'}
                onEdit={openEdit}
                onToggleArchive={handleToggleArchive}
                onDelete={setDeleteTarget}
                isBusy={isBusy}
              />
            </div>
          </>
        )}
      </div>

      <UtilityReadingDialog
        isOpen={dialogOpen}
        onClose={() => setDialogOpen(false)}
        reading={editingReading}
        defaultUtilityType={effectiveType === 'all' ? 'electric' : effectiveType}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete utility bill?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the reading for{' '}
              {deleteTarget ? formatPeriodSpan(deleteTarget.periodStart, deleteTarget.periodEnd) : ''}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isBusy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

interface UtilityHistoryListProps {
  readings: UtilityReading[];
  companyById: Map<string, { id: string; name: string }>;
  formatForDisplay: (value: string | number, sourceCurrency?: string) => string;
  showTypeBadge: boolean;
  onEdit: (reading: UtilityReading) => void;
  onToggleArchive: (reading: UtilityReading) => void;
  onDelete: (reading: UtilityReading) => void;
  isBusy: boolean;
}

function UtilityHistoryList({
  readings,
  companyById,
  formatForDisplay,
  showTypeBadge,
  onEdit,
  onToggleArchive,
  onDelete,
  isBusy,
}: UtilityHistoryListProps) {
  return (
    <div className="divide-y divide-border">
      {readings.map((r) => {
        const meta = UTILITY_TYPE_META[r.utilityType];
        const Icon = getUtilityIcon(r.utilityType);
        const days = getBillingDays(r.periodStart, r.periodEnd);
        const daily = getDailyUsage(r);
        const rate = getEffectiveUnitRate(r);
        const company = r.companyId ? companyById.get(r.companyId) : undefined;
        const unitLabel = UTILITY_UNIT_LABELS[r.unit];

        return (
          <div
            key={r.id}
            className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors"
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {showTypeBadge && (
                  <Badge variant="outline" className={cn('text-[11px] gap-1 font-medium', meta.badgeClass)}>
                    <Icon className="h-3 w-3" />
                    {meta.label}
                  </Badge>
                )}
                <span className="text-sm font-medium text-foreground">
                  {formatPeriodSpan(r.periodStart, r.periodEnd)}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">{days}d</span>
                {r.isEstimated && (
                  <Badge
                    variant="secondary"
                    className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
                  >
                    Estimated
                  </Badge>
                )}
                {r.isArchived && (
                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                    Archived
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {company && (
                  <Link
                    to={`/asset/company/${encodeURIComponent(company.id)}`}
                    className="inline-flex items-center gap-1 hover:text-primary hover:underline"
                  >
                    <Building2 className="h-3 w-3" />
                    {company.name}
                  </Link>
                )}
                {r.meterId && <span className="tabular-nums">Meter: {r.meterId}</span>}
                {r.billUrl && (
                  <MediaDocumentLink
                    href={r.billUrl}
                    name={r.billName || 'Bill PDF'}
                    className="text-xs"
                  />
                )}
                {r.notes && <span className="truncate max-w-md">{r.notes}</span>}
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div className="text-right tabular-nums">
                <div className="text-sm font-semibold text-foreground">
                  {formatUsageNumber(r.usageAmount)} {unitLabel}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {formatUsageNumber(daily)} {unitLabel}/day
                </div>
              </div>

              {r.billAmount && (
                <div className="text-right tabular-nums min-w-[78px]">
                  <div className="text-sm font-semibold text-foreground">
                    {formatForDisplay(r.billAmount, r.currency)}
                  </div>
                  {rate !== null && (
                    <div className="text-[11px] text-muted-foreground">
                      {formatUnitRate(rate, r.unit)}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Edit ${meta.label} reading`}
                  onClick={() => onEdit(r)}
                >
                  <Edit className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={r.isArchived ? `Restore ${meta.label} reading` : `Archive ${meta.label} reading`}
                  onClick={() => onToggleArchive(r)}
                  disabled={isBusy}
                >
                  {r.isArchived ? (
                    <ArchiveRestore className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  aria-label={`Delete ${meta.label} reading`}
                  onClick={() => onDelete(r)}
                  disabled={isBusy}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
