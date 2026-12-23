import { registerPlugin, WebPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { ColorTheme } from '@/contexts/UserPreferencesContext';

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
  imeVisible: boolean;
}

export interface SystemBarsOptions {
  isDark: boolean;
  statusBarColor: string;
  navigationBarColor: string;
  backgroundColor: string;
}

export interface BackButtonEvent {
  canGoBack: boolean;
}

export interface NativeChromePlugin {
  getSafeAreaInsets(): Promise<SafeAreaInsets>;
  setSystemBars(options: SystemBarsOptions): Promise<{ ok: boolean }>;
  minimizeApp(): Promise<{ ok: boolean }>;
  addListener(
    eventName: 'backButton',
    listenerFunc: (event: BackButtonEvent) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'safeAreaInsetsChanged',
    listenerFunc: (insets: SafeAreaInsets) => void,
  ): Promise<PluginListenerHandle>;
}

const ZERO_INSETS: SafeAreaInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  imeVisible: false,
};

class NativeChromeWeb extends WebPlugin implements NativeChromePlugin {
  async getSafeAreaInsets(): Promise<SafeAreaInsets> {
    return ZERO_INSETS;
  }

  async setSystemBars(): Promise<{ ok: boolean }> {
    return { ok: false };
  }

  async minimizeApp(): Promise<{ ok: boolean }> {
    return { ok: false };
  }
}

export const NativeChrome = registerPlugin<NativeChromePlugin>('NativeChrome', {
  web: () => new NativeChromeWeb(),
});

const THEME_CHROME_PALETTE: Record<
  ColorTheme,
  { light: { bg: string; card: string }; dark: { bg: string; card: string } }
> = {
  blue: {
    light: { bg: '#e8ecee', card: '#e3e7e8' },
    dark: { bg: '#0d141c', card: '#141c24' },
  },
  orange: {
    light: { bg: '#eeebe8', card: '#e8e6e3' },
    dark: { bg: '#1c130d', card: '#241b14' },
  },
  green: {
    light: { bg: '#e8eeeb', card: '#e3e8e6' },
    dark: { bg: '#0d1c17', card: '#14241f' },
  },
  red: {
    light: { bg: '#eee8e9', card: '#e8e3e4' },
    dark: { bg: '#1c0d10', card: '#241416' },
  },
  pink: {
    light: { bg: '#ede8ee', card: '#e8e3e8' },
    dark: { bg: '#190d1c', card: '#221424' },
  },
  purple: {
    light: { bg: '#eae8ee', card: '#e5e3e8' },
    dark: { bg: '#120d1c', card: '#191424' },
  },
};

export function resolveThemeChromeColors(
  colorTheme: ColorTheme,
  isDark: boolean,
): SystemBarsOptions {
  const palette = THEME_CHROME_PALETTE[colorTheme] ?? THEME_CHROME_PALETTE.blue;
  const mode = isDark ? palette.dark : palette.light;
  return {
    isDark,
    statusBarColor: mode.card,
    navigationBarColor: mode.card,
    backgroundColor: mode.bg,
  };
}

export function syncDocumentThemeColorMeta(hex: string, doc?: Document): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc) return;

  const existing = targetDoc.querySelectorAll('meta[name="theme-color"]');
  existing.forEach((meta) => {
    meta.setAttribute('content', hex);
  });

  let runtimeMeta = targetDoc.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"][data-cypherlog-runtime="true"]',
  );
  if (!runtimeMeta) {
    runtimeMeta = targetDoc.createElement('meta');
    runtimeMeta.setAttribute('name', 'theme-color');
    runtimeMeta.setAttribute('data-cypherlog-runtime', 'true');
    targetDoc.head.appendChild(runtimeMeta);
  }
  runtimeMeta.setAttribute('content', hex);
}

const SAFE_AREA_VARS = [
  ['top', '--safe-area-top'],
  ['right', '--safe-area-right'],
  ['bottom', '--safe-area-bottom'],
  ['left', '--safe-area-left'],
] as const;

function clampInsetPx(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

export function applySafeAreaCssVars(
  insets: Pick<SafeAreaInsets, 'top' | 'right' | 'bottom' | 'left'>,
  root?: HTMLElement,
): void {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : undefined);
  if (!target) return;

  for (const [key, cssVar] of SAFE_AREA_VARS) {
    target.style.setProperty(cssVar, `${clampInsetPx(insets[key])}px`);
  }
}

export function resetSafeAreaCssVars(root?: HTMLElement): void {
  const target = root ?? (typeof document !== 'undefined' ? document.documentElement : undefined);
  if (!target) return;

  for (const [, cssVar] of SAFE_AREA_VARS) {
    target.style.removeProperty(cssVar);
  }
}

const OVERLAY_SELECTOR =
  '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [data-vaul-drawer][data-state="open"], [role="menu"][data-state="open"], [role="listbox"][data-state="open"]';

export function dismissTopmostOverlay(doc?: Document): boolean {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc) return false;

  const overlays = targetDoc.querySelectorAll(OVERLAY_SELECTOR);
  if (overlays.length === 0) return false;

  const topmost = overlays[overlays.length - 1];
  const escapeEvent = new KeyboardEvent('keydown', {
    key: 'Escape',
    code: 'Escape',
    keyCode: 27,
    which: 27,
    bubbles: true,
    cancelable: true,
  });
  topmost.dispatchEvent(escapeEvent);
  return true;
}
