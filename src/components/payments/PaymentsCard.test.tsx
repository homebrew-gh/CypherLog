/** Payments from FiatLife on a business's and a project's page, and connecting the two. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
const post = vi.fn();
const del = vi.fn();
const upload = vi.fn();
vi.mock('@/lib/api/records', async (original) => ({ ...(await original<object>()), uploadFile: (...a: unknown[]) => upload(...a) }));
vi.mock('@/lib/api/client', async (original) => ({ ...(await original<object>()), api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), delete: (...a: unknown[]) => del(...a) } }));
let role: string | undefined;
vi.mock('@/contexts/ServerSessionContext', () => ({ useServerSession: () => ({ status: 'signed-in', slug: 'home', household: role && { role } }), useHouseholdSlug: () => 'home' }));
let entryCurrency = 'USD';
vi.mock('@/contexts/UserPreferencesContext', () => ({ useUserPreferences: () => ({ preferences: { entryCurrency, displayCurrency: entryCurrency } }) }));

import { ConnectedAppsPanel } from '@/components/settings/ConnectedAppsPanel';
import workspace from '@/components/companies/DesktopCompaniesWorkspace.tsx?raw';
import { PaymentsCard } from './PaymentsCard';

const show = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const PAID = {
  status: 'ok', total: '1190.00', count: 2, first_date: '2026-09-20', budget: null, left: null,
  payments: [
    { id: 'a', date: '2026-12-03', payee: 'Acme Plumbing', amount: '1240.00', pending: true, url: 'https://money.example/app/spending?txn=a' },
    { id: 'b', date: '2026-11-20', payee: 'Acme refund', amount: '-50.00', pending: false, url: null },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  entryCurrency = 'USD';
  role = undefined;
  URL.createObjectURL = () => 'blob:x';
});

describe('the payments section', () => {
  it('lists what was paid, opens a payment in FiatLife, and offers nothing to edit', async () => {
    get.mockResolvedValue(PAID);
    show(<PaymentsCard type="company" id="c1" />);
    const link = await screen.findByRole('link', { name: /Acme Plumbing/ });
    expect(link).toHaveAttribute('href', 'https://money.example/app/spending?txn=a');
    expect(get.mock.calls[0]!.slice(0, 2)).toEqual(['/api/v1/households/home/payments', { ref: 'cypherlog:company:c1' }]);
    expect(screen.getByText('$1,190.00')).toBeInTheDocument();
    expect(screen.getByText(/since Sep 20, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Pending/)).toBeInTheDocument();
    expect(screen.getByText('-$50.00')).toBeInTheDocument();
    expect(screen.getByText(/Links are made and changed in FiatLife/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Budget')).toBeNull();
  });

  it('is a plain section, without a box, in the desktop Companies view', async () => {
    get.mockResolvedValue(PAID);
    const { container } = show(<PaymentsCard type="company" id="c1" flat />);
    expect(await screen.findByRole('link', { name: /Acme Plumbing/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Payments from FiatLife' })).toBeInTheDocument();
    expect(container.querySelector('.bg-card')).toBeNull();
    expect(workspace).toMatch(/<PaymentsCard type="company" id=\{selected\.id\} flat \/>/);
  });

  it('shows a project its budget and what is left, in dollars only', async () => {
    get.mockResolvedValue({ ...PAID, budget: { amount: '1000.00', currency: null }, left: '-190.00' });
    const { unmount } = show(<PaymentsCard type="project" id="p1" />);
    expect(await screen.findByText('$1,000.00')).toBeInTheDocument();
    expect(screen.getByText('Over budget')).toBeInTheDocument();
    expect(screen.getByText('$190.00')).toBeInTheDocument();
    unmount();
    // The household's own currency isn't dollars, and the budget is in it.
    entryCurrency = 'EUR';
    show(<PaymentsCard type="project" id="p1" />);
    expect(await screen.findByText('€1,000.00')).toBeInTheDocument();
    expect(screen.queryByText('Over budget')).toBeNull();
  });

  it('says so when FiatLife is not answering, and stays away when it is not connected', async () => {
    get.mockResolvedValue({ status: 'unavailable' });
    const a = show(<PaymentsCard type="company" id="c1" />);
    expect(await screen.findByText(/FiatLife isn't answering/)).toBeInTheDocument();
    a.unmount();
    get.mockResolvedValue({ status: 'refused' });
    const b = show(<PaymentsCard type="company" id="c1" />);
    expect(await screen.findByText(/no longer accepts/)).toBeInTheDocument();
    b.unmount();
    get.mockResolvedValue({ status: 'not_connected' });
    const c = show(<PaymentsCard type="company" id="c1" />);
    await waitFor(() => expect(get).toHaveBeenCalledTimes(3));
    expect(c.container).toBeEmptyDOMElement();
  });
});

describe('receipts on payments', () => {
  const PIPE = { id: 'r1', name: 'Pipe.pdf', mime: 'application/pdf', bytes: 9, can_remove: true };
  const withReceipts = { ...PAID, payments: [{ ...PAID.payments[0]!, receipts: [PIPE] }, { ...PAID.payments[1]!, receipts: [{ ...PIPE, id: 'r2', name: 'Refund.pdf', can_remove: false }] }], other_receipts: [] };

  it('adds a chosen file to that payment', async () => {
    role = 'contributor';
    get.mockResolvedValue(withReceipts);
    upload.mockResolvedValue({ sha256: 'abc', bytes: 3, mime: 'application/pdf' });
    post.mockResolvedValue({ id: 'r3' });
    show(<PaymentsCard type="company" id="c1" />);
    fireEvent.click(await screen.findByRole('button', { name: /Add receipt for Acme refund/ }));
    fireEvent.change(screen.getByLabelText('Receipt file'), { target: { files: [new File(['pdf'], 'New.pdf', { type: 'application/pdf' })] } });
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/v1/households/home/payments/receipts', { ref: 'cypherlog:company:c1', payment_id: 'b', sha256: 'abc', name: 'New.pdf' }));
    expect(post).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(1));
  });

  it('removes one only after asking, and only where the person may', async () => {
    role = 'contributor';
    get.mockResolvedValue(withReceipts);
    del.mockResolvedValue(undefined);
    show(<PaymentsCard type="project" id="p1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Pipe.pdf' }));
    expect(screen.queryByRole('button', { name: 'Remove Refund.pdf' })).toBeNull();
    expect(del).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(del).toHaveBeenCalledWith('/api/v1/households/home/payments/receipts/r1', { ref: 'cypherlog:project:p1' }));
  });

  it('lets a reader open receipts and not add them', async () => {
    role = 'reader';
    get.mockResolvedValue(withReceipts);
    show(<PaymentsCard type="company" id="c1" />);
    expect(await screen.findByRole('button', { name: 'Refund.pdf' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add receipt/ })).toBeNull();
  });

  it("keeps a person's own receipts in reach when FiatLife can't be asked", async () => {
    for (const status of ['unavailable', 'refused', 'not_connected']) {
      get.mockResolvedValue({ status, other_receipts: [PIPE] });
      const { unmount } = show(<PaymentsCard type="company" id="c1" />);
      expect(await screen.findByRole('button', { name: 'Pipe.pdf' })).toBeInTheDocument();
      unmount();
    }
  });

  it('works with a server from before receipts', async () => {
    role = 'owner';
    get.mockResolvedValue(PAID);
    show(<PaymentsCard type="company" id="c1" />);
    expect(await screen.findByText('Acme refund')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add receipt/ })).toBeNull();
  });
});

describe('connecting FiatLife', () => {
  it('makes a key that only lists names, and keeps the one made in FiatLife', async () => {
    let theirs: object[] = [];
    let ours: object[] = [];
    get.mockImplementation(async (path: string) => (path.includes('peer-tokens') ? { peers: ['fiatlife'], peer_tokens: theirs } : { tokens: ours }));
    post.mockImplementation(async (path: string) => {
      if (path.includes('peer-tokens')) {
        theirs = [{ id: 't1', app: 'fiatlife' }];
        return { id: 't1' };
      }
      ours = [{ id: 'k1', kind: 'peer_app', label: 'FiatLife', scopes: ['peer'], last_used_utc: null }];
      return { token: 'the-new-key' };
    });
    show(<ConnectedAppsPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Make a key for FiatLife' }));
    expect(await screen.findByText('the-new-key')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/api/v1/auth/tokens', { kind: 'peer_app', label: 'FiatLife', scopes: ['peer'], households: ['*'], allowed_visibilities: ['household', 'private'] });
    fireEvent.change(screen.getByLabelText('Key from FiatLife'), { target: { value: ' abc ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    fireEvent.click(await screen.findByRole('button', { name: "Remove FiatLife's key" }));
    expect(post).toHaveBeenCalledWith('/api/v1/me/peer-tokens', { app: 'fiatlife', token: 'abc' });
    await waitFor(() => expect(del).toHaveBeenCalledWith('/api/v1/me/peer-tokens/t1'));
  });

  it('says what to do when the server does not know where FiatLife is', async () => {
    get.mockImplementation(async (path: string) => (path.includes('peer-tokens') ? { peers: [], peer_tokens: [] } : { tokens: [] }));
    show(<ConnectedAppsPanel />);
    expect(await screen.findByText(/doesn't know where FiatLife is/)).toBeInTheDocument();
  });
});
