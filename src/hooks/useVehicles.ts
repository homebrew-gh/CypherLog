/** useVehicles - vehicles on the CypherLog server (SCHEMA §2.5). */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, num, str, textOrNull, toServerDate, toServerMoney } from '@/lib/api/convert';
import { filesForSave, roleFiles, roleUrl } from '@/lib/api/fileRefs';
import type { Vehicle } from '@/lib/types';

type VehicleInput = Omit<Vehicle, 'id' | 'pubkey' | 'createdAt'>;

const reading = (v: unknown) => (num(v) === undefined ? undefined : String(num(v)));
const toReading = (v: string | undefined) => {
  const t = v?.replace(/,/g, '').trim();
  return t && !isNaN(Number(t)) ? Number(t) : null;
};

export function toVehicle(r: ServerRecord): Vehicle {
  const documents = roleFiles(r, 'document').map((d) => ({ url: d.url, name: d.name, uploadedAt: str(d.meta.uploaded_at) }));
  return {
    id: r.id,
    vehicleType: String(r.vehicle_type ?? ''),
    name: String(r.name ?? ''),
    make: str(r.make),
    model: str(r.model),
    year: str(r.year),
    purchaseDate: fromServerDate(r.purchase_date) || undefined,
    purchasePrice: str(r.purchase_price_amount),
    purchaseLocation: str(r.purchase_location),
    licensePlate: str(r.license_plate),
    mileage: reading(r.mileage),
    fuelType: str(r.fuel_type),
    registrationExpiry: fromServerDate(r.registration_expiry) || undefined,
    hullId: str(r.hull_id),
    registrationNumber: str(r.registration_number),
    engineHours: reading(r.engine_hours),
    tailNumber: str(r.tail_number),
    hobbsTime: reading(r.hobbs_time),
    serialNumber: str(r.serial_number),
    receiptUrl: roleUrl(r, 'receipt'),
    warrantyUrl: roleUrl(r, 'warranty'),
    warrantyExpiry: fromServerDate(r.warranty_expiry) || undefined,
    documents,
    documentsUrls: documents.map((d) => d.url),
    notes: str(r.notes),
    isArchived: !!r.is_archived,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

function fields(d: VehicleInput): Record<string, unknown> {
  return {
    name: d.name.trim(),
    vehicle_type: d.vehicleType,
    make: textOrNull(d.make),
    model: textOrNull(d.model),
    year: textOrNull(d.year),
    purchase_date: toServerDate(d.purchaseDate),
    purchase_price_amount: toServerMoney(d.purchasePrice),
    purchase_location: textOrNull(d.purchaseLocation),
    license_plate: textOrNull(d.licensePlate),
    mileage: toReading(d.mileage),
    engine_hours: toReading(d.engineHours),
    hobbs_time: toReading(d.hobbsTime),
    fuel_type: textOrNull(d.fuelType),
    registration_number: textOrNull(d.registrationNumber),
    registration_expiry: toServerDate(d.registrationExpiry),
    hull_id: textOrNull(d.hullId),
    tail_number: textOrNull(d.tailNumber),
    serial_number: textOrNull(d.serialNumber),
    warranty_expiry: toServerDate(d.warrantyExpiry),
    notes: textOrNull(d.notes),
  };
}

function managedFiles(d: VehicleInput) {
  const docs = d.documents?.length
    ? d.documents.map((x) => ({ url: x.url, name: x.name, meta: x.uploadedAt ? { uploaded_at: x.uploadedAt } : undefined }))
    : (d.documentsUrls ?? []).map((url) => ({ url }));
  return { receipt: [d.receiptUrl], warranty: [d.warrantyUrl], document: docs };
}

export function useVehicles() {
  const q = useServerRecords('vehicle', { includeArchived: true });
  const data = useMemo(() => q.data?.map(toVehicle), [q.data]);
  return { ...q, data };
}

export function useVehicleById(id: string | undefined) {
  const { data } = useVehicles();
  return data?.find((v) => v.id === id);
}

export function useVehicleActions() {
  const w = useRecordWriter('vehicle');
  const qc = useQueryClient();

  const createVehicle = async (data: VehicleInput): Promise<string> => {
    const r = await w.create(fields(data), { files: filesForSave(undefined, managedFiles(data)) });
    return r.id;
  };

  const updateVehicle = async (id: string, data: VehicleInput) => {
    const existing = cachedRecord(qc, w.slug, 'vehicle', id) ?? (await w.current(id));
    await w.update(id, { ...fields(data), is_archived: !!data.isArchived }, {
      expectedVersion: existing.version,
      files: filesForSave(existing, managedFiles(data)),
    });
  };

  const archiveVehicle = async (id: string, isArchived: boolean) => {
    await w.update(id, { is_archived: isArchived });
  };

  const deleteVehicle = async (id: string) => {
    await w.remove(id);
  };

  return { createVehicle, updateVehicle, deleteVehicle, archiveVehicle };
}

export function useArchivedVehicles() {
  const { data = [] } = useVehicles();
  return data.filter((v) => v.isArchived);
}

export function useActiveVehicles() {
  const { data = [] } = useVehicles();
  return data.filter((v) => !v.isArchived);
}
