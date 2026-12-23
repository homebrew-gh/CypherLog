import { Car, Plane, Ship, Tractor } from 'lucide-react';
import {
  getTodayFormatted,
  parseFlexDate,
  resolveCombinedMaintenanceStatus,
} from '@/hooks/useMaintenance';
import type { Appliance, MaintenanceCompletion, MaintenanceSchedule, Vehicle } from '@/lib/types';

export function getVehicleTypeIcon(type: string) {
  switch (type) {
    case 'Plane':
      return Plane;
    case 'Boat':
      return Ship;
    case 'Farm Machinery':
      return Tractor;
    default:
      return Car;
  }
}

export function sortCompletionsNewestFirst(completions: MaintenanceCompletion[]): MaintenanceCompletion[] {
  return [...completions].sort((a, b) => {
    const timeA = parseFlexDate(a.completedDate)?.getTime() ?? 0;
    const timeB = parseFlexDate(b.completedDate)?.getTime() ?? 0;
    if (timeA !== timeB) return timeB - timeA;
    return b.createdAt - a.createdAt;
  });
}

export function getMaintenanceDueDate(
  maintenance: MaintenanceSchedule,
  appliances: Appliance[],
  vehicles: Vehicle[],
  completions: MaintenanceCompletion[],
): Date | null {
  if (maintenance.isLogOnly) return null;

  let purchaseDate = '';
  let vehicle: Vehicle | undefined;

  if (maintenance.vehicleId) {
    vehicle = vehicles.find((v) => v.id === maintenance.vehicleId);
    purchaseDate = vehicle?.purchaseDate || '';
  } else if (maintenance.applianceId) {
    const appliance = appliances.find((a) => a.id === maintenance.applianceId);
    purchaseDate = appliance?.purchaseDate || '';
  }

  const effectivePurchaseDate = purchaseDate || getTodayFormatted();
  return resolveCombinedMaintenanceStatus(maintenance, {
    fallbackReferenceDate: effectivePurchaseDate,
    completions,
    vehicle,
  }).nextDue;
}

export function sortMaintenanceByDueDate(
  maintenanceList: MaintenanceSchedule[],
  appliances: Appliance[],
  vehicles: Vehicle[],
  completions: MaintenanceCompletion[],
): MaintenanceSchedule[] {
  const applianceById = new Map(appliances.map((a) => [a.id, a]));
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const today = getTodayFormatted();

  return [...maintenanceList].sort((a, b) => {
    const vehicleA = a.vehicleId ? vehicleById.get(a.vehicleId) : undefined;
    const vehicleB = b.vehicleId ? vehicleById.get(b.vehicleId) : undefined;
    const applianceA = a.applianceId ? applianceById.get(a.applianceId) : undefined;
    const applianceB = b.applianceId ? applianceById.get(b.applianceId) : undefined;

    const statusA = resolveCombinedMaintenanceStatus(a, {
      fallbackReferenceDate: vehicleA?.purchaseDate || applianceA?.purchaseDate || (a.homeFeature && !a.applianceId ? today : ''),
      completions,
      vehicle: vehicleA,
    });
    const statusB = resolveCombinedMaintenanceStatus(b, {
      fallbackReferenceDate: vehicleB?.purchaseDate || applianceB?.purchaseDate || (b.homeFeature && !b.applianceId ? today : ''),
      completions,
      vehicle: vehicleB,
    });

    if (statusA.overdue && !statusB.overdue) return -1;
    if (!statusA.overdue && statusB.overdue) return 1;
    if (statusA.dueSoon && !statusB.dueSoon) return -1;
    if (!statusA.dueSoon && statusB.dueSoon) return 1;

    if (!statusA.nextDue && !statusB.nextDue) {
      const remA = statusA.usage.remaining;
      const remB = statusB.usage.remaining;
      if (remA !== null && remB !== null) return remA - remB;
      if (remA !== null) return -1;
      if (remB !== null) return 1;
      return 0;
    }
    if (!statusA.nextDue) return 1;
    if (!statusB.nextDue) return -1;
    return statusA.nextDue.getTime() - statusB.nextDue.getTime();
  });
}
