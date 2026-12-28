import { useState, useEffect, useRef } from 'react';
import { format } from 'date-fns';
import {
  Car,
  Gauge,
  Wrench,
  Plus,
  X,
  Package,
  Building2,
  Receipt,
  ImagePlus,
  Info,
  DollarSign,
  StickyNote,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DateInput } from '@/components/ui/date-input';
import { useVehicles, useVehicleActions } from '@/hooks/useVehicles';
import { useCompanies } from '@/hooks/useCompanies';
import {
  formatUsageReading,
  getVehicleCurrentUsage,
  parseUsageReading,
  useMaintenanceActions,
} from '@/hooks/useMaintenance';
import { useMaintenanceCompletionActions } from '@/hooks/useMaintenanceCompletions';
import { useCurrency } from '@/hooks/useCurrency';
import { RECEIPT_FILE_ACCEPT, useReceiptPicker } from '@/hooks/useReceiptPicker';
import { toast } from '@/hooks/useToast';
import { OpenRecommendationsBanner } from '@/components/maintenance/OpenRecommendationsBanner';
import { RecommendationDraftEditor } from '@/components/maintenance/RecommendationDraftEditor';
import { VehicleServiceCategoryPicker } from '@/components/vehicles/VehicleServiceCategoryPicker';
import { useRecommendationDrafts } from '@/hooks/useRecommendationDrafts';
import type { MaintenancePart, VehicleServiceCategoryId } from '@/lib/types';

interface LogMaintenanceDialogProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedVehicleId?: string;
  initialDescription?: string;
  initialCost?: string;
  initialServiceCategories?: VehicleServiceCategoryId[];
  onLogged?: (maintenanceId: string, completionId: string) => void | Promise<void>;
}

// Get today's date in MM/DD/YYYY format
function getTodayFormatted(): string {
  return format(new Date(), 'MM/dd/yyyy');
}

