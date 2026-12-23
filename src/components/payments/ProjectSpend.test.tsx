/** A project's money on Home: what FiatLife says was paid, or the materials bought. Never both added up. */
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('@/lib/api/client', async (original) => ({ ...(await original<object>()), api: { get: (...a: unknown[]) => get(...a) } }));
vi.mock('@/contexts/ServerSessionContext', () => ({ useServerSession: () => ({ status: 'signed-in', slug: 'home' }) }));
vi.mock('@/hooks/useCurrency', () => ({ useCurrency: () => ({ formatForDisplay: (a: string, c = 'EUR') => `${c} ${a}` }) }));

import desktopHome from '@/components/home/DesktopHomeWorkspace.tsx?raw';
import mobileHome from '@/components/home/MobileHomeWorkspace.tsx?raw';
import { ProjectSpend } from './ProjectSpend';

const show = (materials: number, budget: number, label?: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <div data-testid="at"><ProjectSpend projectId="p1" materials={materials} budget={budget} label={label} /></div>
    </QueryClientProvider>,
  );
const reads = (text: string) => waitFor(() => expect(screen.getByTestId('at').textContent).toBe(text));
const paid = (total: string, count: number) => ({ status: 'ok', total, count, payments: [], first_date: null, budget: null, left: null });

beforeEach(() => vi.clearAllMocks());

it('shows what was paid from FiatLife, in dollars, and does not add the materials to it', async () => {
  get.mockResolvedValue(paid('2802.85', 3));
  show(500, 3000);
  await reads('USD 2802.85 paid / EUR 3000.00');
  expect(get.mock.calls[0]!.slice(0, 2)).toEqual(['/api/v1/households/home/payments', { ref: 'cypherlog:project:p1' }]);
});

it('shows the materials bought when no payment is linked, or FiatLife is not connected', async () => {
  get.mockResolvedValue(paid('0.00', 0));
  const a = show(500, 3000);
  await reads('EUR 500.00 / EUR 3000.00');
  a.unmount();
  get.mockResolvedValue({ status: 'not_connected' });
  show(0, 3000);
  await reads('EUR 0.00 / EUR 3000.00');
});

it('never says nothing was spent while FiatLife has not answered', async () => {
  get.mockResolvedValue({ status: 'unavailable' });
  show(0, 3000);
  await waitFor(() => expect(get).toHaveBeenCalled());
  await reads('EUR 3000.00 budget');
});

it('is empty, label and all, with nothing spent and no budget', async () => {
  get.mockResolvedValue({ status: 'not_connected' });
  show(0, 0, 'Budget / Spent');
  await waitFor(() => expect(get).toHaveBeenCalled());
  await reads('');
});

it('is what both Home screens use', () => {
  expect(mobileHome.match(/<ProjectSpend/g)).toHaveLength(1);
  expect(desktopHome.match(/<ProjectSpend/g)).toHaveLength(3);
  expect(mobileHome + desktopHome).not.toMatch(/spentAmount\.toFixed/);
});
