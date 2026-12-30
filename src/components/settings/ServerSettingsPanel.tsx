import { useState } from 'react';
import { Server } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ServerSetupFlow } from '@/components/server/ServerSetupFlow';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { getUnsentSummary } from '@/lib/api/offline';

export function ServerSettingsPanel({ onDone }: { onDone?: () => void }) {
  const { serverUrl } = useServerSession();
  const [editing, setEditing] = useState(false);
  const unsent = getUnsentSummary();

  if (editing) {
    return (
      <ServerSetupFlow
        mode="change-server"
        embedded
        onCancel={() => setEditing(false)}
        onDone={() => {
          setEditing(false);
          onDone?.();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border p-4 space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Server className="h-4 w-4 text-primary" />
          Current server address
        </div>
        <p className="font-mono text-xs text-muted-foreground break-all">
          {serverUrl ?? 'Not configured'}
        </p>
        {unsent.count > 0 && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            {unsent.count} unsent change{unsent.count === 1 ? '' : 's'} will be kept when you update
            this address.
          </p>
        )}
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">
        Started with a .local address and added StartTunnel later? Scan or type the new address for
        the same server. Your cached records and unsent changes stay on this phone, and you will be
        asked to sign in again.
      </p>
      <Button type="button" variant="outline" onClick={() => setEditing(true)}>
        Change server address
      </Button>
    </div>
  );
}
