import { useMemo } from 'react';
import { useAppliances } from './useAppliances';
import { useCompanies } from './useCompanies';
import {
  daysFromToday,
  getVehicleCurrentUsage,
  parseFlexDate,
  useMaintenance,
} from './useMaintenance';
import { useMaintenanceCompletions } from './useMaintenanceCompletions';
import { useVehicles } from './useVehicles';
import type {
  Appliance,
  MaintenanceCompletion,
  MaintenanceRecommendation,
  MaintenanceSchedule,
  RecommendationUrgency,
  Vehicle,
} from '@/lib/types';

export interface ResolvedRecommendation {
  recommendation: MaintenanceRecommendation;
  completion: MaintenanceCompletion;
  maintenance: MaintenanceSchedule;
  subjectType: 'vehicle' | 'appliance' | 'home_feature';
  subjectId?: string;
  subjectName: string;
  subjectRoute: string;
  maintenanceRoute: string;
  vehicle?: Vehicle;
  appliance?: Appliance;
  homeFeature?: string;
  companyName?: string;
  usageUnit?: 'miles' | 'hours';
  currentUsage?: number | null;
  usageRemaining?: number | null;
  daysUntilTarget?: number | null;
  isOverdueTarget: boolean;
  isSubjectArchived: boolean;
}

export interface MaintenanceRecommendationFilter {
  vehicleId?: string;
  applianceId?: string;
  homeFeature?: string;
  scope?: 'vehicle' | 'home' | 'all';
  status?: 'open' | 'all';
  includeArchived?: boolean;
}

const URGENCY_ORDER: Record<RecommendationUrgency, number> = {
  urgent: 0,
  soon: 1,
  watch: 2,
};

export function usageWarningThreshold(unit?: 'miles' | 'hours'): number {
  return unit === 'hours' ? 25 : 1000;
}

export function resolveMaintenanceRecommendations(params: {
  completions: MaintenanceCompletion[];
  maintenance: MaintenanceSchedule[];
  vehicles: Vehicle[];
  appliances: Appliance[];
  companies: { id: string; name: string }[];
  filter?: MaintenanceRecommendationFilter;
}): ResolvedRecommendation[] {
  const { completions, maintenance, vehicles, appliances, companies, filter } = params;
  const statusMode = filter?.status ?? 'open';
  const includeArchived = !!filter?.includeArchived;
  const scope = filter?.scope ?? 'all';

  const maintenanceById = new Map(maintenance.map((m) => [m.id, m]));
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const applianceById = new Map(appliances.map((a) => [a.id, a]));
  const companyById = new Map(companies.map((c) => [c.id, c.name]));

  const resolved: ResolvedRecommendation[] = [];

  for (const completion of completions) {
    if (!completion.recommendations || completion.recommendations.length === 0) continue;
    const maint = maintenanceById.get(completion.maintenanceId);
    if (!maint) continue;
    if (!includeArchived && maint.isArchived) continue;

    let subjectType: 'vehicle' | 'appliance' | 'home_feature';
    let subjectId: string | undefined;
    let subjectName: string;
    let subjectRoute: string;
    let maintenanceRoute: string;
    let vehicle: Vehicle | undefined;
    let appliance: Appliance | undefined;
    let homeFeature: string | undefined;
    let isSubjectArchived = false;

    if (maint.vehicleId) {
      vehicle = vehicleById.get(maint.vehicleId);
      if (!vehicle) continue;
      subjectType = 'vehicle';
      subjectId = vehicle.id;
      subjectName = vehicle.name;
      subjectRoute = `/asset/vehicle/${encodeURIComponent(vehicle.id)}`;
      maintenanceRoute = `/vehicle/${encodeURIComponent(vehicle.id)}/maintenance`;
      isSubjectArchived = !!vehicle.isArchived;
    } else if (maint.applianceId) {
      appliance = applianceById.get(maint.applianceId);
      if (!appliance) continue;
      subjectType = 'appliance';
      subjectId = appliance.id;
      subjectName = appliance.model;
      subjectRoute = `/asset/appliance/${encodeURIComponent(appliance.id)}`;
      maintenanceRoute = `/appliance/${encodeURIComponent(appliance.id)}/maintenance`;
      homeFeature = maint.homeFeature;
      isSubjectArchived = !!appliance.isArchived;
    } else if (maint.homeFeature) {
      subjectType = 'home_feature';
      subjectName = maint.homeFeature;
      subjectRoute = `/asset/home-feature/${encodeURIComponent(maint.homeFeature)}`;
      maintenanceRoute = `/home-feature/${encodeURIComponent(maint.homeFeature)}/maintenance`;
      homeFeature = maint.homeFeature;
    } else {
      continue;
    }

    if (!includeArchived && isSubjectArchived) continue;
    if (scope === 'vehicle' && subjectType !== 'vehicle') continue;
    if (scope === 'home' && subjectType === 'vehicle') continue;

    if (filter?.vehicleId && maint.vehicleId !== filter.vehicleId) continue;
    if (filter?.applianceId && maint.applianceId !== filter.applianceId) continue;
    if (filter?.homeFeature && maint.homeFeature !== filter.homeFeature) continue;

    const currentUsageInfo = vehicle ? getVehicleCurrentUsage(vehicle, maint) : undefined;
    const companyName = maint.companyId ? companyById.get(maint.companyId) : undefined;

    for (const rec of completion.recommendations) {
      if (statusMode === 'open' && rec.status !== 'open') continue;

      const targetDate = parseFlexDate(rec.targetDate);
      const daysUntilTarget = targetDate ? daysFromToday(targetDate) : null;

      let usageRemaining: number | null = null;
      if (vehicle && rec.targetUsage !== undefined && currentUsageInfo?.value !== null && currentUsageInfo?.value !== undefined) {
        usageRemaining = rec.targetUsage - currentUsageInfo.value;
      }

      const isOverdueTarget =
        (daysUntilTarget !== null && daysUntilTarget < 0) ||
        (usageRemaining !== null && usageRemaining <= 0);

      resolved.push({
        recommendation: rec,
        completion,
        maintenance: maint,
        subjectType,
        subjectId,
        subjectName,
        subjectRoute,
        maintenanceRoute,
        vehicle,
        appliance,
        homeFeature,
        companyName,
        usageUnit: currentUsageInfo?.unit,
        currentUsage: currentUsageInfo?.value ?? null,
        usageRemaining,
        daysUntilTarget,
        isOverdueTarget,
        isSubjectArchived,
      });
    }
  }

  resolved.sort((a, b) => {
    if (a.isOverdueTarget !== b.isOverdueTarget) return a.isOverdueTarget ? -1 : 1;

    const urgencyDiff = URGENCY_ORDER[a.recommendation.urgency] - URGENCY_ORDER[b.recommendation.urgency];
    if (urgencyDiff !== 0) return urgencyDiff;

    const aDays = a.daysUntilTarget ?? Infinity;
    const bDays = b.daysUntilTarget ?? Infinity;
    if (aDays !== bDays) return aDays - bDays;

    const aRem = a.usageRemaining ?? Infinity;
    const bRem = b.usageRemaining ?? Infinity;
    if (aRem !== bRem) return aRem - bRem;

    return b.completion.createdAt - a.completion.createdAt;
  });

  return resolved;
}

