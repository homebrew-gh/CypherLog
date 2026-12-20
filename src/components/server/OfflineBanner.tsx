import { useCallback, useSyncExternalStore } from 'react';
import { CloudOff } from 'lucide-react';

import { useServerSession } from '@/contexts/ServerSessionContext';
import { onOfflineChange, outbox } from '@/lib/api/offline';

/** Android: says when the app is working from its stored copy, and how many edits wait to be sent. */
export function OfflineBanner() {
  const { offline, slug } = useServerSession();
  const count = useCallback(() => (slug ? outbox(slug).length : 0), [slug]);
  const waiting = useSyncExternalStore(onOfflineChange, count);
  if (!offline && waiting === 0) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 rounded-lg bg-amber-500/10 px-4 py-2 text-sm text-amber-700 dark:text-amber-300">
      <CloudOff className="h-4 w-4" aria-hidden />
      <span>
        {offline ? "Can't reach your server. Showing what's on this device." : 'Sending your changes to the server.'}
        {waiting > 0 && ` ${waiting} change${waiting === 1 ? '' : 's'} waiting to be sent.`}
      </span>
    </div>
  );
}
