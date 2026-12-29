import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronUp,
  FileUp,
  Loader2,
  Paperclip,
  Trash2,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { DateInput } from '@/components/ui/date-input';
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
import { MediaDocumentLink } from '@/components/MediaDisplay';
import { useCompanies } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import { useProperty } from '@/hooks/useProperty';
import { RECEIPT_FILE_ACCEPT, useReceiptPicker } from '@/hooks/useReceiptPicker';
import { toast } from '@/hooks/useToast';
import { useUtilityReadingActions } from '@/hooks/useUtilityReadings';
import { CURRENCIES } from '@/lib/currency';
import { parseImetaRow } from '@/lib/maintenanceReceipt';
import {
  UTILITY_TYPES,
  UTILITY_UNITS,
  type UtilityReading,
  type UtilityType,
  type UtilityUnit,
} from '@/lib/types';
import {
  UTILITY_TYPE_META,
  UTILITY_UNIT_LABELS,
  formatUnitRate,
  formatUsageNumber,
  getBillingDays,
  parseUtilityDate,
} from '@/lib/utilityAnalytics';

interface UtilityReadingDialogProps {
  isOpen: boolean;
  onClose: () => void;
  reading?: UtilityReading;
  defaultUtilityType?: UtilityType;
}

const NO_PROVIDER = '__none__';

function formatUsDate(dt: Date): string {
  return `${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getDate()).padStart(2, '0')}/${dt.getFullYear()}`;
}

function defaultPeriodDates(): { start: string; end: string } {
  const end = new Date();
  const start = new Date(end.getTime());
  start.setDate(start.getDate() - 30);
  return { start: formatUsDate(start), end: formatUsDate(end) };
}

