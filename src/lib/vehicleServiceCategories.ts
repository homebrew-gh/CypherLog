import {
  getVehicleCurrentUsage,
  parseFlexDate,
  parseUsageReading,
  resolveCombinedMaintenanceStatus,
  type CombinedMaintenanceStatus,
} from '@/hooks/useMaintenance';
import type {
  MaintenanceCompletion,
  MaintenanceSchedule,
  Vehicle,
  VehicleServiceCategoryId,
} from '@/lib/types';

export interface VehicleServiceCategoryDef {
  id: VehicleServiceCategoryId;
  label: string;
  shortLabel: string;
  defaultTitle: string;
  core: boolean;
}

type BaseCategoryDef = Omit<VehicleServiceCategoryDef, 'core'>;

export const VEHICLE_SERVICE_CATEGORY_CATALOG: Record<VehicleServiceCategoryId, BaseCategoryDef> = {
  oil_change: { id: 'oil_change', label: 'Oil Change', shortLabel: 'Oil', defaultTitle: 'Oil Change' },
  tires: { id: 'tires', label: 'Tires', shortLabel: 'Tires', defaultTitle: 'Tires' },
  tire_rotation: { id: 'tire_rotation', label: 'Tire Rotation', shortLabel: 'Rotation', defaultTitle: 'Tire Rotation' },
  brakes: { id: 'brakes', label: 'Brake Pads', shortLabel: 'Brakes', defaultTitle: 'Brake Pads' },
  rotors: { id: 'rotors', label: 'Rotors', shortLabel: 'Rotors', defaultTitle: 'Rotors' },
  battery: { id: 'battery', label: 'Battery', shortLabel: 'Battery', defaultTitle: 'Battery' },
  tune_up: { id: 'tune_up', label: 'Tune-Up / Spark Plugs', shortLabel: 'Tune-Up', defaultTitle: 'Tune-Up' },
  filters: { id: 'filters', label: 'Air & Cabin Filters', shortLabel: 'Filters', defaultTitle: 'Air & Cabin Filters' },
  fluids: { id: 'fluids', label: 'Fluids', shortLabel: 'Fluids', defaultTitle: 'Fluid Service' },
  alignment: { id: 'alignment', label: 'Alignment', shortLabel: 'Alignment', defaultTitle: 'Alignment' },
  wipers: { id: 'wipers', label: 'Wiper Blades', shortLabel: 'Wipers', defaultTitle: 'Wiper Blades' },
  belts_hoses: { id: 'belts_hoses', label: 'Belts & Hoses', shortLabel: 'Belts/Hoses', defaultTitle: 'Belts & Hoses' },
  chain_belt: { id: 'chain_belt', label: 'Chain / Drive Belt', shortLabel: 'Chain/Belt', defaultTitle: 'Chain / Drive Belt' },
  blades_impeller: { id: 'blades_impeller', label: 'Blades / Impeller', shortLabel: 'Blades/Impeller', defaultTitle: 'Blades / Impeller' },
  inspection: { id: 'inspection', label: 'Annual Inspection', shortLabel: 'Inspection', defaultTitle: 'Annual Inspection' },
};

export function getVehicleServiceCategoryLabel(id: VehicleServiceCategoryId): string {
  return VEHICLE_SERVICE_CATEGORY_CATALOG[id]?.label ?? id;
}

export function getVehicleServiceCategories(vehicleType?: string): VehicleServiceCategoryDef[] {
  const normalized = (vehicleType || '').toLowerCase();

  let core: VehicleServiceCategoryId[];
  let secondary: VehicleServiceCategoryId[];

  if (/boat|watercraft|ship|jet\s*ski/.test(normalized)) {
    core = ['oil_change', 'filters', 'blades_impeller', 'battery', 'tune_up', 'inspection'];
    secondary = ['fluids', 'belts_hoses'];
  } else if (/plane|aircraft|aviation/.test(normalized)) {
    core = ['oil_change', 'inspection', 'battery', 'tune_up', 'tires', 'brakes'];
    secondary = ['filters', 'fluids', 'belts_hoses'];
  } else if (/farm|tractor|mower|lawn|machinery/.test(normalized)) {
    core = ['oil_change', 'filters', 'blades_impeller', 'battery', 'tune_up', 'fluids'];
    secondary = ['tires', 'belts_hoses', 'brakes'];
  } else if (/motorcycle|motorbike|scooter|\bbike\b/.test(normalized)) {
    core = ['oil_change', 'tires', 'brakes', 'battery', 'chain_belt', 'tune_up'];
    secondary = ['filters', 'fluids', 'rotors'];
  } else {
    core = ['oil_change', 'tires', 'brakes', 'rotors', 'battery', 'tune_up'];
    secondary = ['tire_rotation', 'alignment', 'filters', 'wipers', 'fluids', 'belts_hoses'];
  }

  return [
    ...core.map((id) => ({ ...VEHICLE_SERVICE_CATEGORY_CATALOG[id], core: true })),
    ...secondary.map((id) => ({ ...VEHICLE_SERVICE_CATEGORY_CATALOG[id], core: false })),
  ];
}

