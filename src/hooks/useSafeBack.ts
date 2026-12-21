import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Navigates back in history when the user arrived via an in-app navigation,
 * or falls back to `fallbackTo` on direct loads/refreshes.
 */
export function useSafeBack(fallbackTo: string) {
  const navigate = useNavigate();

  return useCallback(() => {
    const idx =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof window.history.state.idx === 'number'
        ? window.history.state.idx
        : 0;

    if (idx > 0) {
      navigate(-1);
    } else {
      navigate(fallbackTo);
    }
  }, [navigate, fallbackTo]);
}
