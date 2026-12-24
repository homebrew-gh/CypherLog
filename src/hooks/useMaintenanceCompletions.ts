/** Maintenance completions on the CypherLog server (children of a schedule; SCHEMA §2.9). */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import { fromServerParts, getTodayFormatted, toServerParts } from './useMaintenance';
import type { FileInput, ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, num, str, textOrNull, toServerDate, toServerMoney } from '@/lib/api/convert';
import { filesForSave, roleUrl } from '@/lib/api/fileRefs';
import { parseImetaRow } from '@/lib/maintenanceReceipt';
import type {
  MaintenanceCompletion,
  MaintenancePart,
  MaintenanceRecommendation,
  RecommendationStatus,
  RecommendationUrgency,
} from '@/lib/types';

const VALID_URGENCY = new Set<RecommendationUrgency>(['watch', 'soon', 'urgent']);
const VALID_STATUS = new Set<RecommendationStatus>(['open', 'done', 'dismissed']);
const VALID_CURRENCY = /^([A-Z]{3}|SAT)$/;

export function parseRecommendations(raw: unknown): MaintenanceRecommendation[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: MaintenanceRecommendation[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const text = typeof obj.text === 'string' ? obj.text.trim() : '';
    if (!text) continue;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `rec-${i}`;
    const urgencyRaw = typeof obj.urgency === 'string' ? obj.urgency : 'watch';
    const urgency: RecommendationUrgency = VALID_URGENCY.has(urgencyRaw as RecommendationUrgency)
      ? (urgencyRaw as RecommendationUrgency)
      : 'watch';
    const statusRaw = typeof obj.status === 'string' ? obj.status : 'open';
    const status: RecommendationStatus = VALID_STATUS.has(statusRaw as RecommendationStatus)
      ? (statusRaw as RecommendationStatus)
      : 'open';
    const targetUsageRaw = num(obj.targetUsage);
    const targetUsage = targetUsageRaw !== undefined && Number.isFinite(targetUsageRaw) && targetUsageRaw > 0
      ? targetUsageRaw
      : undefined;
    const estimatedCost = typeof obj.estimatedCost === 'string' && obj.estimatedCost.trim()
      ? obj.estimatedCost.trim()
      : undefined;
    out.push({
      id,
      text,
      urgency,
      targetDate: fromServerDate(obj.targetDate) || undefined,
      targetUsage,
      estimatedCost,
      status,
      resolvedDate: fromServerDate(obj.resolvedDate) || undefined,
      resolvedMaintenanceId: str(obj.resolvedMaintenanceId),
      resolvedProjectId: str(obj.resolvedProjectId),
    });
  }
  return out.length > 0 ? out : undefined;
}

export function serializeRecommendations(recs?: MaintenanceRecommendation[]): Record<string, unknown>[] {
  if (!recs || recs.length === 0) return [];
  const out: Record<string, unknown>[] = [];
  for (const rec of recs) {
    const text = rec.text.trim();
    if (!text) continue;
    const entry: Record<string, unknown> = {
      id: rec.id || crypto.randomUUID(),
      text,
      urgency: VALID_URGENCY.has(rec.urgency) ? rec.urgency : 'watch',
      status: VALID_STATUS.has(rec.status) ? rec.status : 'open',
    };
    if (rec.targetDate?.trim()) entry.targetDate = rec.targetDate.trim();
    if (rec.targetUsage !== undefined && Number.isFinite(rec.targetUsage) && rec.targetUsage > 0) {
      entry.targetUsage = rec.targetUsage;
    }
    if (rec.estimatedCost?.trim()) entry.estimatedCost = rec.estimatedCost.trim();
    if (rec.resolvedDate?.trim()) entry.resolvedDate = rec.resolvedDate.trim();
    if (rec.resolvedMaintenanceId?.trim()) entry.resolvedMaintenanceId = rec.resolvedMaintenanceId.trim();
    if (rec.resolvedProjectId?.trim()) entry.resolvedProjectId = rec.resolvedProjectId.trim();
    out.push(entry);
  }
  return out;
}

