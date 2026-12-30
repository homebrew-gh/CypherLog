import { beforeEach, describe, expect, it, vi } from 'vitest';

const nativeFlag = { value: false };
const vaultEntries: Record<string, string> = {};

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => nativeFlag.value,
  },
  registerPlugin: () => ({}),
  WebPlugin: class {},
}));

vi.mock('@/lib/capacitor/appLockPlugin', () => ({
  AppLock: {
    getVaultSnapshot: vi.fn(async () => ({ unlocked: true, entries: { ...vaultEntries } })),
    setVaultItems: vi.fn(async ({ entries }: { entries: Record<string, string | null> }) => {
      for (const [k, v] of Object.entries(entries)) {
        if (v === null) delete vaultEntries[k];
        else vaultEntries[k] = v;
      }
      return { ok: true };
    }),
  },
}));

vi.mock('@/lib/capacitor/serverOnboardingPlugin', () => ({
  ServerOnboarding: {
    scanQrCode: vi.fn(),
    probeHealth: vi.fn(),
    openSecuritySettings: vi.fn(),
  },
}));

import {
  __clearOfflineVaultCache,
  __hydrateOfflineVault,
  getUnsentSummary,
  migrateOfflineScope,
  OFFLINE_PREFIX,
} from './offline';
import { parseServerAddress } from './serverOnboarding';

describe('parseServerAddress', () => {
  it('detects WireGuard configs with or without UTF-8 BOM', () => {
    const wg = '[Interface]\nPrivateKey = placeholder\nAddress = 10.0.0.2/32';
    expect(parseServerAddress(wg, 'scan')).toEqual({ kind: 'wireguard' });
    expect(parseServerAddress(`\uFEFF${wg}`, 'scan')).toEqual({ kind: 'wireguard' });
    expect(parseServerAddress(`  \n${wg}`, 'manual')).toEqual({ kind: 'wireguard' });
  });

  it('requires https:// in scan mode and strips userinfo, path, query, and hash', () => {
    expect(parseServerAddress('https://box.local:8443/path?a=1#frag', 'scan')).toEqual({
      kind: 'ok',
      url: 'https://box.local:8443',
    });
    expect(parseServerAddress('https://user:pass@box.local/', 'scan')).toEqual({
      kind: 'ok',
      url: 'https://box.local',
    });
    expect(parseServerAddress('box.local', 'scan')).toEqual({ kind: 'not_address' });
    expect(parseServerAddress('http://box.local', 'scan')).toEqual({ kind: 'not_address' });
    expect(parseServerAddress('https://box.local/foo bar', 'scan')).toEqual({ kind: 'not_address' });
    expect(parseServerAddress('', 'scan')).toEqual({ kind: 'not_address' });
    expect(parseServerAddress('hello world', 'scan')).toEqual({ kind: 'not_address' });
  });

  it('prepends https:// for bare hosts in manual mode while still rejecting non-HTTPS schemes', () => {
    expect(parseServerAddress('box.local', 'manual')).toEqual({
      kind: 'ok',
      url: 'https://box.local',
    });
    expect(parseServerAddress('box.local:8443/extra?x=1#top', 'manual')).toEqual({
      kind: 'ok',
      url: 'https://box.local:8443',
    });
    expect(parseServerAddress('http://box.local', 'manual')).toEqual({ kind: 'not_address' });
    expect(parseServerAddress('ftp://box.local', 'manual')).toEqual({ kind: 'not_address' });
    expect(parseServerAddress('   ', 'manual')).toEqual({ kind: 'not_address' });
  });
});

describe('migrateOfflineScope and getUnsentSummary', () => {
  beforeEach(() => {
    nativeFlag.value = false;
    localStorage.clear();
    for (const k of Object.keys(vaultEntries)) delete vaultEntries[k];
    __clearOfflineVaultCache();
  });

  it('moves snapshots, outbox, and conflicts on web/localStorage and drops snap:session', () => {
    const oldUrl = 'https://old.local';
    const newUrl = 'https://new.example';
    localStorage.setItem(`${OFFLINE_PREFIX}${oldUrl}:snap:session`, JSON.stringify({ profile: { id: 'u1' } }));
    localStorage.setItem(`${OFFLINE_PREFIX}${oldUrl}:snap:items`, JSON.stringify([{ id: '1' }]));
    localStorage.setItem(`${OFFLINE_PREFIX}${oldUrl}:outbox:home`, JSON.stringify([{ id: 'op1' }, { id: 'op2' }]));
    localStorage.setItem(`${OFFLINE_PREFIX}${oldUrl}:conflicts:cabin`, JSON.stringify([{ id: 'c1' }]));
    localStorage.setItem(`${OFFLINE_PREFIX}${newUrl}:snap:session`, JSON.stringify({ stale: true }));

    migrateOfflineScope(oldUrl, newUrl);

    expect(localStorage.getItem(`${OFFLINE_PREFIX}${oldUrl}:snap:session`)).toBeNull();
    expect(localStorage.getItem(`${OFFLINE_PREFIX}${oldUrl}:snap:items`)).toBeNull();
    expect(localStorage.getItem(`${OFFLINE_PREFIX}${oldUrl}:outbox:home`)).toBeNull();
    expect(localStorage.getItem(`${OFFLINE_PREFIX}${oldUrl}:conflicts:cabin`)).toBeNull();

    expect(localStorage.getItem(`${OFFLINE_PREFIX}${newUrl}:snap:session`)).toBeNull();
    expect(localStorage.getItem(`${OFFLINE_PREFIX}${newUrl}:snap:items`)).toBe(JSON.stringify([{ id: '1' }]));
    const summary = getUnsentSummary(newUrl);
    expect(summary.count).toBe(3);
    expect(summary.slugs.sort()).toEqual(['cabin', 'home']);
    expect(getUnsentSummary(oldUrl)).toEqual({ count: 0, slugs: [] });
  });

  it('moves offline data in the native vault cache and mirrors changes to AppLock', () => {
    nativeFlag.value = true;
    const oldUrl = 'https://old.local';
    const newUrl = 'https://new.example';
    const initial: Record<string, string> = {
      [`${OFFLINE_PREFIX}${oldUrl}:snap:session`]: JSON.stringify({ profile: { id: 'u1' } }),
      [`${OFFLINE_PREFIX}${oldUrl}:outbox:home`]: JSON.stringify([{ id: 'op1' }]),
      [`${OFFLINE_PREFIX}${oldUrl}:conflicts:home`]: JSON.stringify([{ id: 'c1' }, { id: 'c2' }]),
    };
    Object.assign(vaultEntries, initial);
    __hydrateOfflineVault(initial);

    migrateOfflineScope(oldUrl, newUrl);

    expect(vaultEntries[`${OFFLINE_PREFIX}${oldUrl}:outbox:home`]).toBeUndefined();
    expect(vaultEntries[`${OFFLINE_PREFIX}${newUrl}:snap:session`]).toBeUndefined();
    expect(vaultEntries[`${OFFLINE_PREFIX}${newUrl}:outbox:home`]).toBe(JSON.stringify([{ id: 'op1' }]));
    const summary = getUnsentSummary(newUrl);
    expect(summary.count).toBe(3);
    expect(summary.slugs).toEqual(['home']);
  });
});
