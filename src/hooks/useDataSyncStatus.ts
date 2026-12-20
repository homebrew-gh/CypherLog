/**
 * Whether the household's records have loaded from the server. (The relay-era version, which
 * tracked relay sync per category, is in src/legacy/hooks/useDataSyncStatus.ts.)
 *
 * Each list loads on its own, so screens show their own loading state; this only says whether
 * any record list is still on its way.
 */
import { useCallback } from 'react';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';

const CATEGORIES = [
  'appliances', 'vehicles', 'maintenance', 'companies', 'companyWorkLogs', 'warranties',
  'completions', 'pets', 'projects', 'projectEntries', 'projectTasks', 'projectMaterials', 'projectResearch',
  'properties', 'vetVisits',
] as const;

type Categories = Record<(typeof CATEGORIES)[number], { synced: boolean; count: number }>;

export function useDataSyncStatus() {
  const qc = useQueryClient();
  const fetching = useIsFetching({ queryKey: ['records'] });
  const synced = fetching === 0;
  const categories = Object.fromEntries(CATEGORIES.map((c) => [c, { synced, count: 0 }])) as Categories;

  const refetchFromRelays = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ['records'] });
  }, [qc]);

  return {
    isSyncing: !synced,
    isSynced: synced,
    hasAnyData: true,
    cacheChecked: true,
    hasCachedData: true,
    categories,
    refetchFromRelays,
    isFetchingRelayData: !synced,
  };
}

export function useIsInitialSyncing() {
  const { isSyncing, isSynced } = useDataSyncStatus();
  return isSyncing && !isSynced;
}
