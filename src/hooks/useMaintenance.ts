/**
 * useMaintenance - maintenance schedules on the CypherLog server (SCHEMA §2.8).
 *
 * The subject is an item, a vehicle or a home feature record; screens still name a home feature
 * by its name. The servicing company is a `serviced_by` link. The server keeps `next_due_date`;
 * the date helpers below still compute it the same way for display.
 */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import { useCustomHomeFeatures } from './useCustomHomeFeatures';
import type { RecordLink, ServerRecord } from '@/lib/api/records';
import { createdAt, num, str, toServerMoney } from '@/lib/api/convert';
import { logger } from '@/lib/logger';
import type {
  MaintenanceSchedule,
  MaintenancePart,
  MaintenanceCompletion,
  PetCareType,
  Vehicle,
  VehicleServiceCategoryId,
} from '@/lib/types';

type MaintenanceInput = Omit<MaintenanceSchedule, 'id' | 'pubkey' | 'createdAt'>;

export const companyRef = (id: string) => `cypherlog:company:${id}`;
const idOfRef = (ref: string) => ref.split(':')[2];

function readExtStr(r: ServerRecord, key: string): string | undefined {
  const top = str(r[key]);
  if (top) return top;
  const ext = r.extensions as Record<string, unknown> | undefined;
  return str(ext?.[key]);
}

function readExtStringArray(r: ServerRecord, key: string): string[] | undefined {
  const raw = r[key] ?? (r.extensions as Record<string, unknown> | undefined)?.[key];
  if (!Array.isArray(raw)) return undefined;
  const cleaned = raw
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.trim())
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned : undefined;
}

/** Parts as the server keeps them, `[{name, part_number?, cost_amount?}]`. */
export function toServerParts(parts: MaintenancePart[] | undefined): Record<string, string>[] {
  return (parts ?? [])
    .filter((p) => p.name?.trim())
    .map((p) => ({
      name: p.name.trim(),
      ...(p.partNumber ? { part_number: p.partNumber } : {}),
      ...(toServerMoney(p.cost) ? { cost_amount: toServerMoney(p.cost)! } : {}),
    }));
}

export function fromServerParts(v: unknown): MaintenancePart[] {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return []; } })() : [];
  return (list as Record<string, unknown>[]).map((p) => ({ name: String(p.name ?? ''), partNumber: str(p.part_number), cost: str(p.cost_amount) }));
}

