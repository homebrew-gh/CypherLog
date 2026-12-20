/** Work a company did (work logs, children of a company; SCHEMA §2.7). */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, str, textOrNull, toServerDate, toServerMoney } from '@/lib/api/convert';
import { filesForSave, roleUrl } from '@/lib/api/fileRefs';
import type { CompanyWorkLog } from '@/lib/types';

type WorkLogInput = Omit<CompanyWorkLog, 'id' | 'companyId' | 'pubkey' | 'createdAt'>;

export function toWorkLog(r: ServerRecord): CompanyWorkLog {
  const start = fromServerDate(r.date_start);
  const end = fromServerDate(r.date_end);
  const single = start && start === end;
  return {
    id: r.id,
    companyId: String(r.company_id),
    description: String(r.description ?? ''),
    totalPrice: str(r.total_amount),
    completedDate: single ? start : undefined,
    completedDateStart: !single && start ? start : undefined,
    completedDateEnd: !single && end ? end : undefined,
    notes: str(r.notes),
    invoiceUrl: roleUrl(r, 'invoice'),
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

function fields(d: WorkLogInput): Record<string, unknown> {
  const start = toServerDate(d.completedDate) ?? toServerDate(d.completedDateStart);
  const end = toServerDate(d.completedDate) ?? toServerDate(d.completedDateEnd) ?? start;
  return {
    description: d.description.trim(),
    date_start: start,
    date_end: start ? end : null,
    total_amount: toServerMoney(d.totalPrice),
    notes: textOrNull(d.notes),
  };
}

export function useCompanyWorkLogs() {
  const q = useServerRecords('work_log');
  const data = useMemo(() => q.data?.map(toWorkLog), [q.data]);
  return { ...q, data };
}

export function useCompanyWorkLogsByCompanyId(companyId: string | undefined) {
  const { data = [] } = useCompanyWorkLogs();
  if (!companyId) return [];
  return data.filter((l) => l.companyId === companyId);
}

export function useCompanyWorkLogActions() {
  const w = useRecordWriter('work_log');
  const qc = useQueryClient();

  const createWorkLog = async (companyId: string, data: WorkLogInput) => {
    const r = await w.create({ company_id: companyId, ...fields(data) }, { files: filesForSave(undefined, { invoice: [data.invoiceUrl] }) });
    return r.id;
  };

  const updateWorkLog = async (id: string, _companyId: string, data: WorkLogInput) => {
    const existing = cachedRecord(qc, w.slug, 'work_log', id) ?? (await w.current(id));
    await w.update(id, fields(data), { expectedVersion: existing.version, files: filesForSave(existing, { invoice: [data.invoiceUrl] }) });
    return id;
  };

  const deleteWorkLog = async (id: string) => {
    await w.remove(id);
  };

  return { createWorkLog, updateWorkLog, deleteWorkLog };
}
