import { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Heart,
  Info,
  PawPrint,
  Pill,
  Stethoscope,
  Syringe,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DateInput } from '@/components/ui/date-input';
import { usePetById } from '@/hooks/usePets';
import { useCompanies } from '@/hooks/useCompanies';
import {
  calculateNextDueDate,
  formatDueDate,
  getTodayFormatted,
  useMaintenanceActions,
} from '@/hooks/useMaintenance';
import { useMaintenanceCompletionActions } from '@/hooks/useMaintenanceCompletions';
import { toast } from '@/hooks/useToast';
import {
  PET_INTERVAL_QUICK_PICKS,
  getPetCarePresets,
  getPetCareTypeMeta,
  type PetCarePreset,
} from '@/lib/petCarePresets';
import {
  FREQUENCY_UNITS,
  type MaintenanceSchedule,
  type PetCareType,
} from '@/lib/types';
import { logger } from '@/lib/logger';

const CARE_TYPE_OPTIONS: {
  value: PetCareType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: 'vaccine', label: 'Vaccine', icon: Syringe },
  { value: 'prescription', label: 'Prescription', icon: Pill },
  { value: 'care', label: 'General Care', icon: Heart },
];

interface PetCareDialogProps {
  isOpen: boolean;
  onClose: () => void;
  petId: string;
  initialCareType?: PetCareType;
  maintenance?: MaintenanceSchedule;
  onSaved?: (maintenanceId: string) => void | Promise<void>;
}

