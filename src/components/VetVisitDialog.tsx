import { useState, useEffect, useMemo, useRef } from 'react';
import { format } from 'date-fns';
import { 
  Stethoscope, 
  Calendar, 
  Scale, 
  Syringe, 
  Plus, 
  X, 
  FileText,
  DollarSign,
  Pill,
  ClipboardList,
  Upload,
  Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DateInput } from '@/components/ui/date-input';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { LoadingAnimation } from '@/components/LoadingAnimation';
import { MediaDocumentLink } from '@/components/MediaDisplay';
import { useVetVisitActions } from '@/hooks/useVetVisits';
import { usePetById, usePetActions } from '@/hooks/usePets';
import { useCompanies } from '@/hooks/useCompanies';
import { useMaintenanceActions, useMaintenanceByPet } from '@/hooks/useMaintenance';
import { useMaintenanceCompletionActions, useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useWeight } from '@/hooks/useWeight';
import { useUploadFile } from '@/hooks/useUploadFile';
import { toast } from '@/hooks/useToast';
import { formatShortInterval, getPetCarePresets } from '@/lib/petCarePresets';
import { logger } from '@/lib/logger';
import { VET_VISIT_TYPES, type MaintenanceSchedule, type VetVisit, type VetVisitType } from '@/lib/types';

interface QueuedNewVaccine {
  name: string;
  frequency: number;
  frequencyUnit: NonNullable<MaintenanceSchedule['frequencyUnit']>;
}

const TRACK_INTERVAL_OPTIONS = [
  { value: 'none', label: "Don't track" },
  { value: '6m', label: '6 months' },
  { value: '1y', label: '1 year' },
  { value: '2y', label: '2 years' },
  { value: '3y', label: '3 years' },
] as const;

function parseIntervalChoice(
  choice: string,
): { frequency: number; frequencyUnit: NonNullable<MaintenanceSchedule['frequencyUnit']> } | null {
  switch (choice) {
    case '6m':
      return { frequency: 6, frequencyUnit: 'months' };
    case '1y':
      return { frequency: 1, frequencyUnit: 'years' };
    case '2y':
      return { frequency: 2, frequencyUnit: 'years' };
    case '3y':
      return { frequency: 3, frequencyUnit: 'years' };
    default:
      return null;
  }
}

function intervalChoiceForPreset(
  frequency: number,
  unit: NonNullable<MaintenanceSchedule['frequencyUnit']>,
): string {
  if (unit === 'months' && frequency === 6) return '6m';
  if (unit === 'years' && frequency === 1) return '1y';
  if (unit === 'years' && frequency === 2) return '2y';
  if (unit === 'years' && frequency === 3) return '3y';
  return '1y';
}

interface VetVisitDialogProps {
  isOpen: boolean;
  onClose: () => void;
  petId: string;
  vetVisit?: VetVisit; // For editing an existing vet visit
}

// Get today's date in MM/DD/YYYY format
function getTodayFormatted(): string {
  return format(new Date(), 'MM/dd/yyyy');
}

