import type { UtilityReading, UtilityType, UtilityUnit } from '@/lib/types';

export interface UtilityTypeMeta {
  id: UtilityType;
  label: string;
  defaultUnit: UtilityUnit;
  color: string;
  badgeClass: string;
}

export const UTILITY_TYPE_META: Record<UtilityType, UtilityTypeMeta> = {
  electric: {
    id: 'electric',
    label: 'Electric',
    defaultUnit: 'kWh',
    color: '#0ea5e9',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  gas: {
    id: 'gas',
    label: 'Gas',
    defaultUnit: 'therms',
    color: '#f97316',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
  },
  water: {
    id: 'water',
    label: 'Water',
    defaultUnit: 'gallons',
    color: '#06b6d4',
    badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
  },
  sewer: {
    id: 'sewer',
    label: 'Sewer',
    defaultUnit: 'gallons',
    color: '#6366f1',
    badgeClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  },
  propane: {
    id: 'propane',
    label: 'Propane',
    defaultUnit: 'gallons',
    color: '#eab308',
    badgeClass: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300 border-yellow-500/30',
  },
  oil: {
    id: 'oil',
    label: 'Heating Oil',
    defaultUnit: 'gallons',
    color: '#8b5cf6',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  solar: {
    id: 'solar',
    label: 'Solar',
    defaultUnit: 'kWh',
    color: '#10b981',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  other: {
    id: 'other',
    label: 'Other',
    defaultUnit: 'other',
    color: '#64748b',
    badgeClass: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  },
};

export const UTILITY_UNIT_LABELS: Record<UtilityUnit, string> = {
  kWh: 'kWh',
  therms: 'therms',
  CCF: 'CCF',
  MCF: 'MCF',
  gallons: 'gal',
  cu_ft: 'cu ft',
  liters: 'L',
  m3: 'm³',
  other: 'units',
};

const MS_PER_DAY = 86_400_000;

/** Parse MM/DD/YYYY or YYYY-MM-DD into a UTC midnight Date, or null if invalid. */
export function parseUtilityDate(value: string | undefined | null): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt : null;
  }
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (us) {
    const m = Number(us[1]);
    const d = Number(us[2]);
    const y = Number(us[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt : null;
  }
  return null;
}

function toUtcIso(dt: Date): string {
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function subtractMonthsUtc(dt: Date, months: number): Date {
  const total = dt.getUTCFullYear() * 12 + dt.getUTCMonth() - months;
  const y = Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(dt.getUTCDate(), maxDay)));
}

export function getBillingDays(periodStart: string, periodEnd: string): number {
  const start = parseUtilityDate(periodStart);
  const end = parseUtilityDate(periodEnd);
  if (!start || !end) return 1;
  const diff = Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
  return Math.max(1, diff);
}

export function getDailyUsage(reading: Pick<UtilityReading, 'usageAmount' | 'periodStart' | 'periodEnd'>): number {
  const days = getBillingDays(reading.periodStart, reading.periodEnd);
  return reading.usageAmount / days;
}

export function getEffectiveUnitRate(
  reading: Pick<UtilityReading, 'unitRate' | 'billAmount' | 'usageAmount'>,
): number | null {
  if (reading.unitRate) {
    const explicit = parseFloat(reading.unitRate);
    if (Number.isFinite(explicit) && explicit >= 0) return explicit;
  }
  if (reading.billAmount && reading.usageAmount > 0) {
    const total = parseFloat(reading.billAmount);
    if (Number.isFinite(total) && total >= 0) return total / reading.usageAmount;
  }
  return null;
}

function sortKey(reading: UtilityReading): string {
  const d = parseUtilityDate(reading.periodEnd);
  return d ? toUtcIso(d) : reading.periodEnd;
}

function round(v: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(v * factor) / factor;
}

function pctChange(current: number, baseline: number): number | null {
  if (baseline <= 0) return null;
  return round(((current - baseline) / baseline) * 100, 1);
}

function filterByRange(readings: UtilityReading[], rangeMonths: number | 'all', referenceDate?: Date): UtilityReading[] {
  if (rangeMonths === 'all') return readings;
  const now = referenceDate ?? new Date();
  const todayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const cutoff = subtractMonthsUtc(todayUtc, rangeMonths);
  const cutoffTime = cutoff.getTime();
  return readings.filter((r) => {
    const end = parseUtilityDate(r.periodEnd);
    return end ? end.getTime() >= cutoffTime : true;
  });
}

export interface UtilitySummary {
  utilityType: UtilityType;
  unit: UtilityUnit;
  readingCount: number;
  totalUsage: number;
  totalDays: number;
  avgDailyUsage: number;
  totalCost: number;
  hasCost: boolean;
  currency?: string;
  effectiveUnitRate: number | null;
  latest: UtilityReading;
  latestDays: number;
  latestDailyUsage: number;
  priorPeriodDailyPct: number | null;
  yoyDailyPct: number | null;
  isSpike: boolean;
}

export function summarizeUtilityReadings(
  readings: UtilityReading[],
  utilityType: UtilityType,
  rangeMonths: number | 'all' = 12,
  referenceDate?: Date,
): UtilitySummary | null {
  const active = readings
    .filter((r) => !r.isArchived && r.utilityType === utilityType)
    .sort((a, b) => sortKey(b).localeCompare(sortKey(a)) || b.id.localeCompare(a.id));

  if (active.length === 0) return null;

  const latest = active[0];
  const unit = latest.unit;
  const latestDays = getBillingDays(latest.periodStart, latest.periodEnd);
  const latestDailyUsage = latest.usageAmount / latestDays;

  const inRange = filterByRange(active, rangeMonths, referenceDate);
  let totalUsage = 0;
  let totalDays = 0;
  let totalCost = 0;
  let hasCost = false;
  let currency: string | undefined = latest.currency;
  let costUsage = 0;
  let sameCurrency = true;

  for (const r of inRange) {
    if (r.billAmount) {
      const amount = parseFloat(r.billAmount);
      if (Number.isFinite(amount)) {
        if (!hasCost) {
          currency = r.currency;
        } else if (r.currency !== currency) {
          sameCurrency = false;
        }
        hasCost = true;
        totalCost += amount;
        if (r.unit === unit) {
          costUsage += r.usageAmount;
        }
      }
    }
    if (r.unit === unit) {
      totalUsage += r.usageAmount;
      totalDays += getBillingDays(r.periodStart, r.periodEnd);
    }
  }

  const sameUnit = active.filter((r) => r.unit === unit);
  const priorPeriodDailyPct = sameUnit.length > 1
    ? pctChange(latestDailyUsage, getDailyUsage(sameUnit[1]))
    : null;

  const latestEndDate = parseUtilityDate(latest.periodEnd);
  let yoyDailyPct: number | null = null;
  if (latestEndDate && sameUnit.length > 1) {
    const target = subtractMonthsUtc(latestEndDate, 12);
    let bestDiff = Infinity;
    let bestCand: UtilityReading | null = null;
    for (let i = 1; i < sameUnit.length; i++) {
      const candEnd = parseUtilityDate(sameUnit[i].periodEnd);
      if (!candEnd) continue;
      const diff = Math.abs(Math.round((candEnd.getTime() - target.getTime()) / MS_PER_DAY));
      if (diff <= 45 && diff < bestDiff) {
        bestDiff = diff;
        bestCand = sameUnit[i];
      }
    }
    if (bestCand) {
      yoyDailyPct = pctChange(latestDailyUsage, getDailyUsage(bestCand));
    }
  }

  const priorThree = sameUnit.slice(1, 4);
  const priorThreeAvg = priorThree.length > 0
    ? priorThree.reduce((sum, r) => sum + getDailyUsage(r), 0) / priorThree.length
    : 0;
  const vsThreePct = priorThreeAvg > 0 ? pctChange(latestDailyUsage, priorThreeAvg) : null;
  const isSpike =
    (yoyDailyPct !== null && yoyDailyPct >= 25) ||
    (vsThreePct !== null && vsThreePct >= 25);

  const avgDailyUsage = totalDays > 0 ? round(totalUsage / totalDays, 2) : 0;
  const effectiveUnitRate = hasCost && sameCurrency && costUsage > 0
    ? round(totalCost / costUsage, 4)
    : getEffectiveUnitRate(latest);

  return {
    utilityType,
    unit,
    readingCount: inRange.length,
    totalUsage: round(totalUsage, 2),
    totalDays,
    avgDailyUsage,
    totalCost: round(totalCost, 2),
    hasCost,
    currency: sameCurrency ? currency : undefined,
    effectiveUnitRate,
    latest,
    latestDays,
    latestDailyUsage: round(latestDailyUsage, 2),
    priorPeriodDailyPct,
    yoyDailyPct,
    isSpike,
  };
}

export interface UtilityChartPoint {
  id: string;
  label: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  days: number;
  totalUsage: number;
  dailyUsage: number;
  billAmount: number | null;
  currency?: string;
  unitRate: number | null;
  isEstimated: boolean;
  unit: UtilityUnit;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function buildUtilityChartData(
  readings: UtilityReading[],
  utilityType: UtilityType,
  rangeMonths: number | 'all' = 12,
  referenceDate?: Date,
): UtilityChartPoint[] {
  const active = readings
    .filter((r) => !r.isArchived && r.utilityType === utilityType)
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)) || a.id.localeCompare(b.id));

  if (active.length === 0) return [];

  const primaryUnit = active[active.length - 1].unit;
  const sameUnit = active.filter((r) => r.unit === primaryUnit);
  const inRange = filterByRange(sameUnit, rangeMonths, referenceDate);

  return inRange.map((r) => {
    const endDt = parseUtilityDate(r.periodEnd);
    const label = endDt
      ? `${MONTH_SHORT[endDt.getUTCMonth()]} '${String(endDt.getUTCFullYear()).slice(2)}`
      : r.periodEnd;
    const days = getBillingDays(r.periodStart, r.periodEnd);
    const parsedBill = r.billAmount ? parseFloat(r.billAmount) : NaN;
    return {
      id: r.id,
      label,
      periodLabel: formatPeriodSpan(r.periodStart, r.periodEnd),
      periodStart: r.periodStart,
      periodEnd: r.periodEnd,
      days,
      totalUsage: round(r.usageAmount, 2),
      dailyUsage: round(r.usageAmount / days, 2),
      billAmount: Number.isFinite(parsedBill) ? round(parsedBill, 2) : null,
      currency: r.currency,
      unitRate: getEffectiveUnitRate(r),
      isEstimated: !!r.isEstimated,
      unit: r.unit,
    };
  });
}

export function formatUsageNumber(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: value >= 100 ? 1 : 2 });
}

export function formatUnitRate(rate: number, unit: UtilityUnit): string {
  const formatted = rate.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return `${formatted}/${UTILITY_UNIT_LABELS[unit]}`;
}

export function formatPeriodSpan(periodStart: string, periodEnd: string): string {
  const start = parseUtilityDate(periodStart);
  const end = parseUtilityDate(periodEnd);
  if (!start || !end) return `${periodStart} – ${periodEnd}`;
  const fmt = (d: Date) => `${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  const fmtShort = (d: Date) => `${MONTH_SHORT[d.getUTCMonth()]} ${d.getUTCDate()}`;
  if (start.getUTCFullYear() === end.getUTCFullYear()) {
    return `${fmtShort(start)} – ${fmt(end)}`;
  }
  return `${fmt(start)} – ${fmt(end)}`;
}

export function formatDeltaPct(pct: number | null): string | null {
  if (pct === null) return null;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}
