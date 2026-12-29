/**
 * MobileUtilitiesWorkspace - Flush hairline mobile workspace for Utilities (< 1024px)
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Bot,
  Building2,
  ChevronRight,
  Plus,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MediaDocumentLink } from '@/components/MediaDisplay';
import { getUtilityIcon } from '@/components/utilities/utilityIcon';
import { UtilityReadingDialog } from '@/components/utilities/UtilityReadingDialog';
import { UtilityTrendChart, type UtilityRangeMonths } from '@/components/utilities/UtilityTrendChart';
import { useCompanies } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import { useUtilityReadings } from '@/hooks/useUtilityReadings';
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

function sortByPeriodDesc(a: UtilityReading, b: UtilityReading): number {
  const da = parseUtilityDate(a.periodEnd)?.getTime() ?? 0;
  const db = parseUtilityDate(b.periodEnd)?.getTime() ?? 0;
  return db - da || b.id.localeCompare(a.id);
}

function deltaToneClass(pct: number | null, utilityType: UtilityType): string {
  if (pct === null || Math.abs(pct) < 1) return 'text-muted-foreground';
  const isGood = utilityType === 'solar' ? pct > 0 : pct < 0;
  return isGood
    ? 'text-emerald-600 dark:text-emerald-400'
    : pct >= 25 && utilityType !== 'solar'
      ? 'text-destructive'
      : 'text-amber-600 dark:text-amber-400';
}

interface MobileUtilitiesWorkspaceProps {
  scrollTarget?: string;
}

export function MobileUtilitiesWorkspace({ scrollTarget }: MobileUtilitiesWorkspaceProps) {
  const { data: readings = [], isLoading } = useUtilityReadings();
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();

  const [selectedType, setSelectedType] = useState<UtilityType | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [rangeMonths, setRangeMonths] = useState<UtilityRangeMonths>(12);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingReading, setEditingReading] = useState<UtilityReading | undefined>();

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

  const activeSummaries = useMemo(
    () =>
      UTILITY_TYPES.map((t) => summarizeUtilityReadings(activeReadings, t, rangeMonths)).filter(
        (s): s is NonNullable<typeof s> => s !== null,
      ),
    [activeReadings, rangeMonths],
  );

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

  return (
    <section className="flex flex-col flex-1 min-w-0">
      {/* Compact flush toolbar */}
      <div className="px-3 py-2.5 border-b border-border bg-card/75 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {effectiveType !== 'all' && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                aria-label="Back to all utilities"
                onClick={() => setSelectedType('all')}
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
            )}
            <h2 className="text-sm font-semibold text-foreground truncate">
              {effectiveType === 'all' ? 'Utilities' : UTILITY_TYPE_META[effectiveType].label}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(archivedReadings.length > 0 || showArchived) && (
              <Button
                type="button"
                variant={showArchived ? 'secondary' : 'outline'}
                size="sm"
                className="h-8 px-2 text-xs"
                onClick={() => setShowArchived((v) => !v)}
              >
                <Archive className="h-3.5 w-3.5" />
              </Button>
            )}
            <Button type="button" size="sm" className="h-8 gap-1 text-xs" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" />
              Log Bill
            </Button>
          </div>
        </div>

        {typeCounts.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedType('all')}
              className={cn(
                'h-6 px-2.5 rounded-full text-[11px] font-medium border shrink-0 transition-colors',
                effectiveType === 'all'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background/60 text-muted-foreground border-border',
              )}
            >
              All ({viewReadings.length})
            </button>
            {typeCounts.map(({ type, count }) => {
              const meta = UTILITY_TYPE_META[type];
              const isSelected = effectiveType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setSelectedType(type)}
                  className={cn(
                    'h-6 px-2.5 rounded-full text-[11px] font-medium border shrink-0 transition-colors',
                    isSelected
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background/60 text-muted-foreground border-border',
                  )}
                >
                  {meta.label} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Content */}
      <div className="flex-1">
        {isLoading ? (
          <div className="p-3 space-y-2.5">
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-44 rounded-xl" />
          </div>
        ) : readings.length === 0 ? (
          <div className="m-3 rounded-xl border border-dashed border-border bg-card/50 p-6 text-center space-y-3">
            <div className="mx-auto h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Zap className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">Track home utilities</h3>
              <p className="text-xs text-muted-foreground">
                Log electric, gas, water, or solar bills to spot usage trends and spikes. Agent/Plop drafts arrive in Drafts Inbox.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5 mr-1" />
                Log First Bill
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link to="/household?tab=drafts">
                  <Bot className="h-3.5 w-3.5 mr-1" />
                  Drafts Inbox
                </Link>
              </Button>
            </div>
          </div>
        ) : viewReadings.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs text-muted-foreground">
              {showArchived ? 'No archived utility bills.' : 'No active utility bills yet.'}
            </p>
            {showArchived && (
              <Button variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                View Active
              </Button>
            )}
          </div>
        ) : (
          <>
            {effectiveType === 'all' && !showArchived && (
              <div className="divide-y divide-border border-b border-border bg-card/50">
                {activeSummaries.map((s) => {
                  const meta = UTILITY_TYPE_META[s.utilityType];
                  const Icon = getUtilityIcon(s.utilityType);
                  const unitLabel = UTILITY_UNIT_LABELS[s.unit];
                  const yoyDelta = formatDeltaPct(s.yoyDailyPct);
                  const priorDelta = formatDeltaPct(s.priorPeriodDailyPct);
                  return (
                    <button
                      key={s.utilityType}
                      type="button"
                      onClick={() => setSelectedType(s.utilityType)}
                      className="w-full px-3 py-3 flex items-center gap-3 text-left active:bg-muted/60"
                    >
                      <div
                        className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${meta.color}20`, color: meta.color }}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-foreground">{meta.label}</span>
                          {s.isSpike && (
                            <Badge variant="destructive" className="text-[10px] px-1 py-0">
                              Spike
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate tabular-nums">
                          {formatUsageNumber(s.latestDailyUsage)} {unitLabel}/day
                          {yoyDelta
                            ? ` · ${yoyDelta} YoY`
                            : priorDelta
                              ? ` · ${priorDelta} prior`
                              : ''}
                        </p>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        {s.hasCost ? (
                          <div className="text-xs font-semibold text-foreground">
                            {formatForDisplay(s.totalCost, s.currency)}
                          </div>
                        ) : null}
                        <div className="text-[11px] text-muted-foreground">
                          {s.readingCount} {s.readingCount === 1 ? 'bill' : 'bills'}
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}

            {effectiveType !== 'all' && !showArchived && selectedSummary && (
              <div className="p-3 space-y-3 border-b border-border bg-card/40">
                {selectedSummary.isSpike && (
                  <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 flex items-start gap-2 text-xs text-destructive">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>Usage spike: ≥25% higher daily avg than last year or prior 3 bills.</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-border bg-card/75 p-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Latest Daily</p>
                    <p className="text-lg font-bold tabular-nums text-foreground">
                      {formatUsageNumber(selectedSummary.latestDailyUsage)}{' '}
                      <span className="text-[11px] font-normal text-muted-foreground">
                        {UTILITY_UNIT_LABELS[selectedSummary.unit]}/d
                      </span>
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-card/75 p-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">vs. Last Year</p>
                    <p
                      className={cn(
                        'text-lg font-bold tabular-nums',
                        deltaToneClass(selectedSummary.yoyDailyPct, selectedSummary.utilityType),
                      )}
                    >
                      {formatDeltaPct(selectedSummary.yoyDailyPct) ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-card/75 p-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">vs. Prior</p>
                    <p
                      className={cn(
                        'text-lg font-bold tabular-nums',
                        deltaToneClass(selectedSummary.priorPeriodDailyPct, selectedSummary.utilityType),
                      )}
                    >
                      {formatDeltaPct(selectedSummary.priorPeriodDailyPct) ?? '—'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-card/75 p-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      {rangeMonths === 'all' ? 'All-Time' : `${rangeMonths}M`} Spend
                    </p>
                    <p className="text-lg font-bold tabular-nums text-foreground">
                      {selectedSummary.hasCost
                        ? formatForDisplay(selectedSummary.totalCost, selectedSummary.currency)
                        : '—'}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-card/75 p-3">
                  <UtilityTrendChart
                    readings={activeReadings}
                    utilityType={selectedSummary.utilityType}
                    rangeMonths={rangeMonths}
                    onRangeChange={setRangeMonths}
                    onSelectReading={openEditById}
                    height={190}
                  />
                </div>
              </div>
            )}

            <div className="px-3 py-2 border-b border-border bg-muted/20 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {showArchived ? 'Archived Bills' : effectiveType === 'all' ? 'Recent Bills' : 'Bill History'}
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">{visibleRows.length}</span>
            </div>

            <div className="divide-y divide-border bg-card/40">
              {visibleRows.map((r) => {
                const meta = UTILITY_TYPE_META[r.utilityType];
                const Icon = getUtilityIcon(r.utilityType);
                const days = getBillingDays(r.periodStart, r.periodEnd);
                const daily = getDailyUsage(r);
                const rate = getEffectiveUnitRate(r);
                const unitLabel = UTILITY_UNIT_LABELS[r.unit];
                const company = r.companyId ? companyById.get(r.companyId) : undefined;

                return (
                  <div
                    key={r.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openEdit(r)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openEdit(r);
                      }
                    }}
                    className="w-full px-3 py-2.5 flex items-start justify-between gap-3 text-left cursor-pointer active:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {effectiveType === 'all' && (
                          <Badge variant="outline" className={cn('text-[10px] px-1.5 py-0 gap-1', meta.badgeClass)}>
                            <Icon className="h-2.5 w-2.5" />
                            {meta.label}
                          </Badge>
                        )}
                        <span className="text-xs font-medium text-foreground">
                          {formatPeriodSpan(r.periodStart, r.periodEnd)}
                        </span>
                        <span className="text-[11px] text-muted-foreground tabular-nums">{days}d</span>
                        {r.isEstimated && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] px-1 py-0 bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200"
                          >
                            Est.
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
                        {company && (
                          <span className="inline-flex items-center gap-1 truncate max-w-[160px]">
                            <Building2 className="h-2.5 w-2.5 shrink-0" />
                            {company.name}
                          </span>
                        )}
                        {r.billUrl && (
                          <span onClick={(e) => e.stopPropagation()}>
                            <MediaDocumentLink
                              href={r.billUrl}
                              name={r.billName || 'Bill'}
                              className="text-[11px]"
                            />
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right tabular-nums shrink-0">
                      <div className="text-xs font-semibold text-foreground">
                        {formatUsageNumber(r.usageAmount)} {unitLabel}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatUsageNumber(daily)}/day
                      </div>
                      {r.billAmount && (
                        <div className="text-[11px] font-medium text-foreground">
                          {formatForDisplay(r.billAmount, r.currency)}
                          {rate !== null ? ` · ${formatUnitRate(rate, r.unit)}` : ''}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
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
    </section>
  );
}
