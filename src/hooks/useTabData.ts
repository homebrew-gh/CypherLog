import { useAppliances } from './useAppliances';
import { useMaintenance } from './useMaintenance';
import { useVehicles } from './useVehicles';
import { useCompanies } from './useCompanies';
import { useWarranties } from './useWarranties';
import { usePets } from './usePets';
import { useProjects } from './useProjects';
import { useUtilityReadings } from './useUtilityReadings';
import type { TabId } from '@/contexts/UserPreferencesContext';

export interface TabDataInfo {
  hasData: boolean;
  count: number;
  itemName: string; // singular
  itemNamePlural: string; // plural
}

/**
 * Hook to check if a tab has data that would prevent deletion
 */
export function useTabData(tabId: TabId): TabDataInfo {
  const { data: appliances = [] } = useAppliances();
  const { data: maintenance = [] } = useMaintenance();
  const { data: vehicles = [] } = useVehicles();
  const { data: companies = [] } = useCompanies();
  const { data: warranties = [] } = useWarranties();
  const { data: pets = [] } = usePets();
  const { data: projects = [] } = useProjects();
  const { data: utilityReadings = [] } = useUtilityReadings();

  switch (tabId) {
    case 'appliances':
      return {
        hasData: appliances.length > 0,
        count: appliances.length,
        itemName: 'appliance',
        itemNamePlural: 'appliances',
      };

    case 'maintenance':
      return {
        hasData: maintenance.length > 0,
        count: maintenance.length,
        itemName: 'maintenance schedule',
        itemNamePlural: 'maintenance schedules',
      };

    case 'vehicles':
      return {
        hasData: vehicles.length > 0,
        count: vehicles.length,
        itemName: 'vehicle',
        itemNamePlural: 'vehicles',
      };

    case 'companies':
      return {
        hasData: companies.length > 0,
        count: companies.length,
        itemName: 'company',
        itemNamePlural: 'companies',
      };

    case 'warranties':
      return {
        hasData: warranties.length > 0,
        count: warranties.length,
        itemName: 'warranty',
        itemNamePlural: 'warranties',
      };

    case 'projects':
      return {
        hasData: projects.length > 0,
        count: projects.length,
        itemName: 'project',
        itemNamePlural: 'projects',
      };

    case 'pets':
      return {
        hasData: pets.length > 0,
        count: pets.length,
        itemName: 'pet',
        itemNamePlural: 'pets',
      };

    case 'utilities':
      return {
        hasData: utilityReadings.length > 0,
        count: utilityReadings.length,
        itemName: 'utility reading',
        itemNamePlural: 'utility readings',
      };

    default:
      return {
        hasData: false,
        count: 0,
        itemName: 'item',
        itemNamePlural: 'items',
      };
  }
}

/**
 * Hook to get data info for all active tabs
 */
export function useAllTabsData(tabIds: TabId[]): Record<TabId, TabDataInfo> {
  const { data: appliances = [] } = useAppliances();
  const { data: maintenance = [] } = useMaintenance();
  const { data: vehicles = [] } = useVehicles();
  const { data: companies = [] } = useCompanies();
  const { data: warranties = [] } = useWarranties();
  const { data: pets = [] } = usePets();
  const { data: projects = [] } = useProjects();
  const { data: utilityReadings = [] } = useUtilityReadings();

  const result: Record<string, TabDataInfo> = {};

  for (const tabId of tabIds) {
    switch (tabId) {
      case 'appliances':
        result[tabId] = {
          hasData: appliances.length > 0,
          count: appliances.length,
          itemName: 'appliance',
          itemNamePlural: 'appliances',
        };
        break;

      case 'maintenance':
        result[tabId] = {
          hasData: maintenance.length > 0,
          count: maintenance.length,
          itemName: 'maintenance schedule',
          itemNamePlural: 'maintenance schedules',
        };
        break;

      case 'vehicles':
        result[tabId] = {
          hasData: vehicles.length > 0,
          count: vehicles.length,
          itemName: 'vehicle',
          itemNamePlural: 'vehicles',
        };
        break;

      case 'companies':
        result[tabId] = {
          hasData: companies.length > 0,
          count: companies.length,
          itemName: 'company',
          itemNamePlural: 'companies',
        };
        break;

      case 'warranties':
        result[tabId] = {
          hasData: warranties.length > 0,
          count: warranties.length,
          itemName: 'warranty',
          itemNamePlural: 'warranties',
        };
        break;

      case 'projects':
        result[tabId] = {
          hasData: projects.length > 0,
          count: projects.length,
          itemName: 'project',
          itemNamePlural: 'projects',
        };
        break;

      case 'pets':
        result[tabId] = {
          hasData: pets.length > 0,
          count: pets.length,
          itemName: 'pet',
          itemNamePlural: 'pets',
        };
        break;

      case 'utilities':
        result[tabId] = {
          hasData: utilityReadings.length > 0,
          count: utilityReadings.length,
          itemName: 'utility reading',
          itemNamePlural: 'utility readings',
        };
        break;

      default:
        result[tabId] = {
          hasData: false,
          count: 0,
          itemName: 'item',
          itemNamePlural: 'items',
        };
    }
  }

  return result as Record<TabId, TabDataInfo>;
}
