import { usePayments } from '@/hooks/server/useFiatLife';
import { useCurrency } from '@/hooks/useCurrency';

interface ProjectSpendProps {
  projectId: string;
  /** Materials marked as bought, in the household's currency. */
  materials: number;
  /** 0 for none. */
  budget: number;
  /** Shown above the figure, for a list of details. */
  label?: string;
}

/**
 * What a project has cost so far, next to its budget. Payments linked in FiatLife win over the
 * materials typed here: the same purchase is often in both, so they are never added together.
 */
export function ProjectSpend({ projectId, materials, budget, label }: ProjectSpendProps) {
  const { data } = usePayments('project', projectId);
  const { formatForDisplay } = useCurrency();
  const paid = data?.status === 'ok' && data.count > 0 ? data.total : null;
  // Until FiatLife answers, nothing typed here doesn't mean nothing was spent.
  const unknown = !data || data.status === 'unavailable' || data.status === 'refused';

  if (paid === null && materials <= 0 && budget <= 0) return null;

  // FiatLife counts dollars.
  const spent = paid !== null ? `${formatForDisplay(paid, 'USD')} paid` : formatForDisplay(materials.toFixed(2));
  const of = budget > 0 ? formatForDisplay(budget.toFixed(2)) : null;
  const figure =
    paid === null && unknown && materials <= 0 ? (
      <span className="text-muted-foreground">{of} budget</span>
    ) : (
      <>
        <span>{spent}</span>
        {of ? <span className="text-muted-foreground"> / {of}</span> : null}
      </>
    );

  if (!label) return <span>{figure}</span>;
  return (
    <div className="col-span-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono font-medium text-foreground mt-0.5">{figure}</dd>
    </div>
  );
}
