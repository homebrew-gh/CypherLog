import { describe, expect, it } from 'vitest';
import {
  getPropertyWifiNetworks,
  normalizeWifiNetworks,
  parseWifiNetworks,
} from '@/lib/propertyWifi';
import { buildQuickReferenceText } from '@/lib/quickReference';
import type { Property } from '@/lib/types';

function makeProperty(overrides: Partial<Property> = {}): Property {
  return {
    id: 'prop-1',
    name: 'Main House',
    pubkey: 'user-1',
    createdAt: 1700000000,
    ...overrides,
  };
}

describe('propertyWifi helpers', () => {
  it('lifts legacy single Wi-Fi fields when wifi_networks is absent', () => {
    expect(parseWifiNetworks(undefined, 'HomeNet', 'secret123')).toEqual([
      { id: 'primary', ssid: 'HomeNet', password: 'secret123' },
    ]);
    expect(parseWifiNetworks(undefined, '   ', 'ignored')).toBeUndefined();
  });

  it('parses multi-network arrays and skips entries with blank SSID', () => {
    expect(
      parseWifiNetworks([
        { id: 'w1', label: ' Main ', ssid: ' HomeNet ', password: ' pw1 ', notes: ' 5 GHz ' },
        { id: 'w2', label: 'Empty', ssid: '   ' },
        { label: 'Guest', ssid: 'HomeGuest' },
      ]),
    ).toEqual([
      { id: 'w1', label: 'Main', ssid: 'HomeNet', password: 'pw1', notes: '5 GHz' },
      { id: 'wifi-2', label: 'Guest', ssid: 'HomeGuest' },
    ]);
  });

  it('preserves explicit empty array in normalizeWifiNetworks without reviving legacy fields', () => {
    expect(normalizeWifiNetworks([], 'OldNet', 'OldPass')).toEqual([]);
    expect(normalizeWifiNetworks(undefined, 'OldNet', 'OldPass')).toEqual([
      { id: 'primary', ssid: 'OldNet', password: 'OldPass' },
    ]);
    expect(
      normalizeWifiNetworks([
        { id: 'a', label: ' Main ', ssid: ' NetA ', password: ' passA ', notes: '  ' },
        { id: 'b', ssid: '   ' },
      ]),
    ).toEqual([{ id: 'a', label: 'Main', ssid: 'NetA', password: 'passA' }]);
  });

  it('prefers wifiNetworks over legacy fields in getPropertyWifiNetworks', () => {
    const legacy = makeProperty({ wifiNetwork: 'Legacy', wifiPassword: 'old' });
    expect(getPropertyWifiNetworks(legacy)).toEqual([
      { id: 'primary', ssid: 'Legacy', password: 'old' },
    ]);

    const multi = makeProperty({
      wifiNetwork: 'Legacy',
      wifiNetworks: [
        { id: '1', label: 'Main', ssid: 'HouseMain', password: 'p1' },
        { id: '2', label: 'Guest', ssid: 'HouseGuest', password: 'p2', notes: 'Isolated VLAN' },
      ],
    });
    expect(getPropertyWifiNetworks(multi)).toHaveLength(2);
    expect(getPropertyWifiNetworks(multi)[1].ssid).toBe('HouseGuest');
    expect(getPropertyWifiNetworks(null)).toEqual([]);
  });
});

describe('buildQuickReferenceText multi-Wi-Fi output', () => {
  const property = makeProperty({
    wifiNetworks: [
      { id: '1', label: 'Main', ssid: 'HouseMain', password: 'main-password' },
      { id: '2', label: 'Guest', ssid: 'HouseGuest', password: 'guest-password', notes: 'For sitters' },
    ],
  });

  const baseOptions = {
    tripNote: '',
    includeEntryNotes: false,
    includePets: false,
    includeCompanies: false,
    showAllCompanies: false,
    includeSystems: false,
  };

  it('includes passwords when includeWifiPassword is true', () => {
    const text = buildQuickReferenceText({
      property,
      pets: [],
      companies: [],
      options: { ...baseOptions, includeWifiPassword: true },
    });
    expect(text).toContain('Wi-Fi (Main): HouseMain (Password: main-password)');
    expect(text).toContain('Wi-Fi (Guest): HouseGuest (Password: guest-password) — For sitters');
  });

  it('omits passwords when includeWifiPassword is false', () => {
    const text = buildQuickReferenceText({
      property,
      pets: [],
      companies: [],
      options: { ...baseOptions, includeWifiPassword: false },
    });
    expect(text).toContain('Wi-Fi (Main): HouseMain');
    expect(text).toContain('Wi-Fi (Guest): HouseGuest — For sitters');
    expect(text).not.toContain('main-password');
    expect(text).not.toContain('guest-password');
  });
});
