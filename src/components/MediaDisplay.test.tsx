import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MediaImage } from './MediaDisplay';
import { clearAuthorizedBlobCache } from '@/hooks/server/useAuthorizedUrl';

const authorizedBlobUrlMock = vi.fn<(url: string, signal?: AbortSignal) => Promise<string>>();
const isServerUrlMock = vi.fn<(url: string) => boolean>();
const getSessionTokenMock = vi.fn<() => string | null>();

vi.mock('@/lib/api/client', () => ({
  authorizedBlobUrl: (url: string, signal?: AbortSignal) => authorizedBlobUrlMock(url, signal),
  isServerUrl: (url: string) => isServerUrlMock(url),
}));

vi.mock('@/lib/api/server', () => ({
  getSessionToken: () => getSessionTokenMock(),
}));

const DOG_URL = 'https://cypherlog.local/api/v1/households/home/pets/p1/files/f1#mime=image%2Fjpeg&name=dog.jpg';

describe('MediaImage', () => {
  beforeEach(() => {
    clearAuthorizedBlobCache();
    authorizedBlobUrlMock.mockReset();
    isServerUrlMock.mockReturnValue(true);
    getSessionTokenMock.mockReturnValue('token-abc');
    if (typeof URL.revokeObjectURL !== 'function') {
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: vi.fn(),
        configurable: true,
        writable: true,
      });
    }
  });

  afterEach(() => {
    clearAuthorizedBlobCache();
    vi.restoreAllMocks();
  });

  it('does not render an empty img src or Retry while an Android bearer fetch is pending', async () => {
    let resolveFetch!: (value: string) => void;
    authorizedBlobUrlMock.mockImplementation(
      () => new Promise<string>((resolve) => { resolveFetch = resolve; }),
    );

    const { container } = render(<MediaImage src={DOG_URL} alt="Buddy" showSkeleton={false} />);

    expect(container.querySelector('img')).toBeNull();
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();

    resolveFetch('blob:dog-1');

    const img = await screen.findByRole('img', { name: 'Buddy' });
    expect(img).toHaveAttribute('src', 'blob:dog-1');
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
    expect(authorizedBlobUrlMock).toHaveBeenCalledTimes(1);
  });

  it('reuses the cached blob URL on remount without refetching or flashing Retry', async () => {
    authorizedBlobUrlMock.mockResolvedValue('blob:dog-1');

    const first = render(<MediaImage src={DOG_URL} alt="Buddy" />);
    const firstImg = await screen.findByRole('img', { name: 'Buddy' });
    expect(firstImg).toHaveAttribute('src', 'blob:dog-1');
    first.unmount();

    render(<MediaImage src={DOG_URL} alt="Buddy" />);
    const secondImg = screen.getByRole('img', { name: 'Buddy' });
    expect(secondImg).toHaveAttribute('src', 'blob:dog-1');
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
    expect(authorizedBlobUrlMock).toHaveBeenCalledTimes(1);
  });

  it('retries the authorized server fetch when clicking Retry after a transient failure', async () => {
    authorizedBlobUrlMock
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce('blob:dog-retry');

    render(<MediaImage src={DOG_URL} alt="Buddy" />);

    const retryBtn = await screen.findByRole('button', { name: /retry/i });
    expect(screen.getByText('Image unavailable')).toBeInTheDocument();
    expect(authorizedBlobUrlMock).toHaveBeenCalledTimes(1);

    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Buddy' })).toHaveAttribute('src', 'blob:dog-retry');
    });
    expect(authorizedBlobUrlMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });

  it('renders the provided fallback instead of Retry when fetching fails', async () => {
    authorizedBlobUrlMock.mockRejectedValueOnce(new Error('offline'));

    render(
      <MediaImage
        src={DOG_URL}
        alt="Buddy"
        fallback={<div data-testid="pet-fallback">Fallback Icon</div>}
      />,
    );

    expect(await screen.findByTestId('pet-fallback')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
  });
});
