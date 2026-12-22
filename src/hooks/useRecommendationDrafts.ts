import { useCallback, useState } from 'react';
import { toast } from '@/hooks/useToast';
import type { MaintenanceRecommendation, RecommendationUrgency } from '@/lib/types';

export interface RecommendationDraftInput {
  text: string;
  urgency: RecommendationUrgency;
  targetDate: string;
  targetUsage: string;
  estimatedCost: string;
}

const EMPTY_DRAFT: RecommendationDraftInput = {
  text: '',
  urgency: 'soon',
  targetDate: '',
  targetUsage: '',
  estimatedCost: '',
};

export const RECOMMENDATION_URGENCY_META: Record<
  RecommendationUrgency,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    cardClass: string;
  }
> = {
  urgent: {
    label: 'Urgent',
    shortLabel: 'Urgent',
    badgeClass: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-900/50 dark:text-red-200 dark:border-red-800',
    cardClass: 'bg-red-50/70 border-red-200 dark:bg-red-950/30 dark:border-red-900',
  },
  soon: {
    label: 'Soon',
    shortLabel: 'Soon',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-800',
    cardClass: 'bg-amber-50/70 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900',
  },
  watch: {
    label: 'Watch / Next visit',
    shortLabel: 'Watch',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-900/50 dark:text-sky-200 dark:border-sky-800',
    cardClass: 'bg-sky-50/70 border-sky-200 dark:bg-sky-950/30 dark:border-sky-900',
  },
};

function draftToRecommendation(draft: RecommendationDraftInput): MaintenanceRecommendation | null {
  const text = draft.text.trim();
  if (!text) return null;
  const cleanedUsage = draft.targetUsage.replace(/,/g, '').trim();
  const parsedUsage = cleanedUsage ? Number(cleanedUsage) : NaN;
  const targetUsage = Number.isFinite(parsedUsage) && parsedUsage > 0 ? parsedUsage : undefined;
  return {
    id: crypto.randomUUID(),
    text,
    urgency: draft.urgency,
    targetDate: draft.targetDate.trim() || undefined,
    targetUsage,
    estimatedCost: draft.estimatedCost.trim() || undefined,
    status: 'open',
  };
}

export function useRecommendationDrafts(initial?: MaintenanceRecommendation[]) {
  const [items, setItems] = useState<MaintenanceRecommendation[]>(() => (initial ? [...initial] : []));
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState<RecommendationDraftInput>(EMPTY_DRAFT);

  const addDraft = useCallback(() => {
    const built = draftToRecommendation(draft);
    if (!built) {
      toast({
        title: 'Recommendation required',
        description: 'Enter what was recommended or needs follow-up.',
        variant: 'destructive',
      });
      return false;
    }
    setItems((prev) => [...prev, built]);
    setDraft(EMPTY_DRAFT);
    setShowForm(false);
    return true;
  }, [draft]);

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const cancelDraft = useCallback(() => {
    setDraft(EMPTY_DRAFT);
    setShowForm(false);
  }, []);

  /** Includes any uncommitted draft text if the user submits the parent form without clicking "Add". */
  const getFinalItems = useCallback((): MaintenanceRecommendation[] => {
    if (!showForm) return items;
    const pending = draftToRecommendation(draft);
    return pending ? [...items, pending] : items;
  }, [items, showForm, draft]);

  const reset = useCallback((next?: MaintenanceRecommendation[]) => {
    setItems(next ? [...next] : []);
    setDraft(EMPTY_DRAFT);
    setShowForm(false);
  }, []);

  return {
    items,
    showForm,
    setShowForm,
    draft,
    setDraft,
    addDraft,
    removeItem,
    cancelDraft,
    getFinalItems,
    reset,
  };
}

export type RecommendationDraftState = ReturnType<typeof useRecommendationDrafts>;
