import { registerPlugin, WebPlugin, type PluginListenerHandle } from '@capacitor/core';

export type LockTimeoutSeconds = 0 | 60 | 300 | 900;
export type MaxFailedAttempts = 0 | 5 | 10;

export interface AppLockState {
  pinEnabled: boolean;
  unlocked: boolean;
  biometricEnabled: boolean;
  biometricAvailable: boolean;
  lockTimeoutSeconds: number;
  screenPrivacy: boolean;
  maxFailedAttempts: number;
  failedAttempts: number;
  cooldownRemainingMs: number;
  wipedByFailedAttempts: boolean;
}

export interface VaultSnapshot {
  unlocked: boolean;
  entries: Record<string, string>;
}

export interface AppLockPlugin {
  getState(): Promise<AppLockState>;
  acknowledgeWipeNotice(): Promise<{ consumed: boolean }>;
  getVaultSnapshot(): Promise<VaultSnapshot>;
  setVaultItems(input: { entries: Record<string, string | null> }): Promise<{ ok: boolean }>;
  clearVaultEntries(input?: { preserveServerUrl?: string | null }): Promise<{ ok: boolean }>;
  setupPin(input: {
    pin: string;
    lockTimeoutSeconds?: LockTimeoutSeconds;
    screenPrivacy?: boolean;
    maxFailedAttempts?: MaxFailedAttempts;
  }): Promise<AppLockState>;
  changePin(input: { currentPin: string; newPin: string }): Promise<AppLockState>;
  disablePin(input: { currentPin: string }): Promise<AppLockState>;
  setBiometricEnabled(input: { enabled: boolean }): Promise<AppLockState>;
  updateSettings(input: {
    lockTimeoutSeconds?: LockTimeoutSeconds;
    screenPrivacy?: boolean;
    maxFailedAttempts?: MaxFailedAttempts;
  }): Promise<AppLockState>;
  lockNow(): Promise<{ ok: boolean }>;
  syncTheme(input: { isDark: boolean }): Promise<{ ok: boolean }>;
  addListener(eventName: 'vaultLocked', listenerFunc: () => void): Promise<PluginListenerHandle>;
  addListener(eventName: 'vaultUnlocked', listenerFunc: () => void): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'vaultWiped',
    listenerFunc: (data: { triggeredByFailedAttempts?: boolean }) => void,
  ): Promise<PluginListenerHandle>;
}

const DEFAULT_STATE: AppLockState = {
  pinEnabled: false,
  unlocked: true,
  biometricEnabled: false,
  biometricAvailable: false,
  lockTimeoutSeconds: 60,
  screenPrivacy: false,
  maxFailedAttempts: 10,
  failedAttempts: 0,
  cooldownRemainingMs: 0,
  wipedByFailedAttempts: false,
};

class AppLockWeb extends WebPlugin implements AppLockPlugin {
  async getState(): Promise<AppLockState> {
    return DEFAULT_STATE;
  }

  async acknowledgeWipeNotice(): Promise<{ consumed: boolean }> {
    return { consumed: false };
  }

  async getVaultSnapshot(): Promise<VaultSnapshot> {
    return { unlocked: true, entries: {} };
  }

  async setVaultItems(): Promise<{ ok: boolean }> {
    return { ok: true };
  }

  async clearVaultEntries(): Promise<{ ok: boolean }> {
    return { ok: true };
  }

  async setupPin(): Promise<AppLockState> {
    throw new Error('App lock is only available in the Cypher Log Android app.');
  }

  async changePin(): Promise<AppLockState> {
    throw new Error('App lock is only available in the Cypher Log Android app.');
  }

  async disablePin(): Promise<AppLockState> {
    throw new Error('App lock is only available in the Cypher Log Android app.');
  }

  async setBiometricEnabled(): Promise<AppLockState> {
    throw new Error('Biometric unlock is only available in the Cypher Log Android app.');
  }

  async updateSettings(): Promise<AppLockState> {
    return DEFAULT_STATE;
  }

  async lockNow(): Promise<{ ok: boolean }> {
    return { ok: false };
  }

  async syncTheme(): Promise<{ ok: boolean }> {
    return { ok: true };
  }
}

export const AppLock = registerPlugin<AppLockPlugin>('AppLock', {
  web: () => new AppLockWeb(),
});
