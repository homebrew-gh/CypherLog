import { useState, useEffect, useRef } from 'react';
import {
  Clock,
  Package,
  Wrench,
  Edit,
  Trash2,
  AlertTriangle,
  CheckCircle,
  Check,
  Car,
  Gauge,
  TreePine,
  ClipboardList,
  Plus,
  X,
  Calendar,
  CheckCircle2,
  Archive,
  ArchiveRestore,
  DollarSign,
  StickyNote,
  Receipt,
  ImagePlus,
  Info,
  Loader2,
  Pencil,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MaintenanceReceiptThumb } from '@/components/MaintenanceReceiptThumb';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { DateInput } from '@/components/ui/date-input';
import { cn } from '@/lib/utils';
import { useApplianceById } from '@/hooks/useAppliances';
import { useVehicleById } from '@/hooks/useVehicles';
import {
  useMaintenanceActions,
  formatDueDate,
  formatUsageReading,
  formatUsageRemaining,
  getVehicleCurrentUsage,
  getVehicleUsageUnit,
  resolveCombinedMaintenanceStatus,
} from '@/hooks/useMaintenance';
import {
  useCompletionsByMaintenance,
  useMaintenanceCompletionActions,
} from '@/hooks/useMaintenanceCompletions';
import { useQuickCompleteMaintenance } from '@/hooks/useQuickCompleteMaintenance';
import { useCurrency } from '@/hooks/useCurrency';
import { RECEIPT_FILE_ACCEPT, useReceiptPicker } from '@/hooks/useReceiptPicker';
import { toast } from '@/hooks/useToast';
import { OpenRecommendationsBanner } from '@/components/maintenance/OpenRecommendationsBanner';
import { RecommendationDraftEditor } from '@/components/maintenance/RecommendationDraftEditor';
import {
  RECOMMENDATION_URGENCY_META,
  useRecommendationDrafts,
} from '@/hooks/useRecommendationDrafts';
import type {
  MaintenanceCompletion,
  MaintenancePart,
  MaintenanceSchedule,
} from '@/lib/types';

interface MaintenanceDetailDialogProps {
  isOpen: boolean;
  onClose: () => void;
  maintenance: MaintenanceSchedule;
  onEdit: () => void;
  /** Optional completion ID to open directly in inline edit mode when the dialog opens. */
  initialEditCompletionId?: string | null;
}

