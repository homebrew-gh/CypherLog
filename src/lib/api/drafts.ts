/** Drafts and agent approval inbox over `/api/v1/households/{slug}/drafts`. */
import { api } from './client';

export interface ServerDraft {
  id: string;
  record_type: string;
  target_id: string | null;
  base_version: number | null;
  content: Record<string, unknown>;
  drafted_by: string | null;
  note: string | null;
  created_utc: string;
  updated_utc: string;
}

export async function listDrafts(
  slug: string,
  filter?: 'agent' | 'importer' | 'any' | 'self',
  signal?: AbortSignal,
): Promise<ServerDraft[]> {
  const res = await api.get<{ drafts: ServerDraft[] }>(
    `/api/v1/households/${encodeURIComponent(slug)}/drafts`,
    filter ? { drafted_by: filter } : undefined,
    signal,
  );
  return res.drafts;
}

export function approveDraft(slug: string, id: string): Promise<Record<string, unknown>> {
  return api.post<Record<string, unknown>>(
    `/api/v1/households/${encodeURIComponent(slug)}/drafts/${encodeURIComponent(id)}/done`,
  );
}

export async function discardDraft(slug: string, id: string): Promise<void> {
  await api.delete(
    `/api/v1/households/${encodeURIComponent(slug)}/drafts/${encodeURIComponent(id)}`,
  );
}