export function inferVehicleServiceCategories(description: string): VehicleServiceCategoryId[] {
  const text = description.trim();
  if (!text) return [];

  const found = new Set<VehicleServiceCategoryId>();

  if (/\boil(?:\s+(?:change|filter|service))?\b/i.test(text)) {
    found.add('oil_change');
  }

  const hasTireRotation = /\btire\s+rotat|\brotat(?:e|ed|ing|ion)\b.*\btire/i.test(text);
  if (hasTireRotation) {
    found.add('tire_rotation');
  }
  const hasTireWord = /\btires?\b/i.test(text);
  const hasTireReplacement =
    /\b(?:new|replac\w*|set\s+of|install\w*|mount\w*)\b.*\btires?\b|\btires?\b.*\b(?:replac\w*|install\w*|mount\w*)\b/i.test(text);
  if (hasTireWord && (!hasTireRotation || hasTireReplacement)) {
    found.add('tires');
  }

  // Exclude "brake fluid" when it is the only mention of brake
  const withoutBrakeFluid = text.replace(/\bbrake\s+fluid\b/gi, '');
  if (/\bbrake(?:\s*pads?|\s*shoes?|\s*service|\s*job|s)\b/i.test(withoutBrakeFluid)) {
    found.add('brakes');
  }

  if (/\brotors?\b/i.test(text)) {
    found.add('rotors');
  }

  if (/\bbatter(?:y|ies)\b/i.test(text)) {
    found.add('battery');
  }

  if (/\btune[\s-]?up\b|\bspark\s*plugs?\b/i.test(text)) {
    found.add('tune_up');
  }

  const hasNamedFilter = /\b(?:air|cabin|fuel)\s*filters?\b/i.test(text);
  const withoutOilFilter = text.replace(/\boil(?:\s+and|\s*&)?\s*filters?\b/gi, '');
  if (hasNamedFilter || (/\bfilters?\b/i.test(withoutOilFilter) && !found.has('oil_change'))) {
    found.add('filters');
  }

  if (
    /\b(?:transmission|trans|brake|diff(?:erential)?|power\s*steering|hydraulic|transfer\s*case)\s*fluid\b|\bcoolant\b|\bantifreeze\b|\bflush\b/i.test(text)
  ) {
    found.add('fluids');
  }

  if (/\balign(?:ment)?\b/i.test(text)) {
    found.add('alignment');
  }

  if (/\bwipers?\b/i.test(text)) {
    found.add('wipers');
  }

  const hasChainBelt = /\bchain\b|\bdrive\s*belt\b/i.test(text);
  if (hasChainBelt) {
    found.add('chain_belt');
  }
  const withoutDriveBelt = text.replace(/\bdrive\s*belt\b/gi, '');
  if (/\bserpentine\b|\btiming\s*belt\b|\bbelts?\b|\bhoses?\b/i.test(withoutDriveBelt)) {
    found.add('belts_hoses');
  }

  const withoutWiperBlades = text.replace(/\bwiper\s*blades?\b/gi, '');
  if (/\bimpeller\b|\bblades?\b/i.test(withoutWiperBlades)) {
    found.add('blades_impeller');
  }

  if (/\b(?:annual|state|safety|emissions?)\s*inspection\b|\bsmog\b/i.test(text)) {
    found.add('inspection');
  }

  return Array.from(found);
}

export function resolveVehicleServiceCategories(
  maint: Pick<MaintenanceSchedule, 'serviceCategories' | 'description'>,
): { categories: VehicleServiceCategoryId[]; inferred: boolean } {
  if (maint.serviceCategories && maint.serviceCategories.length > 0) {
    return { categories: maint.serviceCategories, inferred: false };
  }
  return { categories: inferVehicleServiceCategories(maint.description), inferred: true };
}

