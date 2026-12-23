import { describe, expect, it } from 'vitest';
import { resolveMaintenanceDueStatus } from '@/hooks/useMaintenance';
import type { MaintenanceSchedule } from '@/lib/types';

function formatIsoDaysFromToday(offsetDays: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const baseSchedule: MaintenanceSchedule = {
  id: 'm-1',
  description: 'Rabies',
  frequency: 3,
  frequencyUnit: 'years',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

describe('resolveMaintenanceDueStatus for pet care schedules', () => {
  it('uses a 30-day due-soon window when petId is set', () => {
    const dueIn20 = formatIsoDaysFromToday(20);
    const petStatus = resolveMaintenanceDueStatus({
      ...baseSchedule,
      petId: 'pet-1',
      careType: 'vaccine',
      nextDueDate: dueIn20,
    });
    const homeStatus = resolveMaintenanceDueStatus({
      ...baseSchedule,
      homeFeature: 'HVAC',
      nextDueDate: dueIn20,
    });

    expect(petStatus.overdue).toBe(false);
    expect(petStatus.dueSoon).toBe(true);
    expect(homeStatus.overdue).toBe(false);
    expect(homeStatus.dueSoon).toBe(false);
  });

  it('marks pet care past 30 days as not due soon and past today as overdue', () => {
    const dueIn35 = formatIsoDaysFromToday(35);
    const pastDue = formatIsoDaysFromToday(-3);

    expect(
      resolveMaintenanceDueStatus({
        ...baseSchedule,
        petId: 'pet-1',
        careType: 'prescription',
        nextDueDate: dueIn35,
      }).dueSoon,
    ).toBe(false);

    const overdueStatus = resolveMaintenanceDueStatus({
      ...baseSchedule,
      petId: 'pet-1',
      careType: 'vaccine',
      nextDueDate: pastDue,
    });
    expect(overdueStatus.overdue).toBe(true);
    expect(overdueStatus.dueSoon).toBe(false);
  });

  it('still honors an explicit dueSoonDays override', () => {
    const dueIn20 = formatIsoDaysFromToday(20);
    const status = resolveMaintenanceDueStatus(
      {
        ...baseSchedule,
        petId: 'pet-1',
        careType: 'care',
        nextDueDate: dueIn20,
      },
      undefined,
      undefined,
      7,
    );
    expect(status.dueSoon).toBe(false);
  });
});
