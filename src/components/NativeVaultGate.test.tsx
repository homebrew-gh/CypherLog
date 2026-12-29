import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const listeners = new Map<string, (data?: unknown) => void>();
const nativeFlag = { value: true };
const hydrateMock = vi.fn<() => Promise<{ unlocked: boolean }>>();
const purgeMock = vi.fn();
const toastMock = vi.fn();
const getStateMock = vi.fn();
const acknowledgeWipeMock = vi.fn(async () => ({ consumed: true }));
const syncThemeMock = vi.fn(async (_arg: unknown) => ({ ok: true }));

vi.mock('@/lib/api/server', () => ({
  isNativeApp: () => nativeFlag.value,
}));

vi.mock('@/lib/api/nativeVault', () => ({
  hydrateNativeVault: () => hydrateMock(),
  purgeInMemoryVault: () => purgeMock(),
}));

vi.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'dark', setTheme: vi.fn() }),
}));

vi.mock('@/hooks/useToast', () => ({
  toast: (...args: unknown[]) => toastMock(...args),
}));

vi.mock('@/lib/capacitor/appLockPlugin', () => ({
  AppLock: {
    getState: () => getStateMock(),
    acknowledgeWipeNotice: () => acknowledgeWipeMock(),
    syncTheme: (arg: unknown) => syncThemeMock(arg),
    addListener: async (event: string, cb: (data?: unknown) => void) => {
      listeners.set(event, cb);
      return {
        remove: async () => {
          listeners.delete(event);
        },
      };
    },
  },
}));

import { NativeVaultGate } from './NativeVaultGate';

function renderGate(qc = new QueryClient()) {
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <NativeVaultGate>
          <div data-testid="protected-app">Protected Content</div>
        </NativeVaultGate>
      </QueryClientProvider>,
    ),
  };
}

describe('NativeVaultGate', () => {
  beforeEach(() => {
    nativeFlag.value = true;
    listeners.clear();
    hydrateMock.mockReset();
    purgeMock.mockReset();
    toastMock.mockReset();
    getStateMock.mockReset();
    acknowledgeWipeMock.mockClear();
    syncThemeMock.mockClear();
    getStateMock.mockResolvedValue({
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
    });
  });

  it('renders children synchronously on web without calling AppLock', () => {
    nativeFlag.value = false;
    renderGate();
    expect(screen.getByTestId('protected-app')).toBeInTheDocument();
    expect(hydrateMock).not.toHaveBeenCalled();
  });

  it('keeps children unmounted while locked and mounts after vaultUnlocked', async () => {
    hydrateMock.mockResolvedValueOnce({ unlocked: false });
    renderGate();

    await waitFor(() => {
      expect(hydrateMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId('protected-app')).toBeNull();

    hydrateMock.mockResolvedValueOnce({ unlocked: true });
    await act(async () => {
      listeners.get('vaultUnlocked')?.();
    });

    expect(await screen.findByTestId('protected-app')).toBeInTheDocument();
  });

  it('purges in-memory caches and clears React Query on vaultLocked', async () => {
    hydrateMock.mockResolvedValue({ unlocked: true });
    const qc = new QueryClient();
    qc.setQueryData(['records', 'home'], [{ id: '1' }]);
    renderGate(qc);

    expect(await screen.findByTestId('protected-app')).toBeInTheDocument();
    expect(qc.getQueryData(['records', 'home'])).toBeDefined();

    await act(async () => {
      listeners.get('vaultLocked')?.();
    });

    expect(screen.queryByTestId('protected-app')).toBeNull();
    expect(purgeMock).toHaveBeenCalledTimes(1);
    expect(qc.getQueryData(['records', 'home'])).toBeUndefined();
  });

  it('shows a wipe notice toast after failed-attempt wipe recovery', async () => {
    hydrateMock.mockResolvedValue({ unlocked: true });
    getStateMock.mockResolvedValue({
      pinEnabled: false,
      unlocked: true,
      biometricEnabled: false,
      biometricAvailable: false,
      lockTimeoutSeconds: 60,
      screenPrivacy: false,
      maxFailedAttempts: 10,
      failedAttempts: 0,
      cooldownRemainingMs: 0,
      wipedByFailedAttempts: true,
    });

    renderGate();
    expect(await screen.findByTestId('protected-app')).toBeInTheDocument();
    expect(acknowledgeWipeMock).toHaveBeenCalledTimes(1);
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Local data wiped',
        variant: 'destructive',
      }),
    );
  });
});
