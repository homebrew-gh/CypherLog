import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  ClipboardList,
  DollarSign,
  Gauge,
  ImagePlus,
  Info,
  Package,
  Plus,
  Receipt,
  StickyNote,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DateInput } from '@/components/ui/date-input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { MaintenanceReceiptThumb } from '@/components/MaintenanceReceiptThumb';
import { RecommendationDraftEditor } from '@/components/maintenance/RecommendationDraftEditor';
import { VehicleServiceCategoryPicker } from '@/components/vehicles/VehicleServiceCategoryPicker';
import { useApplianceById } from '@/hooks/useAppliances';
import { useCompanies } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import {
  formatUsageReading,
  getVehicleCurrentUsage,
  getVehicleUsageUnit,
  useMaintenanceActions,
} from '@/hooks/useMaintenance';
import { useMaintenanceCompletionActions } from '@/hooks/useMaintenanceCompletions';
import { RECEIPT_FILE_ACCEPT, useReceiptPicker } from '@/hooks/useReceiptPicker';
import { useRecommendationDrafts } from '@/hooks/useRecommendationDrafts';
import { toast } from '@/hooks/useToast';
import { useVehicleById } from '@/hooks/useVehicles';
import { cn } from '@/lib/utils';
import type {
  MaintenanceCompletion,
  MaintenancePart,
  MaintenanceSchedule,
  VehicleServiceCategoryId,
} from '@/lib/types';