export function PetCareDialog({
  isOpen,
  onClose,
  petId,
  initialCareType = 'vaccine',
  maintenance,
  onSaved,
}: PetCareDialogProps) {
  const pet = usePetById(petId);
  const { data: companies = [] } = useCompanies();
  const { createMaintenance, updateMaintenance } = useMaintenanceActions();
  const { createCompletion } = useMaintenanceCompletionActions();

  const petRef = useRef(pet);
  petRef.current = pet;

  const isEditing = !!maintenance;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [careType, setCareType] = useState<PetCareType>(initialCareType);
  const [description, setDescription] = useState('');
  const [frequency, setFrequency] = useState('1');
  const [frequencyUnit, setFrequencyUnit] =
    useState<NonNullable<MaintenanceSchedule['frequencyUnit']>>('years');
  const [dosage, setDosage] = useState('');
  const [pharmacy, setPharmacy] = useState('');
  const [rxNumber, setRxNumber] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [lastCompletedDate, setLastCompletedDate] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (maintenance) {
      setCareType(maintenance.careType || 'care');
      setDescription(maintenance.description);
      setFrequency(maintenance.frequency?.toString() || '1');
      setFrequencyUnit(maintenance.frequencyUnit || 'years');
      setDosage(maintenance.dosage || '');
      setPharmacy(maintenance.pharmacy || '');
      setRxNumber(maintenance.rxNumber || '');
      setCompanyId(maintenance.companyId || '');
      setLastCompletedDate('');
    } else {
      const defaultType = initialCareType;
      setCareType(defaultType);
      setDescription('');
      if (defaultType === 'prescription') {
        setFrequency('6');
        setFrequencyUnit('months');
      } else {
        setFrequency('1');
        setFrequencyUnit('years');
      }
      setDosage('');
      setPharmacy('');
      setRxNumber('');
      setCompanyId(petRef.current?.vetCompanyId || '');
      setLastCompletedDate('');
    }
  }, [isOpen, maintenance, initialCareType]);

  const careMeta = getPetCareTypeMeta(careType);
  const presets = getPetCarePresets(careType, pet?.petType);

  const parsedFreq = frequency ? parseInt(frequency, 10) : NaN;
  const previewBaseDate =
    lastCompletedDate.trim() ||
    pet?.adoptionDate ||
    pet?.birthDate ||
    getTodayFormatted();
  const previewDueDate =
    Number.isFinite(parsedFreq) && parsedFreq >= 1
      ? calculateNextDueDate(
          previewBaseDate,
          parsedFreq,
          frequencyUnit,
          !isEditing ? lastCompletedDate.trim() || undefined : undefined,
        )
      : null;

  const handleApplyPreset = (preset: PetCarePreset) => {
    setDescription(preset.description);
    setFrequency(String(preset.frequency));
    setFrequencyUnit(preset.frequencyUnit);
    if (preset.dosage) {
      setDosage(preset.dosage);
    }
  };

  const handleSubmit = async () => {
    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      toast({
        title: 'Name required',
        description: `Please enter a name for this ${careMeta.shortLabel.toLowerCase()}.`,
        variant: 'destructive',
      });
      return;
    }

    if (!Number.isFinite(parsedFreq) || parsedFreq < 1) {
      toast({
        title: 'Valid interval required',
        description: 'Please enter a valid repeat interval (1 or greater).',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        petId,
        careType,
        companyId: companyId || undefined,
        description: trimmedDesc,
        frequency: parsedFreq,
        frequencyUnit,
        dosage: careType === 'prescription' ? dosage.trim() : '',
        pharmacy: careType === 'prescription' ? pharmacy.trim() : '',
        rxNumber: careType === 'prescription' ? rxNumber.trim() : '',
        ...(isEditing && maintenance?.isArchived !== undefined
          ? { isArchived: maintenance.isArchived }
          : {}),
      };

      if (isEditing && maintenance) {
        await updateMaintenance(maintenance.id, payload);
        toast({
          title: `${careMeta.shortLabel} updated`,
          description: `"${trimmedDesc}" has been updated.`,
        });
        await onSaved?.(maintenance.id);
      } else {
        const maintenanceId = await createMaintenance(payload);
        if (lastCompletedDate.trim()) {
          try {
            await createCompletion(maintenanceId, lastCompletedDate.trim());
          } catch (completionError) {
            logger.error('Failed to create initial pet care completion:', completionError);
          }
        }
        toast({
          title: `${careMeta.shortLabel} added`,
          description: `"${trimmedDesc}" is now tracked for ${pet?.name || 'your pet'}.`,
        });
        await onSaved?.(maintenanceId);
      }
      onClose();
    } catch {
      toast({
        title: 'Error',
        description: `Failed to ${isEditing ? 'update' : 'add'} ${careMeta.shortLabel.toLowerCase()}. Please try again.`,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const descriptionPlaceholder =
    careType === 'vaccine'
      ? 'e.g., Rabies, DHPP, Bordetella'
      : careType === 'prescription'
        ? 'e.g., Simparica Trio (Flea/Tick/Heartworm)'
        : 'e.g., Annual Wellness Exam, Grooming';

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[95vw] sm:max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PawPrint className="h-5 w-5 text-primary" />
            {isEditing ? `Edit ${careMeta.shortLabel}` : `Track ${careMeta.shortLabel}`}
            {pet?.name ? (
              <span className="text-muted-foreground font-normal text-sm">· {pet.name}</span>
            ) : null}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-3">
          {/* Care type selector */}
          <div className="space-y-2">
            <Label>Type</Label>
            <div
              role="group"
              aria-label="Care Type"
              className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
            >
              {CARE_TYPE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = careType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCareType(opt.value)}
                    className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick-pick presets (create mode) */}
          {!isEditing && presets.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Quick picks</p>
              <div className="flex flex-wrap gap-1.5">
                {presets.map((preset) => (
                  <Button
                    key={preset.description}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleApplyPreset(preset)}
                    className="h-7 px-2.5 text-xs"
                  >
                    {preset.description}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="petCareDescription">Name / Description *</Label>
            <Input
              id="petCareDescription"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={descriptionPlaceholder}
            />
          </div>

          {/* Repeat interval */}
          <div className="space-y-2">
            <Label htmlFor="petCareFrequency">Repeat Every *</Label>
            <div className="flex gap-2">
              <Input
                id="petCareFrequency"
                type="number"
                min="1"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                placeholder="1"
                className="flex-1"
              />
              <Select
                value={frequencyUnit}
                onValueChange={(value) =>
                  setFrequencyUnit(value as NonNullable<MaintenanceSchedule['frequencyUnit']>)
                }
              >
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FREQUENCY_UNITS.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PET_INTERVAL_QUICK_PICKS.map((pick) => {
                const active =
                  parsedFreq === pick.frequency && frequencyUnit === pick.frequencyUnit;
                return (
                  <Button
                    key={pick.label}
                    type="button"
                    variant={active ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => {
                      setFrequency(String(pick.frequency));
                      setFrequencyUnit(pick.frequencyUnit);
                    }}
                    className="h-6 px-2 text-[11px]"
                  >
                    {pick.label}
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Prescription metadata */}
          {careType === 'prescription' && (
            <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
              <div className="space-y-1.5">
                <Label htmlFor="petCareDosage" className="text-xs">
                  Dosage / Instructions (optional)
                </Label>
                <Input
                  id="petCareDosage"
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  placeholder="e.g., 1 chew monthly"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="petCarePharmacy" className="text-xs">
                    Pharmacy / Source (optional)
                  </Label>
                  <Input
                    id="petCarePharmacy"
                    value={pharmacy}
                    onChange={(e) => setPharmacy(e.target.value)}
                    placeholder="e.g., Chewy, Vet Clinic"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="petCareRxNumber" className="text-xs">
                    Rx Number (optional)
                  </Label>
                  <Input
                    id="petCareRxNumber"
                    value={rxNumber}
                    onChange={(e) => setRxNumber(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Vet / Provider */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4 text-muted-foreground" />
              Vet / Service Provider (optional)
            </Label>
            <Select
              value={companyId}
              onValueChange={(value) => setCompanyId(value === '__none__' ? '' : value)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a vet or provider" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__" className="text-muted-foreground">
                  None
                </SelectItem>
                {companies.map((company) => (
                  <SelectItem key={company.id} value={company.id}>
                    {company.name} ({company.serviceType})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Last completed baseline date (create mode only) */}
          {!isEditing && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-600" />
                <span className="text-sm font-medium">{careMeta.lastLabel}</span>
              </div>
              <DateInput
                id="petCareLastDate"
                value={lastCompletedDate}
                onChange={setLastCompletedDate}
              />
              <p className="text-xs text-muted-foreground">
                Used to calculate the next due date. Leave blank to start counting from today.
              </p>
            </div>
          )}

          {previewDueDate && (
            <div className="flex items-center gap-2 text-sm bg-primary/10 text-primary p-3 rounded-lg">
              <Info className="h-4 w-4 shrink-0" />
              <span>
                Next due date will be: <strong>{formatDueDate(previewDueDate)}</strong>
              </span>
            </div>
          )}
        </div>

        <div className="flex justify-start gap-2 pt-4 border-t">
          <Button type="button" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : 'Save'}
          </Button>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Discard
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