export function VetVisitDialog({ isOpen, onClose, petId, vetVisit }: VetVisitDialogProps) {
  const pet = usePetById(petId);
  const { data: companies = [] } = useCompanies();
  const { createVetVisit, updateVetVisit } = useVetVisitActions();
  const { updatePet } = usePetActions();
  const petSchedules = useMaintenanceByPet(petId);
  const { createMaintenance } = useMaintenanceActions();
  const { data: allCompletions = [] } = useMaintenanceCompletions();
  const { createCompletion } = useMaintenanceCompletionActions();
  const { mutateAsync: uploadFile, isPending: isUploading } = useUploadFile();
  const { entryPlaceholder } = useWeight();

  const petRef = useRef(pet);
  petRef.current = pet;
  const schedulesRef = useRef(petSchedules);
  schedulesRef.current = petSchedules;
  const completionsRef = useRef(allCompletions);
  completionsRef.current = allCompletions;
  const wasOpenRef = useRef(false);

  const trackedVaccines = useMemo(
    () => petSchedules.filter((s) => s.careType === 'vaccine'),
    [petSchedules],
  );
  const trackedPrescriptions = useMemo(
    () => petSchedules.filter((s) => s.careType === 'prescription'),
    [petSchedules],
  );

  const vaccinePresets = useMemo(
    () =>
      getPetCarePresets('vaccine', pet?.petType).filter(
        (preset) =>
          !trackedVaccines.some(
            (v) => v.description.toLowerCase() === preset.description.toLowerCase(),
          ),
      ),
    [pet?.petType, trackedVaccines],
  );

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    visitDate: getTodayFormatted(),
    visitType: 'checkup' as VetVisitType,
    reason: '',
    vetClinic: '',
    veterinarian: '',
    companyId: '',
    diagnosis: '',
    treatment: '',
    prescriptions: '',
    weight: '',
    followUpDate: '',
    followUpNotes: '',
    cost: '',
    notes: '',
  });

  // Vaccinations state
  const [vaccinations, setVaccinations] = useState<string[]>([]);
  const [newVaccination, setNewVaccination] = useState('');
  const [newVaccineTrackInterval, setNewVaccineTrackInterval] = useState('1y');
  const [showAddVaccination, setShowAddVaccination] = useState(false);
  const [selectedTrackedVaccineIds, setSelectedTrackedVaccineIds] = useState<Set<string>>(() => new Set());
  const [newTrackedVaccines, setNewTrackedVaccines] = useState<QueuedNewVaccine[]>([]);
  const [selectedTrackedRxIds, setSelectedTrackedRxIds] = useState<Set<string>>(() => new Set());

  // Documents state
  const [documentsUrls, setDocumentsUrls] = useState<string[]>([]);

  // Reset form only when opening (avoid wiping in-progress edits on background refetches)
  useEffect(() => {
    const opening = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!opening) return;

    const currentPet = petRef.current;
    const currentSchedules = schedulesRef.current;
    const currentCompletions = completionsRef.current;

    if (vetVisit) {
      setFormData({
        visitDate: vetVisit.visitDate,
        visitType: vetVisit.visitType,
        reason: vetVisit.reason,
        vetClinic: vetVisit.vetClinic || '',
        veterinarian: vetVisit.veterinarian || '',
        companyId: vetVisit.companyId || '',
        diagnosis: vetVisit.diagnosis || '',
        treatment: vetVisit.treatment || '',
        prescriptions: vetVisit.prescriptions || '',
        weight: vetVisit.weight || '',
        followUpDate: vetVisit.followUpDate || '',
        followUpNotes: vetVisit.followUpNotes || '',
        cost: vetVisit.cost || '',
        notes: vetVisit.notes || '',
      });
      const existingVax = vetVisit.vaccinations || [];
      setVaccinations(existingVax);
      setDocumentsUrls(vetVisit.documentsUrls || []);

      const vaxLower = new Set(existingVax.map((v) => v.toLowerCase()));
      const preVax = new Set<string>();
      const preRx = new Set<string>();
      for (const s of currentSchedules) {
        const linked = currentCompletions.some(
          (c) => c.maintenanceId === s.id && c.vetVisitId === vetVisit.id,
        );
        if (s.careType === 'vaccine' && (linked || vaxLower.has(s.description.toLowerCase()))) {
          preVax.add(s.id);
        }
        if (s.careType === 'prescription' && linked) {
          preRx.add(s.id);
        }
      }
      setSelectedTrackedVaccineIds(preVax);
      setSelectedTrackedRxIds(preRx);
    } else {
      setFormData({
        visitDate: getTodayFormatted(),
        visitType: 'checkup',
        reason: '',
        vetClinic: currentPet?.vetClinic || '',
        veterinarian: '',
        companyId: currentPet?.vetCompanyId || '',
        diagnosis: '',
        treatment: '',
        prescriptions: '',
        weight: currentPet?.weight || '',
        followUpDate: '',
        followUpNotes: '',
        cost: '',
        notes: '',
      });
      setVaccinations([]);
      setDocumentsUrls([]);
      setSelectedTrackedVaccineIds(new Set());
      setSelectedTrackedRxIds(new Set());
    }
    setNewTrackedVaccines([]);
    setNewVaccination('');
    setNewVaccineTrackInterval('1y');
    setShowAddVaccination(false);
  }, [isOpen, vetVisit]);

  const toggleTrackedVaccine = (schedule: MaintenanceSchedule) => {
    const isSelected = selectedTrackedVaccineIds.has(schedule.id);
    setSelectedTrackedVaccineIds((prev) => {
      const next = new Set(prev);
      if (isSelected) next.delete(schedule.id);
      else next.add(schedule.id);
      return next;
    });
    const lower = schedule.description.toLowerCase();
    if (isSelected) {
      setVaccinations((prev) => prev.filter((v) => v.toLowerCase() !== lower));
    } else {
      setVaccinations((prev) =>
        prev.some((v) => v.toLowerCase() === lower) ? prev : [...prev, schedule.description],
      );
    }
  };

  const toggleTrackedPrescription = (scheduleId: string) => {
    setSelectedTrackedRxIds((prev) => {
      const next = new Set(prev);
      if (next.has(scheduleId)) next.delete(scheduleId);
      else next.add(scheduleId);
      return next;
    });
  };

  const handleAddVaccination = () => {
    const trimmed = newVaccination.trim();
    if (!trimmed) {
      return;
    }
    const lower = trimmed.toLowerCase();
    setVaccinations((prev) => (prev.some((v) => v.toLowerCase() === lower) ? prev : [...prev, trimmed]));

    const matchingTracker = trackedVaccines.find((v) => v.description.toLowerCase() === lower);
    if (matchingTracker) {
      setSelectedTrackedVaccineIds((prev) => {
        const next = new Set(prev);
        next.add(matchingTracker.id);
        return next;
      });
    } else {
      const parsedInterval = parseIntervalChoice(newVaccineTrackInterval);
      if (parsedInterval) {
        setNewTrackedVaccines((prev) =>
          prev.some((v) => v.name.toLowerCase() === lower)
            ? prev
            : [...prev, { name: trimmed, ...parsedInterval }],
        );
      }
    }

    setNewVaccination('');
    setNewVaccineTrackInterval('1y');
    setShowAddVaccination(false);
  };

  const handleRemoveVaccination = (index: number) => {
    const removed = vaccinations[index];
    setVaccinations((prev) => prev.filter((_, i) => i !== index));
    if (removed) {
      const lower = removed.toLowerCase();
      setNewTrackedVaccines((prev) => prev.filter((v) => v.name.toLowerCase() !== lower));
      const matched = trackedVaccines.find((v) => v.description.toLowerCase() === lower);
      if (matched) {
        setSelectedTrackedVaccineIds((prev) => {
          const next = new Set(prev);
          next.delete(matched.id);
          return next;
        });
      }
    }
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const [[_, url]] = await uploadFile(file);
      setDocumentsUrls(prev => [...prev, url]);
      toast({
        title: 'Document uploaded',
        description: 'Your document has been uploaded successfully.',
      });
    } catch {
      toast({
        title: 'Upload failed',
        description: 'Failed to upload document. Please try again.',
        variant: 'destructive',
      });
    }

    // Reset the input
    e.target.value = '';
  };

  const handleRemoveDocument = (index: number) => {
    setDocumentsUrls(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!formData.visitDate) {
      toast({
        title: 'Date required',
        description: 'Please select the visit date.',
        variant: 'destructive',
      });
      return;
    }

    if (!formData.reason.trim()) {
      toast({
        title: 'Reason required',
        description: 'Please enter the reason for the visit.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const visitData = {
        visitDate: formData.visitDate,
        visitType: formData.visitType,
        reason: formData.reason.trim(),
        vetClinic: formData.vetClinic.trim() || undefined,
        veterinarian: formData.veterinarian.trim() || undefined,
        companyId: formData.companyId.trim() || undefined,
        diagnosis: formData.diagnosis.trim() || undefined,
        treatment: formData.treatment.trim() || undefined,
        prescriptions: formData.prescriptions.trim() || undefined,
        weight: formData.weight.trim() || undefined,
        vaccinations: vaccinations.length > 0 ? vaccinations : undefined,
        followUpDate: formData.followUpDate || undefined,
        followUpNotes: formData.followUpNotes.trim() || undefined,
        cost: formData.cost.trim() || undefined,
        documentsUrls: documentsUrls.length > 0 ? documentsUrls : undefined,
        notes: formData.notes.trim() || undefined,
      };

      const savedVisitId = vetVisit
        ? await updateVetVisit(vetVisit.id, petId, visitData)
        : await createVetVisit(petId, visitData, { updatePetWeight: !!formData.weight.trim() });

      // Update vet clinic info only on create if not already set on pet
      if (!vetVisit && pet && formData.vetClinic.trim() && !pet.vetClinic) {
        await updatePet(pet.id, { ...pet, vetClinic: formData.vetClinic.trim() });
      }

      // Sync newly queued vaccine trackers + selected existing vaccine/prescription trackers
      const createdTrackerIds: string[] = [];
      for (const item of newTrackedVaccines) {
        try {
          const trackerId = await createMaintenance({
            petId,
            careType: 'vaccine',
            description: item.name,
            frequency: item.frequency,
            frequencyUnit: item.frequencyUnit,
            companyId: formData.companyId.trim() || pet?.vetCompanyId || undefined,
          });
          createdTrackerIds.push(trackerId);
        } catch (trackerError) {
          logger.error('Failed to create pet vaccine tracker from vet visit:', trackerError);
        }
      }

      const trackerIdsToLog = Array.from(
        new Set([
          ...selectedTrackedVaccineIds,
          ...createdTrackerIds,
          ...selectedTrackedRxIds,
        ]),
      );

      let syncedCount = 0;
      const completionNote = formData.vetClinic.trim()
        ? `Logged from vet visit at ${formData.vetClinic.trim()}`
        : 'Logged from vet visit';
      for (const maintenanceId of trackerIdsToLog) {
        const alreadyLogged = allCompletions.some(
          (c) =>
            c.maintenanceId === maintenanceId &&
            (c.vetVisitId === savedVisitId ||
              (!!vetVisit && c.completedDate === formData.visitDate)),
        );
        if (alreadyLogged) continue;
        try {
          await createCompletion(
            maintenanceId,
            formData.visitDate,
            undefined,
            completionNote,
            undefined,
            undefined,
            { vetVisitId: savedVisitId },
          );
          syncedCount += 1;
        } catch (syncError) {
          logger.error('Failed to log tracker completion from vet visit:', syncError);
        }
      }

      if (vetVisit) {
        toast({
          title: 'Vet visit updated',
          description:
            syncedCount > 0
              ? `The vet visit was updated and ${syncedCount} tracker${syncedCount === 1 ? '' : 's'} updated.`
              : 'The vet visit has been updated successfully.',
        });
      } else {
        toast({
          title: syncedCount > 0 ? `Vet visit logged & ${syncedCount} tracker${syncedCount === 1 ? '' : 's'} updated` : 'Vet visit logged',
          description: 'The vet visit has been recorded successfully.',
        });
      }

      onClose();
    } catch {
      toast({
        title: 'Error',
        description: vetVisit 
          ? 'Failed to update vet visit. Please try again.' 
          : 'Failed to log vet visit. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Show loading overlay during submission
  if (isSubmitting) {
    return (
      <Dialog open={true}>
        <DialogContent className="max-w-[95vw] sm:max-w-lg" hideCloseButton>
          <LoadingAnimation 
            size="md" 
            message={vetVisit ? "Updating Vet Visit" : "Logging Vet Visit"}
            subMessage="Please wait..."
          />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[95vw] sm:max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Stethoscope className="h-5 w-5 text-primary" />
            {vetVisit ? 'Edit Vet Visit' : 'Log Vet Visit'}
            {pet && <span className="text-muted-foreground font-normal">- {pet.name}</span>}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Visit Date and Type */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                Visit Date *
              </Label>
              <DateInput
                value={formData.visitDate}
                onChange={(date) => setFormData(prev => ({ ...prev, visitDate: date }))}
                placeholder="Select date"
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-muted-foreground" />
                Visit Type *
              </Label>
              <Select
                value={formData.visitType}
                onValueChange={(value) => setFormData(prev => ({ ...prev, visitType: value as VetVisitType }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  {VET_VISIT_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Reason */}
          <div className="space-y-2">
            <Label>Reason for Visit *</Label>
            <Input
              value={formData.reason}
              onChange={(e) => setFormData(prev => ({ ...prev, reason: e.target.value }))}
              placeholder="e.g., Annual checkup, limping, vaccinations"
            />
          </div>

          <Separator />

          {/* Vet Information */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Vet Clinic</Label>
              <Input
                value={formData.vetClinic}
                onChange={(e) => setFormData(prev => ({ ...prev, vetClinic: e.target.value }))}
                placeholder="Clinic name"
              />
            </div>
            <div className="space-y-2">
              <Label>Veterinarian</Label>
              <Input
                value={formData.veterinarian}
                onChange={(e) => setFormData(prev => ({ ...prev, veterinarian: e.target.value }))}
                placeholder="Dr. name"
              />
            </div>
          </div>

          {/* Tag vet (company) - shows visit in company's Log Work */}
          <div className="space-y-2">
            <Label>Tag vet (company)</Label>
            <p className="text-xs text-muted-foreground">
              Optional. Link this visit to a company so it appears in that company&apos;s Log Work on the Companies tab.
            </p>
            <Select
              value={formData.companyId || '_none'}
              onValueChange={(v) => setFormData(prev => ({ ...prev, companyId: v === '_none' ? '' : v }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">None</SelectItem>
                {companies.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                    {c.serviceType ? ` (${c.serviceType})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Weight */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-muted-foreground" />
              Weight at Visit
            </Label>
            <Input
              value={formData.weight}
              onChange={(e) => setFormData(prev => ({ ...prev, weight: e.target.value }))}
              placeholder={entryPlaceholder}
            />
          </div>

          <Separator />

          {/* Diagnosis and Treatment */}
          <div className="space-y-2">
            <Label>Diagnosis / Findings</Label>
            <Textarea
              value={formData.diagnosis}
              onChange={(e) => setFormData(prev => ({ ...prev, diagnosis: e.target.value }))}
              placeholder="What was diagnosed or found during the visit..."
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label>Treatment Provided</Label>
            <Textarea
              value={formData.treatment}
              onChange={(e) => setFormData(prev => ({ ...prev, treatment: e.target.value }))}
              placeholder="Treatment or procedures performed..."
              rows={2}
            />
          </div>

          {/* Prescriptions */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Pill className="h-4 w-4 text-muted-foreground" />
              Prescriptions / Medications
            </Label>
            <Textarea
              value={formData.prescriptions}
              onChange={(e) => setFormData(prev => ({ ...prev, prescriptions: e.target.value }))}
              placeholder="List any medications prescribed..."
              rows={2}
            />
            {trackedPrescriptions.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-xs text-muted-foreground">
                  Mark tracked prescription refilled at this visit
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {trackedPrescriptions.map((rx) => {
                    const selected = selectedTrackedRxIds.has(rx.id);
                    const interval = formatShortInterval(rx.frequency, rx.frequencyUnit);
                    return (
                      <Button
                        key={rx.id}
                        type="button"
                        size="sm"
                        variant={selected ? 'default' : 'outline'}
                        className="h-7 text-xs px-2.5"
                        onClick={() => toggleTrackedPrescription(rx.id)}
                      >
                        {selected && <Check className="h-3 w-3 mr-1" />}
                        {rx.description}
                        {interval ? ` (${interval})` : ''}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <Separator />

          {/* Vaccinations */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Syringe className="h-4 w-4 text-muted-foreground" />
              Vaccinations Given
            </Label>
            {trackedVaccines.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  Toggle tracked vaccines given at this visit
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {trackedVaccines.map((vax) => {
                    const selected = selectedTrackedVaccineIds.has(vax.id);
                    const interval = formatShortInterval(vax.frequency, vax.frequencyUnit);
                    return (
                      <Button
                        key={vax.id}
                        type="button"
                        size="sm"
                        variant={selected ? 'default' : 'outline'}
                        className="h-7 text-xs px-2.5"
                        onClick={() => toggleTrackedVaccine(vax)}
                      >
                        {selected && <Check className="h-3 w-3 mr-1" />}
                        {vax.description}
                        {interval ? ` (${interval})` : ''}
                      </Button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {vaccinations.map((vax, index) => {
                const lower = vax.toLowerCase();
                const queued = newTrackedVaccines.find((v) => v.name.toLowerCase() === lower);
                const renewalLabel = queued
                  ? formatShortInterval(queued.frequency, queued.frequencyUnit)
                  : '';
                return (
                  <Badge key={index} variant="secondary" className="flex items-center gap-1">
                    {vax}
                    {renewalLabel && (
                      <span className="text-[10px] text-muted-foreground">
                        · {renewalLabel}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveVaccination(index)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                );
              })}
            </div>
            {showAddVaccination ? (
              <div className="space-y-2 p-2.5 rounded-md border bg-muted/30">
                {vaccinePresets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {vaccinePresets.map((preset) => (
                      <Button
                        key={preset.description}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs px-2"
                        onClick={() => {
                          setNewVaccination(preset.description);
                          setNewVaccineTrackInterval(
                            intervalChoiceForPreset(preset.frequency, preset.frequencyUnit),
                          );
                        }}
                      >
                        {preset.description}
                        <span className="ml-1 text-muted-foreground">
                          ({formatShortInterval(preset.frequency, preset.frequencyUnit)})
                        </span>
                      </Button>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 items-center">
                  <Input
                    className="flex-1 min-w-[140px]"
                    value={newVaccination}
                    onChange={(e) => setNewVaccination(e.target.value)}
                    placeholder="e.g., Rabies, DHPP"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddVaccination();
                      }
                    }}
                  />
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="track-renewal-select" className="text-xs text-muted-foreground whitespace-nowrap">
                      Track renewal
                    </Label>
                    <Select
                      value={newVaccineTrackInterval}
                      onValueChange={setNewVaccineTrackInterval}
                    >
                      <SelectTrigger id="track-renewal-select" className="h-9 w-[125px] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TRACK_INTERVAL_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="button" size="sm" onClick={handleAddVaccination}>
                    Add
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setShowAddVaccination(false);
                      setNewVaccination('');
                      setNewVaccineTrackInterval('1y');
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowAddVaccination(true)}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Vaccination
              </Button>
            )}
          </div>

          <Separator />

          {/* Follow-up */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Follow-up Date</Label>
              <DateInput
                value={formData.followUpDate}
                onChange={(date) => setFormData(prev => ({ ...prev, followUpDate: date }))}
                placeholder="Next appointment"
              />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-muted-foreground" />
                Visit Cost
              </Label>
              <Input
                value={formData.cost}
                onChange={(e) => setFormData(prev => ({ ...prev, cost: e.target.value }))}
                placeholder="e.g., $150.00"
              />
            </div>
          </div>

          {formData.followUpDate && (
            <div className="space-y-2">
              <Label>Follow-up Notes</Label>
              <Textarea
                value={formData.followUpNotes}
                onChange={(e) => setFormData(prev => ({ ...prev, followUpNotes: e.target.value }))}
                placeholder="Notes for the follow-up visit..."
                rows={2}
              />
            </div>
          )}

          <Separator />

          {/* Documents */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              Documents
            </Label>
            <div className="space-y-2">
              {documentsUrls.map((url, index) => (
                <div key={index} className="flex items-center justify-between p-2 bg-muted rounded-md">
                  <MediaDocumentLink
                    href={url}
                    name={`Document ${index + 1}`}
                    className="text-sm text-primary hover:underline truncate flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveDocument(index)}
                    className="ml-2 text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <div className="relative">
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx"
                  onChange={handleDocumentUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  disabled={isUploading}
                />
                <Button type="button" variant="outline" size="sm" disabled={isUploading} className="w-full">
                  <Upload className="h-4 w-4 mr-2" />
                  {isUploading ? 'Uploading...' : 'Upload Document'}
                </Button>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label>Additional Notes</Label>
            <Textarea
              value={formData.notes}
              onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
              placeholder="Any other notes about this visit..."
              rows={3}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {vetVisit ? 'Update Visit' : 'Log Visit'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
