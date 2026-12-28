import { describe, expect, it } from 'vitest';
import {
  computeVehicleServiceSnapshot,
  formatElapsedAge,
  getVehicleServiceCategories,
  inferVehicleServiceCategories,
} from '@/lib/vehicleServiceCategories';
import type { MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

describe('getVehicleServiceCategories', () => {
  it('tailors core categories to vehicle type', () => {
    const carCore = getVehicleServiceCategories('Personal Vehicle')
      .filter((c) => c.core)
      .map((c) => c.id);
    expect(carCore).toEqual(['oil_change', 'tires', 'brakes', 'rotors', 'battery', 'tune_up']);

    const boatCore = getVehicleServiceCategories('Boat')
      .filter((c) => c.core)
      .map((c) => c.id);
    expect(boatCore).toContain('blades_impeller');
    expect(boatCore).not.toContain('tires');

    const motoCore = getVehicleServiceCategories('Motorcycle')
      .filter((c) => c.core)
      .map((c) => c.id);
    expect(motoCore).toContain('chain_belt');

    const planeCore = getVehicleServiceCategories('Plane')
      .filter((c) => c.core)
      .map((c) => c.id);
    expect(planeCore).toContain('inspection');

    const farmCore = getVehicleServiceCategories('Farm Machinery')
      .filter((c) => c.core)
      .map((c) => c.id);
    expect(farmCore).toContain('blades_impeller');
    expect(farmCore).toContain('fluids');
  });
});

describe('inferVehicleServiceCategories', () => {
  it('distinguishes tire rotation from new tires and supports multi-matches', () => {
    expect(inferVehicleServiceCategories('Tire rotation')).toEqual(['tire_rotation']);
    expect(inferVehicleServiceCategories('New tires & alignment')).toEqual(
      expect.arrayContaining(['tires', 'alignment']),
    );
    expect(inferVehicleServiceCategories('Front brake pads and rotors')).toEqual(
      expect.arrayContaining(['brakes', 'rotors']),
    );
  });

  it('avoids false positives on fluid, oil filter, and wiper blade wording', () => {
    expect(inferVehicleServiceCategories('Brake fluid flush')).toEqual(['fluids']);
    expect(inferVehicleServiceCategories('Oil and filter change')).toEqual(['oil_change']);
    expect(inferVehicleServiceCategories('Replaced wiper blades')).toEqual(['wipers']);
  });
});

describe('formatElapsedAge', () => {
  const now = new Date(2026, 11, 28); // Dec 28, 2026

  it('formats days, months, years, and future dates clearly', () => {
    expect(formatElapsedAge('12/28/2026', now)).toBe('Today');
    expect(formatElapsedAge('12/27/2026', now)).toBe('Yesterday');
    expect(formatElapsedAge('12/16/2026', now)).toBe('12 days ago');
    expect(formatElapsedAge('08/28/2026', now)).toBe('4 mo ago');
    expect(formatElapsedAge('12/28/2025', now)).toBe('1 yr ago');
    expect(formatElapsedAge('08/28/2024', now)).toBe('2 yrs 4 mo ago');
    expect(formatElapsedAge('01/15/2027', now)).toBe('01/15/2027');
  });
});

describe('computeVehicleServiceSnapshot', () => {
  const now = new Date(2026, 11, 28);
  const vehicle: Vehicle = {
    id: 'veh-1',
    vehicleType: 'Personal Vehicle',
    name: '2020 Subaru Outback',
    mileage: '62000',
    pubkey: 'owner-1',
    createdAt: 1700000000,
  };

  it('computes age and mileage delta from the newest completion and shares multi-tagged visits', () => {
    const schedules: MaintenanceSchedule[] = [
      {
        id: 'm-oil',
        vehicleId: 'veh-1',
        description: 'Oil Change',
        frequency: 6,
        frequencyUnit: 'months',
        serviceCategories: ['oil_change'],
        pubkey: 'owner-1',
        createdAt: 1700000001,
      },
      {
        id: 'm-brakes-rotors',
        vehicleId: 'veh-1',
        description: 'Full front brake job',
        isLogOnly: true,
        serviceCategories: ['brakes', 'rotors'],
        pubkey: 'owner-1',
        createdAt: 1700000002,
      },
      {
        id: 'm-old-keyword-brakes',
        vehicleId: 'veh-1',
        description: 'Brake pads replacement',
        isLogOnly: true,
        pubkey: 'owner-1',
        createdAt: 1700000000,
      },
      {
        id: 'm-archived-battery',
        vehicleId: 'veh-1',
        description: 'Battery replacement',
        isLogOnly: true,
        isArchived: true,
        pubkey: 'owner-1',
        createdAt: 1700000003,
      },
    ];

    const completions: MaintenanceCompletion[] = [
      {
        id: 'c-oil-old',
        maintenanceId: 'm-oil',
        completedDate: '01/10/2026',
        mileageAtCompletion: '52000',
        pubkey: 'owner-1',
        createdAt: 1700000010,
      },
      {
        id: 'c-oil-new',
        maintenanceId: 'm-oil',
        completedDate: '08/28/2026',
        mileageAtCompletion: '58000',
        receiptUrl: 'https://example.com/oil.pdf',
        pubkey: 'owner-1',
        createdAt: 1700000020,
      },
      {
        id: 'c-brakes-new',
        maintenanceId: 'm-brakes-rotors',
        completedDate: '12/16/2026',
        mileageAtCompletion: '61500',
        pubkey: 'owner-1',
        createdAt: 1700000030,
      },
      {
        id: 'c-brakes-old',
        maintenanceId: 'm-old-keyword-brakes',
        completedDate: '12/16/2026',
        mileageAtCompletion: '40000',
        pubkey: 'owner-1',
        createdAt: 1700000025,
      },
      {
        id: 'c-archived-bat',
        maintenanceId: 'm-archived-battery',
        completedDate: '12/20/2026',
        mileageAtCompletion: '61900',
        pubkey: 'owner-1',
        createdAt: 1700000040,
      },
    ];

    const rows = computeVehicleServiceSnapshot(vehicle, schedules, completions, now);
    const byId = new Map(rows.map((r) => [r.category.id, r]));

    const oil = byId.get('oil_change')!;
    expect(oil.ageLabel).toBe('4 mo ago');
    expect(oil.usageSince).toBe(4000);
    expect(oil.hasReceipt).toBe(true);
    expect(oil.lastCompletion?.id).toBe('c-oil-new');

    const brakes = byId.get('brakes')!;
    const rotors = byId.get('rotors')!;
    expect(brakes.lastCompletion?.id).toBe('c-brakes-new');
    expect(brakes.usageSince).toBe(500);
    expect(brakes.inferred).toBe(false);
    expect(rotors.lastCompletion?.id).toBe('c-brakes-new');
    expect(rotors.ageLabel).toBe('12 days ago');

    // Archived schedules must be excluded
    expect(byId.get('battery')?.lastCompletion).toBeNull();
  });

  it('uses keyword fallback when explicit tags are absent', () => {
    const schedules: MaintenanceSchedule[] = [
      {
        id: 'm-tire',
        vehicleId: 'veh-1',
        description: 'New tires installed',
        isLogOnly: true,
        pubkey: 'owner-1',
        createdAt: 1700000000,
      },
    ];
    const completions: MaintenanceCompletion[] = [
      {
        id: 'c-tire',
        maintenanceId: 'm-tire',
        completedDate: '12/28/2025',
        mileageAtCompletion: '50000',
        pubkey: 'owner-1',
        createdAt: 1700000001,
      },
    ];

    const rows = computeVehicleServiceSnapshot(vehicle, schedules, completions, now);
    const tires = rows.find((r) => r.category.id === 'tires')!;
    expect(tires.inferred).toBe(true);
    expect(tires.ageLabel).toBe('1 yr ago');
    expect(tires.usageSince).toBe(12000);
  });
});
