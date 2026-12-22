import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Paperclip, Receipt, X } from 'lucide-react';
import { BlossomDocumentLink } from '@/components/BlossomMedia';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { useHouseholdSlug } from '@/contexts/ServerSessionContext';
import { usePayments, useReceipts } from '@/hooks/server/useFiatLife';
import { toast } from '@/hooks/useToast';
import { RECEIPT_FILE_ACCEPT, useReceiptPicker } from '@/hooks/useReceiptPicker';
import { ApiError } from '@/lib/api/client';
import { receiptUrl, type PaidFor, type Payment, type Receipt as Kept } from '@/lib/api/fiatlife';
import { formatCurrency } from '@/lib/currency';

const day = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const money = (amount: string, currency = 'USD') => {
  const n = Number(amount);
  return `${n < 0 ? '-' : ''}${formatCurrency(Math.abs(n), currency)}`;
};

/** What was paid to a business or for a project, from FiatLife: links are made there, receipts kept here. */
/** `flat` leaves the card's box out, for the desktop workspaces, which divide sections with lines. */
export function PaymentsCard({ type, id, flat }: { type: PaidFor; id: string; flat?: boolean }) {
  const { data, isError } = usePayments(type, id);
  const { preferences } = useUserPreferences();
  const receipts = useReceiptActions(type, id);
  // Nothing to say to a person who doesn't use FiatLife, or before the first answer.
  const others = data?.other_receipts ?? [];
  if ((!data && !isError) || (data?.status === 'not_connected' && others.length === 0)) return null;

  if (!data || data.status !== 'ok') {
    return (
      <Shell flat={flat}>
        <p className="text-sm text-muted-foreground">
          {data?.status === 'refused'
            ? 'FiatLife no longer accepts the key. Connect it again in Settings, under Connected apps.'
            : data?.status === 'not_connected'
              ? "FiatLife isn't connected, so its payments can't be shown. Connect it in Settings, under Connected apps."
              : "FiatLife isn't answering right now, so its payments can't be shown."}
        </p>
        <Others list={others} actions={receipts} />
        {receipts.parts}
      </Shell>
    );
  }

  const { payments, total, count, first_date, budget } = data;
  const currency = budget?.currency ?? preferences.entryCurrency;
  // FiatLife counts dollars, so only a budget in dollars has something left.
  const left = budget && currency === 'USD' ? data.left : null;
  const over = left != null && Number(left) < 0;

  return (
    <Shell flat={flat} note={first_date ? `Payments since ${day(first_date)}, where FiatLife's records begin.` : undefined}>
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        {budget ? <Figure label="Budget" value={money(budget.amount, currency)} /> : null}
        <Figure label="Paid" value={money(total)} />
        {left != null ? <Figure label={over ? 'Over budget' : 'Left'} value={money(over ? left.replace('-', '') : left)} alarm={over} /> : null}
      </dl>
      {payments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No payments are linked yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {payments.map((p) => (
            <li key={p.id}>
              {p.url ? (
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/50">
                  <Row payment={p} />
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
                </a>
              ) : (
                <div className="flex items-center gap-3 p-3">
                  <Row payment={p} />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 pb-3 empty:hidden">
                {p.receipts?.map((r) => (
                  <ReceiptFile key={r.id} receipt={r} actions={receipts} />
                ))}
                {receipts.canAdd && p.receipts ? (
                  <button
                    type="button"
                    disabled={receipts.busy}
                    onClick={() => receipts.choose(p.id)}
                    aria-label={`Add receipt for ${p.payee}, ${day(p.date)}`}
                    className="inline-flex items-center gap-1 py-1 text-xs font-medium text-primary hover:underline disabled:opacity-60"
                  >
                    {receipts.busyWith === p.id ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : <Paperclip className="h-3 w-3" aria-hidden />}
                    {receipts.busyWith === p.id ? 'Adding…' : 'Add receipt'}
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {count > payments.length ? <p className="text-sm text-muted-foreground">The newest {payments.length} of {count}. The total counts them all.</p> : null}
      <Others list={others} actions={receipts} />
      {receipts.parts}
      <p className="text-xs text-muted-foreground">Links are made and changed in FiatLife, from a payment.</p>
    </Shell>
  );
}

type Actions = ReturnType<typeof useReceiptActions>;

/** Picking, adding and removing receipts, for every payment in the card. `parts` goes in it once. */
function useReceiptActions(type: PaidFor, id: string) {
  const slug = useHouseholdSlug();
  const { add, remove } = useReceipts(type, id);
  const picker = useReceiptPicker();
  const [payment, setPayment] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Kept | null>(null);
  const { receiptFile, resetReceipt } = picker;
  const { mutate } = add;

  useEffect(() => {
    if (!receiptFile || !payment) return;
    resetReceipt();
    mutate(
      { payment, file: receiptFile },
      {
        onSuccess: () => toast({ title: 'Receipt added' }),
        onError: (e) =>
          toast({
            title: "The receipt wasn't added",
            description:
              e instanceof ApiError && e.isConflict
                ? "FiatLife isn't answering, so this payment couldn't be checked. Try again when it is."
                : e instanceof ApiError && e.isNotFound
                  ? 'FiatLife no longer links this payment here.'
                  : e instanceof Error
                    ? e.message
                    : 'Please try again.',
            variant: 'destructive',
          }),
      },
    );
  }, [receiptFile, payment, resetReceipt, mutate]);

  return {
    canAdd: picker.canUploadReceipt,
    busy: add.isPending || picker.isPickingReceipt,
    busyWith: add.isPending ? add.variables.payment : null,
    choose: (p: string) => {
      setPayment(p);
      void picker.handleChooseReceipt();
    },
    ask: setRemoving,
    urlOf: (r: Kept) => (slug ? receiptUrl(slug, type, id, r) : ''),
    parts: (
      <>
        <input ref={picker.receiptInputRef} type="file" accept={RECEIPT_FILE_ACCEPT} className="hidden" onChange={picker.handleReceiptChange} aria-label="Receipt file" />
        <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoving(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove this receipt?</AlertDialogTitle>
              <AlertDialogDescription>
                {removing?.name ?? 'The receipt'} will be deleted from CypherLog. The payment in FiatLife stays as it is.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction
                onClick={() =>
                  removing && remove.mutate(removing.id, { onError: () => toast({ title: "The receipt wasn't removed", description: 'Please try again.', variant: 'destructive' }) })
                }
              >
                Remove
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    ),
  };
}

function ReceiptFile({ receipt: r, actions }: { receipt: Kept; actions: Actions }) {
  const name = r.name ?? 'Receipt';
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1">
      <BlossomDocumentLink href={actions.urlOf(r)} name={name} className="min-w-0 text-xs" />
      {r.can_remove ? (
        <button type="button" onClick={() => actions.ask(r)} aria-label={`Remove ${name}`} className="shrink-0 rounded p-1 text-muted-foreground hover:text-destructive">
          <X className="h-3 w-3" />
        </button>
      ) : null}
    </span>
  );
}

/** The person's own receipts whose payment isn't listed: unlinked in FiatLife, or FiatLife can't be asked. */
function Others({ list, actions }: { list: Kept[]; actions: Actions }) {
  if (list.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">Receipts you added for payments that aren't listed here now.</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {list.map((r) => (
          <ReceiptFile key={r.id} receipt={r} actions={actions} />
        ))}
      </div>
    </div>
  );
}

function Shell({ flat, note, children }: { flat?: boolean; note?: string; children: React.ReactNode }) {
  if (flat) {
    return (
      <section className="px-6 py-4 space-y-3 text-xs">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <Receipt className="h-3.5 w-3.5 text-primary" />
          Payments from FiatLife
        </h3>
        {note ? <p className="text-muted-foreground">{note}</p> : null}
        {children}
      </section>
    );
  }
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Receipt className="h-5 w-5 text-primary" />
          Payments from FiatLife
        </CardTitle>
        {note ? <CardDescription>{note}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

function Figure({ label, value, alarm }: { label: string; value: string; alarm?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={`text-xl font-bold tabular-nums ${alarm ? 'text-destructive' : ''}`}>{value}</dd>
    </div>
  );
}

function Row({ payment: p }: { payment: Payment }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{p.payee}</span>
        <span className="block text-sm text-muted-foreground">{day(p.date)}</span>
      </span>
      {p.pending ? <Badge variant="outline">Pending</Badge> : null}
      <span className="shrink-0 font-medium tabular-nums">{money(p.amount)}</span>
    </>
  );
}
