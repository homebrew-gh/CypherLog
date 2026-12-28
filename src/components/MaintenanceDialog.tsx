import { useState, useEffect, useRef } from 'react';
import {
  Info,
  Home,
  Car,
  Plus,
  TreePine,
  CheckCircle2,
  Wrench,
  X,
  Package,
  Calendar,
  Gauge,
  Receipt,
  ImagePlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DateInput } from '@/components/ui/date-input';
import { VehicleServiceCategoryPicker } from '@/components/vehicles/VehicleServiceCategoryPicker';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { useCompanies } from '@/hooks/useCompanies';
import { useCustomHomeFeatures } from '@/hooks/useCustomHomeFeatures';
import {
  useMaintenanceActions,
  calculateNextDueDate,
  formatDueDate,
  formatUsageReading,
  getTodayFormatted,
  getVehicleCurrentUsage,
  getVehicleUsageUnit,
  parseUsageReading,
} from '@/hooks/useMaintenance';
import { useCompletionsByMaintenance, useMaintenanceCompletionActions } from '@/hooks/useMaintenanceCompletions';
import { useCurrency } from '@/hooks/useCurrency';
import { RECEIPT_FILE_ACCEPT, useReceiptPicker } from '@/hooks/useReceiptPicker';
import { toast } from '@/hooks/useToast';
import {
  FREQUENCY_UNITS,
  INTERVAL_TYPES,
  type MaintenanceSchedule,
  type MaintenancePart,
  type IntervalType,
  type VehicleServiceCategoryId,
} from '@/lib/types';
import { logger } from '@/lib/logger';

type TrackingMode = 'time' | 'usage' | 'both';

const TRACKING_MODES: { value: TrackingMode; label: string }[] = [
  { value: 'time', label: 'Time' },
  { value: 'usage', label: 'Mileage / Hours' },
  { value: 'both', label: 'Both' },
];

interface MaintenanceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  maintenance?: MaintenanceSchedule; // If provided, we're editing
  preselectedApplianceId?: string;
  preselectedVehicleId?: string;
  preselectedHomeFeature?: string;
  initialDescription?: string;
  initialServiceCategories?: VehicleServiceCategoryId[];
  mode?: 'appliance' | 'vehicle'; // Which type of maintenance
  allowModeSwitch?: boolean;
  onSaved?: (maintenanceId: string) => void | Promise<void>;
}

// Special value for "Add custom feature" option
const ADD_CUSTOM_FEATURE = '__add_custom__';

