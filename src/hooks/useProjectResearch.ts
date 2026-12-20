/** Project research notes on the CypherLog server (SCHEMA §2.15). Attachments are `document` files. */
import { useMemo } from 'react';

import { useRecordWriter, useServerRecords } from './server/useRecords';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt } from '@/lib/api/convert';
import { filesForSave, roleFiles } from '@/lib/api/fileRefs';
import type { ProjectResearchNote } from '@/lib/types';

type NoteInput = Omit<ProjectResearchNote, 'id' | 'projectId' | 'pubkey' | 'createdAt'>;

export function toResearchNote(r: ServerRecord): ProjectResearchNote {
  const quotes = Array.isArray(r.quotes) ? (r.quotes as unknown[]).map(String) : [];
  const documents = roleFiles(r, 'document').map((d) => ({ url: d.url, name: d.name }));
  return {
    id: r.id,
    projectId: String(r.project_id),
    description: String(r.title ?? ''),
    content: String(r.body ?? ''),
    documents: documents.length ? documents : undefined,
    quotes: quotes.length ? quotes : undefined,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

export function useProjectResearch(projectId?: string) {
  const q = useServerRecords('research_note', { filters: { project_id: projectId }, enabled: !!projectId });
  const data = useMemo(() => q.data?.map(toResearchNote), [q.data]);
  return { ...q, data };
}

export function useAllProjectResearch() {
  const q = useServerRecords('research_note');
  const data = useMemo(() => q.data?.map(toResearchNote), [q.data]);
  return { ...q, data };
}

export function useProjectResearchActions() {
  const w = useRecordWriter('research_note');

  const createNote = async (projectId: string, data: NoteInput) => {
    const r = await w.create(
      { project_id: projectId, title: data.description.trim(), body: data.content, quotes: (data.quotes ?? []).filter((q) => q.trim()) },
      { files: filesForSave(undefined, { document: (data.documents ?? []).map((d) => ({ url: d.url, name: d.name })) }) },
    );
    return r.id;
  };

  const deleteNote = async (noteId: string) => {
    await w.remove(noteId);
  };

  return { createNote, deleteNote };
}
