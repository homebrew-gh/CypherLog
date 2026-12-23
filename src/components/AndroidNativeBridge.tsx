import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { PluginListenerHandle } from '@capacitor/core';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useTabPreferences } from '@/hooks/useTabPreferences';
import { isCapacitorAndroid } from '@/lib/capacitor/amberSignerPlugin';
import {
  applySafeAreaCssVars,
  dismissTopmostOverlay,
  NativeChrome,
  resetSafeAreaCssVars,
} from '@/lib/capacitor/nativeChromePlugin';

/**
 * Mounts native Android Capacitor listeners for safe-area insets and
 * hardware/gesture back-button navigation. No-op on web and desktop.
 */
export function AndroidNativeBridge() {
  const location = useLocation();
  const navigate = useNavigate();
  const { preferences, setActiveTab } = useTabPreferences();
  const session = useServerSession();
  const ready = session.status === 'signed-in' && !!session.household;

  const locationRef = useRef(location);
  const navigateRef = useRef(navigate);
  const activeTabRef = useRef(preferences.activeTab);
  const setActiveTabRef = useRef(setActiveTab);
  const readyRef = useRef(ready);

  locationRef.current = location;
  navigateRef.current = navigate;
  activeTabRef.current = preferences.activeTab;
  setActiveTabRef.current = setActiveTab;
  readyRef.current = ready;

  useEffect(() => {
    if (!isCapacitorAndroid()) return;

    let cancelled = false;
    const handles: PluginListenerHandle[] = [];
    const root = document.documentElement;
    root.dataset.capacitorAndroid = 'true';

    const trackHandle = (promise: Promise<PluginListenerHandle>) => {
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

    void NativeChrome.getSafeAreaInsets()
      .then((insets) => {
        if (!cancelled) {
          applySafeAreaCssVars(insets);
        }
      })
      .catch(() => {});

    trackHandle(
      NativeChrome.addListener('safeAreaInsetsChanged', (insets) => {
        if (!cancelled) {
          applySafeAreaCssVars(insets);
        }
      }),
    );

    trackHandle(
      NativeChrome.addListener('backButton', () => {
        if (dismissTopmostOverlay()) {
          return;
        }

        if (locationRef.current.pathname !== '/') {
          const idx =
            typeof window !== 'undefined' &&
            window.history.state &&
            typeof window.history.state.idx === 'number'
              ? window.history.state.idx
              : 0;

          if (idx > 0) {
            navigateRef.current(-1);
          } else {
            navigateRef.current('/', { replace: true });
          }
          return;
        }

        if (readyRef.current && activeTabRef.current !== 'home') {
          setActiveTabRef.current('home');
          return;
        }

        void NativeChrome.minimizeApp().catch(() => {});
      }),
    );

    return () => {
      cancelled = true;
      for (const handle of handles) {
        void handle.remove();
      }
      delete root.dataset.capacitorAndroid;
      resetSafeAreaCssVars();
    };
  }, []);

  return null;
}