function rawRecommendationsFromRecord(r: ServerRecord): unknown {
  if (r.recommendations !== undefined) return r.recommendations;
  const ext = r.extensions as Record<string, unknown> | undefined;
  return ext?.recommendations;
}

function rawVetVisitIdFromRecord(r: ServerRecord): string | undefined {
  const top = str(r.vet_visit_id);
  if (top) return top;
  const ext = r.extensions as Record<string, unknown> | undefined;
  return str(ext?.vet_visit_id);
}

export function toCompletion(r: ServerRecord): MaintenanceCompletion {
  const receipt = r.files?.find((f) => f.role === 'receipt');
  return {
    id: r.id,
    maintenanceId: String(r.maintenance_id),
    completedDate: fromServerDate(r.completed_date),
    mileageAtCompletion: num(r.usage_reading) === undefined ? undefined : String(num(r.usage_reading)),
    cost: str(r.cost_amount),
    currency: str(r.currency),
    notes: str(r.notes),
    parts: fromServerParts(r.parts),
    recommendations: parseRecommendations(rawRecommendationsFromRecord(r)),
    vetVisitId: rawVetVisitIdFromRecord(r),
    receiptUrl: roleUrl(r, 'receipt'),
    receiptMime: receipt?.mime ?? undefined,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

export interface CreateCompletionOptions {
  cost?: string;
  currency?: string;
  recommendations?: MaintenanceRecommendation[];
  vetVisitId?: string;
}

export interface UpdateCompletionPatch {
  completedDate?: string;
  mileageAtCompletion?: string;
  parts?: MaintenancePart[];
  notes?: string;
  cost?: string;
  recommendations?: MaintenanceRecommendation[];
  /** Newly uploaded receipt imeta row (from useReceiptPicker.uploadSelectedReceipt). */
  receiptImetaRow?: string[];
  /** Explicit receipt URL override; pass `null` to remove the existing receipt. */
  receiptUrl?: string | null;
}

export function useMaintenanceCompletions() {
  const q = useServerRecords('completion');
  const data = useMemo(() => q.data?.map(toCompletion), [q.data]);
  return { ...q, data };
}

export function useCompletionsByMaintenance(maintenanceId: string | undefined) {
  const { data: completions } = useMaintenanceCompletions();
  if (!maintenanceId) return [];
  return (completions ?? []).filter((c) => c.maintenanceId === maintenanceId);
}

export function useMaintenanceCompletionActions() {
  const w = useRecordWriter('completion');
  const qc = useQueryClient();

  const createCompletion = async (
    maintenanceId: string,
    completedDate: string,
    mileageAtCompletion?: string,
    notes?: string,
    parts?: MaintenancePart[],
    receiptImetaRow?: string[],
    options?: CreateCompletionOptions,
  ) => {
    const receipt = receiptImetaRow?.length ? parseImetaRow(receiptImetaRow).url : undefined;
    const reading = mileageAtCompletion?.replace(/,/g, '').trim();
    const serializedRecs = serializeRecommendations(options?.recommendations);
    const currencyCode = options?.currency?.trim().toUpperCase();
    const fields: Record<string, unknown> = {
      maintenance_id: maintenanceId,
      completed_date: toServerDate(completedDate),
      usage_reading: reading && !isNaN(Number(reading)) ? Number(reading) : null,
      cost_amount: toServerMoney(options?.cost),
      notes: textOrNull(notes),
      parts: toServerParts(parts),
      ...(currencyCode && VALID_CURRENCY.test(currencyCode) ? { currency: currencyCode } : {}),
      // Unknown custom fields go at the top level (homebrew-server keeps `extensions` reserved).
      ...(serializedRecs.length > 0 ? { recommendations: serializedRecs } : {}),
      ...(options?.vetVisitId ? { vet_visit_id: options.vetVisitId } : {}),
    };
    const r = await w.create(
      fields,
      { files: filesForSave(undefined, { receipt: [receipt] }) },
    );
    // The schedule's next due date moved on the server.
    await qc.invalidateQueries({ queryKey: ['records', w.slug, 'maintenance'] });
    return r.id;
  };

  const updateCompletion = async (id: string, patch: UpdateCompletionPatch) => {
    const existing = cachedRecord(qc, w.slug, 'completion', id) ?? (await w.current(id));
    const fields: Record<string, unknown> = {};
    if ('completedDate' in patch && patch.completedDate) {
      fields.completed_date = toServerDate(patch.completedDate);
    }
    if ('mileageAtCompletion' in patch) {
      const reading = patch.mileageAtCompletion?.replace(/,/g, '').trim();
      fields.usage_reading = reading && !isNaN(Number(reading)) ? Number(reading) : null;
    }
    if ('parts' in patch) fields.parts = toServerParts(patch.parts);
    if ('notes' in patch) fields.notes = textOrNull(patch.notes);
    if ('cost' in patch) fields.cost_amount = toServerMoney(patch.cost);
    if ('recommendations' in patch) {
      fields.recommendations = serializeRecommendations(patch.recommendations);
    }
    let files: FileInput[] | undefined;
    if (patch.receiptImetaRow?.length) {
      const receipt = parseImetaRow(patch.receiptImetaRow).url;
      files = filesForSave(existing, { receipt: [receipt] });
    } else if ('receiptUrl' in patch) {
      files = filesForSave(existing, { receipt: patch.receiptUrl ? [patch.receiptUrl] : [] });
    }
    await w.update(id, fields, { expectedVersion: existing.version, files });
    await qc.invalidateQueries({ queryKey: ['records', w.slug, 'maintenance'] });
    return id;
  };

  const updateRecommendationStatus = async (
    completionId: string,
    recommendationId: string,
    status: RecommendationStatus,
    extra?: {
      resolvedDate?: string;
      resolvedMaintenanceId?: string;
      resolvedProjectId?: string;
    },
  ) => {
    const existing = cachedRecord(qc, w.slug, 'completion', completionId) ?? (await w.current(completionId));
    const current = parseRecommendations(rawRecommendationsFromRecord(existing)) ?? [];
    const next = current.map((rec) => {
      if (rec.id !== recommendationId) return rec;
      if (status === 'open') {
        return {
          ...rec,
          status,
          resolvedDate: undefined,
          resolvedMaintenanceId: undefined,
          resolvedProjectId: undefined,
        };
      }
      return {
        ...rec,
        status,
        resolvedDate: extra?.resolvedDate ?? (status === 'done' ? getTodayFormatted() : rec.resolvedDate),
        resolvedMaintenanceId: extra?.resolvedMaintenanceId ?? rec.resolvedMaintenanceId,
        resolvedProjectId: extra?.resolvedProjectId ?? rec.resolvedProjectId,
      };
    });
    await w.update(
      completionId,
      { recommendations: serializeRecommendations(next) },
      { expectedVersion: existing.version },
    );
    return completionId;
  };

  const deleteCompletion = async (id: string) => {
    await w.remove(id);
    await qc.invalidateQueries({ queryKey: ['records', w.slug, 'maintenance'] });
  };

  const deleteCompletionsByMaintenanceId = async (maintenanceId: string) => {
    const all = qc.getQueriesData<ServerRecord[]>({ queryKey: ['records', w.slug, 'completion'] }).flatMap(([, d]) => d ?? []);
    for (const c of all.filter((x) => x.maintenance_id === maintenanceId)) {
      if (cachedRecord(qc, w.slug, 'completion', c.id)) await w.remove(c.id);
    }
  };

  return {
    createCompletion,
    updateCompletion,
    updateRecommendationStatus,
    deleteCompletion,
    deleteCompletionsByMaintenanceId,
  };
}
