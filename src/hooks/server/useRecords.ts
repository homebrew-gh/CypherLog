/**
 * Server-backed record lists and writes, for every record hook (useAppliances, useVehicles, …).
 *
 * A list is one query per (household, type, filters); writes go through `useRecordWriter`, which
 * sends the version the person last saw (`expected_version`) and refreshes the lists after.
 *
 * Android keeps working without the server (lib/api/offline): a list falls back to its last copy,
 * and a write that can't reach the server is queued and shown at once; `ServerSync` sends it later.
 * A clash with someone else's newer edit, online or on reconnect, becomes a conflict the person
 * settles in the conflict dialog with both versions shown.
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useHouseholdSlug } from '@/contexts/ServerSessionContext';
import { ApiError, ServerUnreachableError } from '@/lib/api/client';
import { addConflict, enqueue, loadSnapshot, PENDING_PREFIX, pendingRecord, saveSnapshot, withPending } from '@/lib/api/offline';
import {
  createRecord,
  deleteRecord,
  getRecord,
  listRecords,
  newClientId,
  restoreRecord,
  updateRecord,
  type CreateInput,
  type FileInput,
  type RecordLink,
  type RecordType,
  type ServerRecord,
  type Visibility,
} from '@/lib/api/records';
import { isNativeApp } from '@/lib/api/server';

type Filters = Record<string, string | number | boolean | undefined>;

export function recordsKey(slug: string | null, t: RecordType, filters?: Filters, includeArchived?: boolean) {
  return ['records', slug, t, filters ?? {}, !!includeArchived] as const;
}

/** Every record of a type (with optional server filters), as the server answers them. */
export function useServerRecords<R extends ServerRecord = ServerRecord>(
  t: RecordType,
  opts: { filters?: Filters; includeArchived?: boolean; enabled?: boolean } = {},
) {
  const slug = useHouseholdSlug();
  const key = recordsKey(slug, t, opts.filters, opts.includeArchived);
  return useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const native = isNativeApp();
      const snapKey = JSON.stringify(key);
      let list: R[];
      try {
        list = await listRecords<R>(slug!, t, { filters: opts.filters, includeArchived: opts.includeArchived, signal });
        if (native) saveSnapshot(snapKey, list);
      } catch (e) {
        const snap = native && e instanceof ServerUnreachableError ? loadSnapshot<R[]>(snapKey) : undefined;
        if (!snap) throw e;
        list = snap;
      }
      return withPending(slug!, t, list, opts.filters) as R[];
    },
    enabled: !!slug && opts.enabled !== false,
    staleTime: 60_000,
  });
}

/** Find a record already in any cached list of its type. */
export function cachedRecord(qc: QueryClient, slug: string | null, t: RecordType, id: string): ServerRecord | undefined {
  for (const [, data] of qc.getQueriesData<ServerRecord[]>({ queryKey: ['records', slug, t] })) {
    const r = data?.find((x) => x.id === id);
    if (r) return r;
  }
  return undefined;
}

export interface WriteOptions {
  visibility?: Visibility;
  files?: FileInput[];
  links?: RecordLink[];
}

/** Whether a failed write should wait in the outbox: Android, and the server out of reach. */
const queueable = (e: unknown) => isNativeApp() && e instanceof ServerUnreachableError;

/** Writes for one record type. Each refreshes every list of the household afterwards. */
export function useRecordWriter(t: RecordType) {
  const slug = useHouseholdSlug();
  const qc = useQueryClient();

  const need = useCallback(() => {
    if (!slug) throw new Error('Not signed in to a household');
    return slug;
  }, [slug]);

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ['records', slug] }), [qc, slug]);

  /** The record as last seen: from a cached list, else read from the server. */
  const current = useCallback(
    async (id: string): Promise<ServerRecord> => cachedRecord(qc, slug, t, id) ?? getRecord(need(), t, id),
    [qc, slug, t, need],
  );

  const create = useCallback(
    async <R extends ServerRecord = ServerRecord>(fields: Record<string, unknown>, o: WriteOptions & Pick<CreateInput, 'externalId'> = {}) => {
      const externalId = o.externalId ?? newClientId();
      try {
        const r = await createRecord<R>(need(), t, { fields, ...o, externalId });
        await refresh();
        return r;
      } catch (e) {
        if (!queueable(e)) throw e;
        const op = enqueue({ slug: need(), t, kind: 'create', recordId: PENDING_PREFIX + crypto.randomUUID(), fields, visibility: o.visibility, files: o.files, links: o.links, externalId });
        await refresh();
        return pendingRecord(op) as R;
      }
    },
    [need, t, refresh],
  );

  const update = useCallback(
    async <R extends ServerRecord = ServerRecord>(id: string, fields: Record<string, unknown>, o: WriteOptions & { expectedVersion?: number } = {}) => {
      const seen = cachedRecord(qc, slug, t, id);
      const queue = async () => {
        enqueue({ slug: need(), t, kind: 'update', recordId: id, fields, visibility: o.visibility, files: o.files, links: o.links, expectedVersion: o.expectedVersion ?? seen?.version, base: seen });
        await refresh();
        return { ...(seen ?? {}), ...fields } as R;
      };
      if (id.startsWith(PENDING_PREFIX)) return queue();
      try {
        const expectedVersion = o.expectedVersion ?? (await current(id)).version;
        const r = await updateRecord<R>(need(), t, id, { expectedVersion, fields, visibility: o.visibility, files: o.files, links: o.links });
        await refresh();
        return r;
      } catch (e) {
        if (queueable(e)) return queue();
        if (e instanceof ApiError && e.isConflict) {
          // Someone saved a newer copy first. Keep this edit and let the person choose.
          const theirs = await getRecord(need(), t, id).catch(() => undefined);
          addConflict(need(), {
            reason: 'clash',
            theirs,
            op: { id: crypto.randomUUID(), slug: need(), t, kind: 'update', recordId: id, fields, visibility: o.visibility, files: o.files, links: o.links, expectedVersion: o.expectedVersion, base: seen, queuedAt: new Date().toISOString() },
          });
          await refresh();
          return (theirs ?? seen) as R;
        }
        throw e;
      }
    },
    [qc, slug, current, need, t, refresh],
  );

  const remove = useCallback(
    async (id: string, hard = false) => {
      try {
        await deleteRecord(need(), t, id, hard);
      } catch (e) {
        if (!queueable(e) && !id.startsWith(PENDING_PREFIX)) throw e;
        enqueue({ slug: need(), t, kind: 'delete', recordId: id, fields: {} });
      }
      await refresh();
    },
    [need, t, refresh],
  );

  const restore = useCallback(
    async (id: string) => {
      const r = await restoreRecord(need(), t, id);
      await refresh();
      return r;
    },
    [need, t, refresh],
  );

  return { create, update, remove, restore, current, refresh, slug };
}
