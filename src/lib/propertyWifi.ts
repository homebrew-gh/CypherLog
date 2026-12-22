import type { Property, PropertyWifiNetwork } from '@/lib/types';

function makeWifiId(fallbackIndex?: number): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return fallbackIndex !== undefined ? `wifi-${fallbackIndex}` : `wifi-${Date.now()}`;
}

export function parseWifiNetworks(
  raw: unknown,
  fallbackSsid?: string,
  fallbackPassword?: string,
): PropertyWifiNetwork[] | undefined {
  if (Array.isArray(raw)) {
    const parsed: PropertyWifiNetwork[] = [];
    for (let i = 0; i < raw.length; i++) {
      const item = raw[i];
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const ssid = typeof obj.ssid === 'string' ? obj.ssid.trim() : '';
      if (!ssid) continue;
      const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `wifi-${i}`;
      const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : undefined;
      const password = typeof obj.password === 'string' && obj.password.trim() ? obj.password.trim() : undefined;
      const notes = typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim() : undefined;
      parsed.push({
        id,
        ssid,
        ...(label ? { label } : {}),
        ...(password ? { password } : {}),
        ...(notes ? { notes } : {}),
      });
    }
    if (parsed.length > 0) return parsed;
    return undefined;
  }

  const ssid = fallbackSsid?.trim();
  if (ssid) {
    const password = fallbackPassword?.trim();
    return [
      {
        id: 'primary',
        ssid,
        ...(password ? { password } : {}),
      },
    ];
  }

  return undefined;
}

export function normalizeWifiNetworks(
  networks?: PropertyWifiNetwork[],
  fallbackSsid?: string,
  fallbackPassword?: string,
): PropertyWifiNetwork[] {
  if (networks !== undefined) {
    const normalized: PropertyWifiNetwork[] = [];
    for (let i = 0; i < networks.length; i++) {
      const entry = networks[i];
      const ssid = entry.ssid.trim();
      if (!ssid) continue;
      const id = entry.id.trim() || makeWifiId(i);
      const label = entry.label?.trim();
      const password = entry.password?.trim();
      const notes = entry.notes?.trim();
      normalized.push({
        id,
        ssid,
        ...(label ? { label } : {}),
        ...(password ? { password } : {}),
        ...(notes ? { notes } : {}),
      });
    }
    return normalized;
  }

  const ssid = fallbackSsid?.trim();
  if (ssid) {
    const password = fallbackPassword?.trim();
    return [
      {
        id: 'primary',
        ssid,
        ...(password ? { password } : {}),
      },
    ];
  }

  return [];
}

export function getPropertyWifiNetworks(property: Property | null | undefined): PropertyWifiNetwork[] {
  if (!property) return [];
  if (property.wifiNetworks && property.wifiNetworks.length > 0) {
    return property.wifiNetworks;
  }
  const ssid = property.wifiNetwork?.trim();
  if (ssid) {
    const password = property.wifiPassword?.trim();
    return [
      {
        id: 'primary',
        ssid,
        ...(password ? { password } : {}),
      },
    ];
  }
  return [];
}
