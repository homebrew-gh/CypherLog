import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { VetVisitDialog } from '@/components/VetVisitDialog';
import type { MaintenanceCompletion, MaintenanceSchedule, Pet, VetVisit } from '@/lib/types';

const createVetVisitMock = vi.fn().mockResolvedValue('visit-new-1');
const updateVetVisitMock = vi.fn().mockResolvedValue('visit-edit-1');
const updatePetMock = vi.fn().mockResolvedValue(undefined);
const createMaintenanceMock = vi.fn().mockResolvedValue('tracker-new-1');
const createCompletionMock = vi.fn().mockResolvedValue('comp-new-1');

const mockPet: Pet = {
  id: 'pet-1',
  name: 'Milo',
  petType: 'Dog',
  vetClinic: 'Paws Vet Clinic',
  vetCompanyId: 'co-vet-1',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

let mockSchedules: MaintenanceSchedule[] = [];
let mockCompletions: MaintenanceCompletion[] = [];

vi.mock('@/hooks/usePets', () => ({
  usePetById: (id?: string) => (id === mockPet.id ? mockPet : undefined),
  usePetActions: () => ({ updatePet: updatePetMock }),
}));

vi.mock('@/hooks/useCompanies', () => ({
  useCompanies: () => ({
    data: [{ id: 'co-vet-1', name: 'Paws Vet Clinic', serviceType: 'Veterinarian' }],
  }),
}));

vi.mock('@/hooks/useVetVisits', () => ({
  useVetVisitActions: () => ({
    createVetVisit: createVetVisitMock,
    updateVetVisit: updateVetVisitMock,
  }),
}));

vi.mock('@/hooks/useMaintenance', () => ({
  useMaintenanceByPet: () => mockSchedules,
  useMaintenanceActions: () => ({ createMaintenance: createMaintenanceMock }),
}));

vi.mock('@/hooks/useMaintenanceCompletions', () => ({
  useMaintenanceCompletions: () => ({ data: mockCompletions }),
  useMaintenanceCompletionActions: () => ({ createCompletion: createCompletionMock }),
}));

vi.mock('@/hooks/useWeight', () => ({
  useWeight: () => ({ entryPlaceholder: 'e.g., 45 lbs' }),
}));

vi.mock('@/hooks/useUploadFile', () => ({
  useUploadFile: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('@/hooks/useToast', () => ({
  toast: vi.fn(),
}));

const rabiesTracker: MaintenanceSchedule = {
  id: 'vax-rabies',
  petId: 'pet-1',
  careType: 'vaccine',
  description: 'Rabies',
  frequency: 3,
  frequencyUnit: 'years',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

const fleaRxTracker: MaintenanceSchedule = {
  id: 'rx-flea',
  petId: 'pet-1',
  careType: 'prescription',
  description: 'Simparica Trio',
  frequency: 6,
  frequencyUnit: 'months',
  pubkey: 'owner-1',
  createdAt: 1700000000,
};

describe('VetVisitDialog tracker syncing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSchedules = [rabiesTracker, fleaRxTracker];
    mockCompletions = [];
    // Polyfill pointer/scroll helpers for Radix Select inside jsdom
    if (!Element.prototype.hasPointerCapture) {
      Element.prototype.hasPointerCapture = () => false;
    }
    if (!Element.prototype.setPointerCapture) {
      Element.prototype.setPointerCapture = () => undefined;
    }
    if (!Element.prototype.releasePointerCapture) {
      Element.prototype.releasePointerCapture = () => undefined;
    }
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => undefined;
    }
  });

  it('logs a completion linked to vetVisitId when toggling an existing tracked vaccine chip', async () => {
    const onClose = vi.fn();
    render(<VetVisitDialog isOpen onClose={onClose} petId="pet-1" />);

    fireEvent.change(screen.getByPlaceholderText('e.g., Annual checkup, limping, vaccinations'), {
      target: { value: 'Annual exam & booster' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Rabies (3 yrs)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simparica Trio (6 mo)' }));
    fireEvent.click(screen.getByRole('button', { name: /Log Visit/i }));

    await waitFor(() => {
      expect(createVetVisitMock).toHaveBeenCalledTimes(1);
    });
    expect(createCompletionMock).toHaveBeenCalledWith(
      'vax-rabies',
      expect.any(String),
      undefined,
      'Logged from vet visit at Paws Vet Clinic',
      undefined,
      undefined,
      { vetVisitId: 'visit-new-1' },
    );
    expect(createCompletionMock).toHaveBeenCalledWith(
      'rx-flea',
      expect.any(String),
      undefined,
      'Logged from vet visit at Paws Vet Clinic',
      undefined,
      undefined,
      { vetVisitId: 'visit-new-1' },
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('creates a new vaccine tracker with a 2-year interval and logs its completion', async () => {
    const onClose = vi.fn();
    render(<VetVisitDialog isOpen onClose={onClose} petId="pet-1" />);

    fireEvent.change(screen.getByPlaceholderText('e.g., Annual checkup, limping, vaccinations'), {
      target: { value: 'Vaccine booster' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Add Vaccination/i }));
    fireEvent.change(screen.getByPlaceholderText('e.g., Rabies, DHPP'), {
      target: { value: 'Lepto Booster' },
    });

    const intervalTrigger = screen.getByLabelText('Track renewal');
    fireEvent.keyDown(intervalTrigger, { key: 'ArrowDown' });
    fireEvent.click(await screen.findByRole('option', { name: '2 years' }));

    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(screen.getByText('Lepto Booster')).toBeInTheDocument();
    expect(screen.getByText('· 2 yrs')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Log Visit/i }));

    await waitFor(() => {
      expect(createMaintenanceMock).toHaveBeenCalledWith({
        petId: 'pet-1',
        careType: 'vaccine',
        description: 'Lepto Booster',
        frequency: 2,
        frequencyUnit: 'years',
        companyId: 'co-vet-1',
      });
    });

    await waitFor(() => {
      expect(createCompletionMock).toHaveBeenCalledWith(
        'tracker-new-1',
        expect.any(String),
        undefined,
        'Logged from vet visit at Paws Vet Clinic',
        undefined,
        undefined,
        { vetVisitId: 'visit-new-1' },
      );
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not duplicate completions already linked to vetVisitId when editing a visit', async () => {
    const existingVisit: VetVisit = {
      id: 'visit-edit-1',
      petId: 'pet-1',
      visitDate: '05/10/2026',
      visitType: 'vaccination',
      reason: 'Rabies booster',
      vetClinic: 'Paws Vet Clinic',
      companyId: 'co-vet-1',
      vaccinations: ['Rabies'],
      pubkey: 'owner-1',
      createdAt: 1700000000,
    };
    mockCompletions = [
      {
        id: 'comp-existing-1',
        maintenanceId: 'vax-rabies',
        completedDate: '05/10/2026',
        vetVisitId: 'visit-edit-1',
        pubkey: 'owner-1',
        createdAt: 1700000000,
      },
    ];

    const onClose = vi.fn();
    render(
      <VetVisitDialog
        isOpen
        onClose={onClose}
        petId="pet-1"
        vetVisit={existingVisit}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText('e.g., Annual checkup, limping, vaccinations'), {
      target: { value: 'Rabies booster (updated notes)' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Update Visit/i }));

    await waitFor(() => {
      expect(updateVetVisitMock).toHaveBeenCalledTimes(1);
    });
    expect(createCompletionMock).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
