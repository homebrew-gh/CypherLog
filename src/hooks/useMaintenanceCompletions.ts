/** Maintenance completions on the CypherLog server (children of a schedule; SCHEMA §2.9). */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import { fromServerParts, toServerParts } from './useMaintenance';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, num, str, textOrNull, toServerDate } from '@/lib/api/convert';
import { filesForSave, roleUrl } from '@/lib/api/fileRefs';
import { parseImetaRow } from '@/lib/maintenanceReceipt';
import type { MaintenanceCompletion, MaintenancePart } from '@/lib/types';

export function toCompletion(r: ServerRecord): MaintenanceCompletion {
  const receipt = r.files?.find((f) => f.role === 'receipt');
  return {
    id: r.id,
    maintenanceId: String(r.maintenance_id),
    completedDate: fromServerDate(r.completed_date),
    mileageAtCompletion: num(r.usage_reading) === undefined ? undefined : String(num(r.usage_reading)),
    notes: str(r.notes),
    parts: fromServerParts(r.parts),
    receiptUrl: roleUrl(r, 'receipt'),
    receiptMime: receipt?.mime ?? undefined,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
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
  ) => {
    const receipt = receiptImetaRow?.length ? parseImetaRow(receiptImetaRow).url : undefined;
    const reading = mileageAtCompletion?.replace(/,/g, '').trim();
    const r = await w.create(
      {
        maintenance_id: maintenanceId,
        completed_date: toServerDate(completedDate),
        usage_reading: reading && !isNaN(Number(reading)) ? Number(reading) : null,
        notes: textOrNull(notes),
        parts: toServerParts(parts),
      },
      { files: filesForSave(undefined, { receipt: [receipt] }) },
    );
    // The schedule's next due date moved on the server.
    await qc.invalidateQueries({ queryKey: ['records', w.slug, 'maintenance'] });
    return r.id;
  };

  const deleteCompletion = async (id: string) => {
    await w.remove(id);
  };

  const deleteCompletionsByMaintenanceId = async (maintenanceId: string) => {
    const all = qc.getQueriesData<ServerRecord[]>({ queryKey: ['records', w.slug, 'completion'] }).flatMap(([, d]) => d ?? []);
    for (const c of all.filter((x) => x.maintenance_id === maintenanceId)) {
      if (cachedRecord(qc, w.slug, 'completion', c.id)) await w.remove(c.id);
    }
  };

  return { createCompletion, deleteCompletion, deleteCompletionsByMaintenanceId };
}