export function LogMaintenanceDialog({
  isOpen,
  onClose,
  preselectedVehicleId,
  initialDescription,
  initialCost,
  initialServiceCategories,
  onLogged,
}: LogMaintenanceDialogProps) {
  const { data: vehicles = [] } = useVehicles();
  const { formatForDisplay } = useCurrency();
  const { data: companies = [] } = useCompanies();
  const { updateVehicle } = useVehicleActions();
  const { createMaintenance } = useMaintenanceActions();
  const { createCompletion } = useMaintenanceCompletionActions();
  const receipt = useReceiptPicker();
  const { isAndroidApp, resetReceipt } = receipt;
  const recDrafts = useRecommendationDrafts();
  const { reset: resetRecommendations } = recDrafts;
  const prevIsOpenRef = useRef(false);
  const autoFilledDescRef = useRef('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  /** Shown while isSubmitting: upload runs before saving record to server. */
  const [submitStep, setSubmitStep] = useState<'upload' | 'save' | null>(null);

  const [formData, setFormData] = useState({
    vehicleId: '',
    description: '',
    companyId: '',
    mileage: '',
    cost: '',
    notes: '',
    completedDate: getTodayFormatted(),
  });
  const [serviceCategories, setServiceCategories] = useState<VehicleServiceCategoryId[]>([]);

  // Parts state
  const [parts, setParts] = useState<MaintenancePart[]>([]);
  const [showAddPart, setShowAddPart] = useState(false);
  const [newPart, setNewPart] = useState<MaintenancePart>({ name: '', partNumber: '', cost: '' });

  // Get the selected vehicle and its primary usage unit (miles vs hours)
  const selectedVehicle = vehicles.find(v => v.id === formData.vehicleId);
  const selectedUsage = getVehicleCurrentUsage(selectedVehicle);
  const usageLabel = selectedUsage.unit === 'hours' ? 'Hours' : 'Mileage';

  // Reset only on closed → open. Resetting whenever `preselectedVehicleId` changed while open
  // wiped the receipt right after the native file picker returned on some Android WebViews.
  useEffect(() => {
    const opening = isOpen && !prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;
    if (!opening) return;
    setFormData({
      vehicleId: preselectedVehicleId || '',
      description: initialDescription || '',
      companyId: '',
      mileage: '',
      cost: initialCost || '',
      notes: '',
      completedDate: getTodayFormatted(),
    });
    setServiceCategories(initialServiceCategories ? [...initialServiceCategories] : []);
    autoFilledDescRef.current = '';
    setParts([]);
    setShowAddPart(false);
    setNewPart({ name: '', partNumber: '', cost: '' });
    resetReceipt();
    resetRecommendations();
  }, [
    isOpen,
    preselectedVehicleId,
    initialDescription,
    initialCost,
    initialServiceCategories,
    resetReceipt,
    resetRecommendations,
  ]);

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
    if (!formData.vehicleId) {
      toast({
        title: 'Vehicle required',
        description: 'Please select a vehicle.',
        variant: 'destructive',
      });
      return;
    }

    if (!formData.description.trim()) {
      toast({
        title: 'Description required',
        description: 'Please enter a description of the maintenance performed.',
        variant: 'destructive',
      });
      return;
    }

    if (!formData.completedDate) {
      toast({
        title: 'Date required',
        description: 'Please select the date the maintenance was performed.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    setSubmitStep(receipt.receiptFile ? 'upload' : 'save');
    try {
      let receiptImetaRow: string[] | undefined;
      if (receipt.receiptFile) {
        try {
          receiptImetaRow = await receipt.uploadSelectedReceipt();
          setSubmitStep('save');
        } catch {
          setIsSubmitting(false);
          setSubmitStep(null);
          return;
        }
      }

      const finalRecommendations = recDrafts.getFinalItems();
      const cleanedReading = formData.mileage.replace(/,/g, '').trim() || undefined;

      // Create a log-only maintenance schedule
      const maintenanceId = await createMaintenance({
        vehicleId: formData.vehicleId,
        description: formData.description.trim(),
        companyId: formData.companyId || undefined,
        serviceCategories: serviceCategories.length > 0 ? serviceCategories : undefined,
        isLogOnly: true,
      });

      // Create the completion record with notes, cost, parts, receipt, and recommendations
      const completionId = await createCompletion(
        maintenanceId,
        formData.completedDate, // Already in MM/DD/YYYY format
        cleanedReading,
        formData.notes.trim() || undefined,
        parts.length > 0 ? parts : undefined,
        receiptImetaRow,
        {
          cost: formData.cost.trim() || undefined,
          recommendations: finalRecommendations.length > 0 ? finalRecommendations : undefined,
        },
      );

      // Update the vehicle's current usage reading if higher than existing
      if (cleanedReading && selectedVehicle) {
        const newReading = parseUsageReading(cleanedReading);
        if (newReading !== null && (selectedUsage.value === null || newReading > selectedUsage.value)) {
          await updateVehicle(selectedVehicle.id, {
            ...selectedVehicle,
            [selectedUsage.field]: String(newReading),
          });
        }
      }

      await onLogged?.(maintenanceId, completionId);

      toast({
        title: 'Maintenance logged',
        description: `Maintenance for ${selectedVehicle?.name || 'vehicle'} has been recorded.`,
      });
      onClose();
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to log maintenance. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
      setSubmitStep(null);
    }
  };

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
            <Wrench className="h-5 w-5 text-primary" />
            Log Maintenance Task
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Vehicle Selection */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Car className="h-4 w-4" />
              Vehicle *
            </Label>
            <Select
              value={formData.vehicleId}
              onValueChange={(value) => setFormData(prev => ({ ...prev, vehicleId: value }))}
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

            {/* Show vehicle current reading if selected */}
            {selectedUsage.value !== null && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 p-2 rounded">
                <Gauge className="h-4 w-4" />
                <span>
                  Current {selectedUsage.unit === 'hours' ? 'reading' : 'mileage'}: {formatUsageReading(selectedUsage.value, selectedUsage.unit, true)}
                </span>
              </div>
            )}
          </div>

          {/* Open recommendations recall banner */}
          <OpenRecommendationsBanner vehicleId={formData.vehicleId || undefined} />

          {/* Service Component / Category */}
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

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">Description *</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => {
                const val = e.target.value;
                if (val !== autoFilledDescRef.current) {
                  autoFilledDescRef.current = '';
                }
                setFormData(prev => ({ ...prev, description: val }));
              }}
              placeholder="Describe the maintenance performed (e.g., Oil change, Brake pad replacement)"
              rows={2}
            />
          </div>

          {/* Receipt — placed early so it is visible on small screens (e.g. Android) */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Receipt className="h-4 w-4" />
              Add receipt (optional)
            </Label>
            {!receipt.canUploadReceipt ? (
              <Alert>
                <Info className="h-4 w-4" />
                <AlertTitle className="text-sm">Receipt attachment</AlertTitle>
                <AlertDescription className="text-xs">
                  File uploads are only available to household owners and contributors.
                </AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-2">
                {receipt.receiptFile ? (
                  <div className="flex items-center gap-2 flex-wrap rounded-md border p-2 bg-muted/30">
                    <span className="text-sm truncate flex-1 min-w-0">{receipt.receiptFile.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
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
                    disabled={receipt.isPickingReceipt}
                  >
                    <ImagePlus className="h-4 w-4 mr-2" />
                    {receipt.isPickingReceipt ? 'Opening picker...' : 'Choose receipt (image or PDF)'}
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Service Provider / Company */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Building2 className="h-4 w-4" />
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
          </div>

          {/* Parts Section */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Package className="h-4 w-4" />
              Parts Used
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

          {/* Reading & Total Cost */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="mileage" className="flex items-center gap-2">
                <Gauge className="h-4 w-4" />
                Current {usageLabel}
              </Label>
              <Input
                id="mileage"
                type="number"
                min="0"
                step="any"
                value={formData.mileage}
                onChange={(e) => setFormData(prev => ({ ...prev, mileage: e.target.value }))}
                placeholder={selectedUsage.unit === 'hours' ? 'e.g., 250' : 'e.g., 45000'}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="totalCost" className="flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Total Cost (optional)
              </Label>
              <Input
                id="totalCost"
                value={formData.cost}
                onChange={(e) => setFormData(prev => ({ ...prev, cost: e.target.value }))}
                placeholder="e.g., $85.00"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground -mt-2">
            If a higher {selectedUsage.unit === 'hours' ? 'reading' : 'mileage'} is entered, the vehicle&apos;s current reading updates automatically.
          </p>

          {/* Service Notes */}
          <div className="space-y-2">
            <Label htmlFor="serviceNotes" className="flex items-center gap-2">
              <StickyNote className="h-4 w-4" />
              Service Notes (optional)
            </Label>
            <Textarea
              id="serviceNotes"
              value={formData.notes}
              onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
              placeholder="Technician findings, fluid specs, shop observations..."
              rows={3}
            />
          </div>

          {/* Recommendations / Follow-Ups */}
          <RecommendationDraftEditor
            draftState={recDrafts}
            isVehicle
            usageUnit={selectedUsage.unit}
            currentUsage={selectedUsage.value}
            disabled={isSubmitting}
            idPrefix="log-veh-rec"
          />

          {/* Date */}
          <DateInput
            id="completedDate"
            label="Date Performed *"
            value={formData.completedDate}
            onChange={(value) => setFormData(prev => ({ ...prev, completedDate: value }))}
            showTodayCheckbox
          />
        </div>

        {/* Action Buttons */}
        <div className="flex justify-start gap-2 pt-4 border-t">
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || vehicles.length === 0}
          >
            {isSubmitting
              ? submitStep === 'upload'
                ? 'Uploading receipt...'
                : 'Saving & syncing...'
              : 'Log Maintenance'}
          </Button>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}
