/** useProjects - projects on the CypherLog server (SCHEMA §2.14). Contractors are `contractor` links. */
import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { cachedRecord, useRecordWriter, useServerRecords } from './server/useRecords';
import { withLinks } from './server/links';
import { usePrimaryPropertyId } from './useProperty';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, str, textOrNull, toServerDate, toServerMoney } from '@/lib/api/convert';
import type { Project } from '@/lib/types';

type ProjectInput = Omit<Project, 'id' | 'pubkey' | 'createdAt'>;

export function toProject(r: ServerRecord): Project {
  return {
    id: r.id,
    name: String(r.name ?? ''),
    description: str(r.description),
    startDate: fromServerDate(r.start_date),
    status: (str(r.status) ?? 'planning') as Project['status'],
    budget: str(r.budget_amount),
    completionDate: fromServerDate(r.completion_date) || undefined,
    targetCompletionDate: fromServerDate(r.target_date) || undefined,
    companyIds: (r.links ?? []).filter((l) => l.relation === 'contractor' && l.ref.startsWith('cypherlog:company:')).map((l) => l.ref.split(':')[2]),
    notes: str(r.notes),
    isArchived: !!r.is_archived,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

function fields(d: ProjectInput): Record<string, unknown> {
  return {
    name: d.name.trim(),
    description: textOrNull(d.description),
    status: d.status ?? 'planning',
    start_date: toServerDate(d.startDate),
    target_date: toServerDate(d.targetCompletionDate),
    completion_date: toServerDate(d.completionDate),
    budget_amount: toServerMoney(d.budget),
    notes: textOrNull(d.notes),
  };
}

export function useProjects() {
  const q = useServerRecords('project', { includeArchived: true });
  const data = useMemo(() => q.data?.map(toProject), [q.data]);
  return { ...q, data };
}

export function useProjectById(id: string | undefined) {
  const { data } = useProjects();
  return data?.find((p) => p.id === id);
}

export function useProjectActions() {
  const w = useRecordWriter('project');
  const qc = useQueryClient();
  const primaryPropertyId = usePrimaryPropertyId();

  const createProject = async (data: ProjectInput): Promise<string> => {
    const r = await w.create({ property_id: primaryPropertyId ?? null, ...fields(data) }, {
      links: withLinks(undefined, 'contractor', 'company', data.companyIds ?? []),
    });
    return r.id;
  };

  const updateProject = async (id: string, data: ProjectInput) => {
    const existing = cachedRecord(qc, w.slug, 'project', id) ?? (await w.current(id));
    await w.update(id, { ...fields(data), is_archived: !!data.isArchived }, {
      expectedVersion: existing.version,
      links: withLinks(existing, 'contractor', 'company', data.companyIds ?? []),
    });
  };

  const archiveProject = async (id: string, isArchived: boolean) => {
    await w.update(id, { is_archived: isArchived });
  };

  const deleteProject = async (id: string) => {
    await w.remove(id);
  };

  return { createProject, updateProject, deleteProject, archiveProject };
}

export function useArchivedProjects() {
  const { data = [] } = useProjects();
  return data.filter((p) => p.isArchived);
}

export function useActiveProjects() {
  const { data = [] } = useProjects();
  return data.filter((p) => !p.isArchived);
}
