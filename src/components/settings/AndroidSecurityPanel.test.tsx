import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppLockState } from '@/lib/capacitor/appLockPlugin';

const baseState: AppLockState = {
  pinEnabled: false,
  unlocked: true,
  biometricEnabled: false,
  biometricAvailable: true,
  lockTimeoutSeconds: 60,
  screenPrivacy: false,
  maxFailedAttempts: 10,
  failedAttempts: 0,
  cooldownRemainingMs: 0,
  wipedByFailedAttempts: false,
};

const getStateMock = vi.fn<() => Promise<AppLockState>>();
const setupPinMock = vi.fn();
const changePinMock = vi.fn();
const disablePinMock = vi.fn();
const setBiometricEnabledMock = vi.fn();
const updateSettingsMock = vi.fn();
const lockNowMock = vi.fn(async () => ({ ok: true }));
const toastMock = vi.fn();

vi.mock('@/hooks/useToast', () => ({
  toast: (...args: unknown[]) => toastMock(...args),
}));

vi.mock('@/lib/capacitor/appLockPlugin', () => ({
  AppLock: {
    getState: () => getStateMock(),
    setupPin: (input: unknown) => setupPinMock(input),
    changePin: (input: unknown) => changePinMock(input),
    disablePin: (input: unknown) => disablePinMock(input),
    setBiometricEnabled: (input: unknown) => setBiometricEnabledMock(input),
    updateSettings: (input: unknown) => updateSettingsMock(input),
    lockNow: () => lockNowMock(),
  },
}));

import { AndroidSecurityPanel } from './AndroidSecurityPanel';

describe('AndroidSecurityPanel', () => {
  beforeEach(() => {
    getStateMock.mockReset();
    setupPinMock.mockReset();
    changePinMock.mockReset();
    disablePinMock.mockReset();
    setBiometricEnabledMock.mockReset();
    updateSettingsMock.mockReset();
    lockNowMock.mockClear();
    toastMock.mockReset();
  });

  it('validates PIN mismatch and enables PIN lock when valid', async () => {
    getStateMock.mockResolvedValue({ ...baseState });
    setupPinMock.mockResolvedValue({
      ...baseState,
      pinEnabled: true,
      screenPrivacy: true,
    });

    render(<AndroidSecurityPanel />);
    expect(await screen.findByText('Device-Encrypted (No PIN)')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('New PIN'), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText('Confirm PIN'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /enable pin lock/i }));

    expect(setupPinMock).not.toHaveBeenCalled();
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'PINs do not match', variant: 'destructive' }),
    );

    fireEvent.change(screen.getByLabelText('Confirm PIN'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /enable pin lock/i }));

    await waitFor(() => {
      expect(setupPinMock).toHaveBeenCalledWith({ pin: '123456' });
    });
    expect(await screen.findByText('PIN-Encrypted Vault Active')).toBeInTheDocument();
  });

  it('supports Lock now, Change PIN, Disable PIN, and security switches when PIN is enabled', async () => {
    const enabledState: AppLockState = {
      ...baseState,
      pinEnabled: true,
      screenPrivacy: true,
    };
    getStateMock.mockResolvedValue(enabledState);
    setBiometricEnabledMock.mockResolvedValue({ ...enabledState, biometricEnabled: true });
    updateSettingsMock.mockResolvedValue({ ...enabledState, screenPrivacy: false });
    changePinMock.mockResolvedValue(enabledState);
    disablePinMock.mockResolvedValue({ ...baseState, pinEnabled: false, screenPrivacy: false });

    render(<AndroidSecurityPanel />);
    expect(await screen.findByText('PIN-Encrypted Vault Active')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /lock now/i }));
    await waitFor(() => expect(lockNowMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByLabelText(/biometric unlock/i));
    await waitFor(() => expect(setBiometricEnabledMock).toHaveBeenCalledWith({ enabled: true }));

    fireEvent.click(screen.getByLabelText(/hide app preview/i));
    await waitFor(() => expect(updateSettingsMock).toHaveBeenCalledWith({ screenPrivacy: false }));

    fireEvent.click(screen.getByRole('button', { name: /change pin/i }));
    fireEvent.change(screen.getByLabelText('Current PIN'), { target: { value: '123456' } });
    fireEvent.change(screen.getByLabelText('New PIN'), { target: { value: '654321' } });
    fireEvent.change(screen.getByLabelText('Confirm new PIN'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /save new pin/i }));
    await waitFor(() =>
      expect(changePinMock).toHaveBeenCalledWith({ currentPin: '123456', newPin: '654321' }),
    );

    fireEvent.click(screen.getByRole('button', { name: /turn off pin/i }));
    fireEvent.change(screen.getByLabelText('Current PIN'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /disable pin/i }));
    await waitFor(() => expect(disablePinMock).toHaveBeenCalledWith({ currentPin: '654321' }));
    expect(await screen.findByText('Device-Encrypted (No PIN)')).toBeInTheDocument();
  });
});
