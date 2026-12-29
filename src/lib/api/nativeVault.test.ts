import { beforeEach, describe, expect, it, vi } from 'vitest';

const nativeFlag = { value: true };
const mockSnapshot = {
  unlocked: true,
  entries: {} as Record<string, string>,
};
const setVaultItemsMock = vi.fn(async ({ entries }: { entries: Record<string, string | null> }) => {
  for (const [key, value] of Object.entries(entries)) {
    if (value === null) {
      delete mockSnapshot.entries[key];
    } else {
      mockSnapshot.entries[key] = value;
    }
  }
  return { ok: true };
});
const getVaultSnapshotMock = vi.fn(async () => ({
  unlocked: mockSnapshot.unlocked,
  entries: { ...mockSnapshot.entries },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => nativeFlag.value,
  },
  registerPlugin: () => ({}),
  WebPlugin: class {},
}));

vi.mock('@/lib/capacitor/appLockPlugin', () => ({
  AppLock: {
    getVaultSnapshot: () => getVaultSnapshotMock(),
    setVaultItems: (input: { entries: Record<string, string | null> }) => setVaultItemsMock(input),
  },
}));

import {
  clearAllOfflineData,
  loadSnapshot,
  OFFLINE_PREFIX,
  saveSnapshot,
} from './offline';
import {
  getSessionToken,
  getStoredHousehold,
  getStoredServerUrl,
  HOUSEHOLD_KEY,
  SERVER_URL_KEY,
  setSessionToken,
  setStoredHousehold,
  setStoredServerUrl,
  TOKEN_KEY,
} from './server';
import { hydrateNativeVault, purgeInMemoryVault } from './nativeVault';

describe('nativeVault', () => {
  beforeEach(() => {
    nativeFlag.value = true;
    mockSnapshot.unlocked = true;
    mockSnapshot.entries = {};
    localStorage.clear();
    setVaultItemsMock.mockClear();
    getVaultSnapshotMock.mockClear();
    purgeInMemoryVault();
  });

  it('migrates legacy plaintext localStorage keys into the encrypted vault and removes them', async () => {
    localStorage.setItem(SERVER_URL_KEY, 'https://home.local');
    localStorage.setItem(TOKEN_KEY, 'tok-legacy');
    localStorage.setItem(HOUSEHOLD_KEY, 'maple-st');
    const offlineKey = `${OFFLINE_PREFIX}https://home.local:snap:session`;
    localStorage.setItem(offlineKey, JSON.stringify({ profile: { username: 'alice' } }));

    const result = await hydrateNativeVault();
    expect(result).toEqual({ unlocked: true });

    expect(localStorage.getItem(SERVER_URL_KEY)).toBeNull();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(HOUSEHOLD_KEY)).toBeNull();
    expect(localStorage.getItem(offlineKey)).toBeNull();

    expect(setVaultItemsMock).toHaveBeenCalledTimes(1);
    expect(mockSnapshot.entries[TOKEN_KEY]).toBe('tok-legacy');
    expect(mockSnapshot.entries[offlineKey]).toContain('alice');

    expect(getStoredServerUrl()).toBe('https://home.local');
    expect(getSessionToken()).toBe('tok-legacy');
    expect(getStoredHousehold()).toBe('maple-st');
    expect(loadSnapshot<{ profile: { username: string } }>('session')?.profile.username).toBe('alice');
  });

  it('keeps writes off plaintext localStorage on native Android and mirrors them to AppLock', async () => {
    await hydrateNativeVault();

    setStoredServerUrl('https://box.local');
    setSessionToken('tok-new');
    setStoredHousehold('oak-ave');
    saveSnapshot('items', [{ id: '1', name: 'Furnace' }]);

    expect(localStorage.length).toBe(0);
    expect(getStoredServerUrl()).toBe('https://box.local');
    expect(getSessionToken()).toBe('tok-new');
    expect(getStoredHousehold()).toBe('oak-ave');
    expect(loadSnapshot<Array<{ id: string; name: string }>>('items')).toEqual([{ id: '1', name: 'Furnace' }]);
    expect(mockSnapshot.entries[TOKEN_KEY]).toBe('tok-new');

    purgeInMemoryVault();
    expect(getSessionToken()).toBeNull();
    expect(getStoredServerUrl()).toBeNull();
    expect(loadSnapshot('items')).toBeUndefined();
  });

  it('stays unhydrated and purges memory when vault snapshot is locked', async () => {
    mockSnapshot.unlocked = true;
    mockSnapshot.entries = { [TOKEN_KEY]: 'tok-keep' };
    await hydrateNativeVault();
    expect(getSessionToken()).toBe('tok-keep');

    mockSnapshot.unlocked = false;
    const res = await hydrateNativeVault();
    expect(res).toEqual({ unlocked: false });
    expect(getSessionToken()).toBeNull();
  });

  it('clears all offline data on sign-out without writing to localStorage', async () => {
    await hydrateNativeVault();
    setStoredServerUrl('https://box.local');
    saveSnapshot('session', { profile: { username: 'bob' } });
    expect(loadSnapshot('session')).toBeDefined();

    clearAllOfflineData();
    expect(loadSnapshot('session')).toBeUndefined();
    expect(localStorage.length).toBe(0);
    expect(Object.keys(mockSnapshot.entries).some((k) => k.startsWith(OFFLINE_PREFIX))).toBe(false);
  });

  it('preserves standard localStorage behavior on web', () => {
    nativeFlag.value = false;
    setStoredServerUrl('https://web.local');
    setStoredHousehold('web-home');
    saveSnapshot('test', { ok: true });

    expect(localStorage.getItem(SERVER_URL_KEY)).toBe('https://web.local');
    expect(localStorage.getItem(HOUSEHOLD_KEY)).toBe('web-home');
    expect(setVaultItemsMock).not.toHaveBeenCalled();
  });
});
