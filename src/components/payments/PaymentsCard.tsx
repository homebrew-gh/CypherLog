import { ExternalLink, Receipt } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { usePayments } from '@/hooks/server/useFiatLife';
import type { PaidFor, Payment } from '@/lib/api/fiatlife';
import { formatCurrency } from '@/lib/currency';

const day = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const money = (amount: string, currency = 'USD') => {
  const n = Number(amount);
  return `${n < 0 ? '-' : ''}${formatCurrency(Math.abs(n), currency)}`;
};

/** What was paid to a business or for a project, from FiatLife. Only read here: links are made there. */
/** `flat` leaves the card's box out, for the desktop workspaces, which divide sections with lines. */
export function PaymentsCard({ type, id, flat }: { type: PaidFor; id: string; flat?: boolean }) {
  const { data, isError } = usePayments(type, id);
  const { preferences } = useUserPreferences();
  // Nothing to say to a person who doesn't use FiatLife, or before the first answer.
  if ((!data && !isError) || data?.status === 'not_connected') return null;

  if (!data || data.status !== 'ok') {
    return (
      <Shell flat={flat}>
        <p className="text-sm text-muted-foreground">
          {data?.status === 'refused'
            ? 'FiatLife no longer accepts the key. Connect it again in Settings, under Connected apps.'
            : "FiatLife isn't answering right now, so its payments can't be shown."}
        </p>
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
            </li>
          ))}
        </ul>
      )}
      {count > payments.length ? <p className="text-sm text-muted-foreground">The newest {payments.length} of {count}. The total counts them all.</p> : null}
      <p className="text-xs text-muted-foreground">Links are made and changed in FiatLife, from a payment.</p>
    </Shell>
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