export function MaintenanceDetailDialog({
  isOpen,
  onClose,
  maintenance,
  onEdit,
  initialEditCompletionId,
}: MaintenanceDetailDialogProps) {
  const { deleteMaintenance, archiveMaintenance } = useMaintenanceActions();
  const { updateCompletion, updateRecommendationStatus } = useMaintenanceCompletionActions();
  const { completeMaintenance } = useQuickCompleteMaintenance();
  const { formatForDisplay } = useCurrency();
  const appliance = useApplianceById(maintenance.applianceId);
  const vehicle = useVehicleById(maintenance.vehicleId);
  const completions = useCompletionsByMaintenance(maintenance.id);
  const receipt = useReceiptPicker();
  const { isAndroidApp, resetReceipt } = receipt;
  const editReceipt = useReceiptPicker();
  const { resetReceipt: resetEditReceipt } = editReceipt;
  const recDrafts = useRecommendationDrafts();
  const { reset: resetRecommendations } = recDrafts;
  const editRecDrafts = useRecommendationDrafts();
  const { reset: resetEditRecommendations } = editRecDrafts;
  const prevIsOpenRef = useRef(false);
  const editCardRef = useRef<HTMLDivElement>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);

  // Determine if this is vehicle maintenance
  const isVehicleMaintenance = !!maintenance.vehicleId;
  const usageUnit = getVehicleUsageUnit(vehicle, maintenance);
  const currentUsage = getVehicleCurrentUsage(vehicle, maintenance);

  // Completion form state
  const [showCompletionForm, setShowCompletionForm] = useState(false);
  const [completionDate, setCompletionDate] = useState('');
  const [completionMileage, setCompletionMileage] = useState('');
  const [completionCost, setCompletionCost] = useState('');
  const [completionNotes, setCompletionNotes] = useState('');
  const [isSubmittingCompletion, setIsSubmittingCompletion] = useState(false);
  const [completionSubmitStep, setCompletionSubmitStep] = useState<'upload' | 'save' | null>(null);

  // Parts state for completion
  const [completionParts, setCompletionParts] = useState<MaintenancePart[]>([]);
  const [showAddPart, setShowAddPart] = useState(false);
  const [newPart, setNewPart] = useState<MaintenancePart>({ name: '', partNumber: '', cost: '' });

  // Inline completion edit state
  const [editingCompletionId, setEditingCompletionId] = useState<string | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editCost, setEditCost] = useState('');
  const [editRemoveReceipt, setEditRemoveReceipt] = useState(false);
  const [editSaveStep, setEditSaveStep] = useState<'upload' | 'save' | null>(null);
  const [isSavingCompletionEdit, setIsSavingCompletionEdit] = useState(false);
  const [busyRecKeys, setBusyRecKeys] = useState<Set<string>>(() => new Set());

  // Reset completion form only on closed → open so Android file picker return doesn't wipe state
  useEffect(() => {
    const opening = isOpen && !prevIsOpenRef.current;
    prevIsOpenRef.current = isOpen;
    if (!opening) return;
    setShowCompletionForm(false);
    setCompletionDate('');
    setCompletionMileage('');
    setCompletionCost('');
    setCompletionNotes('');
    setCompletionParts([]);
    setShowAddPart(false);
    setNewPart({ name: '', partNumber: '', cost: '' });
    resetReceipt();
    resetEditReceipt();
    setEditRemoveReceipt(false);
    setEditSaveStep(null);
    resetRecommendations();
    const target = initialEditCompletionId
      ? completions.find((c) => c.id === initialEditCompletionId)
      : undefined;
    if (target) {
      setEditingCompletionId(target.id);
      setEditNotes(target.notes || '');
      setEditCost(target.cost || '');
      resetEditRecommendations(target.recommendations);
    } else {
      setEditingCompletionId(null);
      setEditNotes('');
      setEditCost('');
      resetEditRecommendations();
    }
  }, [
    isOpen,
    initialEditCompletionId,
    completions,
    resetReceipt,
    resetEditReceipt,
    resetRecommendations,
    resetEditRecommendations,
  ]);

  useEffect(() => {
    if (editingCompletionId) {
      editCardRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [editingCompletionId]);

  const purchaseDate = isVehicleMaintenance ? (vehicle?.purchaseDate || '') : (appliance?.purchaseDate || '');

  // Check if this is log-only maintenance
  const isLogOnly = maintenance.isLogOnly;

  // Resolve combined calendar + usage due status
  const {
    nextDue: nextDueDate,
    overdue,
    dueSoon,
    dateOverdue,
    dateDueSoon,
    usage,
    lastCompletion,
  } = resolveCombinedMaintenanceStatus(maintenance, {
    fallbackReferenceDate: purchaseDate,
    completions,
    vehicle,
  });
  const lastCompletionDate = lastCompletion?.completedDate;
  const usageRemainingLabel = formatUsageRemaining(usage);

  const getFrequencyLabel = () => {
    if (!maintenance.frequency || !maintenance.frequencyUnit) return '';
    const unit = maintenance.frequencyUnit;
    const freq = maintenance.frequency;
    const unitLabel = freq === 1 ? unit.slice(0, -1) : unit;
    return `Every ${freq} ${unitLabel}`;
  };

  const handleToggleArchive = async () => {
    setIsArchiving(true);
    const nextArchived = !maintenance.isArchived;
    try {
      await archiveMaintenance(maintenance.id, nextArchived);
      toast({
        title: nextArchived ? 'Maintenance archived' : 'Maintenance restored',
        description: nextArchived
          ? 'The maintenance schedule has been moved to archived.'
          : 'The maintenance schedule has been restored.',
      });
      onClose();
    } catch {
      toast({
        title: 'Error',
        description: `Failed to ${nextArchived ? 'archive' : 'restore'} maintenance. Please try again.`,
        variant: 'destructive',
      });
    } finally {
      setIsArchiving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteMaintenance(maintenance.id);
      toast({
        title: 'Maintenance deleted',
        description: 'The maintenance schedule has been removed.',
      });
      onClose();
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete maintenance. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleEdit = () => {
    onClose();
    onEdit();
  };

  const resetCompletionFormState = () => {
    setShowCompletionForm(false);
    setCompletionDate('');
    setCompletionMileage('');
    setCompletionCost('');
    setCompletionNotes('');
    setCompletionParts([]);
    setShowAddPart(false);
    setNewPart({ name: '', partNumber: '', cost: '' });
    resetReceipt();
    resetRecommendations();
  };

  const handleSubmitCompletion = async () => {
    if (!completionDate.trim()) {
      toast({
        title: 'Date required',
        description: 'Please enter a completion date or select "Today".',
        variant: 'destructive',
      });
      return;
    }

    // Validate date format MM/DD/YYYY (flexible - allows M/D/YYYY as well)
    const dateRegex = /^(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/\d{4}$/;
    if (!dateRegex.test(completionDate)) {
      toast({
        title: 'Invalid date format',
        description: 'Please enter the date in MM/DD/YYYY format.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmittingCompletion(true);
    setCompletionSubmitStep(receipt.receiptFile ? 'upload' : 'save');
    try {
      let receiptImetaRow: string[] | undefined;
      if (receipt.receiptFile) {
        try {
          receiptImetaRow = await receipt.uploadSelectedReceipt();
          setCompletionSubmitStep('save');
        } catch {
          return;
        }
      }

      const finalRecommendations = recDrafts.getFinalItems();
      const ok = await completeMaintenance({
        maintenance,
        vehicle,
        completedDate: completionDate,
        usageReading: isVehicleMaintenance ? completionMileage.trim() || undefined : undefined,
        notes: completionNotes.trim() || undefined,
        cost: completionCost.trim() || undefined,
        parts: completionParts.length > 0 ? completionParts : undefined,
        receiptImetaRow,
        recommendations: finalRecommendations.length > 0 ? finalRecommendations : undefined,
      });
      if (ok) {
        resetCompletionFormState();
      }
    } finally {
      setIsSubmittingCompletion(false);
      setCompletionSubmitStep(null);
    }
  };

  const handleStartEditCompletion = (
    completion: MaintenanceCompletion,
    options?: { triggerReceiptPicker?: boolean },
  ) => {
    setEditingCompletionId(completion.id);
    setEditNotes(completion.notes || '');
    setEditCost(completion.cost || '');
    setEditRemoveReceipt(false);
    setEditSaveStep(null);
    resetEditReceipt();
    resetEditRecommendations(completion.recommendations);
    if (options?.triggerReceiptPicker) {
      void editReceipt.handleChooseReceipt();
    }
  };

  const handleCancelEditCompletion = () => {
    setEditingCompletionId(null);
    setEditNotes('');
    setEditCost('');
    setEditRemoveReceipt(false);
    setEditSaveStep(null);
    resetEditReceipt();
    resetEditRecommendations();
  };

  const handleSaveCompletionEdit = async (completion: MaintenanceCompletion) => {
    setIsSavingCompletionEdit(true);
    setEditSaveStep(editReceipt.receiptFile ? 'upload' : 'save');
    try {
      let receiptImetaRow: string[] | undefined;
      if (editReceipt.receiptFile) {
        try {
          receiptImetaRow = await editReceipt.uploadSelectedReceipt();
          setEditSaveStep('save');
        } catch {
          return;
        }
      }
      const removingReceipt = !receiptImetaRow && editRemoveReceipt && !!completion.receiptUrl;
      const finalRecommendations = editRecDrafts.getFinalItems();
      await updateCompletion(completion.id, {
        notes: editNotes.trim() || undefined,
        cost: editCost.trim() || undefined,
        recommendations: finalRecommendations,
        ...(receiptImetaRow ? { receiptImetaRow } : removingReceipt ? { receiptUrl: null } : {}),
      });
      toast({
        title: 'Completion updated',
        description: receiptImetaRow
          ? 'Receipt and completion details saved.'
          : removingReceipt
            ? 'Receipt removed and completion details saved.'
            : 'Service notes and recommendations saved.',
      });
      handleCancelEditCompletion();
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update completion. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSavingCompletionEdit(false);
      setEditSaveStep(null);
    }
  };

  const handleToggleRecDone = async (completionId: string, recId: string, text: string) => {
    const key = `${completionId}:${recId}`;
    if (busyRecKeys.has(key)) return;
    setBusyRecKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    try {
      await updateRecommendationStatus(completionId, recId, 'done');
      toast({
        title: 'Recommendation completed',
        description: `"${text}" marked done.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update recommendation. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBusyRecKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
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

    setCompletionParts(prev => [...prev, {
      name: newPart.name.trim(),
      partNumber: newPart.partNumber?.trim() || undefined,
      cost: newPart.cost?.trim() || undefined,
    }]);
    setNewPart({ name: '', partNumber: '', cost: '' });
    setShowAddPart(false);
  };

  const handleRemovePart = (index: number) => {
    setCompletionParts(prev => prev.filter((_, i) => i !== index));
  };

  const guardAndroidOutside =
    isAndroidApp &&
    (showCompletionForm ||
      editingCompletionId !== null ||
      receipt.isPickingReceipt ||
      editReceipt.isPickingReceipt);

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
      {!isAndroidApp && (
        <input
          ref={editReceipt.receiptInputRef}
          type="file"
          accept={RECEIPT_FILE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          onChange={editReceipt.handleReceiptChange}
        />
      )}

      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && !guardAndroidOutside) {
            onClose();
          }
        }}
      >
        <DialogContent
          className="max-w-[95vw] sm:max-w-lg max-h-[90dvh] overflow-y-auto"
          onPointerDownOutside={(e) => {
            if (guardAndroidOutside) e.preventDefault();
          }}
          onFocusOutside={(e) => {
            if (guardAndroidOutside) e.preventDefault();
          }}
          onInteractOutside={(e) => {
            if (guardAndroidOutside) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (guardAndroidOutside) e.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 flex-wrap">
              {isLogOnly ? (
                <ClipboardList className="h-5 w-5 text-blue-600" />
              ) : (
                <Wrench className="h-5 w-5" />
              )}
              <span>{maintenance.description}</span>
              {isLogOnly ? (
                <Badge variant="secondary" className="ml-auto bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                  <ClipboardList className="h-3 w-3 mr-1" />
                  Log Only
                </Badge>
              ) : overdue ? (
                <Badge variant="destructive" className="ml-auto">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  Overdue
                </Badge>
              ) : dueSoon ? (
                <Badge variant="secondary" className="ml-auto bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                  <Clock className="h-3 w-3 mr-1" />
                  Due Soon
                </Badge>
              ) : nextDueDate ? (
                <Badge variant="secondary" className="ml-auto bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  On Track
                </Badge>
              ) : null}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Show Vehicle info for vehicle maintenance */}
            {isVehicleMaintenance && vehicle && (
              <div className="flex items-start gap-3">
                <Car className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Vehicle</p>
                  <p>{vehicle.name}</p>
                  <p className="text-sm text-muted-foreground">{vehicle.vehicleType}</p>
                </div>
              </div>
            )}

            {/* Show Appliance info for appliance maintenance */}
            {!isVehicleMaintenance && appliance && (
              <div className="flex items-start gap-3">
                <Package className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Appliance</p>
                  <p>{appliance.model}</p>
                  {appliance.room && (
                    <p className="text-sm text-muted-foreground">{appliance.room}</p>
                  )}
                </div>
              </div>
            )}

            {/* Show Home Feature info */}
            {!isVehicleMaintenance && maintenance.homeFeature && (
              <div className="flex items-start gap-3">
                <TreePine className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Home Feature</p>
                  <p>{maintenance.homeFeature}</p>
                </div>
              </div>
            )}

            {/* Frequency - only for scheduled maintenance */}
            {!isLogOnly && maintenance.frequency && maintenance.frequencyUnit && (
              <div className="flex items-start gap-3">
                <Clock className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Frequency</p>
                  <p>{getFrequencyLabel()}</p>
                </div>
              </div>
            )}

            {/* Log Only indicator */}
            {isLogOnly && (
              <div className="flex items-start gap-3">
                <ClipboardList className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Tracking Type</p>
                  <p className="text-blue-600 dark:text-blue-400">Log Only - No recurring schedule</p>
                </div>
              </div>
            )}

            {/* Parts - show multiple parts or legacy single part number */}
            {(maintenance.parts && maintenance.parts.length > 0) ? (
              <div className="flex items-start gap-3">
                <Package className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-muted-foreground">Parts</p>
                  <div className="space-y-1 mt-1">
                    {maintenance.parts.map((part, index) => (
                      <div key={index} className="text-sm">
                        <span className="font-medium">{part.name}</span>
                        {(part.partNumber || part.cost) && (
                          <span className="text-muted-foreground ml-2">
                            {part.partNumber && `#${part.partNumber}`}
                            {part.partNumber && part.cost && ' · '}
                            {part.cost && formatForDisplay(part.cost)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : maintenance.partNumber ? (
              <div className="flex items-start gap-3">
                <Package className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Part Number</p>
                  <p className="font-mono">{maintenance.partNumber}</p>
                </div>
              </div>
            ) : null}

            {purchaseDate && (
              <div className="flex items-start gap-3">
                <Calendar className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    {isVehicleMaintenance ? 'Vehicle Purchase Date' : 'Appliance Install Date'}
                  </p>
                  <p>{purchaseDate}</p>
                </div>
              </div>
            )}

            {/* Show mileage/hours interval for scheduled vehicle maintenance */}
            {isVehicleMaintenance && !isLogOnly && maintenance.mileageInterval && (
              <div className="flex items-start gap-3">
                <Gauge className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">
                    {maintenance.intervalType === 'hours' ? 'Hours' : 'Mileage'} Interval
                  </p>
                  <p>Every {maintenance.mileageInterval.toLocaleString()} {maintenance.intervalType === 'hours' ? 'hours' : 'miles'}</p>
                </div>
              </div>
            )}

            {/* Due Date section - only for scheduled maintenance */}
            {!isLogOnly && nextDueDate && (
              <div className={`flex items-start gap-3 p-3 rounded-lg ${
                dateOverdue
                  ? 'bg-red-50 dark:bg-red-950/30'
                  : dateDueSoon
                    ? 'bg-amber-50 dark:bg-amber-950/30'
                    : 'bg-green-50 dark:bg-green-950/30'
              }`}>
                <Calendar className={`h-5 w-5 shrink-0 mt-0.5 ${
                  dateOverdue
                    ? 'text-red-600 dark:text-red-400'
                    : dateDueSoon
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-green-600 dark:text-green-400'
                }`} />
                <div>
                  <p className={`text-sm font-medium ${
                    dateOverdue
                      ? 'text-red-700 dark:text-red-300'
                      : dateDueSoon
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-green-700 dark:text-green-300'
                  }`}>
                    Next Due Date
                  </p>
                  <p className={`font-semibold ${
                    dateOverdue
                      ? 'text-red-900 dark:text-red-100'
                      : dateDueSoon
                        ? 'text-amber-900 dark:text-amber-100'
                        : 'text-green-900 dark:text-green-100'
                  }`}>
                    {formatDueDate(nextDueDate)}
                  </p>
                </div>
              </div>
            )}

            {/* Usage Status section - for vehicle schedules with mileage/hours interval */}
            {!isLogOnly && usage.hasUsageSchedule && (usage.nextDueReading !== null || usage.currentReading !== null) && (
              <div className={`flex items-start gap-3 p-3 rounded-lg ${
                usage.overdue
                  ? 'bg-red-50 dark:bg-red-950/30'
                  : usage.dueSoon
                    ? 'bg-amber-50 dark:bg-amber-950/30'
                    : 'bg-green-50 dark:bg-green-950/30'
              }`}>
                <Gauge className={`h-5 w-5 shrink-0 mt-0.5 ${
                  usage.overdue
                    ? 'text-red-600 dark:text-red-400'
                    : usage.dueSoon
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-green-600 dark:text-green-400'
                }`} />
                <div className="space-y-0.5">
                  <p className={`text-sm font-medium ${
                    usage.overdue
                      ? 'text-red-700 dark:text-red-300'
                      : usage.dueSoon
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-green-700 dark:text-green-300'
                  }`}>
                    Usage Status
                  </p>
                  <p className={`text-sm font-semibold ${
                    usage.overdue
                      ? 'text-red-900 dark:text-red-100'
                      : usage.dueSoon
                        ? 'text-amber-900 dark:text-amber-100'
                        : 'text-green-900 dark:text-green-100'
                  }`}>
                    {usage.nextDueReading !== null && (
                      <>Due at {formatUsageReading(usage.nextDueReading, usage.unit, true)}</>
                    )}
                    {usage.nextDueReading !== null && usage.currentReading !== null && ' · '}
                    {usage.currentReading !== null && (
                      <>Current: {formatUsageReading(usage.currentReading, usage.unit, true)}</>
                    )}
                    {usageRemainingLabel && usage.remaining !== null && ` (${usageRemainingLabel})`}
                  </p>
                </div>
              </div>
            )}

            {/* Last Completed section - for log-only maintenance */}
            {isLogOnly && (
              <div className="flex items-start gap-3 p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30">
                <Calendar className="h-5 w-5 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
                <div>
                  <p className="text-sm font-medium text-blue-700 dark:text-blue-300">
                    Last Completed
                  </p>
                  <p className="font-semibold text-blue-900 dark:text-blue-100">
                    {lastCompletionDate || 'No records yet'}
                  </p>
                </div>
              </div>
            )}

            {/* Open recommendations recall banner */}
            <OpenRecommendationsBanner
              vehicleId={maintenance.vehicleId}
              applianceId={maintenance.applianceId}
              homeFeature={maintenance.homeFeature}
            />

            {/* Past completions: dates, cost, parts, mileage, notes, recommendations, receipt links */}
            {completions.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium flex items-center gap-2 text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Completion history
                </p>
                <ScrollArea className="max-h-[min(320px,48vh)] pr-3">
                  <div className="space-y-2">
                    {completions.map((completion) => {
                      const isEditingThis = editingCompletionId === completion.id;
                      return (
                        <div
                          key={completion.id}
                          ref={isEditingThis ? editCardRef : undefined}
                          className="p-3 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-900 text-sm"
                        >
                          <div className="flex items-start justify-between gap-2 mb-1">
                            <span className="font-medium text-green-900 dark:text-green-100">Completed</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-xs font-medium text-green-800 dark:text-green-200">
                                {completion.completedDate}
                              </span>
                              {!isEditingThis && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-green-800 dark:text-green-200 hover:bg-green-200/60 dark:hover:bg-green-900/60"
                                  onClick={() => handleStartEditCompletion(completion)}
                                  aria-label={`Edit completion from ${completion.completedDate}`}
                                  title="Edit notes, receipt & recommendations"
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-green-800 dark:text-green-300">
                            {isVehicleMaintenance && completion.mileageAtCompletion && (
                              <span className="flex items-center gap-1">
                                <Gauge className="h-3 w-3 shrink-0" />
                                {formatUsageReading(completion.mileageAtCompletion, usageUnit, true)}
                              </span>
                            )}
                            {completion.cost && (
                              <span className="flex items-center gap-1 font-medium">
                                <DollarSign className="h-3 w-3 shrink-0" />
                                {formatForDisplay(completion.cost, completion.currency)}
                              </span>
                            )}
                            {completion.parts && completion.parts.length > 0 && (
                              <span className="flex items-center gap-1">
                                <Package className="h-3 w-3 shrink-0" />
                                {completion.parts.length} part{completion.parts.length !== 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          {completion.parts && completion.parts.length > 0 && (
                            <ul className="mt-2 space-y-1 text-xs text-green-900/90 dark:text-green-100/90">
                              {completion.parts.map((part, idx) => (
                                <li key={idx}>
                                  <span className="font-medium">{part.name}</span>
                                  {(part.partNumber || part.cost) && (
                                    <span className="text-muted-foreground">
                                      {part.partNumber ? ` · #${part.partNumber}` : ''}
                                      {part.cost ? ` · ${formatForDisplay(part.cost)}` : ''}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}

                          {isEditingThis ? (
                            <div className="mt-2.5 space-y-2.5 p-2.5 rounded-md bg-background/90 border border-green-300/70 dark:border-green-800">
                              <div className="space-y-1">
                                <Label htmlFor={`edit-cost-${completion.id}`} className="text-xs">
                                  Total Cost (optional)
                                </Label>
                                <Input
                                  id={`edit-cost-${completion.id}`}
                                  value={editCost}
                                  onChange={(e) => setEditCost(e.target.value)}
                                  placeholder="e.g., $85.00"
                                  disabled={isSavingCompletionEdit}
                                />
                              </div>
                              <div className="space-y-1">
                                <Label htmlFor={`edit-notes-${completion.id}`} className="text-xs">
                                  Service Notes (optional)
                                </Label>
                                <Textarea
                                  id={`edit-notes-${completion.id}`}
                                  value={editNotes}
                                  onChange={(e) => setEditNotes(e.target.value)}
                                  placeholder="Technician findings, fluid specs, shop observations..."
                                  rows={2}
                                  disabled={isSavingCompletionEdit}
                                />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs flex items-center gap-1.5">
                                  <Receipt className="h-3.5 w-3.5" />
                                  Receipt (optional)
                                </Label>
                                {!editReceipt.canUploadReceipt ? (
                                  <p className="text-xs text-muted-foreground">
                                    File uploads are only available to household owners and contributors.
                                  </p>
                                ) : editReceipt.receiptFile ? (
                                  <div className="flex items-center gap-2 flex-wrap rounded-md border p-2 bg-background">
                                    <span className="text-xs truncate flex-1 min-w-0">
                                      {editReceipt.receiptFile.name}
                                    </span>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="h-7 px-2 shrink-0"
                                      disabled={isSavingCompletionEdit}
                                      onClick={() => editReceipt.setReceiptFile(null)}
                                    >
                                      Remove
                                    </Button>
                                  </div>
                                ) : completion.receiptUrl && !editRemoveReceipt ? (
                                  <div className="flex items-center justify-between gap-2 flex-wrap rounded-md border p-2 bg-background">
                                    <MaintenanceReceiptThumb completion={completion} compact />
                                    <div className="flex items-center gap-1 shrink-0">
                                      <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-7 px-2 text-xs"
                                        disabled={isSavingCompletionEdit || editReceipt.isPickingReceipt}
                                        onClick={editReceipt.handleChooseReceipt}
                                      >
                                        Replace
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 px-2 text-xs"
                                        disabled={isSavingCompletionEdit}
                                        onClick={() => setEditRemoveReceipt(true)}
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
                                      onClick={editReceipt.handleChooseReceipt}
                                      disabled={isSavingCompletionEdit || editReceipt.isPickingReceipt}
                                    >
                                      <ImagePlus className="h-4 w-4 mr-2" />
                                      {editReceipt.isPickingReceipt
                                        ? 'Opening picker...'
                                        : 'Add receipt (image or PDF)'}
                                    </Button>
                                    {editRemoveReceipt && completion.receiptUrl && (
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-8 px-2 text-xs"
                                        disabled={isSavingCompletionEdit}
                                        onClick={() => setEditRemoveReceipt(false)}
                                      >
                                        Undo remove
                                      </Button>
                                    )}
                                  </div>
                                )}
                              </div>
                              <RecommendationDraftEditor
                                draftState={editRecDrafts}
                                isVehicle={isVehicleMaintenance}
                                usageUnit={usageUnit}
                                currentUsage={currentUsage.value}
                                disabled={isSavingCompletionEdit}
                                idPrefix={`edit-rec-${completion.id}`}
                              />
                              <div className="flex gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={isSavingCompletionEdit}
                                  onClick={() => void handleSaveCompletionEdit(completion)}
                                >
                                  {isSavingCompletionEdit
                                    ? editSaveStep === 'upload'
                                      ? 'Uploading receipt...'
                                      : 'Saving...'
                                    : 'Save Changes'}
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={isSavingCompletionEdit}
                                  onClick={handleCancelEditCompletion}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              {completion.notes && (
                                <p className="text-xs text-green-700 dark:text-green-400 mt-2 whitespace-pre-wrap">
                                  {completion.notes}
                                </p>
                              )}
                              {completion.recommendations && completion.recommendations.length > 0 && (
                                <div className="mt-2 space-y-1">
                                  {completion.recommendations.map((rec) => {
                                    const meta = RECOMMENDATION_URGENCY_META[rec.urgency];
                                    const isOpen = rec.status === 'open';
                                    const key = `${completion.id}:${rec.id}`;
                                    const isBusy = busyRecKeys.has(key);
                                    return (
                                      <div
                                        key={rec.id}
                                        className={cn(
                                          'flex items-center justify-between gap-2 rounded px-2 py-1 text-xs border',
                                          isOpen
                                            ? 'bg-background/80 border-amber-200 dark:border-amber-800'
                                            : 'bg-muted/50 border-border/60 text-muted-foreground',
                                        )}
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0 flex-1 flex-wrap">
                                          <Badge
                                            variant="outline"
                                            className={cn(
                                              'text-[10px] px-1.5 py-0 shrink-0',
                                              isOpen ? meta.badgeClass : 'opacity-70',
                                            )}
                                          >
                                            {isOpen ? meta.shortLabel : rec.status === 'done' ? 'Done' : 'Dismissed'}
                                          </Badge>
                                          <span className={cn('break-words', !isOpen && 'line-through')}>
                                            {rec.text}
                                          </span>
                                        </div>
                                        {isOpen && (
                                          <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            disabled={isBusy}
                                            onClick={() => void handleToggleRecDone(completion.id, rec.id, rec.text)}
                                            className="h-6 px-1.5 text-[11px] shrink-0 text-green-700 hover:bg-green-100 dark:text-green-400"
                                          >
                                            {isBusy ? (
                                              <Loader2 className="h-3 w-3 animate-spin" />
                                            ) : (
                                              <>
                                                <Check className="h-3 w-3 mr-0.5" />
                                                Done
                                              </>
                                            )}
                                          </Button>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                              {completion.receiptUrl ? (
                                <MaintenanceReceiptThumb completion={completion} compact={false} className="mt-2" />
                              ) : editReceipt.canUploadReceipt ? (
                                <button
                                  type="button"
                                  onClick={() => handleStartEditCompletion(completion, { triggerReceiptPicker: true })}
                                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                                >
                                  <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                                  Add receipt
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              </div>
            )}

            {/* Mark as Completed Section */}
            {!showCompletionForm ? (
              <Button
                onClick={() => setShowCompletionForm(true)}
                className="w-full bg-green-600 hover:bg-green-700 text-white"
              >
                <Check className="h-4 w-4 mr-2" />
                Mark as Completed
              </Button>
            ) : (
              <div className="space-y-3 p-3 rounded-lg border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-950/30">
                <p className="text-sm font-medium text-green-800 dark:text-green-200">
                  Record Completion
                </p>

                <DateInput
                  id="completionDate"
                  label="Completion Date"
                  value={completionDate}
                  onChange={setCompletionDate}
                  showTodayCheckbox
                  disabled={isSubmittingCompletion}
                />

                <div className={cn('grid gap-3', isVehicleMaintenance ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1')}>
                  {/* Usage reading input for vehicle maintenance */}
                  {isVehicleMaintenance && (
                    <div className="space-y-2">
                      <Label htmlFor="completionMileage" className="text-sm flex items-center gap-2">
                        <Gauge className="h-4 w-4" />
                        Current {usageUnit === 'hours' ? 'Hours' : 'Mileage'}
                      </Label>
                      <Input
                        id="completionMileage"
                        type="number"
                        min="0"
                        step="any"
                        value={completionMileage}
                        onChange={(e) => setCompletionMileage(e.target.value)}
                        placeholder={currentUsage.value !== null ? String(currentUsage.value) : (usageUnit === 'hours' ? 'e.g., 250' : 'e.g., 45000')}
                        disabled={isSubmittingCompletion}
                      />
                      {currentUsage.value !== null && (
                        <p className="text-xs text-muted-foreground">
                          Current: {formatUsageReading(currentUsage.value, usageUnit, true)}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Total cost */}
                  <div className="space-y-2">
                    <Label htmlFor="completionCost" className="text-sm flex items-center gap-2">
                      <DollarSign className="h-4 w-4" />
                      Total Cost (optional)
                    </Label>
                    <Input
                      id="completionCost"
                      value={completionCost}
                      onChange={(e) => setCompletionCost(e.target.value)}
                      placeholder="e.g., $85.00"
                      disabled={isSubmittingCompletion}
                    />
                  </div>
                </div>

                {/* Service Notes */}
                <div className="space-y-2">
                  <Label htmlFor="completionNotes" className="text-sm flex items-center gap-2">
                    <StickyNote className="h-4 w-4" />
                    Service Notes (optional)
                  </Label>
                  <Textarea
                    id="completionNotes"
                    value={completionNotes}
                    onChange={(e) => setCompletionNotes(e.target.value)}
                    placeholder="Technician findings, fluid specs, shop observations..."
                    rows={2}
                    disabled={isSubmittingCompletion}
                  />
                </div>

                {/* Receipt attachment */}
                <div className="space-y-2">
                  <Label className="text-sm flex items-center gap-2">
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
                    <div className="flex items-center gap-2 flex-wrap rounded-md border p-2 bg-background/80">
                      <span className="text-sm truncate flex-1 min-w-0">{receipt.receiptFile.name}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="shrink-0"
                        disabled={isSubmittingCompletion}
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
                      disabled={isSubmittingCompletion || receipt.isPickingReceipt}
                    >
                      <ImagePlus className="h-4 w-4 mr-2" />
                      {receipt.isPickingReceipt ? 'Opening picker...' : 'Choose receipt (image or PDF)'}
                    </Button>
                  )}
                </div>

                {/* Parts Section */}
                <div className="space-y-2">
                  <Label className="text-sm flex items-center gap-2">
                    <Package className="h-4 w-4" />
                    Parts Used
                  </Label>

                  {/* List of added parts */}
                  {completionParts.length > 0 && (
                    <div className="space-y-1">
                      {completionParts.map((part, index) => (
                        <div
                          key={index}
                          className="flex items-center gap-2 p-2 bg-white dark:bg-slate-800 rounded text-sm"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate">{part.name}</p>
                            <div className="flex gap-2 text-xs text-muted-foreground">
                              {part.partNumber && <span>#{part.partNumber}</span>}
                              {part.cost && <span>{formatForDisplay(part.cost)}</span>}
                            </div>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 shrink-0"
                            onClick={() => handleRemovePart(index)}
                            disabled={isSubmittingCompletion}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Part Form */}
                  {showAddPart ? (
                    <div className="space-y-2 p-2 border rounded bg-white dark:bg-slate-800">
                      <Input
                        value={newPart.name}
                        onChange={(e) => setNewPart(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Part name *"
                        disabled={isSubmittingCompletion}
                        autoFocus
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          value={newPart.partNumber || ''}
                          onChange={(e) => setNewPart(prev => ({ ...prev, partNumber: e.target.value }))}
                          placeholder="Part # (optional)"
                          disabled={isSubmittingCompletion}
                        />
                        <Input
                          value={newPart.cost || ''}
                          onChange={(e) => setNewPart(prev => ({ ...prev, cost: e.target.value }))}
                          placeholder="Cost (optional)"
                          disabled={isSubmittingCompletion}
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={handleAddPart} size="sm" disabled={isSubmittingCompletion}>
                          Add
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setShowAddPart(false);
                            setNewPart({ name: '', partNumber: '', cost: '' });
                          }}
                          disabled={isSubmittingCompletion}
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
                      disabled={isSubmittingCompletion}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Add Part
                    </Button>
                  )}
                </div>

                {/* Recommendations / Follow-Ups */}
                <RecommendationDraftEditor
                  draftState={recDrafts}
                  isVehicle={isVehicleMaintenance}
                  usageUnit={usageUnit}
                  currentUsage={currentUsage.value}
                  disabled={isSubmittingCompletion}
                  idPrefix="detail-rec"
                />

                <div className="flex gap-2">
                  <Button
                    onClick={handleSubmitCompletion}
                    disabled={isSubmittingCompletion || !completionDate}
                    className="flex-1 bg-green-600 hover:bg-green-700"
                  >
                    {isSubmittingCompletion
                      ? completionSubmitStep === 'upload'
                        ? 'Uploading receipt...'
                        : 'Saving...'
                      : 'Confirm'}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={resetCompletionFormState}
                    disabled={isSubmittingCompletion}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-between gap-2 flex-wrap pt-4 border-t">
            <div className="flex gap-2 flex-wrap">
              <Button variant="outline" onClick={handleEdit}>
                <Edit className="h-4 w-4 mr-2" />
                Edit
              </Button>
              <Button variant="outline" onClick={handleToggleArchive} disabled={isArchiving}>
                {maintenance.isArchived ? (
                  <ArchiveRestore className="h-4 w-4 mr-2" />
                ) : (
                  <Archive className="h-4 w-4 mr-2" />
                )}
                {isArchiving ? 'Saving...' : maintenance.isArchived ? 'Restore' : 'Archive'}
              </Button>
              <Button variant="destructive" onClick={() => setShowDeleteConfirm(true)}>
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </Button>
            </div>
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Maintenance Schedule?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this maintenance schedule. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={isDeleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
