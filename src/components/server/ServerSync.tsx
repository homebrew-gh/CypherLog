/**
 * Keeps the app in step with the server while someone is signed in:
 *
 * - the change feed: another device's edits refresh the lists that show them;
 * - the outbox (Android): edits made offline are sent on reconnect, in order, with the version
 *   they were made against;
 * - conflicts: an edit the server wouldn't take as it stood is shown beside the server's copy, and
 *   the person keeps one. Until then it stays stored on the device.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { api, ApiError, ServerUnreachableError } from '@/lib/api/client';
import {
  addConflict,
  conflicts as readConflicts,
  dropConflict,
  dropOp,
  onOfflineChange,
  outbox,
  PENDING_PREFIX,
  resolvePendingId,
  type Conflict,
} from '@/lib/api/offline';
import { createRecord, deleteRecord, getRecord, updateRecord, type ServerRecord } from '@/lib/api/records';
import { isNativeApp } from '@/lib/api/server';
import { AndroidReminderSync } from '@/hooks/useAndroidReminderSync';
import { logger } from '@/lib/logger';

const FEED_EVERY_MS = 20_000;

interface ChangePage {
  changed: { ref: string }[];
  removed: { ref: string }[];
  next_cursor: string;
  more: boolean;
}

const typeOfRef = (ref: string) => ref.split(':')[1];

/** Send queued edits in order. Stops at the first one the server can't be reached for. */
async function flushOutbox(slug: string): Promise<boolean> {
  for (const op of outbox(slug)) {
    try {
      if (op.kind === 'create') {
        const r = await createRecord(slug, op.t, { fields: op.fields, visibility: op.visibility, files: op.files, links: op.links, externalId: op.externalId });
        dropOp(slug, op.id);
        resolvePendingId(slug, op.recordId, r.id);
      } else if (op.recordId.startsWith(PENDING_PREFIX)) {
        dropOp(slug, op.id); // its create never reached the server and is gone with it
      } else if (op.kind === 'update') {
        const expectedVersion = op.expectedVersion ?? (await getRecord(slug, op.t, op.recordId)).version;
        await updateRecord(slug, op.t, op.recordId, { expectedVersion, fields: op.fields, visibility: op.visibility, files: op.files, links: op.links });
        dropOp(slug, op.id);
      } else {
        await deleteRecord(slug, op.t, op.recordId).catch((e) => {
          if (!(e instanceof ApiError && e.isNotFound)) throw e;
        });
        dropOp(slug, op.id);
      }
    } catch (e) {
      if (e instanceof ServerUnreachableError) return false;
      const clash = e instanceof ApiError && e.isConflict && op.kind === 'update';
      const theirs = clash ? await getRecord(slug, op.t, op.recordId).catch(() => undefined) : undefined;
      addConflict(slug, { op, reason: clash ? 'clash' : 'rejected', theirs, message: e instanceof Error ? e.message : String(e) });
      dropOp(slug, op.id);
    }
  }
  return true;
}

function useOfflineStore<T>(read: () => T): T {
  const cache = useRef<{ json: string; value: T } | null>(null);
  const snapshot = useCallback(() => {
    const value = read();
    const json = JSON.stringify(value);
    if (!cache.current || cache.current.json !== json) cache.current = { json, value };
    return cache.current.value;
  }, [read]);
  return useSyncExternalStore(onOfflineChange, snapshot);
}

export function ServerSync() {
  const { status, slug, pendingAccountSwitch, confirmDropUnsentAndSwitch, cancelAccountSwitch } = useServerSession();
  const qc = useQueryClient();
  const active = status === 'signed-in' && !!slug && !pendingAccountSwitch;
  const cursor = useRef<{ slug: string; value: string } | null>(null);
  const busy = useRef(false);

  const tick = useCallback(async () => {
    if (!active || !slug || busy.current || document.visibilityState === 'hidden') return;
    busy.current = true;
    try {
      const pending = outbox(slug).length > 0;
      if (pending && (await flushOutbox(slug))) await qc.invalidateQueries({ queryKey: ['records', slug] });

      if (cursor.current?.slug !== slug) {
        const first = await api.get<ChangePage>(`/api/v1/households/${encodeURIComponent(slug)}/changes`, { start: 'now' });
        cursor.current = { slug, value: first.next_cursor };
        return;
      }
      const types = new Set<string>();
      let more = true;
      while (more) {
        const page = await api.get<ChangePage>(`/api/v1/households/${encodeURIComponent(slug)}/changes`, { cursor: cursor.current.value });
        for (const c of [...page.changed, ...page.removed]) types.add(typeOfRef(c.ref));
        cursor.current = { slug, value: page.next_cursor };
        more = page.more;
      }
      for (const t of types) await qc.invalidateQueries({ queryKey: ['records', slug, t] });
    } catch (e) {
      if (e instanceof ApiError && e.isResync) {
        cursor.current = null;
        await qc.invalidateQueries({ queryKey: ['records', slug] });
      } else if (!(e instanceof ServerUnreachableError)) {
        logger.warn('[ServerSync]', e);
      }
    } finally {
      busy.current = false;
    }
  }, [active, slug, qc]);

  useEffect(() => {
    if (!active) return;
    void tick();
    const timer = window.setInterval(() => void tick(), FEED_EVERY_MS);
    const now = () => void tick();
    window.addEventListener('online', now);
    window.addEventListener('focus', now);
    document.addEventListener('visibilitychange', now);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', now);
      window.removeEventListener('focus', now);
      document.removeEventListener('visibilitychange', now);
    };
  }, [active, tick]);

  const readSlugConflicts = useCallback(() => (slug ? readConflicts(slug) : []), [slug]);
  const list = useOfflineStore(readSlugConflicts);
  const showAndroidReminderSync = isNativeApp() && active;
  const showConflictDialog = active && !!slug && list.length > 0;
  if (!pendingAccountSwitch && !showAndroidReminderSync && !showConflictDialog) return null;
  return (
    <>
      {pendingAccountSwitch && (
        <AccountSwitchDialog
          previousUsername={pendingAccountSwitch.previousUsername}
          unsentCount={pendingAccountSwitch.unsentCount}
          onKeep={cancelAccountSwitch}
          onDrop={confirmDropUnsentAndSwitch}
        />
      )}
      {showAndroidReminderSync && <AndroidReminderSync />}
      {showConflictDialog && <ConflictDialog slug={slug} conflict={list[0]} remaining={list.length} />}
    </>
  );
}

