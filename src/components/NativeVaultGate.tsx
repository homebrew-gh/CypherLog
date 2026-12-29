import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { PluginListenerHandle } from '@capacitor/core';

import { useTheme } from '@/hooks/useTheme';
import { toast } from '@/hooks/useToast';
import { hydrateNativeVault, purgeInMemoryVault } from '@/lib/api/nativeVault';
import { isNativeApp } from '@/lib/api/server';
import { AppLock } from '@/lib/capacitor/appLockPlugin';

type GateStatus = 'hydrating' | 'locked' | 'unlocked';

function resolveIsDark(theme: string): boolean {
  if (theme === 'dark') return true;
  if (theme === 'light') return false;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Gates the signed-in session provider behind Android encrypted vault hydration.
 * Keeps children unmounted and caches purged whenever the native PIN vault is locked.
 * Synchronous pass-through on web.
 */
export function NativeVaultGate({ children }: { children: ReactNode }) {
  const native = isNativeApp();
  const qc = useQueryClient();
  const { theme } = useTheme();
  const [status, setStatus] = useState<GateStatus>(() => (native ? 'hydrating' : 'unlocked'));
  const [generation, setGeneration] = useState(0);
  const wipedNoticePendingRef = useRef(false);

  useEffect(() => {
    if (!native) return;
    void AppLock.syncTheme({ isDark: resolveIsDark(theme) }).catch(() => {});
  }, [native, theme]);

  useEffect(() => {
    if (!native) return;

    let cancelled = false;
    const handles: PluginListenerHandle[] = [];

    const checkWipeNotice = async () => {
      try {
        const state = await AppLock.getState();
        if (state.wipedByFailedAttempts) {
          wipedNoticePendingRef.current = true;
          await AppLock.acknowledgeWipeNotice().catch(() => {});
        }
      } catch {
        // Ignore unavailable native state in tests or early boot.
      }
    };

    const hydrateAndOpen = async () => {
      try {
        const result = await hydrateNativeVault();
        if (cancelled) return;
        if (!result.unlocked) {
          setStatus('locked');
          return;
        }
        await checkWipeNotice();
        if (cancelled) return;
        setGeneration((g) => g + 1);
        setStatus('unlocked');
      } catch {
        if (!cancelled) {
          setStatus('locked');
        }
      }
    };

    const track = (promise: Promise<PluginListenerHandle>) => {
      void promise
        .then((handle) => {
          if (cancelled) {
            void handle.remove();
          } else {
            handles.push(handle);
          }
        })
        .catch(() => {});
    };

    track(
      AppLock.addListener('vaultLocked', () => {
        if (cancelled) return;
        purgeInMemoryVault();
        qc.clear();
        setStatus('locked');
      }),
    );

    track(
      AppLock.addListener('vaultUnlocked', () => {
        if (cancelled) return;
        void hydrateAndOpen();
      }),
    );

    track(
      AppLock.addListener('vaultWiped', (data) => {
        if (cancelled) return;
        purgeInMemoryVault();
        qc.clear();
        if (data?.triggeredByFailedAttempts) {
          wipedNoticePendingRef.current = true;
        }
        void hydrateAndOpen();
      }),
    );

    void hydrateAndOpen();

    return () => {
      cancelled = true;
      for (const handle of handles) {
        void handle.remove();
      }
    };
  }, [native, qc]);

  useEffect(() => {
    if (!native || status !== 'unlocked' || !wipedNoticePendingRef.current) return;
    wipedNoticePendingRef.current = false;
    toast({
      title: 'Local data wiped',
      description:
        'Too many failed PIN attempts cleared your local session and offline cache on this phone. Sign in again to restore access from your server.',
      variant: 'destructive',
    });
  }, [native, status, generation]);

  if (!native) {
    return <>{children}</>;
  }

  if (status !== 'unlocked') {
    return null;
  }

  return <div key={generation} className="contents">{children}</div>;
}
