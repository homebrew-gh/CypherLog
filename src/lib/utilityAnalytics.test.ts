import { describe, expect, it } from 'vitest';
import type { UtilityReading } from '@/lib/types';
import {
  buildUtilityChartData,
  formatDeltaPct,
  formatPeriodSpan,
  getBillingDays,
  getDailyUsage,
  getEffectiveUnitRate,
  parseUtilityDate,
  summarizeUtilityReadings,
} from '@/lib/utilityAnalytics';

function makeReading(overrides: Partial<UtilityReading> = {}): UtilityReading {
  return {
    id: overrides.id ?? 'r1',
    utilityType: overrides.utilityType ?? 'electric',
    periodStart: overrides.periodStart ?? '11/01/2026',
    periodEnd: overrides.periodEnd ?? '12/01/2026',
    usageAmount: overrides.usageAmount ?? 900,
    unit: overrides.unit ?? 'kWh',
    billAmount: overrides.billAmount,
    currency: overrides.currency ?? 'USD',
    unitRate: overrides.unitRate,
    isEstimated: overrides.isEstimated,
    isArchived: overrides.isArchived,
    pubkey: 'owner',
    createdAt: 0,
    ...overrides,
  };
}

describe('utilityAnalytics', () => {
  it('parses both MM/DD/YYYY and YYYY-MM-DD dates strictly', () => {
    expect(parseUtilityDate('12/15/2026')?.toISOString().slice(0, 10)).toBe('2026-12-15');
    expect(parseUtilityDate('2026-12-15')?.toISOString().slice(0, 10)).toBe('2026-12-15');
    expect(parseUtilityDate('02/30/2026')).toBeNull();
    expect(parseUtilityDate('')).toBeNull();
  });

  it('computes billing days (minimum 1) and daily usage averages', () => {
    expect(getBillingDays('11/01/2026', '12/01/2026')).toBe(30);
    expect(getBillingDays('12/01/2026', '12/01/2026')).toBe(1);
    expect(getDailyUsage(makeReading({ periodStart: '11/01/2026', periodEnd: '12/01/2026', usageAmount: 900 }))).toBe(30);
  });

  it('prefers explicit unit rate and falls back to billAmount / usageAmount', () => {
    expect(getEffectiveUnitRate({ unitRate: '0.185', billAmount: '100', usageAmount: 1000 })).toBeCloseTo(0.185);
    expect(getEffectiveUnitRate({ billAmount: '150.00', usageAmount: 750 })).toBeCloseTo(0.2);
    expect(getEffectiveUnitRate({ billAmount: '150.00', usageAmount: 0 })).toBeNull();
    expect(getEffectiveUnitRate({ usageAmount: 500 })).toBeNull();
  });

  it('summarizes totals, YoY and prior-period deltas, and spike detection', () => {
    const ref = new Date(Date.UTC(2026, 11, 15));
    const readings = [
      // Last year: 600 kWh / 30d = 20 kWh/day
      makeReading({ id: 'yoy', periodStart: '11/01/2025', periodEnd: '12/01/2025', usageAmount: 600, billAmount: '90.00' }),
      // Prior period: 750 kWh / 30d = 25 kWh/day
      makeReading({ id: 'prev', periodStart: '10/02/2026', periodEnd: '11/01/2026', usageAmount: 750, billAmount: '120.00' }),
      // Latest period: 900 kWh / 30d = 30 kWh/day (+20% vs prior, +50% YoY -> spike!)
      makeReading({ id: 'curr', periodStart: '11/01/2026', periodEnd: '12/01/2026', usageAmount: 900, billAmount: '150.00' }),
      // Archived reading should be ignored completely
      makeReading({ id: 'arch', periodStart: '11/15/2026', periodEnd: '12/15/2026', usageAmount: 9999, billAmount: '999.00', isArchived: true }),
    ];

    const summary = summarizeUtilityReadings(readings, 'electric', 12, ref);
    expect(summary).not.toBeNull();
    expect(summary!.latest.id).toBe('curr');
    expect(summary!.readingCount).toBe(2); // prev + curr fall inside 12m window from 2026-12-15
    expect(summary!.totalUsage).toBe(1650);
    expect(summary!.totalDays).toBe(60);
    expect(summary!.avgDailyUsage).toBe(27.5);
    expect(summary!.totalCost).toBe(270);
    expect(summary!.currency).toBe('USD');
    expect(summary!.effectiveUnitRate).toBeCloseTo(270 / 1650, 4);
    expect(summary!.priorPeriodDailyPct).toBe(20);
    expect(summary!.yoyDailyPct).toBe(50);
    expect(summary!.isSpike).toBe(true);
  });

  it('does not flag a spike when usage is steady or lower', () => {
    const ref = new Date(Date.UTC(2026, 11, 15));
    const readings = [
      makeReading({ id: 'yoy', periodStart: '11/01/2025', periodEnd: '12/01/2025', usageAmount: 600 }),
      makeReading({ id: 'prev', periodStart: '10/02/2026', periodEnd: '11/01/2026', usageAmount: 600 }),
      makeReading({ id: 'curr', periodStart: '11/01/2026', periodEnd: '12/01/2026', usageAmount: 630 }),
    ];
    const summary = summarizeUtilityReadings(readings, 'electric', 12, ref);
    expect(summary!.priorPeriodDailyPct).toBe(5);
    expect(summary!.yoyDailyPct).toBe(5);
    expect(summary!.isSpike).toBe(false);
  });

  it('builds chart points in chronological order matching the primary unit', () => {
    const ref = new Date(Date.UTC(2026, 11, 15));
    const readings = [
      makeReading({ id: 'r2', periodStart: '11/01/2026', periodEnd: '12/01/2026', usageAmount: 900, billAmount: '150.00', isEstimated: true }),
      makeReading({ id: 'r1', periodStart: '10/02/2026', periodEnd: '11/01/2026', usageAmount: 750, billAmount: '120.00' }),
      makeReading({ id: 'mismatch', periodStart: '09/01/2026', periodEnd: '10/01/2026', usageAmount: 50, unit: 'therms' }),
    ];
    const points = buildUtilityChartData(readings, 'electric', 12, ref);
    expect(points.map((p) => p.id)).toEqual(['r1', 'r2']);
    expect(points[0].dailyUsage).toBe(25);
    expect(points[1].isEstimated).toBe(true);
    expect(points[1].billAmount).toBe(150);
  });

  it('formats period spans and percentage deltas cleanly', () => {
    expect(formatPeriodSpan('11/01/2026', '12/01/2026')).toBe('Nov 1 – Dec 1, 2026');
    expect(formatPeriodSpan('12/15/2025', '01/15/2026')).toBe('Dec 15, 2025 – Jan 15, 2026');
    expect(formatDeltaPct(12.34)).toBe('+12.3%');
    expect(formatDeltaPct(-8.5)).toBe('-8.5%');
    expect(formatDeltaPct(null)).toBeNull();
  });
});