export function toMaintenance(r: ServerRecord, featureName: (id: unknown) => string): MaintenanceSchedule {
  const company = r.links?.find((l) => l.relation === 'serviced_by' && l.ref.startsWith('cypherlog:company:'));
  const usageUnit = str(r.usage_unit);
  return {
    id: r.id,
    applianceId: str(r.item_id),
    vehicleId: str(r.vehicle_id),
    homeFeature: r.feature_id ? featureName(r.feature_id) || undefined : undefined,
    petId: str(r.pet_id),
    careType: str(r.care_type) as PetCareType | undefined,
    dosage: readExtStr(r, 'dosage'),
    pharmacy: readExtStr(r, 'pharmacy'),
    rxNumber: readExtStr(r, 'rx_number'),
    companyId: company ? idOfRef(company.ref) : undefined,
    description: String(r.description ?? ''),
    parts: fromServerParts(r.parts),
    frequency: num(r.frequency_value),
    frequencyUnit: str(r.frequency_unit) as MaintenanceSchedule['frequencyUnit'],
    mileageInterval: num(r.usage_interval),
    intervalType: usageUnit === 'hours' ? 'hours' : usageUnit ? 'miles' : undefined,
    serviceCategories: readExtStringArray(r, 'service_categories') as VehicleServiceCategoryId[] | undefined,
    isLogOnly: !!r.is_log_only,
    nextDueDate: str(r.next_due_date),
    isArchived: !!r.is_archived,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

export function useMaintenance() {
  const q = useServerRecords('maintenance', { includeArchived: true });
  const { featureName } = useCustomHomeFeatures();
  const data = useMemo(() => q.data?.map((r) => toMaintenance(r, featureName)), [q.data, featureName]);
  return { ...q, data };
}

export function useMaintenanceByAppliance(applianceId: string | undefined) {
  const { data: maintenance } = useMaintenance();
  if (!applianceId) return [];
  return maintenance?.filter((m) => m.applianceId === applianceId) || [];
}

export function useMaintenanceByVehicle(vehicleId: string | undefined) {
  const { data: maintenance } = useMaintenance();
  if (!vehicleId) return [];
  return maintenance?.filter((m) => m.vehicleId === vehicleId) || [];
}

export function useMaintenanceByPet(petId: string | undefined) {
  const { data: maintenance } = useMaintenance();
  return useMemo(
    () => (petId ? maintenance?.filter((m) => m.petId === petId && !m.isArchived) || [] : []),
    [maintenance, petId],
  );
}

export function usePetMaintenance() {
  const { data: maintenance } = useMaintenance();
  return useMemo(() => maintenance?.filter((m) => !!m.petId && !m.applianceId && !m.vehicleId) || [], [maintenance]);
}

// All appliance and home feature maintenance (the home maintenance tab)
export function useApplianceMaintenance() {
  const { data: maintenance } = useMaintenance();
  return useMemo(() => maintenance?.filter((m) => (m.applianceId || m.homeFeature) && !m.vehicleId && !m.petId) || [], [maintenance]);
}

export function useVehicleMaintenance() {
  const { data: maintenance } = useMaintenance();
  return useMemo(() => maintenance?.filter((m) => m.vehicleId && !m.applianceId && !m.petId) || [], [maintenance]);
}

export function useHomeFeatureMaintenance() {
  const { data: maintenance } = useMaintenance();
  return useMemo(() => maintenance?.filter((m) => m.homeFeature && !m.applianceId && !m.vehicleId && !m.petId) || [], [maintenance]);
}

export function useMaintenanceByCompanyId(companyId: string | undefined) {
  const { data: maintenance } = useMaintenance();
  if (!companyId) return [];
  return maintenance?.filter((m) => m.companyId === companyId) || [];
}

export function useMaintenanceActions() {
  const w = useRecordWriter('maintenance');
  const qc = useQueryClient();
  const { ensureFeature } = useCustomHomeFeatures();

  const fields = async (d: MaintenanceInput): Promise<Record<string, unknown>> => {
    const feature_id = !d.applianceId && !d.vehicleId && !d.petId && d.homeFeature ? await ensureFeature(d.homeFeature) : null;
    const logOnly = !!d.isLogOnly;
    const hasFreq = !logOnly && d.frequency != null && d.frequency > 0 && !!d.frequencyUnit;
    const hasUsage = !logOnly && d.mileageInterval != null && d.mileageInterval > 0;
    const isPet = !!d.petId;
    return {
      item_id: d.applianceId || null,
      vehicle_id: d.vehicleId || null,
      feature_id,
      pet_id: d.petId || null,
      care_type: isPet ? (d.careType || 'care') : null,
      description: d.description.trim(),
      is_log_only: logOnly,
      frequency_value: hasFreq ? d.frequency! : null,
      frequency_unit: hasFreq ? d.frequencyUnit! : null,
      usage_interval: hasUsage ? d.mileageInterval! : null,
      usage_unit: hasUsage ? (d.intervalType === 'hours' ? 'hours' : 'miles') : null,
      parts: toServerParts(d.parts),
      ...(isPet || d.dosage !== undefined ? { dosage: d.dosage?.trim() || null } : {}),
      ...(isPet || d.pharmacy !== undefined ? { pharmacy: d.pharmacy?.trim() || null } : {}),
      ...(isPet || d.rxNumber !== undefined ? { rx_number: d.rxNumber?.trim() || null } : {}),
      ...(d.vehicleId || d.serviceCategories !== undefined
        ? { service_categories: d.serviceCategories && d.serviceCategories.length > 0 ? d.serviceCategories : null }
        : {}),
    };
  };

  /** The schedule's links with the servicing company set to `companyId` (others kept). */
  const links = (existing: ServerRecord | undefined, companyId: string | undefined): RecordLink[] => {
    const kept = (existing?.links ?? []).filter((l) => l.relation !== 'serviced_by');
    return companyId ? [...kept, { ref: companyRef(companyId), relation: 'serviced_by' }] : kept;
  };

  const createMaintenance = async (data: MaintenanceInput): Promise<string> => {
    const r = await w.create(await fields(data), { links: links(undefined, data.companyId) });
    return r.id;
  };

  const updateMaintenance = async (id: string, data: MaintenanceInput) => {
    const existing = cachedRecord(qc, w.slug, 'maintenance', id) ?? (await w.current(id));
    await w.update(id, { ...(await fields(data)), is_archived: !!data.isArchived }, { expectedVersion: existing.version, links: links(existing, data.companyId) });
  };

  const archiveMaintenance = async (id: string, isArchived: boolean) => {
    await w.update(id, { is_archived: isArchived });
  };

  const deleteMaintenance = async (id: string) => {
    await w.remove(id);
  };

  return { createMaintenance, updateMaintenance, deleteMaintenance, archiveMaintenance };
}

export function useArchivedMaintenance() {
  const { data: maintenance = [] } = useMaintenance();
  return maintenance.filter((m) => m.isArchived);
}

export function useActiveMaintenance() {
  const { data: maintenance = [] } = useMaintenance();
  return maintenance.filter((m) => !m.isArchived);
}

// Parse MM/DD/YYYY date string to Date object
function parseDateString(dateStr: string): Date | null {
  if (!dateStr) return null;

  const parts = dateStr.split('/');
  if (parts.length !== 3) return null;

  const month = parseInt(parts[0], 10) - 1; // JS months are 0-indexed
  const day = parseInt(parts[1], 10);
  const year = parseInt(parts[2], 10);

  if (isNaN(month) || isNaN(day) || isNaN(year)) return null;

  const date = new Date(year, month, day);
  if (isNaN(date.getTime())) return null;

  return date;
}

// Parse ISO YYYY-MM-DD date string to local Date (avoids UTC offset shifts)
function parseIsoDateString(dateStr: string): Date | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  const date = new Date(year, month, day);
  if (isNaN(date.getTime())) return null;
  return date;
}

function startOfToday(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

// Add frequency to a date with end-of-month clamping (e.g., Jan 31 + 1 month -> Feb 28/29)
function addFrequencyToDate(date: Date, frequency: number, frequencyUnit: MaintenanceSchedule['frequencyUnit']): Date {
  const newDate = new Date(date);
  switch (frequencyUnit) {
    case 'days':
      newDate.setDate(newDate.getDate() + frequency);
      break;
    case 'weeks':
      newDate.setDate(newDate.getDate() + (frequency * 7));
      break;
    case 'months': {
      const targetDay = newDate.getDate();
      newDate.setDate(1);
      newDate.setMonth(newDate.getMonth() + frequency);
      const lastDayOfMonth = new Date(newDate.getFullYear(), newDate.getMonth() + 1, 0).getDate();
      newDate.setDate(Math.min(targetDay, lastDayOfMonth));
      break;
    }
    case 'years': {
      const targetMonth = newDate.getMonth();
      const targetDay = newDate.getDate();
      newDate.setDate(1);
      newDate.setFullYear(newDate.getFullYear() + frequency);
      newDate.setMonth(targetMonth);
      const lastDayOfMonth = new Date(newDate.getFullYear(), targetMonth + 1, 0).getDate();
      newDate.setDate(Math.min(targetDay, lastDayOfMonth));
      break;
    }
  }
  return newDate;
}

// Calculate the next due date for a maintenance schedule
// If lastCompletionDate is provided, calculate from there; otherwise use purchaseDate
export function calculateNextDueDate(
  purchaseDate: string,
  frequency: number | undefined,
  frequencyUnit: MaintenanceSchedule['frequencyUnit'],
  lastCompletionDate?: string
): Date | null {
  // Guard against invalid frequency values that could cause infinite loops
  if (!frequency || frequency <= 0 || !frequencyUnit) {
    return null;
  }

  // If there's a completion date, calculate from that
  if (lastCompletionDate) {
    const completionDate = parseDateString(lastCompletionDate);
    if (completionDate) {
      // Next due date is completion date + frequency
      return addFrequencyToDate(completionDate, frequency, frequencyUnit);
    }
  }

  // Fall back to purchase date if no completion
  const startDate = parseDateString(purchaseDate);
  if (!startDate) return null;

  const today = startOfToday();
  let nextDue = new Date(startDate);

  // Keep adding frequency until we get today or a future date
  // Add safety limit to prevent infinite loops
  let iterations = 0;
  const maxIterations = 1000;
  while (nextDue < today && iterations < maxIterations) {
    nextDue = addFrequencyToDate(nextDue, frequency, frequencyUnit);
    iterations++;
  }

  if (iterations >= maxIterations) {
    logger.warn('[Maintenance] calculateNextDueDate: max iterations reached');
    return null;
  }

  return nextDue;
}

// Resolve a schedule's due date and overdue/due-soon status using server nextDueDate when present,
// falling back to local calculation and comparing against local start-of-today.
export function resolveMaintenanceDueStatus(
  maint: MaintenanceSchedule,
  fallbackReferenceDate?: string,
  lastCompletionDate?: string,
  dueSoonDays?: number,
): { nextDue: Date | null; overdue: boolean; dueSoon: boolean } {
  if (maint.isLogOnly) {
    return { nextDue: null, overdue: false, dueSoon: false };
  }

  let nextDue: Date | null = null;
  if (maint.nextDueDate) {
    nextDue = parseIsoDateString(maint.nextDueDate) ?? parseDateString(maint.nextDueDate);
  }
  if (!nextDue && fallbackReferenceDate && maint.frequency && maint.frequencyUnit) {
    nextDue = calculateNextDueDate(fallbackReferenceDate, maint.frequency, maint.frequencyUnit, lastCompletionDate);
  }

  if (!nextDue) {
    return { nextDue: null, overdue: false, dueSoon: false };
  }

  const dueDay = new Date(nextDue.getFullYear(), nextDue.getMonth(), nextDue.getDate());
  const today = startOfToday();
  const leadDays = dueSoonDays ?? (maint.petId ? 30 : 7);
  const threshold = new Date(today.getFullYear(), today.getMonth(), today.getDate() + leadDays);

  const overdue = dueDay < today;
  const dueSoon = !overdue && dueDay <= threshold;
  return { nextDue, overdue, dueSoon };
}

// Infer whether a vehicle/schedule tracks usage in hours or miles.
export function getVehicleUsageUnit(
  vehicle?: { vehicleType?: string; engineHours?: string; hobbsTime?: string },
  maint?: { intervalType?: string }
): 'miles' | 'hours' {
  if (maint?.intervalType === 'hours') return 'hours';
  if (maint?.intervalType === 'miles') return 'miles';
  if (
    vehicle?.vehicleType === 'Boat' ||
    vehicle?.vehicleType === 'Plane' ||
    vehicle?.vehicleType === 'Farm Machinery' ||
    vehicle?.engineHours ||
    vehicle?.hobbsTime
  ) {
    return 'hours';
  }
  return 'miles';
}

// Format a usage reading (stripping commas so values like "45,000" never render as "NaN mi").
export function formatUsageReading(
  value: string | number | undefined | null,
  unit: 'miles' | 'hours' = 'miles',
  short = false
): string {
  if (value === undefined || value === null || value === '') return '';
  const cleaned = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  const label = short
    ? (unit === 'hours' ? 'hrs' : 'mi')
    : (unit === 'hours' ? 'hours' : 'miles');
  if (Number.isFinite(cleaned)) {
    return `${cleaned.toLocaleString()} ${label}`;
  }
  return `${String(value).trim()} ${label}`;
}

// Format date for display
export function formatDueDate(date: Date | null): string {
  if (!date) return 'N/A';
  return date.toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric'
  });
}

