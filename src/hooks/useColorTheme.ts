import { useEffect, useState } from 'react';
import { useUserPreferences, type ColorTheme } from '@/contexts/UserPreferencesContext';
import { useTheme } from '@/hooks/useTheme';
import { isCapacitorAndroid } from '@/lib/capacitor/amberSignerPlugin';
import {
  NativeChrome,
  resolveThemeChromeColors,
  syncDocumentThemeColorMeta,
} from '@/lib/capacitor/nativeChromePlugin';

function readSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Hook to apply the user's color theme preference to the document root
 * and keep browser theme-color / native Android system bars in sync.
 */
export function useApplyColorTheme(): ColorTheme {
  const { preferences } = useUserPreferences();
  const { theme } = useTheme();
  const colorTheme = preferences.colorTheme;
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(readSystemPrefersDark);

  useEffect(() => {
    const root = window.document.documentElement;

    // Remove all existing theme classes
    root.classList.remove(
      'theme-blue',
      'theme-orange',
      'theme-green',
      'theme-red',
      'theme-pink',
      'theme-purple',
    );

    // Add the current theme class
    root.classList.add(`theme-${colorTheme}`);
  }, [colorTheme]);

  useEffect(() => {
    if (theme !== 'system') return;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [theme]);

  const isDark = theme === 'dark' || (theme === 'system' && systemPrefersDark);

  useEffect(() => {
    const chromeColors = resolveThemeChromeColors(colorTheme, isDark);
    syncDocumentThemeColorMeta(chromeColors.statusBarColor);
    if (isCapacitorAndroid()) {
      void NativeChrome.setSystemBars(chromeColors).catch(() => {});
    }
  }, [colorTheme, isDark]);

  return colorTheme;
}
