/** Project tasks on the CypherLog server (SCHEMA §2.15). A task is edited in place. */
import { useMemo } from 'react';

import { useRecordWriter, useServerRecords } from './server/useRecords';
import type { ServerRecord } from '@/lib/api/records';
import { createdAt, fromServerDate, toServerDate } from '@/lib/api/convert';
import type { ProjectTask } from '@/lib/types';

type TaskInput = Omit<ProjectTask, 'id' | 'projectId' | 'pubkey' | 'createdAt'>;

export function toTask(r: ServerRecord): ProjectTask {
  return {
    id: r.id,
    projectId: String(r.project_id),
    description: String(r.description ?? ''),
    isCompleted: !!r.is_completed,
    completedDate: fromServerDate(r.completed_date) || undefined,
    priority: (r.priority ?? undefined) as ProjectTask['priority'],
    dueDate: fromServerDate(r.due_date) || undefined,
    pubkey: r.owner_user_id,
    createdAt: createdAt(r.created_utc),
  };
}

const fields = (d: TaskInput) => ({
  description: d.description.trim(),
  is_completed: !!d.isCompleted,
  completed_date: d.isCompleted ? toServerDate(d.completedDate) : null,
  priority: d.priority ?? null,
  due_date: toServerDate(d.dueDate),
});

export function useProjectTasks(projectId?: string) {
  const q = useServerRecords('task', { filters: { project_id: projectId }, enabled: !!projectId });
  const data = useMemo(() => q.data?.map(toTask), [q.data]);
  return { ...q, data };
}

export function useAllProjectTasks() {
  const q = useServerRecords('task');
  const data = useMemo(() => q.data?.map(toTask), [q.data]);
  return { ...q, data };
}

const today = () => {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
};

export function useProjectTaskActions() {
  const w = useRecordWriter('task');

  const createTask = async (projectId: string, data: TaskInput) => {
    const r = await w.create({ project_id: projectId, ...fields(data) });
    return r.id;
  };

  const updateTask = async (taskId: string, _projectId: string, data: TaskInput) => {
    await w.update(taskId, fields(data));
    return taskId;
  };

  const toggleTaskComplete = async (task: ProjectTask) => {
    const done = !task.isCompleted;
    await w.update(task.id, { is_completed: done, completed_date: done ? toServerDate(today()) : null });
  };

  const deleteTask = async (taskId: string) => {
    await w.remove(taskId);
  };

  return { createTask, updateTask, toggleTaskComplete, deleteTask };
}
