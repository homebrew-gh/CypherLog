import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ColorTheme } from '@/contexts/UserPreferencesContext';
import {
  applySafeAreaCssVars,
  dismissTopmostOverlay,
  resetSafeAreaCssVars,
  resolveThemeChromeColors,
  syncDocumentThemeColorMeta,
} from './nativeChromePlugin';

describe('nativeChromePlugin helpers', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    resetSafeAreaCssVars(document.documentElement);
  });

  describe('resolveThemeChromeColors', () => {
    const allThemes: ColorTheme[] = ['blue', 'orange', 'green', 'red', 'pink', 'purple'];

    it('returns valid light and dark hex chrome colors for all 6 themes', () => {
      for (const colorTheme of allThemes) {
        const light = resolveThemeChromeColors(colorTheme, false);
        const dark = resolveThemeChromeColors(colorTheme, true);

        expect(light.isDark).toBe(false);
        expect(dark.isDark).toBe(true);
        for (const color of [
          light.statusBarColor,
          light.navigationBarColor,
          light.backgroundColor,
          dark.statusBarColor,
          dark.navigationBarColor,
          dark.backgroundColor,
        ]) {
          expect(color).toMatch(/^#[0-9a-f]{6}$/);
        }
        expect(light.backgroundColor).not.toBe(dark.backgroundColor);
      }
    });

    it('uses exact blue and purple chrome values matching index.css', () => {
      expect(resolveThemeChromeColors('blue', true)).toEqual({
        isDark: true,
        statusBarColor: '#141c24',
        navigationBarColor: '#141c24',
        backgroundColor: '#0d141c',
      });
      expect(resolveThemeChromeColors('purple', false)).toEqual({
        isDark: false,
        statusBarColor: '#e5e3e8',
        navigationBarColor: '#e5e3e8',
        backgroundColor: '#eae8ee',
      });
    });
  });

  describe('applySafeAreaCssVars / resetSafeAreaCssVars', () => {
    it('applies inset CSS variables and clamps negative or non-finite values to 0', () => {
      applySafeAreaCssVars(
        { top: 28.5, right: -4, bottom: Number.NaN, left: Number.POSITIVE_INFINITY },
        document.documentElement,
      );

      expect(document.documentElement.style.getPropertyValue('--safe-area-top')).toBe('28.5px');
      expect(document.documentElement.style.getPropertyValue('--safe-area-right')).toBe('0px');
      expect(document.documentElement.style.getPropertyValue('--safe-area-bottom')).toBe('0px');
      expect(document.documentElement.style.getPropertyValue('--safe-area-left')).toBe('0px');

      resetSafeAreaCssVars(document.documentElement);
      expect(document.documentElement.style.getPropertyValue('--safe-area-top')).toBe('');
      expect(document.documentElement.style.getPropertyValue('--safe-area-right')).toBe('');
      expect(document.documentElement.style.getPropertyValue('--safe-area-bottom')).toBe('');
      expect(document.documentElement.style.getPropertyValue('--safe-area-left')).toBe('');
    });
  });

  describe('syncDocumentThemeColorMeta', () => {
    it('updates existing theme-color meta tags and creates one runtime tag without duplicating', () => {
      const existing = document.createElement('meta');
      existing.setAttribute('name', 'theme-color');
      existing.setAttribute('media', '(prefers-color-scheme: light)');
      existing.setAttribute('content', '#8b5cf6');
      document.head.appendChild(existing);

      syncDocumentThemeColorMeta('#141c24', document);
      syncDocumentThemeColorMeta('#e8e6e3', document);

      const metas = document.querySelectorAll('meta[name="theme-color"]');
      expect(metas).toHaveLength(2);
      expect(existing.getAttribute('content')).toBe('#e8e6e3');

      const runtimeMeta = document.querySelector('meta[name="theme-color"][data-cypherlog-runtime="true"]');
      expect(runtimeMeta?.getAttribute('content')).toBe('#e8e6e3');
    });
  });

  describe('dismissTopmostOverlay', () => {
    it('returns false when no overlays are open', () => {
      const closed = document.createElement('div');
      closed.setAttribute('role', 'dialog');
      closed.setAttribute('data-state', 'closed');
      document.body.appendChild(closed);

      expect(dismissTopmostOverlay(document)).toBe(false);
    });

    it('dispatches Escape only on the topmost open overlay and returns true', () => {
      const dialog = document.createElement('div');
      dialog.setAttribute('role', 'dialog');
      dialog.setAttribute('data-state', 'open');
      const dialogHandler = vi.fn();
      dialog.addEventListener('keydown', dialogHandler);

      const menu = document.createElement('div');
      menu.setAttribute('role', 'menu');
      menu.setAttribute('data-state', 'open');
      const menuHandler = vi.fn((event: KeyboardEvent) => {
        expect(event.key).toBe('Escape');
        event.stopPropagation();
      });
      menu.addEventListener('keydown', menuHandler);

      document.body.appendChild(dialog);
      document.body.appendChild(menu);

      expect(dismissTopmostOverlay(document)).toBe(true);
      expect(menuHandler).toHaveBeenCalledTimes(1);
      expect(dialogHandler).not.toHaveBeenCalled();
    });
  });
});
