/**
 * useUtilityReadings - utility meter readings & bills on the CypherLog server (SCHEMA §5).
 */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import type { ServerRecord } from '@/lib/api/records';
import {
  createdAt,
  fromServerDate,
  num,
  str,
  textOrNull,
  toServerDate,
  toServerMoney,
} from '@/lib/api/convert';
import { filesForSave, roleFiles } from '@/lib/api/fileRefs';
import {
  UTILITY_TYPES,
  UTILITY_UNITS,
  type UtilityReading,
  type UtilityType,
  type UtilityUnit,
} from '@/lib/types';

export type UtilityReadingInput = Omit<UtilityReading, 'id' | 'pubkey' | 'createdAt' | 'extensions'>;

const VALID_TYPES = new Set<string>(UTILITY_TYPES);
const VALID_UNITS = new Set<string>(UTILITY_UNITS);

export function toUtilityReading(r: ServerRecord): UtilityReading {
  const rawType = str(r.utility_type) ?? 'other';
  const rawUnit = str(r.unit) ?? 'other';
  const invoice = roleFiles(r, 'invoice')[0];
  const ext = r.extensions && typeof r.extensions === 'object' ? (r.extensions as Record<string, unknown>) : undefined;

  return {
    id: r.id,
    propertyId: str(r.property_id),
    companyId: str(r.company_id),
    utilityType: (VALID_TYPES.has(rawType) ? rawType : 'other') as UtilityType,
    periodStart: fromServerDate(r.period_start),
    periodEnd: fromServerDate(r.period_end),
    usageAmount: num(r.usage_amount) ?? 0,
    unit: (VALID_UNITS.has(rawUnit) ? rawUnit : 'other') as UtilityUnit,
    meterStart: num(r.meter_start),
    meterEnd: num(r.meter_end),
    meterId: str(r.meter_id),
    billAmount: str(r.bill_amount),
    currency: str(r.currency),
    unitRate: str(r.unit_rate),
    isEstimated: !!r.is_estimated,
    notes: str(r.notes),
    billUrl: invoice?.url,
    billName: invoice?.name,
    isArchived: !!r.is_archived,
    extensions: ext,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

export function useUtilityReadings() {
  const q = useServerRecords('utility_reading', { includeArchived: true });
  const data = useMemo(() => q.data?.map(toUtilityReading), [q.data]);
  return { ...q, data };
}

export function useUtilityReadingActions() {
  const w = useRecordWriter('utility_reading');
  const qc = useQueryClient();

  const fields = (d: UtilityReadingInput): Record<string, unknown> => {
    const billAmount = toServerMoney(d.billAmount);
    const unitRate = toServerMoney(d.unitRate);
    return {
      property_id: textOrNull(d.propertyId),
      company_id: textOrNull(d.companyId),
      utility_type: d.utilityType,
      period_start: toServerDate(d.periodStart),
      period_end: toServerDate(d.periodEnd),
      usage_amount: d.usageAmount,
      unit: d.unit,
      meter_start: d.meterStart ?? null,
      meter_end: d.meterEnd ?? null,
      meter_id: textOrNull(d.meterId),
      bill_amount: billAmount,
      currency: billAmount || unitRate ? textOrNull(d.currency) : null,
      unit_rate: unitRate,
      is_estimated: !!d.isEstimated,
      notes: textOrNull(d.notes),
    };
  };

  const managedFiles = (d: UtilityReadingInput) => ({
    invoice: d.billUrl ? [{ url: d.billUrl, name: d.billName }] : [],
  });

  const createUtilityReading = async (data: UtilityReadingInput): Promise<string> => {
    const r = await w.create(fields(data), {
      files: filesForSave(undefined, managedFiles(data)),
    });
    return r.id;
  };

  const updateUtilityReading = async (id: string, data: UtilityReadingInput) => {
    const existing = cachedRecord(qc, w.slug, 'utility_reading', id) ?? (await w.current(id));
    await w.update(
      id,
      { ...fields(data), is_archived: !!data.isArchived },
      {
        expectedVersion: existing.version,
        files: filesForSave(existing, managedFiles(data)),
      },
    );
  };

  const archiveUtilityReading = async (id: string, isArchived: boolean) => {
    await w.update(id, { is_archived: isArchived });
  };

  const deleteUtilityReading = async (id: string) => {
    await w.remove(id);
  };

  return {
    createUtilityReading,
    updateUtilityReading,
    archiveUtilityReading,
    deleteUtilityReading,
  };
}