// Check if maintenance is overdue
export function isOverdue(
  purchaseDate: string,
  frequency: number | undefined,
  frequencyUnit: MaintenanceSchedule['frequencyUnit'],
  lastCompletionDate?: string
): boolean {
  if (!frequency || !frequencyUnit) return false;
  const nextDue = calculateNextDueDate(purchaseDate, frequency, frequencyUnit, lastCompletionDate);
  if (!nextDue) return false;
  const dueDay = new Date(nextDue.getFullYear(), nextDue.getMonth(), nextDue.getDate());
  return dueDay < startOfToday();
}

// Check if maintenance is due soon (within 7 days)
export function isDueSoon(
  purchaseDate: string,
  frequency: number | undefined,
  frequencyUnit: MaintenanceSchedule['frequencyUnit'],
  lastCompletionDate?: string
): boolean {
  if (!frequency || !frequencyUnit) return false;
  const nextDue = calculateNextDueDate(purchaseDate, frequency, frequencyUnit, lastCompletionDate);
  if (!nextDue) return false;
  const dueDay = new Date(nextDue.getFullYear(), nextDue.getMonth(), nextDue.getDate());
  const today = startOfToday();
  const sevenDaysFromToday = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
  return dueDay <= sevenDaysFromToday && dueDay >= today;
}

