import { Droplets, Flame, Fuel, Gauge, Sun, Waves, Zap } from 'lucide-react';
import type { UtilityType } from '@/lib/types';

export function getUtilityIcon(type: UtilityType) {
  switch (type) {
    case 'electric':
      return Zap;
    case 'gas':
      return Flame;
    case 'water':
      return Droplets;
    case 'sewer':
      return Waves;
    case 'propane':
    case 'oil':
      return Fuel;
    case 'solar':
      return Sun;
    default:
      return Gauge;
  }
}