const DATE_REGEX = /^(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/\d{4}$/;

interface EditCompletionDialogProps {
  isOpen: boolean;
  onClose: () => void;
  maintenance: MaintenanceSchedule;
  completion: MaintenanceCompletion;
  siblingCompletionCount?: number;
  onViewSchedule?: () => void;
  onDeleted?: (deletedEntireSchedule: boolean) => void;
}

export function EditCompletionDialog({
  isOpen,
  onClose,
  maintenance,
  completion,
  siblingCompletionCount,
  onViewSchedule,
  onDeleted,
}: EditCompletionDialogProps) {
  const vehicle = useVehicleById(maintenance.vehicleId);
  const appliance = useApplianceById(maintenance.applianceId);
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();
  const { updateMaintenance, deleteMaintenance } = useMaintenanceActions();
  const { updateCompletion, deleteCompletion } = useMaintenanceCompletionActions();
  const receipt = useReceiptPicker();
  const { isAndroidApp, resetReceipt } = receipt;
  const recDrafts = useRecommendationDrafts();
  const { reset: resetRecommendations } = recDrafts;

  const isVehicle = !!maintenance.vehicleId;
  const isLogOnly = !!maintenance.isLogOnly;
  const usageUnit = getVehicleUsageUnit(vehicle, maintenance);
  const currentUsage = getVehicleCurrentUsage(vehicle, maintenance);
  const subjectName = isVehicle
    ? vehicle?.name
    : appliance
      ? maintenance.homeFeature
        ? `${appliance.model} · ${maintenance.homeFeature}`
        : appliance.model
      : maintenance.homeFeature;

  const [description, setDescription] = useState(maintenance.description);
  const [companyId, setCompanyId] = useState(maintenance.companyId || '');
  const [serviceCategories, setServiceCategories] = useState<VehicleServiceCategoryId[]>(
    () => (maintenance.serviceCategories ? [...maintenance.serviceCategories] : []),
  );
  const [completedDate, setCompletedDate] = useState(completion.completedDate);
  const [mileage, setMileage] = useState(completion.mileageAtCompletion || '');
  const [cost, setCost] = useState(completion.cost || '');
  const [notes, setNotes] = useState(completion.notes || '');
  const [parts, setParts] = useState<MaintenancePart[]>(() =>
    completion.parts ? completion.parts.map((p) => ({ ...p })) : [],
  );
  const [showAddPart, setShowAddPart] = useState(false);
  const [newPart, setNewPart] = useState<MaintenancePart>({ name: '', partNumber: '', cost: '' });
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStep, setSaveStep] = useState<'upload' | 'save' | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Initialize only on closed -> open (or switching completion) so returning from Android's
  // native file picker never wipes unsaved edits or the picked receipt.
  const prevKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const activeKey = isOpen ? completion.id : null;
    if (activeKey === prevKeyRef.current) return;
    prevKeyRef.current = activeKey;
    if (!isOpen) return;

    setDescription(maintenance.description);
    setCompanyId(maintenance.companyId || '');
    setServiceCategories(maintenance.serviceCategories ? [...maintenance.serviceCategories] : []);
    setCompletedDate(completion.completedDate);
    setMileage(completion.mileageAtCompletion || '');
    setCost(completion.cost || '');
    setNotes(completion.notes || '');
    setParts(completion.parts ? completion.parts.map((p) => ({ ...p })) : []);
    setShowAddPart(false);
    setNewPart({ name: '', partNumber: '', cost: '' });
    setRemoveReceipt(false);
    setSaveStep(null);
    resetReceipt();
    resetRecommendations(completion.recommendations);
  }, [isOpen, completion, maintenance, resetReceipt, resetRecommendations]);

  const handleAddPart = () => {
    if (!newPart.name.trim()) {
      toast({
        title: 'Part name required',
        description: 'Please enter a name for the part.',
        variant: 'destructive',
      });
      return;
    }
    setParts((prev) => [
      ...prev,
      {
        name: newPart.name.trim(),
        partNumber: newPart.partNumber?.trim() || undefined,
        cost: newPart.cost?.trim() || undefined,
      },
    ]);
    setNewPart({ name: '', partNumber: '', cost: '' });
    setShowAddPart(false);
  };

  const handleRemovePart = (index: number) => {
    setParts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    const trimmedDesc = description.trim();
    if (isLogOnly && !trimmedDesc) {
      toast({
        title: 'Description required',
        description: 'Please enter a description of the maintenance performed.',
        variant: 'destructive',
      });
      return;
    }
    if (!completedDate.trim() || !DATE_REGEX.test(completedDate.trim())) {
      toast({
        title: 'Invalid date format',
        description: 'Please enter the date in MM/DD/YYYY format.',
        variant: 'destructive',
      });
      return;
    }

    setIsSaving(true);
    setSaveStep(receipt.receiptFile ? 'upload' : 'save');
    try {
      let receiptImetaRow: string[] | undefined;
      if (receipt.receiptFile) {
        try {
          receiptImetaRow = await receipt.uploadSelectedReceipt();
          setSaveStep('save');
        } catch {
          return;
        }
      }

      const prevCats = [...(maintenance.serviceCategories ?? [])].sort().join(',');
      const nextCats = [...serviceCategories].sort().join(',');
      const categoriesChanged = isVehicle && prevCats !== nextCats;

      if (
        isLogOnly &&
        (trimmedDesc !== maintenance.description ||
          (companyId || '') !== (maintenance.companyId || '') ||
          categoriesChanged)
      ) {
        await updateMaintenance(maintenance.id, {
          applianceId: maintenance.applianceId,
          vehicleId: maintenance.vehicleId,
          homeFeature: maintenance.homeFeature,
          companyId: companyId || undefined,
          description: trimmedDesc,
          partNumber: maintenance.partNumber,
          parts: maintenance.parts,
          isLogOnly: maintenance.isLogOnly,
          frequency: maintenance.frequency,
          frequencyUnit: maintenance.frequencyUnit,
          mileageInterval: maintenance.mileageInterval,
          intervalType: maintenance.intervalType,
          serviceCategories: isVehicle
            ? (serviceCategories.length > 0 ? serviceCategories : [])
            : maintenance.serviceCategories,
          isArchived: maintenance.isArchived,
        });
      }

      const removingReceipt = !receiptImetaRow && removeReceipt && !!completion.receiptUrl;
      const finalRecommendations = recDrafts.getFinalItems();

      await updateCompletion(completion.id, {
        completedDate: completedDate.trim(),
        ...(isVehicle ? { mileageAtCompletion: mileage.replace(/,/g, '').trim() || undefined } : {}),
        cost: cost.trim() || undefined,
        notes: notes.trim() || undefined,
        parts,
        recommendations: finalRecommendations,
        ...(receiptImetaRow ? { receiptImetaRow } : removingReceipt ? { receiptUrl: null } : {}),
      });

      toast({
        title: 'Log entry updated',
        description: receiptImetaRow
          ? 'Receipt and log entry details saved.'
          : removingReceipt
            ? 'Receipt removed and log entry details saved.'
            : 'Changes to this maintenance log entry have been saved.',
      });
      onClose();
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update log entry. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
      setSaveStep(null);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const deletingEntireSchedule = isLogOnly && (siblingCompletionCount ?? 1) <= 1;
      if (deletingEntireSchedule) {
        await deleteMaintenance(maintenance.id);
      } else {
        await deleteCompletion(completion.id);
      }
      toast({
        title: 'Log entry deleted',
        description: 'The maintenance log entry has been removed.',
      });
      setShowDeleteConfirm(false);
      onDeleted?.(deletingEntireSchedule);
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete log entry. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const subtitleParts = [
    subjectName,
    !isLogOnly ? maintenance.description : undefined,
  ].filter(Boolean);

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
              {isLogOnly ? (
                <ClipboardList className="h-5 w-5 text-blue-600 shrink-0" />
              ) : (
                <Wrench className="h-5 w-5 text-primary shrink-0" />
              )}
              <span>Edit Log Entry</span>
            </DialogTitle>
            {(subtitleParts.length > 0 || onViewSchedule) && (
              <DialogDescription className="flex items-center justify-between gap-2 flex-wrap text-left">
                <span className="truncate">{subtitleParts.join(' · ')}</span>
                {onViewSchedule && (
                  <button
                    type="button"
                    onClick={onViewSchedule}
                    className="text-xs font-medium text-primary hover:underline shrink-0"
                  >
                    View Schedule
                  </button>
                )}
              </DialogDescription>
            )}
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Receipt — placed first for quick access on mobile */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Receipt className="h-4 w-4" />
                Receipt (optional)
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
                    disabled={isSaving}
                    onClick={() => receipt.setReceiptFile(null)}
                  >
                    Remove
                  </Button>
                </div>
              ) : completion.receiptUrl && !removeReceipt ? (
                <div className="flex items-center justify-between gap-2 flex-wrap rounded-md border p-2 bg-muted/30">
                  <MaintenanceReceiptThumb completion={completion} compact />
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 px-2.5 text-xs"
                      disabled={isSaving || receipt.isPickingReceipt}
                      onClick={receipt.handleChooseReceipt}
                    >
                      Replace
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2.5 text-xs"
                      disabled={isSaving}
                      onClick={() => setRemoveReceipt(true)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={receipt.handleChooseReceipt}
                    disabled={isSaving || receipt.isPickingReceipt}
                  >
                    <ImagePlus className="h-4 w-4 mr-2" />
                    {receipt.isPickingReceipt ? 'Opening picker...' : 'Add receipt (image or PDF)'}
                  </Button>
                  {removeReceipt && completion.receiptUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-xs"
                      disabled={isSaving}
                      onClick={() => setRemoveReceipt(false)}
                    >
                      Undo remove
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Description & Service Provider for log-only entries */}
            {isLogOnly && (
              <>
                <div className="space-y-2">
                  <Label htmlFor={`edit-log-desc-${completion.id}`}>Description *</Label>
                  <Textarea
                    id={`edit-log-desc-${completion.id}`}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the maintenance performed"
                    rows={2}
                    disabled={isSaving}
                  />
                </div>

                {isVehicle && (
                  <VehicleServiceCategoryPicker
                    vehicleType={vehicle?.vehicleType}
                    selected={serviceCategories}
                    onChange={setServiceCategories}
                    disabled={isSaving}
                  />
                )}

                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    Service Provider
                  </Label>
                  <Select
                    value={companyId || '__none__'}
                    onValueChange={(value) => setCompanyId(value === '__none__' ? '' : value)}
                    disabled={isSaving}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a company (optional)" />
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
              </>
            )}

            {/* Date Performed */}
            <DateInput
              id={`edit-log-date-${completion.id}`}
              label="Date Performed *"
              value={completedDate}
              onChange={setCompletedDate}
              showTodayCheckbox
              disabled={isSaving}
            />

            {/* Usage Reading & Total Cost */}
            <div className={cn('grid gap-3', isVehicle ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1')}>
              {isVehicle && (
                <div className="space-y-2">
                  <Label htmlFor={`edit-log-usage-${completion.id}`} className="flex items-center gap-2">
                    <Gauge className="h-4 w-4" />
                    {usageUnit === 'hours' ? 'Hours' : 'Mileage'}
                  </Label>
                  <Input
                    id={`edit-log-usage-${completion.id}`}
                    type="number"
                    min="0"
                    step="any"
                    value={mileage}
                    onChange={(e) => setMileage(e.target.value)}
                    placeholder={
                      currentUsage.value !== null
                        ? String(currentUsage.value)
                        : usageUnit === 'hours'
                          ? 'e.g., 250'
                          : 'e.g., 45000'
                    }
                    disabled={isSaving}
                  />
                  {currentUsage.value !== null && (
                    <p className="text-xs text-muted-foreground">
                      Current: {formatUsageReading(currentUsage.value, usageUnit, true)}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor={`edit-log-cost-${completion.id}`} className="flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  Total Cost (optional)
                </Label>
                <Input
                  id={`edit-log-cost-${completion.id}`}
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  placeholder="e.g., $85.00"
                  disabled={isSaving}
                />
              </div>
            </div>

            {/* Service Notes */}
            <div className="space-y-2">
              <Label htmlFor={`edit-log-notes-${completion.id}`} className="flex items-center gap-2">
                <StickyNote className="h-4 w-4" />
                Service Notes (optional)
              </Label>
              <Textarea
                id={`edit-log-notes-${completion.id}`}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Technician findings, fluid specs, shop observations..."
                rows={3}
                disabled={isSaving}
              />
            </div>

            {/* Parts Used */}
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Package className="h-4 w-4" />
                Parts Used
              </Label>

              {parts.length > 0 && (
                <div className="space-y-1.5">
                  {parts.map((part, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-2 p-2 bg-muted/50 rounded-lg text-sm"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{part.name}</p>
                        <div className="flex gap-2 text-xs text-muted-foreground">
                          {part.partNumber && <span>Part #: {part.partNumber}</span>}
                          {part.cost && <span>Cost: {formatForDisplay(part.cost)}</span>}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        disabled={isSaving}
                        aria-label={`Remove ${part.name}`}
                        onClick={() => handleRemovePart(index)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {showAddPart ? (
                <div className="space-y-2 p-2.5 border rounded-lg bg-background">
                  <Input
                    value={newPart.name}
                    onChange={(e) => setNewPart((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Part name *"
                    disabled={isSaving}
                    autoFocus
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      value={newPart.partNumber || ''}
                      onChange={(e) => setNewPart((prev) => ({ ...prev, partNumber: e.target.value }))}
                      placeholder="Part # (optional)"
                      disabled={isSaving}
                    />
                    <Input
                      value={newPart.cost || ''}
                      onChange={(e) => setNewPart((prev) => ({ ...prev, cost: e.target.value }))}
                      placeholder="Cost (optional)"
                      disabled={isSaving}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" onClick={handleAddPart} disabled={isSaving}>
                      Add
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowAddPart(false);
                        setNewPart({ name: '', partNumber: '', cost: '' });
                      }}
                      disabled={isSaving}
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
                  onClick={() => setShowAddPart(true)}
                  className="w-full sm:w-auto"
                  disabled={isSaving}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Add Part
                </Button>
              )}
            </div>

            {/* Recommendations / Follow-Ups */}
            <RecommendationDraftEditor
              draftState={recDrafts}
              isVehicle={isVehicle}
              usageUnit={usageUnit}
              currentUsage={currentUsage.value}
              disabled={isSaving}
              idPrefix={`edit-log-rec-${completion.id}`}
            />
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-4 border-t">
            <div className="flex items-center gap-2">
              <Button type="button" onClick={() => void handleSave()} disabled={isSaving}>
                {isSaving
                  ? saveStep === 'upload'
                    ? 'Uploading receipt...'
                    : 'Saving...'
                  : 'Save Changes'}
              </Button>
              <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
                Cancel
              </Button>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isSaving || isDeleting}
              onClick={() => setShowDeleteConfirm(true)}
              className="text-destructive hover:text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Log Entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove this maintenance log entry from {completion.completedDate}.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
