import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import type { MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

const updateCompletionMock = vi.fn().mockResolvedValue('c1');
const deleteCompletionMock = vi.fn().mockResolvedValue(undefined);
const updateRecommendationStatusMock = vi.fn().mockResolvedValue('c1');
const updateMaintenanceMock = vi.fn().mockResolvedValue(undefined);
const deleteMaintenanceMock = vi.fn().mockResolvedValue(undefined);
const archiveMaintenanceMock = vi.fn().mockResolvedValue(undefined);
const completeMaintenanceMock = vi.fn().mockResolvedValue(true);

const mockVehicle: Vehicle = {
  id: 'veh-1',
  vehicleType: 'Car',
  name: '2020 Subaru Outback',
  mileage: '62000',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

let mockCompletions: MaintenanceCompletion[] = [];

vi.mock('@/hooks/useVehicles', () => ({
  useVehicleById: (id?: string) => (id === mockVehicle.id ? mockVehicle : undefined),
}));

vi.mock('@/hooks/useAppliances', () => ({
  useApplianceById: () => undefined,
}));

vi.mock('@/hooks/usePets', () => ({
  usePetById: () => undefined,
}));

vi.mock('@/hooks/useCompanies', () => ({
  useCompanies: () => ({ data: [{ id: 'co-1', name: 'Main Street Auto', serviceType: 'Mechanic' }] }),
}));

vi.mock('@/hooks/useCurrency', () => ({
  useCurrency: () => ({ formatForDisplay: (val: string) => `$${val}` }),
}));

vi.mock('@/hooks/useMaintenance', () => ({
  useMaintenanceActions: () => ({
    updateMaintenance: updateMaintenanceMock,
    deleteMaintenance: deleteMaintenanceMock,
    archiveMaintenance: archiveMaintenanceMock,
  }),
  formatDueDate: (d: Date | null) => (d ? '12/01/2027' : '—'),
  formatUsageReading: (val: string | number, unit: string) => `${val} ${unit === 'hours' ? 'hrs' : 'mi'}`,
  formatUsageRemaining: () => null,
  getVehicleCurrentUsage: () => ({ value: 62000, unit: 'miles', field: 'mileage' }),
  getVehicleUsageUnit: () => 'miles',
  resolveCombinedMaintenanceStatus: () => ({
    nextDue: new Date('2027-12-01'),
    overdue: false,
    dueSoon: false,
    dateOverdue: false,
    dateDueSoon: false,
    usage: { hasUsageSchedule: false, overdue: false, dueSoon: false, nextDueReading: null, currentReading: 62000, remaining: null, unit: 'miles' },
    lastCompletion: mockCompletions[0],
  }),
}));

vi.mock('@/hooks/useMaintenanceCompletions', () => ({
  useCompletionsByMaintenance: () => mockCompletions,
  useMaintenanceCompletionActions: () => ({
    updateCompletion: updateCompletionMock,
    deleteCompletion: deleteCompletionMock,
    updateRecommendationStatus: updateRecommendationStatusMock,
  }),
}));

vi.mock('@/hooks/useQuickCompleteMaintenance', () => ({
  useQuickCompleteMaintenance: () => ({ completeMaintenance: completeMaintenanceMock }),
}));

vi.mock('@/hooks/useMaintenanceRecommendations', () => ({
  useMaintenanceRecommendations: () => ({ data: [] }),
}));

vi.mock('@/hooks/useReceiptPicker', () => ({
  RECEIPT_FILE_ACCEPT: 'image/*,application/pdf',
  useReceiptPicker: () => ({
    receiptFile: null,
    setReceiptFile: vi.fn(),
    isPickingReceipt: false,
    receiptInputRef: { current: null },
    canUploadReceipt: true,
    isAndroidApp: false,
    handleReceiptChange: vi.fn(),
    handleChooseReceipt: vi.fn(),
    uploadSelectedReceipt: vi.fn().mockResolvedValue(undefined),
    resetReceipt: vi.fn(),
  }),
}));

vi.mock('@/hooks/useToast', () => ({
  toast: vi.fn(),
}));

const logOnlyMaintenance: MaintenanceSchedule = {
  id: 'm-log-1',
  vehicleId: 'veh-1',
  companyId: 'co-1',
  description: 'Replaced brake pads',
  isLogOnly: true,
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

const recurringMaintenance: MaintenanceSchedule = {
  id: 'm-rec-1',
  vehicleId: 'veh-1',
  description: 'Oil Change',
  frequency: 6,
  frequencyUnit: 'months',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

const sampleCompletion: MaintenanceCompletion = {
  id: 'c-1',
  maintenanceId: 'm-log-1',
  completedDate: '12/15/2025',
  mileageAtCompletion: '51000',
  cost: '320.00',
  notes: 'Front pads replaced',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

describe('MaintenanceDetailDialog & EditCompletionDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCompletions = [sampleCompletion];
  });

  it('opens Edit Log Entry directly without Mark as Completed and saves updated completion and log-only description', async () => {
    const onClose = vi.fn();
    render(
      <MaintenanceDetailDialog
        isOpen
        onClose={onClose}
        maintenance={logOnlyMaintenance}
        onEdit={vi.fn()}
        initialEditCompletionId="c-1"
      />,
    );

    expect(screen.getByText('Edit Log Entry')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /mark as completed/i })).toBeNull();
    expect(screen.getByRole('button', { name: /add receipt/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: 'Front & rear brake pads' },
    });
    fireEvent.change(screen.getByLabelText(/date performed/i), {
      target: { value: '12/10/2025' },
    });
    fireEvent.change(screen.getByLabelText(/mileage/i), {
      target: { value: '51250' },
    });
    fireEvent.change(screen.getByLabelText(/total cost/i), {
      target: { value: '410.00' },
    });
    fireEvent.change(screen.getByLabelText(/service notes/i), {
      target: { value: 'Included rotor resurface' },
    });

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(updateMaintenanceMock).toHaveBeenCalledWith(
        'm-log-1',
        expect.objectContaining({
          description: 'Front & rear brake pads',
          companyId: 'co-1',
          isLogOnly: true,
        }),
      );
      expect(updateCompletionMock).toHaveBeenCalledWith(
        'c-1',
        expect.objectContaining({
          completedDate: '12/10/2025',
          mileageAtCompletion: '51250',
          cost: '410.00',
          notes: 'Included rotor resurface',
        }),
      );
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('hides Mark as Completed on a single log-only task and opens Edit Log Entry from Add Receipt / Edit Log Entry', () => {
    render(
      <MaintenanceDetailDialog
        isOpen
        onClose={vi.fn()}
        maintenance={logOnlyMaintenance}
        onEdit={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: /mark as completed/i })).toBeNull();
    expect(screen.getByRole('button', { name: /log another occurrence/i })).toBeInTheDocument();

    const primaryBtn = screen.getByRole('button', { name: /add receipt \/ edit log entry/i });
    fireEvent.click(primaryBtn);

    expect(screen.getByText('Edit Log Entry')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /mark as completed/i })).toBeNull();
  });

  it('keeps Mark as Completed and Edit Schedule on recurring schedules with an Edit button per past completion', () => {
    mockCompletions = [{ ...sampleCompletion, maintenanceId: 'm-rec-1' }];
    render(
      <MaintenanceDetailDialog
        isOpen
        onClose={vi.fn()}
        maintenance={recurringMaintenance}
        onEdit={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /mark as completed/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /edit schedule/i })).toBeInTheDocument();

    const editEntryBtn = screen.getByRole('button', { name: /edit completion from 12\/15\/2025/i });
    expect(editEntryBtn).toHaveTextContent('Edit');
    fireEvent.click(editEntryBtn);

    expect(screen.getByText('Edit Log Entry')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /view schedule/i })).toBeInTheDocument();
  });
});
