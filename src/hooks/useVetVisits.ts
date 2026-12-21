/** Vet visits on the CypherLog server (children of a pet; SCHEMA §2.13). The clinic is a `vet` link. */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import { linkedId, withLinks } from './server/links';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, str, textOrNull, toServerDate, toServerMoney } from '@/lib/api/convert';
import { filesForSave, roleFiles } from '@/lib/api/fileRefs';
import type { VetVisit } from '@/lib/types';

type VisitInput = Omit<VetVisit, 'id' | 'petId' | 'pubkey' | 'createdAt'>;

export function toVetVisit(r: ServerRecord): VetVisit {
  return {
    id: r.id,
    petId: String(r.pet_id),
    visitDate: fromServerDate(r.visit_date),
    visitType: String(r.visit_type ?? 'other') as VetVisit['visitType'],
    vetClinic: str(r.vet_clinic),
    veterinarian: str(r.veterinarian),
    companyId: linkedId(r, 'vet', 'company'),
    reason: String(r.reason ?? ''),
    diagnosis: str(r.diagnosis),
    treatment: str(r.treatment),
    prescriptions: str(r.prescriptions),
    weight: str(r.weight),
    vaccinations: Array.isArray(r.vaccinations) ? (r.vaccinations as unknown[]).map(String) : [],
    followUpDate: fromServerDate(r.follow_up_date) || undefined,
    followUpNotes: str(r.follow_up_notes),
    cost: str(r.cost_amount),
    documentsUrls: roleFiles(r, 'document').map((d) => d.url),
    notes: str(r.notes),
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

function fields(d: VisitInput): Record<string, unknown> {
  return {
    visit_date: toServerDate(d.visitDate),
    visit_type: d.visitType,
    reason: d.reason.trim(),
    vet_clinic: textOrNull(d.vetClinic),
    veterinarian: textOrNull(d.veterinarian),
    diagnosis: textOrNull(d.diagnosis),
    treatment: textOrNull(d.treatment),
    prescriptions: textOrNull(d.prescriptions),
    weight: textOrNull(d.weight),
    vaccinations: (d.vaccinations ?? []).map((v) => v.trim()).filter(Boolean),
    follow_up_date: toServerDate(d.followUpDate),
    follow_up_notes: textOrNull(d.followUpNotes),
    cost_amount: toServerMoney(d.cost),
    notes: textOrNull(d.notes),
  };
}

const docs = (d: VisitInput) => ({ document: (d.documentsUrls ?? []).map((url) => ({ url })) });

export function useVetVisits() {
  const q = useServerRecords('vet_visit');
  const data = useMemo(() => q.data?.map(toVetVisit), [q.data]);
  return { ...q, data };
}

export function useVetVisitsByPetId(petId: string | undefined) {
  const { data: vetVisits } = useVetVisits();
  if (!petId) return [];
  return vetVisits?.filter((v) => v.petId === petId) || [];
}

export function useVetVisitsByCompanyId(companyId: string | undefined) {
  const { data: vetVisits } = useVetVisits();
  if (!companyId) return [];
  return vetVisits?.filter((v) => v.companyId === companyId) ?? [];
}

export function useVetVisitActions() {
  const w = useRecordWriter('vet_visit');
  const qc = useQueryClient();

  const createVetVisit = async (petId: string, data: VisitInput, opts?: { updatePetWeight?: boolean }) => {
    const r = await w.create(
      {
        pet_id: petId,
        ...fields(data),
        ...(opts?.updatePetWeight ? { update_pet_weight: true } : {}),
      },
      {
        files: filesForSave(undefined, docs(data)),
        links: withLinks(undefined, 'vet', 'company', [data.companyId]),
      }
    );
    // The server moves the pet's last visit date (and weight when update_pet_weight is true).
    await qc.invalidateQueries({ queryKey: ['records', w.slug, 'pet'] });
    return r.id;
  };

  const updateVetVisit = async (id: string, _petId: string, data: VisitInput) => {
    const existing = cachedRecord(qc, w.slug, 'vet_visit', id) ?? (await w.current(id));
    await w.update(id, fields(data), {
      expectedVersion: existing.version,
      files: filesForSave(existing, docs(data)),
      links: withLinks(existing, 'vet', 'company', [data.companyId]),
    });
    await qc.invalidateQueries({ queryKey: ['records', w.slug, 'pet'] });
    return id;
  };

  const deleteVetVisit = async (id: string) => {
    await w.remove(id);
  };

  const deleteVetVisitsByPetId = async (petId: string) => {
    const all = qc.getQueriesData<ServerRecord[]>({ queryKey: ['records', w.slug, 'vet_visit'] }).flatMap(([, d]) => d ?? []);
    for (const v of all.filter((x) => x.pet_id === petId)) await w.remove(v.id);
  };

  return { createVetVisit, updateVetVisit, deleteVetVisit, deleteVetVisitsByPetId };
}
