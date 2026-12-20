/** usePets - pets on the CypherLog server (SCHEMA §2.12). The vet's company is a `vet` link. */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import { linkedId, withLinks } from './server/links';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, str, textOrNull, toServerDate } from '@/lib/api/convert';
import { filesForSave, roleFiles, roleUrl } from '@/lib/api/fileRefs';
import type { Pet } from '@/lib/types';

type PetInput = Omit<Pet, 'id' | 'pubkey' | 'createdAt'>;

export function toPet(r: ServerRecord): Pet {
  return {
    id: r.id,
    petType: String(r.pet_type ?? ''),
    name: String(r.name ?? ''),
    species: str(r.species),
    breed: str(r.breed),
    birthDate: fromServerDate(r.birth_date) || undefined,
    adoptionDate: fromServerDate(r.adoption_date) || undefined,
    weight: str(r.weight),
    color: str(r.color),
    sex: str(r.sex) as Pet['sex'],
    isNeutered: !!r.is_neutered,
    microchipId: str(r.microchip_id),
    licenseNumber: str(r.license_number),
    vetClinic: str(r.vet_clinic),
    vetPhone: str(r.vet_phone),
    vetCompanyId: linkedId(r, 'vet', 'company'),
    allergies: str(r.allergies),
    medications: str(r.medications),
    medicalConditions: str(r.medical_conditions),
    lastVetVisit: fromServerDate(r.last_vet_visit) || undefined,
    photoUrl: roleUrl(r, 'photo'),
    documentsUrls: roleFiles(r, 'document').map((d) => d.url),
    notes: str(r.notes),
    isArchived: !!r.is_archived,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

function fields(d: PetInput): Record<string, unknown> {
  return {
    name: d.name.trim(),
    pet_type: d.petType,
    species: textOrNull(d.species),
    breed: textOrNull(d.breed),
    sex: d.sex || null,
    birth_date: toServerDate(d.birthDate),
    adoption_date: toServerDate(d.adoptionDate),
    weight: textOrNull(d.weight),
    color: textOrNull(d.color),
    is_neutered: !!d.isNeutered,
    microchip_id: textOrNull(d.microchipId),
    license_number: textOrNull(d.licenseNumber),
    vet_clinic: textOrNull(d.vetClinic),
    vet_phone: textOrNull(d.vetPhone),
    allergies: textOrNull(d.allergies),
    medications: textOrNull(d.medications),
    medical_conditions: textOrNull(d.medicalConditions),
    last_vet_visit: toServerDate(d.lastVetVisit),
    notes: textOrNull(d.notes),
  };
}

const managedFiles = (d: PetInput) => ({ photo: [d.photoUrl], document: (d.documentsUrls ?? []).map((url) => ({ url })) });

export function usePets() {
  const q = useServerRecords('pet', { includeArchived: true });
  const data = useMemo(() => q.data?.map(toPet), [q.data]);
  return { ...q, data };
}

export function usePetById(id: string | undefined) {
  const { data } = usePets();
  return data?.find((p) => p.id === id);
}

export function usePetActions() {
  const w = useRecordWriter('pet');
  const qc = useQueryClient();

  const createPet = async (data: PetInput): Promise<string> => {
    const r = await w.create(fields(data), {
      files: filesForSave(undefined, managedFiles(data)),
      links: withLinks(undefined, 'vet', 'company', [data.vetCompanyId]),
    });
    return r.id;
  };

  const updatePet = async (id: string, data: PetInput) => {
    const existing = cachedRecord(qc, w.slug, 'pet', id) ?? (await w.current(id));
    await w.update(id, { ...fields(data), is_archived: !!data.isArchived }, {
      expectedVersion: existing.version,
      files: filesForSave(existing, managedFiles(data)),
      links: withLinks(existing, 'vet', 'company', [data.vetCompanyId]),
    });
  };

  const archivePet = async (id: string, isArchived: boolean) => {
    await w.update(id, { is_archived: isArchived });
  };

  const deletePet = async (id: string) => {
    await w.remove(id);
  };

  return { createPet, updatePet, deletePet, archivePet };
}

export function useArchivedPets() {
  const { data = [] } = usePets();
  return data.filter((p) => p.isArchived);
}

export function useActivePets() {
  const { data = [] } = usePets();
  return data.filter((p) => !p.isArchived);
}
