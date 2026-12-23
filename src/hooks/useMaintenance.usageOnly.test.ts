import { describe, it, expect } from 'vitest';
import {
  formatScheduleInterval,
  formatUsageRemaining,
  resolveCombinedMaintenanceStatus,
} from './useMaintenance';
import type { MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

const baseVehicle: Vehicle = {
  id: 'v1',
  name: 'Outback',
  vehicleType: 'Personal Vehicle',
  mileage: '83000',
  pubkey: 'u1',
  createdAt: 1700000000,
};

const usageOnlySchedule: MaintenanceSchedule = {
  id: 'm1',
  vehicleId: 'v1',
  description: 'Transmission fluid',
  mileageInterval: 40000,
  intervalType: 'miles',
  pubkey: 'u1',
  createdAt: 1700000000,
};

const baselineCompletion: MaintenanceCompletion = {
  id: 'c1',
  maintenanceId: 'm1',
  completedDate: '01/15/2025',
  mileageAtCompletion: '45000',
  pubkey: 'u1',
  createdAt: 1700000100,
};

describe('formatScheduleInterval', () => {
  it('formats time-only, usage-only, combined, and log-only schedules', () => {
    expect(
      formatScheduleInterval({
        frequency: 6,
        frequencyUnit: 'months',
      }),
    ).toBe('Every 6 months');

    expect(
      formatScheduleInterval({
        mileageInterval: 40000,
        intervalType: 'miles',
      }),
    ).toBe('Every 40,000 miles');

    expect(
      formatScheduleInterval(
        {
          mileageInterval: 250,
          intervalType: 'hours',
        },
        { shortUsage: true },
      ),
    ).toBe('Every 250 hrs');

    expect(
      formatScheduleInterval(
        {
          frequency: 6,
          frequencyUnit: 'months',
          mileageInterval: 5000,
          intervalType: 'miles',
        },
        { shortUsage: true },
      ),
    ).toBe('Every 6 months / Every 5,000 mi');

    expect(
      formatScheduleInterval({
        isLogOnly: true,
        frequency: 6,
        frequencyUnit: 'months',
      }),
    ).toBe('Log only');

    expect(formatScheduleInterval({})).toBe('Log only');
  });
});

describe('resolveCombinedMaintenanceStatus (usage-only schedules)', () => {
  it('reports needs-baseline state when no completion reading is logged', () => {
    const status = resolveCombinedMaintenanceStatus(usageOnlySchedule, {
      vehicle: baseVehicle,
      completions: [],
    });

    expect(status.nextDue).toBeNull();
    expect(status.overdue).toBe(false);
    expect(status.dueSoon).toBe(false);
    expect(status.usage.hasUsageSchedule).toBe(true);
    expect(status.usage.nextDueReading).toBeNull();
    expect(formatUsageRemaining(status.usage)).toBeNull();
  });

  it('marks usage-only schedule due soon when within threshold', () => {
    const status = resolveCombinedMaintenanceStatus(usageOnlySchedule, {
      vehicle: { ...baseVehicle, mileage: '83000' },
      completions: [baselineCompletion],
    });

    expect(status.nextDue).toBeNull();
    expect(status.dueSoon).toBe(true);
    expect(status.overdue).toBe(false);
    expect(formatUsageRemaining(status.usage)).toBe('Due in 2,000 mi');
  });

  it('marks usage-only schedule overdue when past target reading', () => {
    const status = resolveCombinedMaintenanceStatus(usageOnlySchedule, {
      vehicle: { ...baseVehicle, mileage: '86000' },
      completions: [baselineCompletion],
    });

    expect(status.nextDue).toBeNull();
    expect(status.overdue).toBe(true);
    expect(formatUsageRemaining(status.usage)).toBe('Overdue by 1,000 mi');
  });
});