export function UtilityReadingDialog({
  isOpen,
  onClose,
  reading,
  defaultUtilityType = 'electric',
}: UtilityReadingDialogProps) {
  const isEditing = !!reading;
  const property = useProperty();
  const { data: companies = [] } = useCompanies();
  const { entryCurrency } = useCurrency();
  const {
    createUtilityReading,
    updateUtilityReading,
    archiveUtilityReading,
    deleteUtilityReading,
  } = useUtilityReadingActions();
  const {
    receiptFile,
    isPickingReceipt,
    receiptInputRef,
    canUploadReceipt,
    handleReceiptChange,
    handleChooseReceipt,
    uploadSelectedReceipt,
    resetReceipt,
  } = useReceiptPicker();

  const [utilityType, setUtilityType] = useState<UtilityType>(defaultUtilityType);
  const [unit, setUnit] = useState<UtilityUnit>(UTILITY_TYPE_META[defaultUtilityType].defaultUnit);
  const [unitTouched, setUnitTouched] = useState(false);
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [usageAmount, setUsageAmount] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [currency, setCurrency] = useState(entryCurrency);
  const [unitRate, setUnitRate] = useState('');
  const [companyId, setCompanyId] = useState<string>(NO_PROVIDER);
  const [meterStart, setMeterStart] = useState('');
  const [meterEnd, setMeterEnd] = useState('');
  const [meterId, setMeterId] = useState('');
  const [isEstimated, setIsEstimated] = useState(false);
  const [meterOpen, setMeterOpen] = useState(false);
  const [billUrl, setBillUrl] = useState<string | undefined>();
  const [billName, setBillName] = useState<string | undefined>();
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    resetReceipt();
    setError(null);
    setConfirmDelete(false);
    if (reading) {
      setUtilityType(reading.utilityType);
      setUnit(reading.unit);
      setUnitTouched(true);
      setPeriodStart(reading.periodStart);
      setPeriodEnd(reading.periodEnd);
      setUsageAmount(String(reading.usageAmount));
      setBillAmount(reading.billAmount ?? '');
      setCurrency(reading.currency ?? entryCurrency);
      setUnitRate(reading.unitRate ?? '');
      setCompanyId(reading.companyId ?? NO_PROVIDER);
      setMeterStart(reading.meterStart != null ? String(reading.meterStart) : '');
      setMeterEnd(reading.meterEnd != null ? String(reading.meterEnd) : '');
      setMeterId(reading.meterId ?? '');
      setIsEstimated(!!reading.isEstimated);
      setMeterOpen(
        reading.meterStart != null ||
          reading.meterEnd != null ||
          !!reading.meterId ||
          !!reading.isEstimated,
      );
      setBillUrl(reading.billUrl);
      setBillName(reading.billName);
      setNotes(reading.notes ?? '');
    } else {
      const defaults = defaultPeriodDates();
      setUtilityType(defaultUtilityType);
      setUnit(UTILITY_TYPE_META[defaultUtilityType].defaultUnit);
      setUnitTouched(false);
      setPeriodStart(defaults.start);
      setPeriodEnd(defaults.end);
      setUsageAmount('');
      setBillAmount('');
      setCurrency(entryCurrency);
      setUnitRate('');
      setCompanyId(NO_PROVIDER);
      setMeterStart('');
      setMeterEnd('');
      setMeterId('');
      setIsEstimated(false);
      setMeterOpen(false);
      setBillUrl(undefined);
      setBillName(undefined);
      setNotes('');
    }
  }, [isOpen, reading, defaultUtilityType, entryCurrency, resetReceipt]);

  const handleUtilityTypeChange = (nextType: UtilityType) => {
    setUtilityType(nextType);
    if (!isEditing && !unitTouched) {
      setUnit(UTILITY_TYPE_META[nextType].defaultUnit);
    }
  };

  const parsedDates = useMemo(() => {
    const s = parseUtilityDate(periodStart);
    const e = parseUtilityDate(periodEnd);
    const valid = !!s && !!e && e.getTime() >= s.getTime();
    const days = valid ? getBillingDays(periodStart, periodEnd) : null;
    return { s, e, valid, days };
  }, [periodStart, periodEnd]);

  const parsedUsage = useMemo(() => {
    const v = parseFloat(usageAmount);
    return Number.isFinite(v) && v >= 0 ? v : null;
  }, [usageAmount]);

  const liveDailyAvg = useMemo(() => {
    if (parsedUsage === null || !parsedDates.days) return null;
    return parsedUsage / parsedDates.days;
  }, [parsedUsage, parsedDates.days]);

  const liveEffectiveRate = useMemo(() => {
    const explicit = parseFloat(unitRate);
    if (Number.isFinite(explicit) && explicit >= 0 && unitRate.trim() !== '') {
      return explicit;
    }
    const cost = parseFloat(billAmount);
    if (Number.isFinite(cost) && cost >= 0 && parsedUsage !== null && parsedUsage > 0) {
      return cost / parsedUsage;
    }
    return null;
  }, [unitRate, billAmount, parsedUsage]);

  const sortedCompanies = useMemo(
    () => [...companies].sort((a, b) => a.name.localeCompare(b.name)),
    [companies],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!parsedDates.s || !parsedDates.e) {
      setError('Enter valid billing period start and end dates (MM/DD/YYYY).');
      return;
    }
    if (parsedDates.e.getTime() < parsedDates.s.getTime()) {
      setError('Billing period end date must be on or after the start date.');
      return;
    }
    if (usageAmount.trim() === '' || parsedUsage === null) {
      setError('Enter a valid non-negative usage amount.');
      return;
    }

    const parsedMeterStart = meterStart.trim() === '' ? undefined : Number(meterStart);
    const parsedMeterEnd = meterEnd.trim() === '' ? undefined : Number(meterEnd);
    if (parsedMeterStart !== undefined && (!Number.isFinite(parsedMeterStart) || parsedMeterStart < 0)) {
      setError('Meter start must be a non-negative number.');
      return;
    }
    if (parsedMeterEnd !== undefined && (!Number.isFinite(parsedMeterEnd) || parsedMeterEnd < 0)) {
      setError('Meter end must be a non-negative number.');
      return;
    }

    setIsSubmitting(true);
    try {
      let nextBillUrl = billUrl;
      let nextBillName = billName;
      if (receiptFile) {
        const imeta = await uploadSelectedReceipt();
        if (imeta) {
          const parsed = parseImetaRow(imeta);
          if (parsed.url) {
            nextBillUrl = parsed.url;
            nextBillName = receiptFile.name;
          }
        }
      }

      const payload = {
        propertyId: reading?.propertyId ?? property?.id,
        companyId: companyId === NO_PROVIDER ? undefined : companyId,
        utilityType,
        periodStart: periodStart.trim(),
        periodEnd: periodEnd.trim(),
        usageAmount: parsedUsage,
        unit,
        meterStart: parsedMeterStart,
        meterEnd: parsedMeterEnd,
        meterId: meterId.trim() || undefined,
        billAmount: billAmount.trim() || undefined,
        currency: billAmount.trim() || unitRate.trim() ? currency : undefined,
        unitRate: unitRate.trim() || undefined,
        isEstimated,
        notes: notes.trim() || undefined,
        billUrl: nextBillUrl,
        billName: nextBillName,
        isArchived: reading?.isArchived,
      };

      if (reading) {
        await updateUtilityReading(reading.id, payload);
        toast({ title: 'Utility bill updated' });
      } else {
        await createUtilityReading(payload);
        toast({ title: 'Utility bill logged' });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save utility reading.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleArchive = async () => {
    if (!reading) return;
    setIsSubmitting(true);
    try {
      await archiveUtilityReading(reading.id, !reading.isArchived);
      toast({ title: reading.isArchived ? 'Utility bill restored' : 'Utility bill archived' });
      onClose();
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!reading) return;
    setIsSubmitting(true);
    try {
      await deleteUtilityReading(reading.id);
      toast({ title: 'Utility bill deleted' });
      setConfirmDelete(false);
      onClose();
    } catch (err) {
      toast({
        title: 'Could not delete reading',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{isEditing ? 'Edit Utility Bill' : 'Log Utility Bill'}</DialogTitle>
            <DialogDescription>
              Track billing period usage, meter readings, and optional cost totals for trend analysis.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Utility Type & Provider */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="utility-type">Utility Type</Label>
                <Select value={utilityType} onValueChange={(v) => handleUtilityTypeChange(v as UtilityType)}>
                  <SelectTrigger id="utility-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UTILITY_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {UTILITY_TYPE_META[t].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="utility-provider">Provider (optional)</Label>
                <Select value={companyId} onValueChange={setCompanyId}>
                  <SelectTrigger id="utility-provider">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_PROVIDER}>None</SelectItem>
                    {sortedCompanies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Billing Period */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium leading-none">Billing Period</span>
                {parsedDates.days !== null && (
                  <Badge variant="secondary" className="text-[11px] font-medium tabular-nums">
                    {parsedDates.days} {parsedDates.days === 1 ? 'day' : 'days'}
                  </Badge>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DateInput
                  id="utility-period-start"
                  label="Start Date"
                  value={periodStart}
                  onChange={setPeriodStart}
                />
                <DateInput
                  id="utility-period-end"
                  label="End Date"
                  value={periodEnd}
                  onChange={setPeriodEnd}
                  showTodayCheckbox
                  todayCheckboxLabel="Today"
                />
              </div>
            </div>

            {/* Usage & Unit */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="utility-usage">Usage Amount</Label>
                  <Input
                    id="utility-usage"
                    type="number"
                    step="any"
                    min="0"
                    placeholder="e.g. 842"
                    value={usageAmount}
                    onChange={(e) => setUsageAmount(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="utility-unit">Unit</Label>
                  <Select
                    value={unit}
                    onValueChange={(v) => {
                      setUnit(v as UtilityUnit);
                      setUnitTouched(true);
                    }}
                  >
                    <SelectTrigger id="utility-unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UTILITY_UNITS.map((u) => (
                        <SelectItem key={u} value={u}>
                          {UTILITY_UNIT_LABELS[u]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {liveDailyAvg !== null && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Daily average: <span className="font-medium text-foreground">{formatUsageNumber(liveDailyAvg)} {UTILITY_UNIT_LABELS[unit]}/day</span>
                </p>
              )}
            </div>

            {/* Optional Cost */}
            <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1.5">
                  <Label htmlFor="utility-bill-amount" className="text-xs">Bill Amount (optional)</Label>
                  <Input
                    id="utility-bill-amount"
                    inputMode="decimal"
                    placeholder="e.g. 142.50"
                    value={billAmount}
                    onChange={(e) => setBillAmount(e.target.value)}
                    className="bg-background"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="utility-currency" className="text-xs">Currency</Label>
                  <Select value={currency} onValueChange={setCurrency}>
                    <SelectTrigger id="utility-currency" className="bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCIES.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="utility-unit-rate" className="text-xs">Unit Rate (optional)</Label>
                  <Input
                    id="utility-unit-rate"
                    inputMode="decimal"
                    placeholder="e.g. 0.169"
                    value={unitRate}
                    onChange={(e) => setUnitRate(e.target.value)}
                    className="bg-background"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>For trend analysis — FiatLife remains your budget source of truth.</span>
                {liveEffectiveRate !== null && (
                  <span className="font-medium text-foreground tabular-nums">
                    Effective rate: {formatUnitRate(liveEffectiveRate, unit)} ({currency})
                  </span>
                )}
              </div>
            </div>

            {/* Collapsible Meter Details */}
            <Collapsible open={meterOpen} onOpenChange={setMeterOpen}>
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-between px-2 h-8 text-xs text-muted-foreground hover:text-foreground"
                >
                  <span>Meter Details (optional)</span>
                  {meterOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-2 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="utility-meter-start" className="text-xs">Meter Start</Label>
                    <Input
                      id="utility-meter-start"
                      type="number"
                      step="any"
                      min="0"
                      value={meterStart}
                      onChange={(e) => setMeterStart(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="utility-meter-end" className="text-xs">Meter End</Label>
                    <Input
                      id="utility-meter-end"
                      type="number"
                      step="any"
                      min="0"
                      value={meterEnd}
                      onChange={(e) => setMeterEnd(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="utility-meter-id" className="text-xs">Meter ID</Label>
                    <Input
                      id="utility-meter-id"
                      placeholder="e.g. M-4082"
                      value={meterId}
                      onChange={(e) => setMeterId(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="utility-estimated"
                    checked={isEstimated}
                    onCheckedChange={(checked) => setIsEstimated(checked === true)}
                  />
                  <Label htmlFor="utility-estimated" className="text-xs font-normal cursor-pointer">
                    Estimated reading (utility did not take an actual meter read)
                  </Label>
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* Bill Attachment */}
            <div className="space-y-1.5">
              <Label className="text-xs">Bill Statement / PDF (optional)</Label>
              <input
                ref={receiptInputRef}
                type="file"
                accept={RECEIPT_FILE_ACCEPT}
                onChange={handleReceiptChange}
                className="hidden"
              />
              <div className="flex flex-wrap items-center gap-2">
                {canUploadReceipt && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleChooseReceipt}
                    disabled={isPickingReceipt || isSubmitting}
                  >
                    {isPickingReceipt ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5 mr-1.5" />
                    )}
                    {receiptFile || billUrl ? 'Replace Bill File' : 'Attach Bill PDF / Photo'}
                  </Button>
                )}
                {receiptFile && (
                  <div className="flex items-center gap-1.5 text-xs bg-muted px-2.5 py-1 rounded-md min-w-0">
                    <Paperclip className="h-3 w-3 shrink-0 text-muted-foreground" />
                    <span className="truncate max-w-[200px]">{receiptFile.name}</span>
                    <button
                      type="button"
                      onClick={resetReceipt}
                      aria-label="Remove selected bill file"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
                {!receiptFile && billUrl && (
                  <div className="flex items-center gap-1.5 text-xs bg-muted px-2.5 py-1 rounded-md min-w-0">
                    <MediaDocumentLink
                      href={billUrl}
                      name={billName || 'Bill Statement'}
                      className="text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setBillUrl(undefined);
                        setBillName(undefined);
                      }}
                      aria-label="Remove attached bill file"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label htmlFor="utility-notes">Notes (optional)</Label>
              <Textarea
                id="utility-notes"
                rows={2}
                placeholder="e.g. Heat wave, guest stay, new EV charger, peak kWh breakdown..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {error}
              </p>
            )}

            <DialogFooter className="flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2">
              <div className="flex items-center gap-1.5">
                {isEditing && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleToggleArchive}
                      disabled={isSubmitting}
                    >
                      {reading.isArchived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5 mr-1.5" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5 mr-1.5" />
                          Archive
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setConfirmDelete(true)}
                      disabled={isSubmitting}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                      Delete
                    </Button>
                  </>
                )}
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                  {isEditing ? 'Save Changes' : 'Log Bill'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete utility bill?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the reading for {periodStart} – {periodEnd}. You can archive it instead to keep it out of active trends.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isSubmitting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
