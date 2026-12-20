/** useCompanies - companies and service providers on the CypherLog server (SCHEMA §2.6). */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, num, str, textOrNull, toServerDate, toServerMoney } from '@/lib/api/convert';
import { filesForSave, roleFiles } from '@/lib/api/fileRefs';
import type { Company } from '@/lib/types';

type CompanyInput = Omit<Company, 'id' | 'pubkey' | 'createdAt'>;

export function toCompany(r: ServerRecord): Company {
  return {
    id: r.id,
    serviceType: String(r.service_type ?? ''),
    name: String(r.name ?? ''),
    contactName: str(r.contact_name),
    phone: str(r.phone),
    email: str(r.email),
    website: str(r.website),
    address: str(r.address),
    city: str(r.city),
    state: str(r.state),
    zipCode: str(r.zip_code),
    licenseNumber: str(r.license_number),
    insuranceInfo: str(r.insurance_info),
    acceptsBitcoin: !!r.accepts_bitcoin,
    // Invoices are the company's files with role `invoice`; date, amount and description in meta.
    invoices: roleFiles(r, 'invoice').map((f) => ({
      url: f.url,
      date: fromServerDate(f.meta.date),
      amount: str(f.meta.amount),
      description: str(f.meta.description),
    })),
    rating: num(r.rating),
    notes: str(r.notes),
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

function fields(d: CompanyInput): Record<string, unknown> {
  return {
    name: d.name.trim(),
    service_type: d.serviceType,
    contact_name: textOrNull(d.contactName),
    phone: textOrNull(d.phone),
    email: textOrNull(d.email),
    website: textOrNull(d.website),
    address: textOrNull(d.address),
    city: textOrNull(d.city),
    state: textOrNull(d.state),
    zip_code: textOrNull(d.zipCode),
    license_number: textOrNull(d.licenseNumber),
    insurance_info: textOrNull(d.insuranceInfo),
    accepts_bitcoin: !!d.acceptsBitcoin,
    rating: d.rating ?? null,
    notes: textOrNull(d.notes),
  };
}

function invoiceFiles(d: CompanyInput) {
  return {
    invoice: (d.invoices ?? []).map((i) => ({
      url: i.url,
      meta: {
        ...(toServerDate(i.date) ? { date: toServerDate(i.date) } : {}),
        ...(toServerMoney(i.amount) ? { amount: toServerMoney(i.amount) } : {}),
        ...(i.description ? { description: i.description } : {}),
      },
    })),
  };
}

export function useCompanies() {
  const q = useServerRecords('company', { includeArchived: true });
  const data = useMemo(() => q.data?.map(toCompany), [q.data]);
  return { ...q, data };
}

export function useCompanyById(id: string | undefined) {
  const { data } = useCompanies();
  return data?.find((c) => c.id === id);
}

export function useCompanyActions() {
  const w = useRecordWriter('company');
  const qc = useQueryClient();

  const createCompany = async (data: CompanyInput): Promise<string> => {
    const r = await w.create(fields(data), { files: filesForSave(undefined, invoiceFiles(data)) });
    return r.id;
  };

  const updateCompany = async (id: string, data: CompanyInput) => {
    const existing = cachedRecord(qc, w.slug, 'company', id) ?? (await w.current(id));
    await w.update(id, fields(data), { expectedVersion: existing.version, files: filesForSave(existing, invoiceFiles(data)) });
  };

  const deleteCompany = async (id: string) => {
    await w.remove(id);
  };

  return { createCompany, updateCompany, deleteCompany };
}
