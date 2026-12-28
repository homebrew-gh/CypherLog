import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VehicleServiceSnapshotCard } from '@/components/vehicles/VehicleServiceSnapshotCard';
import type { MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

const mockVehicle: Vehicle = {
  id: 'veh-1',
  vehicleType: 'Personal Vehicle',
  name: '2020 Subaru Outback',
  mileage: '62000',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

function formatDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${mm}/${dd}/${d.getFullYear()}`;
}

describe('VehicleServiceSnapshotCard', () => {
  it('shows elapsed age, usage delta, handles row click, quick log, and Show all', () => {
    const onSelectEntry = vi.fn();
    const onQuickLogCategory = vi.fn();

    const date12DaysAgo = formatDaysAgo(12);
    const logOnlyTires: MaintenanceSchedule = {
      id: 'm-tires',
      vehicleId: 'veh-1',
      description: 'Tires',
      isLogOnly: true,
      serviceCategories: ['tires'],
      pubkey: 'owner-1',
      createdAt: 1700000000,
    };
    const recurringOil: MaintenanceSchedule = {
      id: 'm-oil',
      vehicleId: 'veh-1',
      description: 'Oil Change',
      frequency: 6,
      frequencyUnit: 'months',
      serviceCategories: ['oil_change'],
      pubkey: 'owner-1',
      createdAt: 1700000001,
    };
    const completions: MaintenanceCompletion[] = [
      {
        id: 'c-tires',
        maintenanceId: 'm-tires',
        completedDate: date12DaysAgo,
        mileageAtCompletion: '61000',
        receiptUrl: 'https://example.com/tires.pdf',
        pubkey: 'owner-1',
        createdAt: 1700000002,
      },
      {
        id: 'c-oil',
        maintenanceId: 'm-oil',
        completedDate: date12DaysAgo,
        mileageAtCompletion: '60000',
        pubkey: 'owner-1',
        createdAt: 1700000003,
      },
    ];

    render(
      <VehicleServiceSnapshotCard
        vehicle={mockVehicle}
        maintenance={[logOnlyTires, recurringOil]}
        completions={completions}
        onSelectEntry={onSelectEntry}
        onQuickLogCategory={onQuickLogCategory}
      />,
    );

    // Core logged rows display age + mileage delta
    expect(screen.getAllByText('12 days ago')).toHaveLength(2);
    expect(screen.getByText(new RegExp(`${date12DaysAgo}.*1,000 mi ago`))).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`${date12DaysAgo}.*2,000 mi ago`))).toBeInTheDocument();
    expect(screen.getByLabelText('Receipt attached')).toBeInTheDocument();

    // Clicking log-only row passes completion id; clicking recurring row passes null
    fireEvent.click(screen.getByText(new RegExp(`${date12DaysAgo}.*1,000 mi ago`)));
    expect(onSelectEntry).toHaveBeenCalledWith(logOnlyTires, 'c-tires');

    fireEvent.click(screen.getByText(new RegExp(`${date12DaysAgo}.*2,000 mi ago`)));
    expect(onSelectEntry).toHaveBeenCalledWith(recurringOil, null);

    // Clicking Log on an unlogged core row triggers quick log
    fireEvent.click(screen.getByRole('button', { name: 'Log Brake Pads' }));
    expect(onQuickLogCategory).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'brakes', defaultTitle: 'Brake Pads' }),
    );

    // Secondary categories are hidden until Show all is clicked
    expect(screen.queryByText('Wiper Blades')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show all/i }));
    expect(screen.getByText('Wiper Blades')).toBeInTheDocument();
  });
});