export function MaintenanceDialog({
  isOpen,
  onClose,
  maintenance,
  preselectedApplianceId,
  preselectedVehicleId,
  preselectedHomeFeature,
  initialDescription,
  initialServiceCategories,
  mode = 'appliance',
  allowModeSwitch = false,
  onSaved,
}: MaintenanceDialogProps) {
  const { data: appliances = [] } = useAppliances();
  const { data: vehicles = [] } = useVehicles();
  const { data: companies = [] } = useCompanies();
  const { allHomeFeatures, addCustomHomeFeature } = useCustomHomeFeatures();
  const { createMaintenance, updateMaintenance } = useMaintenanceActions();
  const { createCompletion } = useMaintenanceCompletionActions();
  const { formatForDisplay } = useCurrency();
  const receipt = useReceiptPicker();
  const { isAndroidApp, resetReceipt } = receipt;

  const vehiclesRef = useRef(vehicles);
  vehiclesRef.current = vehicles;
  const wasOpenRef = useRef(false);
  const autoFilledDescRef = useRef('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState<'upload' | 'save' | null>(null);
  const [showCustomFeatureInput, setShowCustomFeatureInput] = useState(false);
  const [customFeatureName, setCustomFeatureName] = useState('');
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('both');
  const [activeMode, setActiveMode] = useState<'appliance' | 'vehicle'>(
    maintenance ? (maintenance.vehicleId ? 'vehicle' : 'appliance') : mode,
  );
  const [serviceCategories, setServiceCategories] = useState<VehicleServiceCategoryId[]>([]);

  // Parts state
  const [parts, setParts] = useState<MaintenancePart[]>([]);
  const [showAddPart, setShowAddPart] = useState(false);
  const [newPart, setNewPart] = useState<MaintenancePart>({ name: '', partNumber: '', cost: '' });

  const [formData, setFormData] = useState({
    applianceId: '',
    vehicleId: '',
    homeFeature: '',
    companyId: '',
    description: '',
    partNumber: '',
    frequency: '',
    frequencyUnit: 'months' as NonNullable<MaintenanceSchedule['frequencyUnit']>,
    mileageInterval: '',
    intervalType: 'miles' as IntervalType,
    lastCompletedDate: '', // Optional initial completion date
    lastCompletedMileage: '', // Optional initial mileage/hours baseline
  });

  const isEditing = !!maintenance;
  const isVehicleMode = activeMode === 'vehicle';
  const isLogOnly = !!(isEditing && maintenance?.isLogOnly);
  const showTimeFields = !isLogOnly && (!isVehicleMode || trackingMode === 'time' || trackingMode === 'both');
  const showUsageFields = !!isVehicleMode && !isLogOnly && (trackingMode === 'usage' || trackingMode === 'both');

  // Get the selected appliance or vehicle for displaying purchase date / current reading
  const selectedAppliance = appliances.find(a => a.id === formData.applianceId);
  const selectedVehicle = vehicles.find(v => v.id === formData.vehicleId);
  const purchaseDate = isVehicleMode ? selectedVehicle?.purchaseDate : selectedAppliance?.purchaseDate;
  const selectedVehicleCurrentUsage = getVehicleCurrentUsage(selectedVehicle, { intervalType: formData.intervalType });

  // Get completions for this maintenance (only relevant when editing)
  const completions = useCompletionsByMaintenance(maintenance?.id);
  const lastCompletionDate = completions.length > 0 ? completions[0].completedDate : undefined;

  // Calculate preview of next due date
  // For new maintenance, use the lastCompletedDate from the form if provided
  // For editing, use the actual last completion date from records
  const effectiveLastCompletion = isEditing ? lastCompletionDate : (formData.lastCompletedDate || undefined);
  
  // For preview, use lastCompletedDate if available, otherwise use purchaseDate or today
  const previewBaseDateStr = formData.lastCompletedDate || purchaseDate || getTodayFormatted();
  
  // Calculate preview for time-based scheduled maintenance
  const parsedPreviewFreq = formData.frequency ? parseInt(formData.frequency, 10) : NaN;
  const previewDueDate = showTimeFields && Number.isFinite(parsedPreviewFreq) && parsedPreviewFreq >= 1
    ? calculateNextDueDate(
        previewBaseDateStr,
        parsedPreviewFreq,
        formData.frequencyUnit,
        effectiveLastCompletion
      )
    : null;

  // Calculate preview for mileage/hours-based scheduled maintenance
  const parsedPreviewUsage = formData.mileageInterval ? parseInt(formData.mileageInterval, 10) : NaN;
  const baselineUsageReading = isEditing
    ? parseUsageReading(completions[0]?.mileageAtCompletion)
    : parseUsageReading(formData.lastCompletedMileage);
  const previewNextUsage = showUsageFields && Number.isFinite(parsedPreviewUsage) && parsedPreviewUsage >= 1 && baselineUsageReading !== null
    ? baselineUsageReading + parsedPreviewUsage
    : null;

  // Reset form only on closed -> open so returning from Android's native picker never wipes state.
  useEffect(() => {
    const opening = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!opening) return;

    setShowCustomFeatureInput(false);
    setCustomFeatureName('');
    setParts(maintenance?.parts ? [...maintenance.parts] : []);
    setShowAddPart(false);
    setNewPart({ name: '', partNumber: '', cost: '' });
    setSubmitStep(null);
    autoFilledDescRef.current = '';
    resetReceipt();

    if (maintenance) {
      const hasFreq = !!(maintenance.frequency && maintenance.frequency > 0);
      const hasUsage = !!(maintenance.mileageInterval && maintenance.mileageInterval > 0);
      setActiveMode(maintenance.vehicleId ? 'vehicle' : 'appliance');
      setTrackingMode(hasFreq && hasUsage ? 'both' : hasUsage ? 'usage' : 'time');
      setServiceCategories(maintenance.serviceCategories ? [...maintenance.serviceCategories] : []);
      setFormData({
        applianceId: maintenance.applianceId || '',
        vehicleId: maintenance.vehicleId || '',
        homeFeature: maintenance.homeFeature || '',
        companyId: maintenance.companyId || '',
        description: maintenance.description,
        partNumber: maintenance.partNumber || '',
        frequency: maintenance.frequency?.toString() || '',
        frequencyUnit: maintenance.frequencyUnit || 'months',
        mileageInterval: maintenance.mileageInterval?.toString() || '',
        intervalType: maintenance.intervalType || 'miles',
        lastCompletedDate: '', // Not editable when editing - use the completion records
        lastCompletedMileage: '',
      });
    } else {
      const preselectedVehicle = preselectedVehicleId
        ? vehiclesRef.current.find(v => v.id === preselectedVehicleId)
        : undefined;
      setActiveMode(mode);
      setTrackingMode('both');
      setServiceCategories(initialServiceCategories ? [...initialServiceCategories] : []);
      setFormData({
        applianceId: preselectedApplianceId || '',
        vehicleId: preselectedVehicleId || '',
        homeFeature: preselectedHomeFeature || '',
        companyId: '',
        description: initialDescription || '',
        partNumber: '',
        frequency: '',
        frequencyUnit: 'months',
        mileageInterval: '',
        intervalType: preselectedVehicle ? getVehicleUsageUnit(preselectedVehicle) : 'miles',
        lastCompletedDate: '',
        lastCompletedMileage: '',
      });
    }
  }, [
    isOpen,
    maintenance,
    mode,
    preselectedApplianceId,
    preselectedVehicleId,
    preselectedHomeFeature,
    initialDescription,
    initialServiceCategories,
    resetReceipt,
  ]);

  const handleHomeFeatureChange = (value: string) => {
    if (value === ADD_CUSTOM_FEATURE) {
      setShowCustomFeatureInput(true);
      setFormData(prev => ({ ...prev, homeFeature: '' }));
    } else if (value === '__none__') {
      setShowCustomFeatureInput(false);
      setCustomFeatureName('');
      setFormData(prev => ({ ...prev, homeFeature: '' }));
    } else {
      setShowCustomFeatureInput(false);
      setCustomFeatureName('');
      setFormData(prev => ({ ...prev, homeFeature: value }));
    }
  };

  const handleAddCustomFeature = () => {
    const trimmed = customFeatureName.trim();
    if (!trimmed) {
      toast({
        title: 'Feature name required',
        description: 'Please enter a name for the custom feature.',
        variant: 'destructive',
      });
      return;
    }

    // Check if it already exists
    if (allHomeFeatures.some(f => f.toLowerCase() === trimmed.toLowerCase())) {
      // Just select it
      setFormData(prev => ({ ...prev, homeFeature: allHomeFeatures.find(f => f.toLowerCase() === trimmed.toLowerCase()) || trimmed }));
    } else {
      // Add to custom features and select it
      addCustomHomeFeature(trimmed);
      setFormData(prev => ({ ...prev, homeFeature: trimmed }));
    }
    
    setShowCustomFeatureInput(false);
    setCustomFeatureName('');
    toast({
      title: 'Home feature added',
      description: `"${trimmed}" has been added and selected.`,
    });
  };

  const handleAddPart = () => {
    if (!newPart.name.trim()) {
      toast({
        title: 'Part name required',
        description: 'Please enter a name for the part.',
        variant: 'destructive',
      });
      return;
    }

    setParts(prev => [...prev, { 
      name: newPart.name.trim(), 
      partNumber: newPart.partNumber?.trim() || undefined,
      cost: newPart.cost?.trim() || undefined,
    }]);
    setNewPart({ name: '', partNumber: '', cost: '' });
    setShowAddPart(false);
  };

  const handleRemovePart = (index: number) => {
    setParts(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (isVehicleMode && !formData.vehicleId) {
      toast({
        title: 'Vehicle required',
        description: 'Please select a vehicle.',
        variant: 'destructive',
      });
      return;
    }

    // For home maintenance, require either an appliance OR a home feature
    if (!isVehicleMode && !formData.applianceId && !formData.homeFeature) {
      toast({
        title: 'Selection required',
        description: 'Please select either an appliance or a home feature.',
        variant: 'destructive',
      });
      return;
    }

    if (!formData.description.trim()) {
      toast({
        title: 'Description required',
        description: 'Please enter a maintenance description.',
        variant: 'destructive',
      });
      return;
    }

    const parsedFreq = showTimeFields && formData.frequency ? parseInt(formData.frequency, 10) : NaN;
    const parsedUsage = showUsageFields && formData.mileageInterval ? parseInt(formData.mileageInterval, 10) : NaN;
    const validFreq = Number.isFinite(parsedFreq) && parsedFreq >= 1 ? parsedFreq : undefined;
    const validUsage = Number.isFinite(parsedUsage) && parsedUsage >= 1 ? parsedUsage : undefined;

    if (!isLogOnly) {
      if (!isVehicleMode || trackingMode === 'time') {
        if (!validFreq) {
          toast({
            title: 'Valid frequency required',
            description: 'Please enter a valid frequency number for scheduled maintenance.',
            variant: 'destructive',
          });
          return;
        }
      } else if (trackingMode === 'usage') {
        if (!validUsage) {
          toast({
            title: `Valid ${formData.intervalType === 'hours' ? 'hours' : 'mileage'} interval required`,
            description: `Please enter a valid ${formData.intervalType === 'hours' ? 'hours' : 'mileage'} interval.`,
            variant: 'destructive',
          });
          return;
        }
      } else if (!validFreq && !validUsage) {
        toast({
          title: 'Schedule interval required',
          description: 'Please enter a time frequency, a mileage/hours interval, or both.',
          variant: 'destructive',
        });
        return;
      }
    }

    setIsSubmitting(true);
    const initialDate = formData.lastCompletedDate.trim();
    const initialMileage = showUsageFields ? formData.lastCompletedMileage.trim() : '';
    const hasBaselineReceipt = !isEditing && !!receipt.receiptFile;
    setSubmitStep(hasBaselineReceipt ? 'upload' : 'save');
    try {
      let receiptImetaRow: string[] | undefined;
      if (hasBaselineReceipt) {
        try {
          receiptImetaRow = await receipt.uploadSelectedReceipt();
          setSubmitStep('save');
        } catch {
          return;
        }
      }

      const data = {
        applianceId: isVehicleMode ? undefined : (formData.applianceId || undefined),
        vehicleId: isVehicleMode ? formData.vehicleId : undefined,
        homeFeature: isVehicleMode ? undefined : (formData.homeFeature || undefined),
        companyId: formData.companyId || undefined,
        description: formData.description.trim(),
        parts: parts.length > 0 ? parts : undefined,
        isLogOnly: isLogOnly ? true : undefined,
        frequency: isLogOnly ? undefined : validFreq,
        frequencyUnit: isLogOnly || !validFreq ? undefined : formData.frequencyUnit,
        mileageInterval: isLogOnly ? undefined : validUsage,
        intervalType: isLogOnly || !validUsage ? undefined : formData.intervalType,
        serviceCategories: isVehicleMode
          ? (serviceCategories.length > 0 ? serviceCategories : [])
          : undefined,
        ...(isEditing && maintenance?.isArchived !== undefined ? { isArchived: maintenance.isArchived } : {}),
      };

      if (isEditing && maintenance) {
        await updateMaintenance(maintenance.id, data);
        toast({
          title: 'Maintenance updated',
          description: 'Your maintenance schedule has been updated.',
        });
      } else {
        const maintenanceId = await createMaintenance(data);

        // If a last completed date, baseline mileage/hours, or receipt was provided, create an initial completion record
        if (initialDate || initialMileage || receiptImetaRow) {
          try {
            if (receiptImetaRow) {
              await createCompletion(
                maintenanceId,
                initialDate || getTodayFormatted(),
                initialMileage || undefined,
                undefined,
                undefined,
                receiptImetaRow,
              );
            } else {
              await createCompletion(
                maintenanceId,
                initialDate || getTodayFormatted(),
                initialMileage || undefined,
              );
            }
          } catch (completionError) {
            logger.error('Failed to create initial completion record:', completionError);
            // Don't fail the whole operation if completion creation fails
          }
        }

        await onSaved?.(maintenanceId);

        toast({
          title: 'Maintenance added',
          description: 'Your maintenance schedule has been added.',
        });
      }
      onClose();
    } catch {
      toast({
        title: 'Error',
        description: `Failed to ${isEditing ? 'update' : 'add'} maintenance. Please try again.`,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
      setSubmitStep(null);
    }
  };

  // Check if home maintenance can be submitted (either appliance or home feature selected)
  const canSubmitHomeMaintenance = formData.applianceId || formData.homeFeature;

  return (
    <>
    {!isAndroidApp && (
      <input
        ref={receipt.receiptInputRef}
        type="file"
        accept={RECEIPT_FILE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={receipt.handleReceiptChange}
      />
    )}

    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isAndroidApp) {
          onClose();
        }
      }}
    >
      <DialogContent
        hideCloseButton={isAndroidApp}
        className="max-w-[95vw] sm:max-w-lg max-h-[90dvh] overflow-y-auto"
        onPointerDownOutside={(e) => e.preventDefault()}
        onFocusOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          if (isAndroidApp) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isVehicleMode ? (
              <Car className="h-5 w-5 text-sky-600" />
            ) : (
              <Home className="h-5 w-5 text-sky-600" />
            )}
            {isEditing ? 'Edit Maintenance' : `Add ${isVehicleMode ? 'Vehicle' : 'Home'} Maintenance`}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {allowModeSwitch && !isEditing && (
            <div className="space-y-2">
              <Label>Maintenance Target</Label>
              <div
                role="group"
                aria-label="Maintenance Target"
                className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
              >
                <button
                  type="button"
                  aria-pressed={!isVehicleMode}
                  onClick={() => {
                    if (!isVehicleMode) return;
                    setActiveMode('appliance');
                    setServiceCategories([]);
                    setFormData((prev) => ({
                      ...prev,
                      vehicleId: '',
                      mileageInterval: '',
                      lastCompletedMileage: '',
                    }));
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    !isVehicleMode
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Home className="h-3.5 w-3.5 shrink-0" />
                  <span>Home / Appliance</span>
                </button>
                <button
                  type="button"
                  aria-pressed={isVehicleMode}
                  onClick={() => {
                    if (isVehicleMode) return;
                    setActiveMode('vehicle');
                    setTrackingMode('both');
                    setShowCustomFeatureInput(false);
                    setCustomFeatureName('');
                    setFormData((prev) => ({
                      ...prev,
                      applianceId: '',
                      homeFeature: '',
                    }));
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    isVehicleMode
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Car className="h-3.5 w-3.5 shrink-0" />
                  <span>Vehicle</span>
                </button>
              </div>
            </div>
          )}

          {/* Appliance or Vehicle Selection */}
          {isVehicleMode ? (
            <div className="space-y-2">
              <Label>Vehicle *</Label>
              <Select
                value={formData.vehicleId}
                onValueChange={(value) => {
                  const nextVehicle = vehicles.find((v) => v.id === value);
                  setFormData(prev => ({
                    ...prev,
                    vehicleId: value,
                    intervalType: !isEditing && !prev.mileageInterval && nextVehicle
                      ? getVehicleUsageUnit(nextVehicle)
                      : prev.intervalType,
                  }));
                }}
                disabled={isEditing}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a vehicle" />
                </SelectTrigger>
                <SelectContent>
                  {vehicles.length === 0 ? (
                    <div className="p-2 text-sm text-muted-foreground text-center">
                      No vehicles found. Add a vehicle first.
                    </div>
                  ) : (
                    vehicles.map((vehicle) => (
                      <SelectItem key={vehicle.id} value={vehicle.id}>
                        {vehicle.name} ({vehicle.vehicleType})
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>

              {/* Show vehicle purchase date if selected */}
              {selectedVehicle?.purchaseDate && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 p-2 rounded">
                  <Calendar className="h-4 w-4" />
                  <span>Purchased: {selectedVehicle.purchaseDate}</span>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Home Feature Selection */}
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <TreePine className="h-4 w-4 text-green-600" />
                  Home Feature
                </Label>
                {showCustomFeatureInput ? (
                  <div className="flex gap-2">
                    <Input
                      value={customFeatureName}
                      onChange={(e) => setCustomFeatureName(e.target.value)}
                      placeholder="Enter custom feature name"
                      className="flex-1"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomFeature();
                        } else if (e.key === 'Escape') {
                          setShowCustomFeatureInput(false);
                          setCustomFeatureName('');
                        }
                      }}
                    />
                    <Button onClick={handleAddCustomFeature} size="icon">
                      <Plus className="h-4 w-4" />
                    </Button>
                    <Button 
                      variant="outline" 
                      onClick={() => {
                        setShowCustomFeatureInput(false);
                        setCustomFeatureName('');
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Select
                    value={formData.homeFeature}
                    onValueChange={handleHomeFeatureChange}
                    disabled={isEditing && !!maintenance?.homeFeature}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a home feature (optional)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__" className="text-muted-foreground">
                        None
                      </SelectItem>
                      {allHomeFeatures.map((feature) => (
                        <SelectItem key={feature} value={feature}>
                          {feature}
                        </SelectItem>
                      ))}
                      <SelectItem value={ADD_CUSTOM_FEATURE} className="text-sky-600">
                        <span className="flex items-center gap-2">
                          <Plus className="h-4 w-4" />
                          Add custom feature...
                        </span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Appliance Selection */}
              <div className="space-y-2">
                <Label>Appliance</Label>
                <Select
                  value={formData.applianceId}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, applianceId: value === '__none__' ? '' : value }))}
                  disabled={isEditing && !!maintenance?.applianceId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select an appliance (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-muted-foreground">
                      None
                    </SelectItem>
                    {appliances.map((appliance) => (
                      <SelectItem key={appliance.id} value={appliance.id}>
                        {appliance.model} {appliance.room && `(${appliance.room})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Show appliance purchase date if selected */}
                {selectedAppliance?.purchaseDate && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 p-2 rounded">
                    <Calendar className="h-4 w-4" />
                    <span>Installed/Purchased: {selectedAppliance.purchaseDate}</span>
                  </div>
                )}
              </div>

              {/* Validation hint */}
              {!canSubmitHomeMaintenance && (
                <p className="text-sm text-amber-600 dark:text-amber-400">
                  Please select at least one: a home feature or an appliance.
                </p>
              )}
            </>
          )}

          {/* Vehicle Service Component / Category */}
          {isVehicleMode && (
            <VehicleServiceCategoryPicker
              vehicleType={selectedVehicle?.vehicleType}
              selected={serviceCategories}
              onChange={setServiceCategories}
              disabled={isSubmitting}
              onAutoFillDescription={(suggested) => {
                setFormData((prev) => {
                  if (!prev.description.trim() || prev.description === autoFilledDescRef.current) {
                    autoFilledDescRef.current = suggested;
                    return { ...prev, description: suggested };
                  }
                  return prev;
                });
              }}
            />
          )}

          {/* Maintenance Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Maintenance Description *</Label>
            <Input
              id="description"
              value={formData.description}
              onChange={(e) => {
                const val = e.target.value;
                if (val !== autoFilledDescRef.current) {
                  autoFilledDescRef.current = '';
                }
                setFormData(prev => ({ ...prev, description: val }));
              }}
              placeholder="e.g., Change filter, Clean coils, etc."
            />
          </div>

          {/* Parts Section */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Package className="h-4 w-4" />
              Parts
            </Label>
            
            {/* List of added parts */}
            {parts.length > 0 && (
              <div className="space-y-2">
                {parts.map((part, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{part.name}</p>
                      <div className="flex gap-3 text-xs text-muted-foreground">
                        {part.partNumber && <span>Part #: {part.partNumber}</span>}
                        {part.cost && <span>Cost: {formatForDisplay(part.cost)}</span>}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={() => handleRemovePart(index)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Add Part Form */}
            {showAddPart ? (
              <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
                <div className="space-y-2">
                  <Label htmlFor="partName" className="text-sm">Part Name *</Label>
                  <Input
                    id="partName"
                    value={newPart.name}
                    onChange={(e) => setNewPart(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g., Oil Filter"
                    autoFocus
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="partNumber" className="text-sm">Part Number</Label>
                    <Input
                      id="partNumber"
                      value={newPart.partNumber || ''}
                      onChange={(e) => setNewPart(prev => ({ ...prev, partNumber: e.target.value }))}
                      placeholder="Optional"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="partCost" className="text-sm">Cost</Label>
                    <Input
                      id="partCost"
                      value={newPart.cost || ''}
                      onChange={(e) => setNewPart(prev => ({ ...prev, cost: e.target.value }))}
                      placeholder="e.g., $12.99"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button onClick={handleAddPart} size="sm">
                    Add Part
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setShowAddPart(false);
                      setNewPart({ name: '', partNumber: '', cost: '' });
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowAddPart(true)}
                className="w-full"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Part
              </Button>
            )}
          </div>

          {/* Company/Service Provider */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-orange-600" />
              Service Provider
            </Label>
            <Select
              value={formData.companyId}
              onValueChange={(value) => setFormData(prev => ({ ...prev, companyId: value === '__none__' ? '' : value }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a company (optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__" className="text-muted-foreground">
                  None
                </SelectItem>
                {companies.length === 0 ? (
                  <div className="p-2 text-sm text-muted-foreground text-center">
                    No companies found. Add one in the Company/Service tab.
                  </div>
                ) : (
                  companies.map((company) => (
                    <SelectItem key={company.id} value={company.id}>
                      {company.name} ({company.serviceType})
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Link this task to a company from your Company/Service list
            </p>
          </div>

          {/* Tracking Mode Selector (vehicle scheduled maintenance only) */}
          {isVehicleMode && !isLogOnly && (
            <div className="space-y-2">
              <Label>Track By</Label>
              <div
                role="group"
                aria-label="Track By"
                className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
              >
                {TRACKING_MODES.map((option) => {
                  const active = trackingMode === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTrackingMode(option.value)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {trackingMode === 'both' && (
                <p className="text-xs text-muted-foreground">
                  Enter a time interval, a mileage/hours interval, or both (whichever comes first).
                </p>
              )}
            </div>
          )}

          {/* Frequency */}
          {showTimeFields && (
            <div className="space-y-2">
              <Label htmlFor="frequency">
                {isVehicleMode && trackingMode === 'both' ? 'Time Frequency' : 'Frequency *'}
              </Label>
              <div className="flex gap-2">
                <Input
                  id="frequency"
                  type="number"
                  min="1"
                  value={formData.frequency}
                  onChange={(e) => setFormData(prev => ({ ...prev, frequency: e.target.value }))}
                  placeholder="Enter number"
                  className="flex-1"
                />
                <Select
                  value={formData.frequencyUnit}
                  onValueChange={(value) => setFormData(prev => ({
                    ...prev,
                    frequencyUnit: value as NonNullable<MaintenanceSchedule['frequencyUnit']>
                  }))}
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
            </div>
          )}

          {/* Mileage/Hours Interval (for vehicles only) */}
          {showUsageFields && (
            <div className="space-y-2">
              <Label htmlFor="mileageInterval">
                {formData.intervalType === 'hours' ? 'Hours' : 'Mileage'} Interval
                {trackingMode === 'usage' ? ' *' : ''}
              </Label>
              <div className="flex gap-2">
                <Input
                  id="mileageInterval"
                  type="number"
                  min="1"
                  value={formData.mileageInterval}
                  onChange={(e) => setFormData(prev => ({ ...prev, mileageInterval: e.target.value }))}
                  placeholder={formData.intervalType === 'hours' ? 'e.g., 100' : 'e.g., 5000'}
                  className="flex-1"
                />
                <Select
                  value={formData.intervalType}
                  onValueChange={(value) => setFormData(prev => ({ ...prev, intervalType: value as IntervalType }))}
                >
                  <SelectTrigger className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INTERVAL_TYPES.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-xs text-muted-foreground">
                {trackingMode === 'usage'
                  ? 'Track maintenance by mileage/engine hours only (no fixed time interval). Update your vehicle\'s reading to stay accurate.'
                  : `Track maintenance by ${formData.intervalType === 'hours' ? 'engine hours' : 'mileage'} in addition to or instead of time.`}
              </p>
            </div>
          )}

          {/* Last Completed Date (only for new maintenance) */}
          {!isEditing && (
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  <span className="text-sm font-medium">Last Completed Date (optional)</span>
                </div>
                <DateInput
                  id="lastCompletedDate"
                  value={formData.lastCompletedDate}
                  onChange={(value) => setFormData(prev => ({ ...prev, lastCompletedDate: value }))}
                />
                <p className="text-xs text-muted-foreground">
                  When was this task last completed? This will be used to calculate the next due date.
                </p>
              </div>

              {showUsageFields && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="lastCompletedMileage" className="flex items-center gap-2 text-sm font-medium">
                      <Gauge className="h-4 w-4 text-sky-600" />
                      Last Completed {formData.intervalType === 'hours' ? 'Hours' : 'Mileage'} (optional)
                    </Label>
                    {selectedVehicleCurrentUsage.value !== null && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs text-primary"
                        onClick={() =>
                          setFormData(prev => ({
                            ...prev,
                            lastCompletedMileage: String(selectedVehicleCurrentUsage.value),
                          }))
                        }
                      >
                        Use current ({formatUsageReading(selectedVehicleCurrentUsage.value, selectedVehicleCurrentUsage.unit, true)})
                      </Button>
                    )}
                  </div>
                  <Input
                    id="lastCompletedMileage"
                    type="number"
                    min="0"
                    step="any"
                    value={formData.lastCompletedMileage}
                    onChange={(e) => setFormData(prev => ({ ...prev, lastCompletedMileage: e.target.value }))}
                    placeholder={formData.intervalType === 'hours' ? 'e.g., 250' : 'e.g., 45000'}
                  />
                  <p className="text-xs text-muted-foreground">
                    Sets your starting reading so CypherLog can calculate when this task is next due.
                  </p>
                </div>
              )}

              {/* Optional receipt for baseline completion */}
              <div className="space-y-2">
                <Label className="flex items-center gap-2 text-sm font-medium">
                  <Receipt className="h-4 w-4 text-muted-foreground" />
                  Receipt for Baseline (optional)
                </Label>
                {!receipt.canUploadReceipt ? (
                  <Alert>
                    <Info className="h-4 w-4" />
                    <AlertTitle className="text-sm">Receipt attachment</AlertTitle>
                    <AlertDescription className="text-xs">
                      File uploads are only available to household owners and contributors.
                    </AlertDescription>
                  </Alert>
                ) : receipt.receiptFile ? (
                  <div className="flex items-center gap-2 flex-wrap rounded-md border p-2 bg-muted/30">
                    <span className="text-sm truncate flex-1 min-w-0">{receipt.receiptFile.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                      disabled={isSubmitting}
                      onClick={() => receipt.setReceiptFile(null)}
                    >
                      Remove
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={receipt.handleChooseReceipt}
                    disabled={isSubmitting || receipt.isPickingReceipt}
                  >
                    <ImagePlus className="h-4 w-4 mr-2" />
                    {receipt.isPickingReceipt ? 'Opening picker...' : 'Choose receipt (image or PDF)'}
                  </Button>
                )}
                <p className="text-xs text-muted-foreground">
                  Optional. Attaching a receipt records a baseline completion for today if no date is entered.
                </p>
              </div>
            </div>
          )}

          {/* Preview Next Due Date / Usage */}
          {(previewDueDate || previewNextUsage !== null) && (
            <div className="flex flex-col gap-1 text-sm bg-primary/10 text-primary p-3 rounded-lg">
              {previewDueDate && (
                <div className="flex items-center gap-2">
                  <Info className="h-4 w-4 shrink-0" />
                  <span>Next due date will be: <strong>{formatDueDate(previewDueDate)}</strong></span>
                </div>
              )}
              {previewNextUsage !== null && (
                <div className="flex items-center gap-2">
                  <Gauge className="h-4 w-4 shrink-0" />
                  <span>Next due at: <strong>{formatUsageReading(previewNextUsage, formData.intervalType)}</strong></span>
                </div>
              )}
            </div>
          )}
          {showUsageFields && Number.isFinite(parsedPreviewUsage) && parsedPreviewUsage >= 1 && baselineUsageReading === null && !isEditing && !previewDueDate && (
            <div className="flex items-start gap-2 text-xs bg-muted/60 text-muted-foreground p-3 rounded-lg">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Tip: Enter the {formData.intervalType === 'hours' ? 'hours' : 'mileage'} when this was last done above so CypherLog can calculate when it&apos;s next due.
              </span>
            </div>
          )}
        </div>

        {/* Action Buttons - Bottom Left */}
        <div className="flex justify-start gap-2 pt-4 border-t">
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || (isVehicleMode ? vehicles.length === 0 : !canSubmitHomeMaintenance)}
          >
            {isSubmitting
              ? submitStep === 'upload'
                ? 'Uploading receipt...'
                : 'Saving...'
              : 'Save'}
          </Button>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Discard
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}