export function formatElapsedAge(dateStr: string, now: Date = new Date()): string {
  const parsed = parseFlexDate(dateStr);
  if (!parsed) return dateStr;

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const then = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  const diffDays = Math.round((today.getTime() - then.getTime()) / 86_400_000);

  if (diffDays < 0) return dateStr;
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays} days ago`;

  const totalMonths =
    (today.getFullYear() - then.getFullYear()) * 12 +
    (today.getMonth() - then.getMonth()) -
    (today.getDate() < then.getDate() ? 1 : 0);

  if (totalMonths < 1) return `${diffDays} days ago`;
  if (totalMonths < 12) return `${totalMonths} mo ago`;

  const years = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  const yrStr = years === 1 ? '1 yr' : `${years} yrs`;
  return remMonths > 0 ? `${yrStr} ${remMonths} mo ago` : `${yrStr} ago`;
}

export interface VehicleServiceSnapshotRow {
  category: VehicleServiceCategoryDef;
  lastCompletion: MaintenanceCompletion | null;
  lastSchedule: MaintenanceSchedule | null;
  ageLabel: string | null;
  usageSince: number | null;
  usageUnit: 'miles' | 'hours';
  scheduleStatus: CombinedMaintenanceStatus | null;
  hasReceipt: boolean;
  inferred: boolean;
}

export function computeVehicleServiceSnapshot(
  vehicle: Vehicle,
  schedules: MaintenanceSchedule[],
  completions: MaintenanceCompletion[],
  now: Date = new Date(),
): VehicleServiceSnapshotRow[] {
  const vehicleSchedules = schedules.filter((m) => m.vehicleId === vehicle.id && !m.isArchived);
  const completionsByMaint = new Map<string, MaintenanceCompletion[]>();
  for (const c of completions) {
    const list = completionsByMaint.get(c.maintenanceId);
    if (list) list.push(c);
    else completionsByMaint.set(c.maintenanceId, [c]);
  }

  const currentUsage = getVehicleCurrentUsage(vehicle);
  const resolvedBySchedule = new Map<string, { categories: VehicleServiceCategoryId[]; inferred: boolean }>();
  for (const sched of vehicleSchedules) {
    resolvedBySchedule.set(sched.id, resolveVehicleServiceCategories(sched));
  }

  const categoryDefs = getVehicleServiceCategories(vehicle.vehicleType);

  return categoryDefs.map((category) => {
    const matching: Array<{ schedule: MaintenanceSchedule; inferred: boolean }> = [];
    for (const sched of vehicleSchedules) {
      const resolved = resolvedBySchedule.get(sched.id);
      if (resolved?.categories.includes(category.id)) {
        matching.push({ schedule: sched, inferred: resolved.inferred });
      }
    }

    let lastCompletion: MaintenanceCompletion | null = null;
    let ownerSchedule: MaintenanceSchedule | null = null;
    let lastTime = -Infinity;
    let lastExplicit = false;
    let lastCreatedAt = -Infinity;
    let lastInferred = false;

    for (const { schedule, inferred } of matching) {
      const schedCompletions = completionsByMaint.get(schedule.id) ?? [];
      const isExplicit = !inferred;
      for (const comp of schedCompletions) {
        const compTime = parseFlexDate(comp.completedDate)?.getTime() ?? 0;
        const isBetter =
          compTime > lastTime ||
          (compTime === lastTime && isExplicit && !lastExplicit) ||
          (compTime === lastTime && isExplicit === lastExplicit && comp.createdAt > lastCreatedAt);
        if (isBetter) {
          lastCompletion = comp;
          ownerSchedule = schedule;
          lastTime = compTime;
          lastExplicit = isExplicit;
          lastCreatedAt = comp.createdAt;
          lastInferred = inferred;
        }
      }
    }

    const recurringMatches = matching.filter(({ schedule }) => !schedule.isLogOnly);
    let bestRecurring: { schedule: MaintenanceSchedule; status: CombinedMaintenanceStatus; inferred: boolean } | null = null;
    for (const { schedule, inferred } of recurringMatches) {
      const status = resolveCombinedMaintenanceStatus(schedule, {
        fallbackReferenceDate: vehicle.purchaseDate,
        completions,
        vehicle,
      });
      if (!bestRecurring) {
        bestRecurring = { schedule, status, inferred };
        continue;
      }
      const explicitBetter = !inferred && bestRecurring.inferred;
      const sameConfidence = inferred === bestRecurring.inferred;
      const urgency = (s: CombinedMaintenanceStatus) => (s.overdue ? 2 : s.dueSoon ? 1 : 0);
      const moreUrgent = urgency(status) > urgency(bestRecurring.status);
      const newer =
        urgency(status) === urgency(bestRecurring.status) &&
        schedule.createdAt > bestRecurring.schedule.createdAt;
      if (explicitBetter || (sameConfidence && (moreUrgent || newer))) {
        bestRecurring = { schedule, status, inferred };
      }
    }

    const compReading = parseUsageReading(lastCompletion?.mileageAtCompletion);
    const usageSince =
      lastCompletion && compReading !== null && currentUsage.value !== null && currentUsage.value >= compReading
        ? currentUsage.value - compReading
        : null;

    return {
      category,
      lastCompletion,
      lastSchedule: ownerSchedule ?? bestRecurring?.schedule ?? null,
      ageLabel: lastCompletion ? formatElapsedAge(lastCompletion.completedDate, now) : null,
      usageSince,
      usageUnit: currentUsage.unit,
      scheduleStatus: bestRecurring?.status ?? null,
      hasReceipt: Boolean(lastCompletion?.receiptUrl),
      inferred: lastCompletion ? lastInferred : (bestRecurring?.inferred ?? false),
    };
  });
}
