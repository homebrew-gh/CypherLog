import { registerPlugin } from '@capacitor/core';

export type QrScanResult =
  | { status: 'ok'; value: string }
  | { status: 'wireguard' }
  | { status: 'cancelled' }
  | { status: 'denied' };

export type HealthProbeStatus =
  | 'ok'
  | 'not_found'
  | 'no_answer'
  | 'cert_untrusted'
  | 'cert_mismatch'
  | 'wrong_app';

export interface HealthProbeResult {
  status: HealthProbeStatus;
  app?: string;
  version?: string;
}

export interface ServerOnboardingPlugin {
  scanQrCode(): Promise<QrScanResult>;
  probeHealth(options: { url: string }): Promise<HealthProbeResult>;
  openSecuritySettings(): Promise<{ ok: boolean }>;
}

export const ServerOnboarding = registerPlugin<ServerOnboardingPlugin>('ServerOnboarding');
