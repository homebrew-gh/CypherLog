import { useCallback, useRef, useState } from 'react';
import { useMaintenanceCompletionActions } from './useMaintenanceCompletions';
import { useVehicleActions } from './useVehicles';
import {
  formatUsageReading,
  getTodayFormatted,
  getVehicleCurrentUsage,
  parseUsageReading,
} from './useMaintenance';
import { toast } from './useToast';
import type { MaintenancePart, MaintenanceSchedule, Vehicle } from '@/lib/types';

export interface CompleteMaintenanceParams {
  maintenance: MaintenanceSchedule;
  vehicle?: Vehicle;
  completedDate?: string;
  usageReading?: string;
  notes?: string;
  parts?: MaintenancePart[];
}

export function useQuickCompleteMaintenance() {
  const { createCompletion } = useMaintenanceCompletionActions();
  const { updateVehicle } = useVehicleActions();
  const [completingIds, setCompletingIds] = useState<Set<string>>(() => new Set());
  const inFlightRef = useRef<Set<string>>(new Set());

  const completeMaintenance = useCallback(async ({
    maintenance,
    vehicle,
    completedDate,
    usageReading,
    notes,
    parts,
  }: CompleteMaintenanceParams): Promise<boolean> => {
    if (inFlightRef.current.has(maintenance.id)) return false;

    inFlightRef.current.add(maintenance.id);
    setCompletingIds((prev) => {
      const next = new Set(prev);
      next.add(maintenance.id);
      return next;
    });

    const date = completedDate?.trim() || getTodayFormatted();
    const cleanedReadingStr = usageReading?.replace(/,/g, '').trim() || undefined;
    const isVehicleMaintenance = !!maintenance.vehicleId;
    const readingToSave = isVehicleMaintenance ? cleanedReadingStr : undefined;

    try {
      await createCompletion(
        maintenance.id,
        date,
        readingToSave,
        notes,
        parts && parts.length > 0 ? parts : undefined,
      );

      let usageLabel = '';
      if (vehicle && readingToSave) {
        const { value: currentReading, unit, field } = getVehicleCurrentUsage(vehicle, maintenance);
        const newReading = parseUsageReading(readingToSave);
        if (newReading !== null && (currentReading === null || newReading > currentReading)) {
          const { id: _id, pubkey: _pubkey, createdAt: _createdAt, ...vehicleInput } = vehicle;
          await updateVehicle(vehicle.id, {
            ...vehicleInput,
            [field]: String(newReading),
          });
        }
        usageLabel = ` at ${formatUsageReading(readingToSave, unit, true)}`;
      }

      toast({
        title: 'Maintenance completed',
        description: `${maintenance.description} marked done on ${date}${usageLabel}.`,
      });
      return true;
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to record completion. Please try again.',
        variant: 'destructive',
      });
      return false;
    } finally {
      inFlightRef.current.delete(maintenance.id);
      setCompletingIds((prev) => {
        const next = new Set(prev);
        next.delete(maintenance.id);
        return next;
      });
    }
  }, [createCompletion, updateVehicle]);

  return { completeMaintenance, completingIds };
}