function AccountSwitchDialog({
  previousUsername,
  unsentCount,
  onKeep,
  onDrop,
}: {
  previousUsername: string | null;
  unsentCount: number;
  onKeep: () => Promise<void>;
  onDrop: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<'keep' | 'drop' | null>(null);
  const who = previousUsername ? `@${previousUsername}` : 'the previous account';
  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent
        className="max-w-md"
        hideCloseButton
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Unsent changes on this phone</DialogTitle>
          <DialogDescription>
            {who} has {unsentCount} unsent change{unsentCount === 1 ? '' : 's'} waiting on this phone.
            Continuing as a different account drops them.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            disabled={busy !== null}
            onClick={() => {
              setBusy('keep');
              void onKeep().finally(() => setBusy(null));
            }}
          >
            Sign out and keep changes
          </Button>
          <Button
            variant="destructive"
            disabled={busy !== null}
            onClick={() => {
              setBusy('drop');
              void onDrop().finally(() => setBusy(null));
            }}
          >
            Drop unsent changes and continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---- conflict dialog --------------------------------------------------------------------------

const HIDDEN = new Set(['expected_version', 'external_id']);

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

const label = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/, (c) => c.toUpperCase());

function ConflictDialog({ slug, conflict, remaining }: { slug: string; conflict: Conflict; remaining: number }) {
  const qc = useQueryClient();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { op, theirs } = conflict;
  const name = String(theirs?.name ?? op.base?.name ?? op.fields.name ?? op.fields.description ?? op.t.replace(/_/g, ' '));

  const rows = useMemo(
    () =>
      Object.keys(op.fields)
        .filter((k) => !HIDDEN.has(k))
        .map((k) => ({ k, mine: op.fields[k], theirs: theirs?.[k], before: op.base?.[k] }))
        .filter((r) => !theirs || show(r.mine) !== show(r.theirs)),
    [op, theirs],
  );

  const finish = async () => {
    dropConflict(slug, conflict.id);
    await qc.invalidateQueries({ queryKey: ['records', slug] });
  };

  const keepMine = async () => {
    setWorking(true);
    setError(null);
    try {
      if (op.kind === 'create') {
        await createRecord(slug, op.t, { fields: op.fields, visibility: op.visibility, files: op.files, links: op.links, externalId: op.externalId });
      } else if (op.kind === 'update') {
        const now: ServerRecord = await getRecord(slug, op.t, op.recordId);
        await updateRecord(slug, op.t, op.recordId, { expectedVersion: now.version, fields: op.fields, visibility: op.visibility, files: op.files, links: op.links });
      } else {
        await deleteRecord(slug, op.t, op.recordId);
      }
      await finish();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Dialog open onOpenChange={() => {}}>
      <DialogContent className="max-w-2xl" hideCloseButton onEscapeKeyDown={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{conflict.reason === 'clash' ? `“${name}” was changed somewhere else` : `The server didn't take a change to “${name}”`}</DialogTitle>
          <DialogDescription>
            {conflict.reason === 'clash'
              ? 'Someone saved a newer copy before your edit arrived. Choose which copy to keep. Nothing is lost until you choose.'
              : `Your ${op.kind} was refused${conflict.message ? ` (${conflict.message})` : ''}. You can try it again or discard it.`}
            {remaining > 1 && ` ${remaining - 1} more after this one.`}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[50vh] rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-2 font-medium">Field</th>
                <th className="p-2 font-medium">Your copy</th>
                {conflict.reason === 'clash' && <th className="p-2 font-medium">Server's copy</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.k} className="border-t align-top">
                  <td className="p-2 text-muted-foreground">{label(r.k)}</td>
                  <td className="p-2 break-words">{show(r.mine)}</td>
                  {conflict.reason === 'clash' && <td className="p-2 break-words">{show(r.theirs)}</td>}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={3} className="p-3 text-muted-foreground">
                    {op.kind === 'delete' ? 'You deleted this record.' : 'The two copies show the same values for the fields you changed.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollArea>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" disabled={working} onClick={() => void finish()}>
            {conflict.reason === 'clash' ? "Keep the server's copy" : 'Discard my change'}
          </Button>
          <Button disabled={working} onClick={() => void keepMine()}>
            {conflict.reason === 'clash' ? 'Keep my copy' : 'Try again'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