const MS_PER_DAY = 86_400_000;

/** Today's local date formatted as zero-padded MM/DD/YYYY. */
export function getTodayFormatted(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${month}/${day}/${now.getFullYear()}`;
}

/** Parse either YYYY-MM-DD or MM/DD/YYYY to a local midnight Date. */
export function parseFlexDate(dateStr: string | undefined): Date | null {
  if (!dateStr) return null;
  const parsed = parseIsoDateString(dateStr) ?? parseDateString(dateStr);
  if (!parsed) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/** Whole-day calendar difference from local start-of-today (DST-safe). */
export function daysFromToday(date: Date): number {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const today = startOfToday();
  return Math.round((target.getTime() - today.getTime()) / MS_PER_DAY);
}

/** Strip commas/whitespace from a reading string and return a finite non-negative number. */
export function parseUsageReading(value: string | number | undefined | null): number | null {
  if (value === undefined || value === null || value === '') return null;
  const cleaned = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  if (!Number.isFinite(cleaned) || cleaned < 0) return null;
  return cleaned;
}

/** Return the active usage value, unit, and corresponding Vehicle field for a schedule. */
export function getVehicleCurrentUsage(
  vehicle?: Pick<Vehicle, 'vehicleType' | 'mileage' | 'engineHours' | 'hobbsTime'>,
  maint?: Pick<MaintenanceSchedule, 'intervalType'>
): { value: number | null; unit: 'miles' | 'hours'; field: 'mileage' | 'engineHours' | 'hobbsTime' } {
  const unit = getVehicleUsageUnit(vehicle, maint);
  if (unit === 'hours') {
    const field: 'engineHours' | 'hobbsTime' =
      vehicle?.vehicleType === 'Plane' || (!!vehicle?.hobbsTime && !vehicle?.engineHours)
        ? 'hobbsTime'
        : 'engineHours';
    const raw = vehicle?.[field] ?? vehicle?.engineHours ?? vehicle?.hobbsTime;
    return { value: parseUsageReading(raw), unit, field };
  }
  return { value: parseUsageReading(vehicle?.mileage), unit, field: 'mileage' };
}

/** Find the newest completion for a schedule by completedDate (falling back to createdAt). */
export function getLatestCompletion(
  completions: MaintenanceCompletion[],
  maintenanceId: string
): MaintenanceCompletion | undefined {
  let latest: MaintenanceCompletion | undefined;
  let latestTime = -Infinity;
  for (const c of completions) {
    if (c.maintenanceId !== maintenanceId) continue;
    const t = parseFlexDate(c.completedDate)?.getTime() ?? 0;
    if (
      !latest ||
      t > latestTime ||
      (t === latestTime && c.createdAt > latest.createdAt)
    ) {
      latest = c;
      latestTime = t;
    }
  }
  return latest;
}

export interface UsageDueStatus {
  hasUsageSchedule: boolean;
  unit: 'miles' | 'hours';
  interval: number | null;
  currentReading: number | null;
  lastReading: number | null;
  nextDueReading: number | null;
  remaining: number | null;
  overdue: boolean;
  dueSoon: boolean;
}

/** Evaluate mileage/hours threshold status for a vehicle schedule with a logged baseline reading. */
export function resolveUsageDueStatus(
  maint: MaintenanceSchedule,
  vehicle?: Vehicle,
  lastCompletion?: MaintenanceCompletion
): UsageDueStatus {
  const { value: currentReading, unit } = getVehicleCurrentUsage(vehicle, maint);
  const interval = maint.mileageInterval && maint.mileageInterval > 0 ? maint.mileageInterval : null;
  const hasUsageSchedule = !maint.isLogOnly && interval !== null && !!vehicle;

  if (!hasUsageSchedule || interval === null) {
    return {
      hasUsageSchedule: false,
      unit,
      interval: null,
      currentReading,
      lastReading: null,
      nextDueReading: null,
      remaining: null,
      overdue: false,
      dueSoon: false,
    };
  }

  const lastReading = parseUsageReading(lastCompletion?.mileageAtCompletion);
  // Avoid defaulting missing baseline readings to 0, which falsely flags used vehicles as overdue.
  if (lastReading === null) {
    return {
      hasUsageSchedule: true,
      unit,
      interval,
      currentReading,
      lastReading: null,
      nextDueReading: null,
      remaining: null,
      overdue: false,
      dueSoon: false,
    };
  }

  const nextDueReading = lastReading + interval;
  if (currentReading === null) {
    return {
      hasUsageSchedule: true,
      unit,
      interval,
      currentReading: null,
      lastReading,
      nextDueReading,
      remaining: null,
      overdue: false,
      dueSoon: false,
    };
  }

  const remaining = nextDueReading - currentReading;
  const overdue = remaining <= 0;
  const threshold = Math.min(
    interval * 0.5,
    Math.max(unit === 'hours' ? 10 : 500, Math.round(interval * 0.1))
  );
  const dueSoon = !overdue && remaining <= threshold;

  return {
    hasUsageSchedule: true,
    unit,
    interval,
    currentReading,
    lastReading,
    nextDueReading,
    remaining,
    overdue,
    dueSoon,
  };
}

export interface CombinedMaintenanceStatus {
  nextDue: Date | null;
  daysUntil: number | null;
  dateOverdue: boolean;
  dateDueSoon: boolean;
  usage: UsageDueStatus;
  overdue: boolean;
  dueSoon: boolean;
  lastCompletion: MaintenanceCompletion | undefined;
}

/** Combine calendar due status and mileage/hours usage due status for a maintenance schedule. */
export function resolveCombinedMaintenanceStatus(
  maint: MaintenanceSchedule,
  opts: {
    fallbackReferenceDate?: string;
    completions?: MaintenanceCompletion[];
    lastCompletion?: MaintenanceCompletion;
    vehicle?: Vehicle;
  } = {}
): CombinedMaintenanceStatus {
  const lastCompletion = opts.lastCompletion ?? (
    opts.completions ? getLatestCompletion(opts.completions, maint.id) : undefined
  );
  const { nextDue, overdue: dateOverdue, dueSoon: dateDueSoon } = resolveMaintenanceDueStatus(
    maint,
    opts.fallbackReferenceDate,
    lastCompletion?.completedDate
  );
  const usage = resolveUsageDueStatus(maint, opts.vehicle, lastCompletion);
  const overdue = dateOverdue || usage.overdue;
  const dueSoon = !overdue && (dateDueSoon || usage.dueSoon);
  const daysUntil = nextDue ? daysFromToday(nextDue) : null;

  return {
    nextDue,
    daysUntil,
    dateOverdue,
    dateDueSoon,
    usage,
    overdue,
    dueSoon,
    lastCompletion,
  };
}

/** Human-readable summary of mileage/hours remaining until (or past) the next service reading. */
export function formatUsageRemaining(usage: UsageDueStatus): string | null {
  if (!usage.hasUsageSchedule || usage.nextDueReading === null) return null;
  const label = usage.unit === 'hours' ? 'hrs' : 'mi';
  if (usage.remaining === null) {
    return `Due at ${usage.nextDueReading.toLocaleString()} ${label}`;
  }
  if (usage.overdue) {
    const past = Math.abs(usage.remaining);
    return past === 0 ? 'Due now' : `Overdue by ${past.toLocaleString()} ${label}`;
  }
  return `Due in ${usage.remaining.toLocaleString()} ${label}`;
}

/** Format a schedule's time and/or usage interval for compact display. */
export function formatScheduleInterval(
  maint: Pick<MaintenanceSchedule, 'isLogOnly' | 'frequency' | 'frequencyUnit' | 'mileageInterval' | 'intervalType'>,
  opts: { shortUsage?: boolean; separator?: string } = {}
): string {
  if (maint.isLogOnly) return 'Log only';
  const parts: string[] = [];
  if (maint.frequency && maint.frequencyUnit) {
    parts.push(`Every ${maint.frequency} ${maint.frequencyUnit}`);
  }
  if (maint.mileageInterval && maint.mileageInterval > 0) {
    const unit = maint.intervalType === 'hours'
      ? (opts.shortUsage ? 'hrs' : 'hours')
      : (opts.shortUsage ? 'mi' : 'miles');
    parts.push(`Every ${maint.mileageInterval.toLocaleString()} ${unit}`);
  }
  return parts.length > 0 ? parts.join(opts.separator ?? ' / ') : 'Log only';
}
