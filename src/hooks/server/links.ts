import type { RecordLink, ServerRecord } from '@/lib/api/records';

/** The id of the first linked record of `type` with `relation`. */
export function linkedId(r: ServerRecord, relation: string, type: string): string | undefined {
  const l = r.links?.find((x) => x.relation === relation && x.ref.startsWith(`cypherlog:${type}:`));
  return l ? l.ref.split(':')[2] : undefined;
}

/** `existing`'s links with every `relation` link replaced by links to `ids` of `type`. */
export function withLinks(existing: ServerRecord | undefined, relation: string, type: string, ids: (string | undefined)[]): RecordLink[] {
  const kept = (existing?.links ?? []).filter((l) => l.relation !== relation);
  return [...kept, ...ids.filter((i): i is string => !!i).map((id) => ({ ref: `cypherlog:${type}:${id}`, relation }))];
}
