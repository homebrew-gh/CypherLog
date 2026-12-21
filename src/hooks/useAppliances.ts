/**
 * useAppliances - "My Stuff", on the CypherLog server (items, SCHEMA §2.4).
 *
 * The UI says "My Stuff" and the code still says "appliance"; on the server they are items with
 * category `appliance`. An item's room is a room record; screens still pick a room by name.
 */
import { useMemo } from 'react';

import { useServerRecords, useRecordWriter, cachedRecord } from './server/useRecords';
import { useCustomRooms } from './useCustomRooms';
import { usePrimaryPropertyId } from './useProperty';
import { useQueryClient } from '@tanstack/react-query';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, str, textOrNull, toServerDate, toServerMoney } from '@/lib/api/convert';
import { filesForSave, roleUrl } from '@/lib/api/fileRefs';
import type { Appliance, ItemCategory } from '@/lib/types';

type ApplianceInput = Omit<Appliance, 'id' | 'pubkey' | 'createdAt'>;

export function toAppliance(r: ServerRecord, roomName: (id: unknown) => string): Appliance {
  return {
    id: r.id,
    model: String(r.name ?? ''),
    category: (str(r.category) as ItemCategory | undefined) ?? 'appliance',
    manufacturer: str(r.manufacturer) ?? '',
    modelNumber: str(r.model_number),
    serialNumber: str(r.serial_number),
    purchaseDate: fromServerDate(r.purchase_date),
    price: str(r.price_amount),
    room: roomName(r.room_id),
    notes: str(r.notes),
    receiptUrl: roleUrl(r, 'receipt'),
    manualUrl: roleUrl(r, 'manual'),
    isArchived: !!r.is_archived,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

/** Every item, archived ones included (screens split them). */
export function useAppliances() {
  const q = useServerRecords('item', { includeArchived: true });
  const { roomName } = useCustomRooms();
  const data = useMemo(() => q.data?.map((r) => toAppliance(r, roomName)), [q.data, roomName]);
  return { ...q, data };
}

export function useApplianceById(id: string | undefined) {
  const { data: appliances } = useAppliances();
  return appliances?.find((a) => a.id === id);
}

export function useApplianceActions() {
  const w = useRecordWriter('item');
  const qc = useQueryClient();
  const { ensureRoom } = useCustomRooms();
  const primary = usePrimaryPropertyId();

  const fields = async (d: ApplianceInput): Promise<Record<string, unknown>> => {
    const room_id = d.room ? await ensureRoom(d.room) : null;
    return {
      name: d.model.trim(),
      category: d.category || 'appliance',
      manufacturer: textOrNull(d.manufacturer),
      model_number: textOrNull(d.modelNumber),
      serial_number: textOrNull(d.serialNumber),
      purchase_date: toServerDate(d.purchaseDate),
      price_amount: toServerMoney(d.price),
      room_id,
      notes: textOrNull(d.notes),
      // A room places the item in its property; without one, the primary property.
      ...(room_id ? {} : { property_id: primary }),
    };
  };

  const createAppliance = async (data: ApplianceInput): Promise<string> => {
    const r = await w.create(await fields(data), {
      files: filesForSave(undefined, { receipt: [data.receiptUrl], manual: [data.manualUrl] }),
    });
    return r.id;
  };

  const updateAppliance = async (id: string, data: ApplianceInput) => {
    const existing = cachedRecord(qc, w.slug, 'item', id) ?? (await w.current(id));
    await w.update(id, { ...(await fields(data)), is_archived: !!data.isArchived }, {
      expectedVersion: existing.version,
      files: filesForSave(existing, { receipt: [data.receiptUrl], manual: [data.manualUrl] }),
    });
  };

  const archiveAppliance = async (id: string, isArchived: boolean) => {
    await w.update(id, { is_archived: isArchived });
  };

  const deleteAppliance = async (id: string) => {
    await w.remove(id);
  };

  return { createAppliance, updateAppliance, deleteAppliance, archiveAppliance };
}

export function useArchivedAppliances() {
  const { data: appliances = [] } = useAppliances();
  return appliances.filter((a) => a.isArchived);
}

export function useActiveAppliances() {
  const { data: appliances = [] } = useAppliances();
  return appliances.filter((a) => !a.isArchived);
}
