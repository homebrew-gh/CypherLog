/**
 * useProperty - the household's properties, on the CypherLog server (SCHEMA §2.1).
 * The app opens on the primary property; most screens use that one.
 */
import { useServerRecords, useRecordWriter } from './server/useRecords';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, num, str, textOrNull } from '@/lib/api/convert';
import { getPropertyWifiNetworks, normalizeWifiNetworks, parseWifiNetworks } from '@/lib/propertyWifi';
import type { Property } from '@/lib/types';

export { getPropertyWifiNetworks, parseWifiNetworks };

type PropertyData = Omit<Property, 'id' | 'pubkey' | 'createdAt'>;

export function toProperty(r: ServerRecord): Property {
  const ext = (r.extensions && typeof r.extensions === 'object' ? r.extensions : {}) as Record<string, unknown>;
  const legacyWifiNetwork = str(r.wifi_network ?? ext.wifi_network);
  const legacyWifiPassword = str(r.wifi_password ?? ext.wifi_password);
  const wifiNetworks = parseWifiNetworks(r.wifi_networks ?? ext.wifi_networks, legacyWifiNetwork, legacyWifiPassword);
  return {
    id: r.id,
    name: String(r.name ?? ''),
    address: str(r.address),
    yearBuilt: num(r.year_built),
    squareFootage: str(r.square_footage),
    roofType: str(r.roof_type),
    roofAge: str(r.roof_age),
    hvacType: str(r.hvac_type),
    heatingCooling: str(r.heating_cooling),
    lotSize: str(r.lot_size),
    bedrooms: num(r.bedrooms),
    bathrooms: num(r.bathrooms),
    waterSource: str(r.water_source) as Property['waterSource'],
    sewerType: str(r.sewer_type) as Property['sewerType'],
    waterShutoff: str(r.water_shutoff ?? ext.water_shutoff),
    gasShutoff: str(r.gas_shutoff ?? ext.gas_shutoff),
    breakerPanel: str(r.breaker_panel ?? ext.breaker_panel),
    wifiNetwork: wifiNetworks?.[0]?.ssid ?? legacyWifiNetwork,
    wifiPassword: wifiNetworks?.[0]?.password ?? (wifiNetworks ? undefined : legacyWifiPassword),
    wifiNetworks,
    trashSchedule: str(r.trash_schedule ?? ext.trash_schedule),
    entryNotes: str(r.entry_notes ?? ext.entry_notes),
    emergencyContacts: str(r.emergency_contacts ?? ext.emergency_contacts),
    notes: str(r.notes),
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

function fields(d: PropertyData): Record<string, unknown> {
  const normalizedWifi = normalizeWifiNetworks(d.wifiNetworks, d.wifiNetwork, d.wifiPassword);
  const primaryWifi = normalizedWifi[0];
  return {
    name: d.name.trim(),
    address: textOrNull(d.address),
    year_built: d.yearBuilt ?? null,
    square_footage: textOrNull(d.squareFootage),
    roof_type: textOrNull(d.roofType),
    roof_age: textOrNull(d.roofAge),
    hvac_type: textOrNull(d.hvacType),
    heating_cooling: textOrNull(d.heatingCooling),
    lot_size: textOrNull(d.lotSize),
    bedrooms: d.bedrooms ?? null,
    bathrooms: d.bathrooms ?? null,
    water_source: d.waterSource ?? null,
    sewer_type: d.sewerType ?? null,
    water_shutoff: textOrNull(d.waterShutoff),
    gas_shutoff: textOrNull(d.gasShutoff),
    breaker_panel: textOrNull(d.breakerPanel),
    wifi_networks: normalizedWifi.length > 0 ? normalizedWifi : null,
    wifi_network: textOrNull(primaryWifi?.ssid),
    wifi_password: textOrNull(primaryWifi?.password),
    trash_schedule: textOrNull(d.trashSchedule),
    entry_notes: textOrNull(d.entryNotes),
    emergency_contacts: textOrNull(d.emergencyContacts),
    notes: textOrNull(d.notes),
  };
}

/** The raw property records, primary first. */
export function usePropertyRecords() {
  const q = useServerRecords('property');
  const data = q.data ? [...q.data].sort((a, b) => Number(!!b.is_primary) - Number(!!a.is_primary)) : undefined;
  return { ...q, data };
}

export function useProperties() {
  const q = usePropertyRecords();
  return { ...q, data: q.data?.map(toProperty) };
}

/** The primary property (or the first), or null before one is set up. */
export function useProperty(): Property | null {
  const { data } = useProperties();
  return data?.[0] ?? null;
}

/** The primary property's server id, for placing rooms, features and items. */
export function usePrimaryPropertyId(): string | null {
  const { data } = usePropertyRecords();
  return data?.[0]?.id ?? null;
}

export function usePropertyActions() {
  const w = useRecordWriter('property');
  const { data: existing = [] } = usePropertyRecords();

  /** Edit the property with this id, or create one (the first becomes primary). */
  const createOrUpdateProperty = async (id: string, data: PropertyData) => {
    if (existing.some((p) => p.id === id)) {
      await w.update(id, fields(data));
    } else if (existing.length > 0 && (id === 'default' || !id)) {
      // Single-property screens pass "default": that is the primary property.
      await w.update(existing[0].id, fields(data));
    } else {
      await w.create({ ...fields(data), is_primary: existing.length === 0 });
    }
  };

  const deleteProperty = async (id: string) => {
    await w.remove(id);
  };

  return { createOrUpdateProperty, deleteProperty };
}
