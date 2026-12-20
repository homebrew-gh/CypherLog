/**
 * useWarranties - warranties on the CypherLog server (SCHEMA §2.10).
 *
 * What a warranty covers is a `covers` link to an item, vehicle or home feature (a custom name
 * stays in `covered_item_name`); its provider a `provider` link to a company (or `provider_name`).
 * The server works out `end_date` from a length when no end date is given.
 */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import { useCustomHomeFeatures } from './useCustomHomeFeatures';
import type { RecordLink, ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, num, str, textOrNull, toServerDate, toServerMoney } from '@/lib/api/convert';
import { filesForSave, roleFiles, roleUrl } from '@/lib/api/fileRefs';
import type { Warranty, WarrantyLinkedType } from '@/lib/types';

type WarrantyInput = Omit<Warranty, 'id' | 'pubkey' | 'createdAt'>;

const COVER_TYPES: Record<string, WarrantyLinkedType> = { item: 'appliance', vehicle: 'vehicle', feature: 'home_feature' };

export function toWarranty(r: ServerRecord, featureName: (id: unknown) => string): Warranty {
  const cover = r.links?.find((l) => l.relation === 'covers' && /^cypherlog:(item|vehicle|feature):/.test(l.ref));
  const [, coverType, coverId] = cover ? cover.ref.split(':') : [];
  const provider = r.links?.find((l) => l.relation === 'provider' && l.ref.startsWith('cypherlog:company:'));
  const linkedType: WarrantyLinkedType | undefined = cover ? COVER_TYPES[coverType] : str(r.covered_item_name) ? 'custom' : undefined;
  return {
    id: r.id,
    warrantyType: String(r.warranty_type ?? ''),
    name: String(r.name ?? ''),
    description: str(r.description),
    purchaseDate: fromServerDate(r.purchase_date) || undefined,
    purchasePrice: str(r.purchase_price_amount),
    warrantyStartDate: fromServerDate(r.start_date) || undefined,
    warrantyEndDate: fromServerDate(r.end_date) || undefined,
    warrantyLengthValue: num(r.length_value),
    warrantyLengthUnit: str(r.length_unit) as Warranty['warrantyLengthUnit'],
    isLifetime: !!r.is_lifetime,
    linkedType,
    linkedItemId: coverType === 'feature' ? undefined : coverId,
    linkedItemName: coverType === 'feature' ? featureName(coverId) : str(r.covered_item_name),
    companyId: provider ? provider.ref.split(':')[2] : undefined,
    companyName: str(r.provider_name),
    isRegistered: !!r.is_registered,
    registrationDate: fromServerDate(r.registration_date) || undefined,
    registrationNumber: str(r.registration_number),
    registrationNotes: str(r.registration_notes),
    hasExtendedWarranty: !!r.has_extended,
    extendedWarrantyProvider: str(r.extended_provider),
    extendedWarrantyEndDate: fromServerDate(r.extended_end_date) || undefined,
    extendedWarrantyCost: str(r.extended_cost_amount),
    extendedWarrantyNotes: str(r.extended_notes),
    documents: roleFiles(r, 'document').map((d) => ({ url: d.url, name: d.name, uploadedAt: str(d.meta.uploaded_at) })),
    receiptUrl: roleUrl(r, 'receipt'),
    notes: str(r.notes),
    isArchived: !!r.is_archived,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

export function useWarranties() {
  const q = useServerRecords('warranty', { includeArchived: true });
  const { featureName } = useCustomHomeFeatures();
  const data = useMemo(() => q.data?.map((r) => toWarranty(r, featureName)), [q.data, featureName]);
  return { ...q, data };
}

export function useWarrantyById(id: string | undefined) {
  const { data: warranties } = useWarranties();
  return warranties?.find((w) => w.id === id);
}

export function useWarrantiesByApplianceId(applianceId: string | undefined) {
  const { data: warranties = [] } = useWarranties();
  if (!applianceId) return [];
  return warranties.filter((w) => w.linkedType === 'appliance' && w.linkedItemId === applianceId);
}

export function useWarrantiesByVehicleId(vehicleId: string | undefined) {
  const { data: warranties = [] } = useWarranties();
  if (!vehicleId) return [];
  return warranties.filter((w) => w.linkedType === 'vehicle' && w.linkedItemId === vehicleId);
}

export function useWarrantiesByCompanyId(companyId: string | undefined) {
  const { data: warranties = [] } = useWarranties();
  if (!companyId) return [];
  return warranties.filter((w) => w.companyId === companyId);
}

// Get warranties expiring soon (within 90 days) sorted by expiration date
export function useExpiringWarranties(daysAhead: number = 90) {
  const { data: warranties = [] } = useWarranties();
  
  const now = new Date();
  const futureDate = new Date();
  futureDate.setDate(now.getDate() + daysAhead);
  
  return warranties
    .filter(w => {
      // Use extended warranty end date if available, otherwise regular warranty end date
      const endDateStr = w.hasExtendedWarranty && w.extendedWarrantyEndDate 
        ? w.extendedWarrantyEndDate 
        : w.warrantyEndDate;
      
      if (!endDateStr) return false;
      
      // Parse MM/DD/YYYY format
      const parts = endDateStr.split('/');
      if (parts.length !== 3) return false;
      
      const endDate = new Date(
        parseInt(parts[2]),
        parseInt(parts[0]) - 1,
        parseInt(parts[1])
      );
      
      // Check if warranty is not expired and expires within the time window
      return endDate >= now && endDate <= futureDate;
    })
    .sort((a, b) => {
      const aEndDateStr = a.hasExtendedWarranty && a.extendedWarrantyEndDate 
        ? a.extendedWarrantyEndDate 
        : a.warrantyEndDate;
      const bEndDateStr = b.hasExtendedWarranty && b.extendedWarrantyEndDate 
        ? b.extendedWarrantyEndDate 
        : b.warrantyEndDate;
      
      if (!aEndDateStr) return 1;
      if (!bEndDateStr) return -1;
      
      const aParts = aEndDateStr.split('/');
      const bParts = bEndDateStr.split('/');
      
      const aDate = new Date(parseInt(aParts[2]), parseInt(aParts[0]) - 1, parseInt(aParts[1]));
      const bDate = new Date(parseInt(bParts[2]), parseInt(bParts[0]) - 1, parseInt(bParts[1]));
      
      return aDate.getTime() - bDate.getTime();
    });
}

export function useWarrantyActions() {
  const w = useRecordWriter('warranty');
  const qc = useQueryClient();
  const { ensureFeature } = useCustomHomeFeatures();

  const fields = (d: WarrantyInput): Record<string, unknown> => ({
    name: d.name.trim(),
    warranty_type: d.warrantyType,
    description: textOrNull(d.description),
    covered_item_name: d.linkedType === 'custom' ? textOrNull(d.linkedItemName) : null,
    provider_name: d.companyId ? null : textOrNull(d.companyName),
    purchase_date: toServerDate(d.purchaseDate),
    purchase_price_amount: toServerMoney(d.purchasePrice),
    start_date: toServerDate(d.warrantyStartDate),
    end_date: d.isLifetime ? null : toServerDate(d.warrantyEndDate),
    length_value: d.isLifetime ? null : (d.warrantyLengthValue ?? null),
    length_unit: d.isLifetime ? null : (d.warrantyLengthUnit ?? null),
    is_lifetime: !!d.isLifetime,
    is_registered: !!d.isRegistered,
    registration_date: toServerDate(d.registrationDate),
    registration_number: textOrNull(d.registrationNumber),
    registration_notes: textOrNull(d.registrationNotes),
    has_extended: !!d.hasExtendedWarranty,
    extended_provider: textOrNull(d.extendedWarrantyProvider),
    extended_end_date: toServerDate(d.extendedWarrantyEndDate),
    extended_cost_amount: toServerMoney(d.extendedWarrantyCost),
    extended_notes: textOrNull(d.extendedWarrantyNotes),
    notes: textOrNull(d.notes),
  });

  /** `covers` and `provider` links from the form; any other links the warranty has are kept. */
  const links = async (existing: ServerRecord | undefined, d: WarrantyInput): Promise<RecordLink[]> => {
    const out = (existing?.links ?? []).filter((l) => l.relation !== 'covers' && l.relation !== 'provider');
    if (d.linkedType === 'appliance' && d.linkedItemId) out.push({ ref: `cypherlog:item:${d.linkedItemId}`, relation: 'covers' });
    if (d.linkedType === 'vehicle' && d.linkedItemId) out.push({ ref: `cypherlog:vehicle:${d.linkedItemId}`, relation: 'covers' });
    if (d.linkedType === 'home_feature' && d.linkedItemName) {
      const fid = await ensureFeature(d.linkedItemName);
      if (fid) out.push({ ref: `cypherlog:feature:${fid}`, relation: 'covers' });
    }
    if (d.companyId) out.push({ ref: `cypherlog:company:${d.companyId}`, relation: 'provider' });
    return out;
  };

  const managedFiles = (d: WarrantyInput) => ({
    receipt: [d.receiptUrl],
    document: (d.documents ?? []).map((x) => ({ url: x.url, name: x.name, meta: x.uploadedAt ? { uploaded_at: x.uploadedAt } : undefined })),
  });

  const createWarranty = async (data: WarrantyInput): Promise<string> => {
    const r = await w.create(fields(data), { links: await links(undefined, data), files: filesForSave(undefined, managedFiles(data)) });
    return r.id;
  };

  const updateWarranty = async (id: string, data: WarrantyInput) => {
    const existing = cachedRecord(qc, w.slug, 'warranty', id) ?? (await w.current(id));
    await w.update(id, { ...fields(data), is_archived: !!data.isArchived }, {
      expectedVersion: existing.version,
      links: await links(existing, data),
      files: filesForSave(existing, managedFiles(data)),
    });
  };

  const archiveWarranty = async (id: string, isArchived: boolean) => {
    await w.update(id, { is_archived: isArchived });
  };

  const deleteWarranty = async (id: string) => {
    await w.remove(id);
  };

  return { createWarranty, updateWarranty, deleteWarranty, archiveWarranty };
}

// Get archived warranties
export function useArchivedWarranties() {
  const { data: warranties = [] } = useWarranties();
  return warranties.filter(w => w.isArchived);
}

// Get active (non-archived) warranties
export function useActiveWarranties() {
  const { data: warranties = [] } = useWarranties();
  return warranties.filter(w => !w.isArchived);
}

// Helper function to parse warranty end date and return a Date object
export function parseWarrantyEndDate(warranty: Warranty): Date | null {
  const endDateStr = warranty.hasExtendedWarranty && warranty.extendedWarrantyEndDate 
    ? warranty.extendedWarrantyEndDate 
    : warranty.warrantyEndDate;
  
  if (!endDateStr) return null;
  
  // Parse MM/DD/YYYY format
  const parts = endDateStr.split('/');
  if (parts.length !== 3) return null;
  
  return new Date(
    parseInt(parts[2]),
    parseInt(parts[0]) - 1,
    parseInt(parts[1])
  );
}

// Helper to check if warranty is expired
export function isWarrantyExpired(warranty: Warranty): boolean {
  // Lifetime warranties never expire
  if (warranty.isLifetime) return false;
  
  const endDate = parseWarrantyEndDate(warranty);
  if (!endDate) return false;
  return endDate < new Date();
}

// Helper to check if warranty is expiring soon (within 30 days by default)
export function isWarrantyExpiringSoon(warranty: Warranty, days: number = 30): boolean {
  // Lifetime warranties never expire
  if (warranty.isLifetime) return false;
  
  const endDate = parseWarrantyEndDate(warranty);
  if (!endDate) return false;
  
  const now = new Date();
  const futureDate = new Date();
  futureDate.setDate(now.getDate() + days);
  
  return endDate >= now && endDate <= futureDate;
}

// Helper to format remaining warranty time
export function formatWarrantyTimeRemaining(warranty: Warranty): string {
  // Check for lifetime warranty first
  if (warranty.isLifetime) return 'Lifetime Warranty';
  
  const endDate = parseWarrantyEndDate(warranty);
  if (!endDate) return 'No expiration date';
  
  const now = new Date();
  const diffTime = endDate.getTime() - now.getTime();
  
  if (diffTime < 0) {
    const expiredDays = Math.abs(Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    if (expiredDays === 1) return 'Expired 1 day ago';
    if (expiredDays < 30) return `Expired ${expiredDays} days ago`;
    const expiredMonths = Math.floor(expiredDays / 30);
    if (expiredMonths === 1) return 'Expired 1 month ago';
    return `Expired ${expiredMonths} months ago`;
  }
  
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  if (diffDays === 0) return 'Expires today';
  if (diffDays === 1) return '1 day remaining';
  if (diffDays < 30) return `${diffDays} days remaining`;
  
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths === 1) return '1 month remaining';
  if (diffMonths < 12) return `${diffMonths} months remaining`;
  
  const diffYears = Math.floor(diffDays / 365);
  const remainingMonths = Math.floor((diffDays % 365) / 30);
  
  if (diffYears === 1) {
    if (remainingMonths === 0) return '1 year remaining';
    return `1 year, ${remainingMonths} month${remainingMonths > 1 ? 's' : ''} remaining`;
  }
  
  if (remainingMonths === 0) return `${diffYears} years remaining`;
  return `${diffYears} years, ${remainingMonths} month${remainingMonths > 1 ? 's' : ''} remaining`;
}
