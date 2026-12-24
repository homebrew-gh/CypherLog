import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PetCareDialog } from '@/components/pets/PetCareDialog';
import type { Pet } from '@/lib/types';

const createMaintenanceMock = vi.fn().mockResolvedValue('m-pet-1');
const updateMaintenanceMock = vi.fn().mockResolvedValue(undefined);
const createCompletionMock = vi.fn().mockResolvedValue('c-1');

const mockDog: Pet = {
  id: 'pet-1',
  name: 'Milo',
  petType: 'Dog',
  vetCompanyId: 'co-vet-1',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

vi.mock('@/hooks/usePets', () => ({
  usePetById: (id?: string) => (id === mockDog.id ? mockDog : undefined),
}));

vi.mock('@/hooks/useCompanies', () => ({
  useCompanies: () => ({
    data: [{ id: 'co-vet-1', name: 'Paws Vet Clinic', serviceType: 'Veterinarian' }],
  }),
}));

vi.mock('@/hooks/useMaintenance', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/useMaintenance')>('@/hooks/useMaintenance');
  return {
    ...actual,
    useMaintenanceActions: () => ({
      createMaintenance: createMaintenanceMock,
      updateMaintenance: updateMaintenanceMock,
    }),
  };
});

vi.mock('@/hooks/useMaintenanceCompletions', () => ({
  useMaintenanceCompletionActions: () => ({
    createCompletion: createCompletionMock,
  }),
}));

vi.mock('@/hooks/useToast', () => ({
  toast: vi.fn(),
}));

describe('PetCareDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('applies the Rabies vaccine preset for a dog as a 3-year schedule', async () => {
    const onClose = vi.fn();
    render(<PetCareDialog isOpen onClose={onClose} petId="pet-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'Rabies' }));
    expect(screen.getByLabelText('Name / Description *')).toHaveValue('Rabies');
    expect(screen.getByLabelText('Repeat Every *')).toHaveValue(3);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(createMaintenanceMock).toHaveBeenCalledWith({
        petId: 'pet-1',
        careType: 'vaccine',
        companyId: 'co-vet-1',
        description: 'Rabies',
        frequency: 3,
        frequencyUnit: 'years',
        dosage: '',
        pharmacy: '',
        rxNumber: '',
      });
    });
    expect(createCompletionMock).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('saves prescription metadata and baseline completion date', async () => {
    const onClose = vi.fn();
    render(
      <PetCareDialog
        isOpen
        onClose={onClose}
        petId="pet-1"
        initialCareType="prescription"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Flea / Tick / Heartworm Refill' }));
    expect(screen.getByLabelText('Repeat Every *')).toHaveValue(6);
    expect(screen.getByLabelText('Dosage / Instructions (optional)')).toHaveValue('1 chew monthly');

    fireEvent.change(screen.getByLabelText('Pharmacy / Source (optional)'), {
      target: { value: 'Chewy' },
    });
    fireEvent.change(screen.getByLabelText('Rx Number (optional)'), {
      target: { value: 'RX-4209' },
    });
    fireEvent.change(screen.getByPlaceholderText('MM/DD/YYYY'), {
      target: { value: '06/15/2026' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(createMaintenanceMock).toHaveBeenCalledWith({
        petId: 'pet-1',
        careType: 'prescription',
        companyId: 'co-vet-1',
        description: 'Flea / Tick / Heartworm Refill',
        frequency: 6,
        frequencyUnit: 'months',
        dosage: '1 chew monthly',
        pharmacy: 'Chewy',
        rxNumber: 'RX-4209',
      });
    });

    await waitFor(() => {
      expect(createCompletionMock).toHaveBeenCalledWith('m-pet-1', '06/15/2026');
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches to General Care mode and omits prescription metadata', async () => {
    const onClose = vi.fn();
    render(<PetCareDialog isOpen onClose={onClose} petId="pet-1" />);

    fireEvent.click(screen.getByRole('button', { name: 'General Care' }));
    expect(screen.queryByLabelText('Dosage / Instructions (optional)')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dental Cleaning' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(createMaintenanceMock).toHaveBeenCalledWith({
        petId: 'pet-1',
        careType: 'care',
        companyId: 'co-vet-1',
        description: 'Dental Cleaning',
        frequency: 1,
        frequencyUnit: 'years',
        dosage: '',
        pharmacy: '',
        rxNumber: '',
      });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
