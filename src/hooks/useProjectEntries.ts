/** Project diary entries on the CypherLog server (SCHEMA §2.15). Photos are files with role `photo`. */
import { useMemo } from 'react';

import { useRecordWriter, useServerRecords } from './server/useRecords';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, textOrNull, toServerDate } from '@/lib/api/convert';
import { filesForSave, roleFiles } from '@/lib/api/fileRefs';
import type { ProjectEntry } from '@/lib/types';

type EntryInput = Omit<ProjectEntry, 'id' | 'projectId' | 'pubkey' | 'createdAt'>;

export function toEntry(r: ServerRecord): ProjectEntry {
  return {
    id: r.id,
    projectId: String(r.project_id),
    entryDate: fromServerDate(r.entry_date),
    title: r.title ? String(r.title) : undefined,
    content: String(r.body ?? ''),
    photoUrls: roleFiles(r, 'photo').map((p) => p.url),
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

export function useProjectEntries(projectId?: string) {
  const q = useServerRecords('project_entry', { filters: { project_id: projectId }, enabled: !!projectId });
  const data = useMemo(() => q.data?.map(toEntry), [q.data]);
  return { ...q, data };
}

export function useAllProjectEntries() {
  const q = useServerRecords('project_entry');
  const data = useMemo(() => q.data?.map(toEntry), [q.data]);
  return { ...q, data };
}

export function useProjectEntryActions() {
  const w = useRecordWriter('project_entry');

  const createEntry = async (projectId: string, data: EntryInput) => {
    const r = await w.create(
      { project_id: projectId, entry_date: toServerDate(data.entryDate), title: textOrNull(data.title), body: data.content },
      { files: filesForSave(undefined, { photo: (data.photoUrls ?? []).map((url) => ({ url })) }) },
    );
    return r.id;
  };

  const deleteEntry = async (entryId: string) => {
    await w.remove(entryId);
  };

  return { createEntry, deleteEntry };
}
