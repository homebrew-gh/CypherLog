/** The Android app draws under the status bar, so what sits at the top of the screen makes room for it. */
import { expect, it } from 'vitest';
import toast from '@/components/ui/toast.tsx?raw';
import index from '@/pages/Index.tsx?raw';
import sidebar from './DesktopSidebar.tsx?raw';

it('every top bar on the main screen clears the status bar, phone and tablet', () => {
  const bars = index.match(/<header[^>]*>/g)!;
  expect(bars).toHaveLength(2);
  for (const bar of bars) expect(bar).toContain('var(--safe-area-top)');
});

it('the side menu clears the status bar and the gesture bar', () => {
  const aside = sidebar.slice(sidebar.indexOf('<aside'), sidebar.indexOf('{/* Brand header */}'));
  expect(aside).toContain('var(--safe-area-top)');
  expect(aside).toContain('var(--safe-area-bottom)');
});

it('messages clear the status bar', () => {
  expect(toast).toContain('pt-[calc(1rem+var(--safe-area-top))]');
});
