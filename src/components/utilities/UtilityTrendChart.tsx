import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCurrency } from '@/hooks/useCurrency';
import { getCurrency } from '@/lib/currency';
import type { UtilityReading, UtilityType } from '@/lib/types';
import {
  UTILITY_TYPE_META,
  UTILITY_UNIT_LABELS,
  buildUtilityChartData,
  formatUnitRate,
  formatUsageNumber,
  type UtilityChartPoint,
} from '@/lib/utilityAnalytics';
import { cn } from '@/lib/utils';

export type UtilityRangeMonths = 6 | 12 | 24 | 'all';
type UtilityChartMetric = 'daily' | 'total' | 'cost';

interface UtilityTrendChartProps {
  readings: UtilityReading[];
  utilityType: UtilityType;
  rangeMonths: UtilityRangeMonths;
  onRangeChange: (range: UtilityRangeMonths) => void;
  onSelectReading?: (id: string) => void;
  height?: number;
}

const RANGES: { value: UtilityRangeMonths; label: string }[] = [
  { value: 6, label: '6M' },
  { value: 12, label: '12M' },
  { value: 24, label: '24M' },
  { value: 'all', label: 'All' },
];

export function UtilityTrendChart({
  readings,
  utilityType,
  rangeMonths,
  onRangeChange,
  onSelectReading,
  height = 240,
}: UtilityTrendChartProps) {
  const { formatForDisplay } = useCurrency();
  const [metric, setMetric] = useState<UtilityChartMetric>('daily');

  const data = useMemo(
    () => buildUtilityChartData(readings, utilityType, rangeMonths),
    [readings, utilityType, rangeMonths],
  );

  const hasCost = useMemo(() => data.some((d) => d.billAmount !== null), [data]);
  const hasEstimated = useMemo(() => data.some((d) => d.isEstimated), [data]);
  const meta = UTILITY_TYPE_META[utilityType];
  const chartCurrency = getCurrency(data.find((d) => d.currency)?.currency ?? 'USD');

  useEffect(() => {
    if (metric === 'cost' && !hasCost) {
      setMetric('daily');
    }
  }, [metric, hasCost]);

  const activeMetric: UtilityChartMetric = metric === 'cost' && !hasCost ? 'daily' : metric;
  const dataKey = activeMetric === 'daily' ? 'dailyUsage' : activeMetric === 'total' ? 'totalUsage' : 'billAmount';
  const unitLabel = data[0] ? UTILITY_UNIT_LABELS[data[0].unit] : UTILITY_UNIT_LABELS[meta.defaultUnit];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
          {([
            { id: 'daily', label: 'Daily Avg' },
            { id: 'total', label: 'Total Usage' },
            ...(hasCost ? [{ id: 'cost', label: 'Bill Cost' }] : []),
          ] as { id: UtilityChartMetric; label: string }[]).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMetric(opt.id)}
              className={cn(
                'px-2.5 py-1 text-xs font-medium rounded-md transition-colors',
                activeMetric === opt.id
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
          {RANGES.map((r) => (
            <button
              key={String(r.value)}
              type="button"
              onClick={() => onRangeChange(r.value)}
              className={cn(
                'px-2 py-1 text-[11px] font-medium rounded-md transition-colors',
                rangeMonths === r.value
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {data.length === 0 ? (
        <div
          className="flex items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground"
          style={{ height }}
        >
          No {meta.label.toLowerCase()} readings in this range.
        </div>
      ) : (
        <>
          <div style={{ width: '100%', height }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/60" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11 }}
                  className="fill-muted-foreground"
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={48}
                  tick={{ fontSize: 11 }}
                  className="fill-muted-foreground"
                  tickFormatter={(v: number) => {
                    if (activeMetric !== 'cost') return formatUsageNumber(v);
                    const rounded = Math.round(v).toLocaleString('en-US');
                    if (!chartCurrency) return rounded;
                    return chartCurrency.symbolPosition === 'before'
                      ? `${chartCurrency.symbol}${rounded}`
                      : `${rounded} ${chartCurrency.symbol}`;
                  }}
                />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--muted) / 0.4)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const point = payload[0].payload as UtilityChartPoint;
                    return (
                      <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg space-y-1 min-w-[180px]">
                        <div className="font-semibold text-foreground flex items-center justify-between gap-2">
                          <span>{point.periodLabel}</span>
                          {point.isEstimated && (
                            <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                              Est.
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">{point.days} billing days</p>
                        <div className="pt-1 border-t border-border/60 space-y-0.5 tabular-nums">
                          <div className="flex justify-between gap-3">
                            <span className="text-muted-foreground">Usage</span>
                            <span className="font-medium text-foreground">
                              {formatUsageNumber(point.totalUsage)} {UTILITY_UNIT_LABELS[point.unit]}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3">
                            <span className="text-muted-foreground">Daily avg</span>
                            <span className="font-medium text-foreground">
                              {formatUsageNumber(point.dailyUsage)} {UTILITY_UNIT_LABELS[point.unit]}/day
                            </span>
                          </div>
                          {point.billAmount !== null && (
                            <div className="flex justify-between gap-3">
                              <span className="text-muted-foreground">Bill</span>
                              <span className="font-medium text-foreground">
                                {formatForDisplay(point.billAmount, point.currency)}
                              </span>
                            </div>
                          )}
                          {point.unitRate !== null && (
                            <div className="flex justify-between gap-3">
                              <span className="text-muted-foreground">Rate</span>
                              <span className="font-medium text-foreground">
                                {formatUnitRate(point.unitRate, point.unit)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey={dataKey}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                  onClick={(entry) => {
                    const id = (entry as { payload?: UtilityChartPoint })?.payload?.id;
                    if (id && onSelectReading) onSelectReading(id);
                  }}
                  className={onSelectReading ? 'cursor-pointer' : undefined}
                >
                  {data.map((point) => (
                    <Cell
                      key={point.id}
                      fill={meta.color}
                      fillOpacity={point.isEstimated ? 0.4 : 0.9}
                      stroke={point.isEstimated ? meta.color : undefined}
                      strokeDasharray={point.isEstimated ? '3 2' : undefined}
                      strokeWidth={point.isEstimated ? 1.5 : 0}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span>
              {activeMetric === 'daily'
                ? `${unitLabel}/day (normalized by billing period length)`
                : activeMetric === 'total'
                  ? `Total ${unitLabel} per billing period`
                  : 'Total bill cost per billing period'}
            </span>
            {hasEstimated && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-[2px] border border-dashed"
                  style={{ backgroundColor: `${meta.color}66`, borderColor: meta.color }}
                />
                Faded bars = estimated reading
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
