import {
  Car,
  FolderKanban,
  Home,
  Package,
  PawPrint,
  Shield,
  Users,
} from 'lucide-react';
import type { TabId } from '@/hooks/useTabPreferences';

export type WidgetId =
  | 'appliances'
  | 'vehicles'
  | 'companies'
  | 'home-maintenance'
  | 'vehicle-maintenance'
  | 'warranties'
  | 'projects'
  | 'pets';

export interface WidgetConfig {
  id: WidgetId;
  tabId: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  colSpan: 1 | 2;
}

export const WIDGET_CONFIGS: WidgetConfig[] = [
  { id: 'appliances', tabId: 'appliances', label: 'My Stuff', icon: Package, colSpan: 1 },
  { id: 'vehicles', tabId: 'vehicles', label: 'Vehicles', icon: Car, colSpan: 1 },
  { id: 'companies', tabId: 'companies', label: 'Companies & Services', icon: Users, colSpan: 1 },
  { id: 'home-maintenance', tabId: 'maintenance', label: 'Upcoming Home Maintenance', icon: Home, colSpan: 1 },
  { id: 'vehicle-maintenance', tabId: 'maintenance', label: 'Upcoming Vehicle Maintenance', icon: Car, colSpan: 1 },
  { id: 'warranties', tabId: 'warranties', label: 'Warranties', icon: Shield, colSpan: 1 },
  { id: 'projects', tabId: 'projects', label: 'Projects', icon: FolderKanban, colSpan: 1 },
  { id: 'pets', tabId: 'pets', label: 'Pets & Animals', icon: PawPrint, colSpan: 1 },
];

export const getWidgetConfig = (widgetId: WidgetId): WidgetConfig | undefined => {
  return WIDGET_CONFIGS.find((w) => w.id === widgetId);
};