/**
 * Pure 'watch' items stay pinned on asset/maintenance views and recall banners,
 * and only surface in Needs Attention / Android reminders once urgent/soon or near a target.
 */
export function isRecommendationAttentionWorthy(
  rec: ResolvedRecommendation,
  maintenanceHorizonDays: number,
): boolean {
  if (rec.recommendation.status !== 'open' || rec.isSubjectArchived) return false;
  if (rec.recommendation.urgency === 'urgent' || rec.recommendation.urgency === 'soon') {
    return true;
  }
  if (rec.daysUntilTarget !== null && rec.daysUntilTarget !== undefined && rec.daysUntilTarget <= maintenanceHorizonDays) {
    return true;
  }
  if (rec.usageRemaining !== null && rec.usageRemaining !== undefined && rec.usageRemaining <= usageWarningThreshold(rec.usageUnit)) {
    return true;
  }
  return false;
}

export function useMaintenanceRecommendations(filter?: MaintenanceRecommendationFilter) {
  const { data: completions = [], isLoading: loadingCompletions } = useMaintenanceCompletions();
  const { data: maintenance = [], isLoading: loadingMaintenance } = useMaintenance();
  const { data: vehicles = [], isLoading: loadingVehicles } = useVehicles();
  const { data: appliances = [], isLoading: loadingAppliances } = useAppliances();
  const { data: companies = [], isLoading: loadingCompanies } = useCompanies();

  const vehicleId = filter?.vehicleId;
  const applianceId = filter?.applianceId;
  const homeFeature = filter?.homeFeature;
  const scope = filter?.scope;
  const status = filter?.status;
  const includeArchived = filter?.includeArchived;

  const data = useMemo(
    () =>
      resolveMaintenanceRecommendations({
        completions,
        maintenance,
        vehicles,
        appliances,
        companies,
        filter: { vehicleId, applianceId, homeFeature, scope, status, includeArchived },
      }),
    [completions, maintenance, vehicles, appliances, companies, vehicleId, applianceId, homeFeature, scope, status, includeArchived],
  );

  const isLoading =
    loadingCompletions || loadingMaintenance || loadingVehicles || loadingAppliances || loadingCompanies;

  return { data, isLoading };
}
