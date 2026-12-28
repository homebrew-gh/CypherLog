import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import type { MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

const createMaintenanceMock = vi.fn().mockResolvedValue('maint-new');
const updateMaintenanceMock = vi.fn().mockResolvedValue(undefined);
const createCompletionMock = vi.fn().mockResolvedValue('comp-new');
const toastMock = vi.fn();

const mockVehicle: Vehicle = {
  id: 'veh-1',
  vehicleType: 'Personal Vehicle',
  name: '2020 Subaru Outback',
  mileage: '62000',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

const mockAppliance = {
  id: 'app-1',
  model: 'HVAC Furnace',
  room: 'Basement',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

let mockCompletions: MaintenanceCompletion[] = [];

vi.mock('@/hooks/useVehicles', () => ({
  useVehicles: () => ({ data: [mockVehicle] }),
}));

vi.mock('@/hooks/useAppliances', () => ({
  useAppliances: () => ({ data: [mockAppliance] }),
}));

vi.mock('@/hooks/useCompanies', () => ({
  useCompanies: () => ({ data: [] }),
}));

vi.mock('@/hooks/useCustomHomeFeatures', () => ({
  useCustomHomeFeatures: () => ({
    allHomeFeatures: ['Roof'],
    addCustomHomeFeature: vi.fn(),
  }),
}));

vi.mock('@/hooks/useCurrency', () => ({
  useCurrency: () => ({ formatForDisplay: (val: string) => `$${val}` }),
}));

vi.mock('@/hooks/useMaintenance', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/useMaintenance')>('@/hooks/useMaintenance');
  return {
    ...actual,
    useMaintenanceActions: () => ({
      createMaintenance: createMaintenanceMock,
      updateMaintenance: updateMaintenanceMock,
      deleteMaintenance: vi.fn(),
      archiveMaintenance: vi.fn(),
    }),
  };
});

vi.mock('@/hooks/useMaintenanceCompletions', () => ({
  useCompletionsByMaintenance: () => mockCompletions,
  useMaintenanceCompletionActions: () => ({
    createCompletion: createCompletionMock,
  }),
}));

const uploadSelectedReceiptMock = vi.fn().mockResolvedValue(['imeta', 'url https://example.com/r.pdf']);
let mockReceiptFile: File | null = null;

vi.mock('@/hooks/useReceiptPicker', () => ({
  RECEIPT_FILE_ACCEPT: 'image/*,application/pdf',
  useReceiptPicker: () => ({
    receiptFile: mockReceiptFile,
    setReceiptFile: (file: File | null) => { mockReceiptFile = file; },
    isPickingReceipt: false,
    receiptInputRef: { current: null },
    canUploadReceipt: true,
    isAndroidApp: false,
    handleReceiptChange: vi.fn(),
    handleChooseReceipt: vi.fn(),
    uploadSelectedReceipt: uploadSelectedReceiptMock,
    resetReceipt: vi.fn(),
  }),
}));

vi.mock('@/hooks/useToast', () => ({
  toast: (...args: unknown[]) => toastMock(...args),
}));

describe('MaintenanceDialog (usage-only vehicle schedules)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCompletions = [];
    mockReceiptFile = null;
  });

  it('hides time frequency in Mileage / Hours mode and saves a mileage-only vehicle schedule', async () => {
    const onClose = vi.fn();
    render(
      <MaintenanceDialog
        isOpen
        onClose={onClose}
        mode="vehicle"
        preselectedVehicleId="veh-1"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mileage / Hours' }));
    expect(screen.queryByLabelText(/Frequency/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Maintenance Description/i), {
      target: { value: 'Transmission fluid' },
    });
    fireEvent.change(screen.getByLabelText(/Mileage Interval/i), {
      target: { value: '40000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(createMaintenanceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          vehicleId: 'veh-1',
          description: 'Transmission fluid',
          frequency: undefined,
          frequencyUnit: undefined,
          mileageInterval: 40000,
          intervalType: 'miles',
        }),
      );
    });
    expect(createCompletionMock).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('creates a baseline completion with today date when only Last Completed Mileage is provided', async () => {
    const onClose = vi.fn();
    render(
      <MaintenanceDialog
        isOpen
        onClose={onClose}
        mode="vehicle"
        preselectedVehicleId="veh-1"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mileage / Hours' }));
    fireEvent.change(screen.getByLabelText(/Maintenance Description/i), {
      target: { value: 'Brake pads' },
    });
    fireEvent.change(screen.getByLabelText(/Mileage Interval/i), {
      target: { value: '40000' },
    });
    fireEvent.change(screen.getByLabelText(/Last Completed Mileage/i), {
      target: { value: '45000' },
    });

    expect(screen.getByText(/85,000/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(createMaintenanceMock).toHaveBeenCalledTimes(1);
      expect(createCompletionMock).toHaveBeenCalledWith(
        'maint-new',
        expect.stringMatching(/^\d{2}\/\d{2}\/\d{4}$/),
        '45000',
      );
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('opens an existing usage-only schedule in Mileage / Hours mode and switches cleanly to Time mode', async () => {
    const usageOnly: MaintenanceSchedule = {
      id: 'maint-1',
      vehicleId: 'veh-1',
      description: 'Tire rotation',
      mileageInterval: 7500,
      intervalType: 'miles',
      pubkey: 'owner-1',
      createdAt: 1700000000,
    };

    const onClose = vi.fn();
    render(
      <MaintenanceDialog
        isOpen
        onClose={onClose}
        maintenance={usageOnly}
        mode="vehicle"
      />,
    );

    expect(screen.getByRole('button', { name: 'Mileage / Hours' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(/Mileage Interval/i)).toHaveValue(7500);

    fireEvent.click(screen.getByRole('button', { name: 'Time' }));
    expect(screen.queryByLabelText(/Mileage Interval/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Frequency/i), {
      target: { value: '6' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(updateMaintenanceMock).toHaveBeenCalledWith(
        'maint-1',
        expect.objectContaining({
          vehicleId: 'veh-1',
          description: 'Tire rotation',
          frequency: 6,
          frequencyUnit: 'months',
          mileageInterval: undefined,
          intervalType: undefined,
        }),
      );
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps time frequency required in home mode without showing Track By toggle', async () => {
    render(
      <MaintenanceDialog
        isOpen
        onClose={vi.fn()}
        mode="appliance"
        preselectedApplianceId="app-1"
      />,
    );

    expect(screen.queryByRole('group', { name: 'Track By' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Maintenance Description/i), {
      target: { value: 'Replace air filter' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(toastMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Valid frequency required',
          variant: 'destructive',
        }),
      );
    });
    expect(createMaintenanceMock).not.toHaveBeenCalled();
  });

  it('switches from home to vehicle with allowModeSwitch and saves selected serviceCategories', async () => {
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => undefined;
    }
    const onClose = vi.fn();
    render(
      <MaintenanceDialog
        isOpen
        onClose={onClose}
        mode="appliance"
        allowModeSwitch
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Vehicle' }));

    const [vehicleTrigger] = screen.getAllByRole('combobox');
    fireEvent.keyDown(vehicleTrigger, { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: /2020 Subaru Outback/i }));

    fireEvent.click(screen.getByRole('button', { name: '+ More' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tires' }));
    fireEvent.click(screen.getByRole('button', { name: 'Alignment' }));

    fireEvent.click(screen.getByRole('button', { name: 'Mileage / Hours' }));
    fireEvent.change(screen.getByLabelText(/Mileage Interval/i), {
      target: { value: '50000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(createMaintenanceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          vehicleId: 'veh-1',
          description: 'Tires & Alignment',
          serviceCategories: ['tires', 'alignment'],
          mileageInterval: 50000,
          intervalType: 'miles',
        }),
      );
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('uploads an optional baseline receipt and attaches it to the initial completion', async () => {
    mockReceiptFile = new File(['receipt'], 'baseline.pdf', { type: 'application/pdf' });
    const onClose = vi.fn();
    render(
      <MaintenanceDialog
        isOpen
        onClose={onClose}
        mode="vehicle"
        preselectedVehicleId="veh-1"
      />,
    );

    expect(screen.getByText('baseline.pdf')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Maintenance Description/i), {
      target: { value: 'Oil Change' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Mileage / Hours' }));
    fireEvent.change(screen.getByLabelText(/Mileage Interval/i), {
      target: { value: '5000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(uploadSelectedReceiptMock).toHaveBeenCalledTimes(1);
      expect(createMaintenanceMock).toHaveBeenCalledTimes(1);
      expect(createCompletionMock).toHaveBeenCalledWith(
        'maint-new',
        expect.stringMatching(/^\d{2}\/\d{2}\/\d{4}$/),
        undefined,
        undefined,
        undefined,
        ['imeta', 'url https://example.com/r.pdf'],
      );
    });
    expect(onClose).toHaveBeenCalled();
  });
});
