/**
 * Rooms and home features: records under the primary property (SCHEMA §2.2, §2.3).
 *
 * Screens still work with names (a room picker lists names). Default names (Bedroom, Chimney, …)
 * are offered but only become records when someone uses or adds them; hiding a default is a
 * per-person display choice kept in preferences.
 */
import { useCallback, useMemo } from 'react';

import { usePrimaryPropertyId, usePropertyRecords } from '@/hooks/useProperty';
import { useRecordWriter, useServerRecords } from './useRecords';
import { useServerSession } from '@/contexts/ServerSessionContext';
import type { ServerRecord } from '@/lib/api/records';

/** The primary property's id, creating a first property (named after the household) if there is none. */
export function useEnsurePrimaryProperty() {
  const primary = usePrimaryPropertyId();
  const props = usePropertyRecords();
  const w = useRecordWriter('property');
  const { household } = useServerSession();
  return useCallback(async (): Promise<string> => {
    if (primary) return primary;
    const fresh = await props.refetch();
    const first = fresh.data?.[0];
    if (first) return first.id;
    const r = await w.create({ name: household?.title || 'Home', is_primary: true });
    return r.id;
  }, [primary, props, w, household]);
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function usePlaceRecords(kind: 'room' | 'feature') {
  const primary = usePrimaryPropertyId();
  return useServerRecords(kind, { filters: primary ? { property_id: primary } : undefined, enabled: !!primary });
}

/** Names ↔ records for rooms or features of the primary property. */
export function usePlaces(kind: 'room' | 'feature', defaults: readonly string[], hidden: string[], hide: (n: string) => void, unhide: (n: string) => void) {
  const { data: records = [] } = usePlaceRecords(kind);
  const w = useRecordWriter(kind);
  const ensureProperty = useEnsurePrimaryProperty();

  const names = useMemo(() => records.map((r) => String(r.name)), [records]);
  const isDefault = useCallback((n: string) => defaults.some((d) => same(d, n)), [defaults]);
  const visibleDefaults = useMemo(() => defaults.filter((d) => !hidden.includes(d) || names.some((n) => same(n, d))), [defaults, hidden, names]);
  const custom = useMemo(() => names.filter((n) => !isDefault(n)), [names, isDefault]);
  const all = useMemo(() => {
    const out = [...visibleDefaults];
    for (const n of names) if (!out.some((o) => same(o, n))) out.push(n);
    return out.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  }, [visibleDefaults, names]);

  const byName = useCallback((n: string): ServerRecord | undefined => records.find((r) => same(String(r.name), n)), [records]);
  const nameOf = useCallback((id: unknown): string => (typeof id === 'string' ? String(records.find((r) => r.id === id)?.name ?? '') : ''), [records]);

  /** The record for a name, created under the primary property if it doesn't exist yet. */
  const ensure = useCallback(
    async (n: string): Promise<string | null> => {
      const name = n.trim();
      if (!name) return null;
      const found = byName(name);
      if (found) return found.id;
      const property_id = await ensureProperty();
      const r = await w.create({ property_id, name, position: records.length });
      return r.id;
    },
    [byName, ensureProperty, w, records.length],
  );

  const add = useCallback(
    (n: string) => {
      if (isDefault(n)) unhide(defaults.find((d) => same(d, n)) ?? n);
      void ensure(n);
    },
    [ensure, isDefault, unhide, defaults],
  );

  const remove = useCallback(
    (n: string) => {
      const r = byName(n);
      if (r) void w.remove(r.id);
      if (isDefault(n)) hide(defaults.find((d) => same(d, n)) ?? n);
    },
    [byName, w, isDefault, hide, defaults],
  );

  return { records, names, all, custom, visibleDefaults, isDefault, byName, nameOf, ensure, add, remove };
}
