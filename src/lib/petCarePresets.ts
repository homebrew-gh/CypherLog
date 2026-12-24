import type { MaintenanceSchedule, PetCareType } from '@/lib/types';

export const PET_CARE_DUE_SOON_DAYS = 30;

export interface PetCarePreset {
  description: string;
  careType: PetCareType;
  frequency: number;
  frequencyUnit: NonNullable<MaintenanceSchedule['frequencyUnit']>;
  dosage?: string;
  petTypes?: string[];
}

export const PET_INTERVAL_QUICK_PICKS: ReadonlyArray<{
  label: string;
  frequency: number;
  frequencyUnit: NonNullable<MaintenanceSchedule['frequencyUnit']>;
}> = [
  { label: '30 days', frequency: 30, frequencyUnit: 'days' },
  { label: '6 months', frequency: 6, frequencyUnit: 'months' },
  { label: '1 year', frequency: 1, frequencyUnit: 'years' },
  { label: '2 years', frequency: 2, frequencyUnit: 'years' },
  { label: '3 years', frequency: 3, frequencyUnit: 'years' },
];

const VACCINE_PRESETS: PetCarePreset[] = [
  // Dogs
  { description: 'Rabies', careType: 'vaccine', frequency: 3, frequencyUnit: 'years', petTypes: ['Dog'] },
  { description: 'Rabies (1-yr)', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Dog'] },
  { description: 'DHPP / DA2PP', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Dog'] },
  { description: 'Bordetella', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Dog'] },
  { description: 'Leptospirosis', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Dog'] },
  { description: 'Lyme', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Dog'] },
  { description: 'Canine Influenza', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Dog'] },
  // Cats
  { description: 'Rabies', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Cat'] },
  { description: 'FVRCP', careType: 'vaccine', frequency: 3, frequencyUnit: 'years', petTypes: ['Cat'] },
  { description: 'FeLV', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Cat'] },
  // Horses & Livestock
  { description: 'Rabies', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Horse', 'Livestock'] },
  { description: 'Tetanus / EWT', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Horse', 'Livestock'] },
  { description: 'West Nile', careType: 'vaccine', frequency: 1, frequencyUnit: 'years', petTypes: ['Horse', 'Livestock'] },
];

const FALLBACK_VACCINE_PRESETS: PetCarePreset[] = [
  { description: 'Rabies', careType: 'vaccine', frequency: 1, frequencyUnit: 'years' },
  { description: 'Annual Booster', careType: 'vaccine', frequency: 1, frequencyUnit: 'years' },
];

const PRESCRIPTION_PRESETS: PetCarePreset[] = [
  {
    description: 'Flea / Tick / Heartworm Refill',
    careType: 'prescription',
    frequency: 6,
    frequencyUnit: 'months',
    dosage: '1 chew monthly',
  },
  {
    description: 'Monthly Heartworm / Flea Dose',
    careType: 'prescription',
    frequency: 1,
    frequencyUnit: 'months',
  },
  {
    description: 'Prescription Refill',
    careType: 'prescription',
    frequency: 30,
    frequencyUnit: 'days',
  },
];

const GENERAL_CARE_PRESETS: PetCarePreset[] = [
  { description: 'Annual Wellness Exam', careType: 'care', frequency: 1, frequencyUnit: 'years' },
  { description: 'Fecal / Parasite Test', careType: 'care', frequency: 1, frequencyUnit: 'years' },
  { description: 'Dental Cleaning', careType: 'care', frequency: 1, frequencyUnit: 'years' },
  { description: 'Grooming / Nail Trim', careType: 'care', frequency: 6, frequencyUnit: 'weeks' },
];

export function getPetCarePresets(careType: PetCareType, petType?: string): PetCarePreset[] {
  if (careType === 'prescription') return PRESCRIPTION_PRESETS;
  if (careType === 'care') return GENERAL_CARE_PRESETS;
  if (petType) {
    const matched = VACCINE_PRESETS.filter((p) => p.petTypes?.includes(petType));
    if (matched.length > 0) return matched;
  }
  return FALLBACK_VACCINE_PRESETS;
}

export interface PetCareTypeMeta {
  label: string;
  shortLabel: string;
  actionLabel: string;
  emptyVerb: string;
  lastLabel: string;
}

export function getPetCareTypeMeta(careType?: PetCareType): PetCareTypeMeta {
  switch (careType) {
    case 'vaccine':
      return {
        label: 'Vaccine',
        shortLabel: 'Vaccine',
        actionLabel: 'Log Booster',
        emptyVerb: 'Last given',
        lastLabel: 'Last Given Date (optional)',
      };
    case 'prescription':
      return {
        label: 'Prescription / Preventative',
        shortLabel: 'Prescription',
        actionLabel: 'Log Refill',
        emptyVerb: 'Last refilled',
        lastLabel: 'Last Refilled Date (optional)',
      };
    case 'care':
    default:
      return {
        label: 'General Care',
        shortLabel: 'Care',
        actionLabel: 'Log Done',
        emptyVerb: 'Last done',
        lastLabel: 'Last Done Date (optional)',
      };
  }
}

export function formatShortInterval(
  frequency?: number,
  frequencyUnit?: MaintenanceSchedule['frequencyUnit'],
): string {
  if (!frequency || !frequencyUnit) return '';
  if (frequency === 1) {
    const singular = frequencyUnit.replace(/s$/, '');
    return `1 ${singular === 'year' ? 'yr' : singular === 'month' ? 'mo' : singular}`;
  }
  const unit = frequencyUnit === 'years' ? 'yrs' : frequencyUnit === 'months' ? 'mo' : frequencyUnit;
  return `${frequency} ${unit}`;
}
