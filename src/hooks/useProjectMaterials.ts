/** Project materials and expenses on the CypherLog server (SCHEMA §2.15). */
import { useMemo } from 'react';

import { useRecordWriter, useServerRecords } from './server/useRecords';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, num, str, textOrNull, toServerDate, toServerMoney } from '@/lib/api/convert';
import type { ProjectMaterial } from '@/lib/types';

type MaterialInput = Omit<ProjectMaterial, 'id' | 'projectId' | 'pubkey' | 'createdAt'>;

export function toMaterial(r: ServerRecord): ProjectMaterial {
  return {
    id: r.id,
    projectId: String(r.project_id),
    name: String(r.name ?? ''),
    category: (str(r.category) ?? 'other') as ProjectMaterial['category'],
    quantity: num(r.quantity),
    unit: str(r.unit),
    unitPrice: str(r.unit_price_amount),
    totalPrice: str(r.total_amount) ?? '0',
    estimatedPrice: str(r.estimated_amount),
    actualPrice: str(r.actual_amount),
    isPurchased: !!r.is_purchased,
    purchasedDate: fromServerDate(r.purchased_date) || undefined,
    vendor: str(r.vendor),
    notes: str(r.notes),
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

const fields = (d: MaterialInput) => ({
  name: d.name.trim(),
  category: d.category,
  quantity: d.quantity ?? null,
  unit: textOrNull(d.unit),
  unit_price_amount: toServerMoney(d.unitPrice),
  total_amount: toServerMoney(d.totalPrice),
  estimated_amount: toServerMoney(d.estimatedPrice),
  actual_amount: toServerMoney(d.actualPrice),
  is_purchased: !!d.isPurchased,
  purchased_date: d.isPurchased ? toServerDate(d.purchasedDate) : null,
  vendor: textOrNull(d.vendor),
  notes: textOrNull(d.notes),
});

export function useProjectMaterials(projectId?: string) {
  const q = useServerRecords('material', { filters: { project_id: projectId }, enabled: !!projectId });
  const data = useMemo(() => q.data?.map(toMaterial), [q.data]);
  return { ...q, data };
}

export function useAllProjectMaterials() {
  const q = useServerRecords('material');
  const data = useMemo(() => q.data?.map(toMaterial), [q.data]);
  return { ...q, data };
}

const today = () => {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
};

export function useProjectMaterialActions() {
  const w = useRecordWriter('material');

  const createMaterial = async (projectId: string, data: MaterialInput) => {
    const r = await w.create({ project_id: projectId, ...fields(data) });
    return r.id;
  };

  const updateMaterial = async (materialId: string, _projectId: string, data: MaterialInput) => {
    await w.update(materialId, fields(data));
    return materialId;
  };

  const toggleMaterialPurchased = async (material: ProjectMaterial) => {
    const bought = !material.isPurchased;
    await w.update(material.id, { is_purchased: bought, purchased_date: bought ? toServerDate(material.purchasedDate || today()) : null });
  };

  const deleteMaterial = async (materialId: string) => {
    await w.remove(materialId);
  };

  return { createMaterial, updateMaterial, toggleMaterialPurchased, deleteMaterial };
}

// Helper to get effective estimated price for an item
function getEstimatedPrice(m: ProjectMaterial): string {
  return m.estimatedPrice ?? m.totalPrice;
}

// Helper to get effective actual price for an item (when purchased)
function getActualPrice(m: ProjectMaterial): string {
  return m.actualPrice ?? m.estimatedPrice ?? m.totalPrice;
}

// Helper to calculate budget summary
export function useBudgetSummary(projectId?: string, originalBudget?: string) {
  const { data: materials = [] } = useProjectMaterials(projectId);
  
  // Parse price string to number
  const parsePrice = (price: string): number => {
    const cleaned = price.replace(/[^0-9.-]/g, '');
    return parseFloat(cleaned) || 0;
  };

  // Total estimated (planned) across all items
  const totalEstimated = materials.reduce((sum, m) => sum + parsePrice(getEstimatedPrice(m)), 0);
  // Total actual (spent) for purchased items only
  const totalActual = materials
    .filter(m => m.isPurchased)
    .reduce((sum, m) => sum + parsePrice(getActualPrice(m)), 0);

  const totalSpent = totalActual;
  const totalPlanned = totalEstimated;

  const budgetAmount = originalBudget ? parsePrice(originalBudget) : 0;
  const remaining = budgetAmount - totalSpent;
  const percentUsed = budgetAmount > 0 ? (totalSpent / budgetAmount) * 100 : 0;
  const variance = totalEstimated - totalActual;

  // Breakdown by category (planned = estimated, spent = actual for purchased)
  const categoryBreakdown = materials.reduce((acc, m) => {
    const category = m.category;
    if (!acc[category]) {
      acc[category] = { planned: 0, spent: 0 };
    }
    acc[category].planned += parsePrice(getEstimatedPrice(m));
    if (m.isPurchased) {
      acc[category].spent += parsePrice(getActualPrice(m));
    }
    return acc;
  }, {} as Record<string, { planned: number; spent: number }>);

  return {
    totalSpent,
    totalPlanned,
    totalEstimated,
    totalActual,
    variance,
    budgetAmount,
    remaining,
    percentUsed,
    categoryBreakdown,
    isOverBudget: remaining < 0,
  };
}
