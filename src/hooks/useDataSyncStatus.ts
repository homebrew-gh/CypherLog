/**
 * Whether the household's records have loaded from the server.
 *
 * Each list loads on its own, so screens show their own loading state; this only says whether
 * any record list is still on its way.
 */
import { useIsFetching } from '@tanstack/react-query';

const CATEGORIES = [
  'appliances', 'vehicles', 'maintenance', 'companies', 'companyWorkLogs', 'warranties',
  'completions', 'pets', 'projects', 'projectEntries', 'projectTasks', 'projectMaterials', 'projectResearch',
  'properties', 'vetVisits', 'utilityReadings',
] as const;

type Categories = Record<(typeof CATEGORIES)[number], { synced: boolean; count: number }>;

export function useDataSyncStatus() {
  const fetching = useIsFetching({ queryKey: ['records'] });
  const synced = fetching === 0;
  const categories = Object.fromEntries(CATEGORIES.map((c) => [c, { synced, count: 0 }])) as Categories;

  return {
    isSyncing: !synced,
    isSynced: synced,
    categories,
  };
}
