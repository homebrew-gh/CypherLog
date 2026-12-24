import { useMemo } from 'react';
import { useAppliances } from './useAppliances';
import { useVehicles } from './useVehicles';
import { useWarranties, parseWarrantyEndDate } from './useWarranties';
import {
  daysFromToday,
  formatUsageRemaining,
  parseFlexDate,
  resolveCombinedMaintenanceStatus,
  useMaintenance,
  type UsageDueStatus,
} from './useMaintenance';
import { useMaintenanceCompletions } from './useMaintenanceCompletions';
import {
  isRecommendationAttentionWorthy,
  useMaintenanceRecommendations,
} from './useMaintenanceRecommendations';
import { usePets } from './usePets';
import { useVetVisits } from './useVetVisits';
import { useProjects } from './useProjects';
import { useAllProjectTasks } from './useProjectTasks';
import { getPetCareTypeMeta } from '@/lib/petCarePresets';
import type { MaintenanceCompletion, MaintenanceSchedule, ProjectTask, Vehicle } from '@/lib/types';
import type { DailyReminderCategory, DailyReminderItem } from '@/lib/capacitor/dailyRemindersPlugin';

export type AttentionCategory =
  | 'home-maintenance'
  | 'vehicle-maintenance'
  | 'maintenance-recommendation'
  | 'warranty'
  | 'vehicle-expiry'
  | 'pet-followup'
  | 'pet-care'
  | 'project-task'
  | 'project-target';

export type AttentionSeverity = 'overdue' | 'due-soon' | 'upcoming';

export interface AttentionHorizonOptions {
  maintenanceHorizonDays?: number;
  expiryHorizonDays?: number;
  projectHorizonDays?: number;
}

export interface AttentionItem {
  id: string;
  category: AttentionCategory;
  severity: AttentionSeverity;
  title: string;
  subtitle: string;
  statusLabel: string;
  dueDate: Date | null;
  daysUntil: number | null;
  route?: string;
  maintenance?: MaintenanceSchedule;
  vehicle?: Vehicle;
  lastCompletion?: MaintenanceCompletion;
  task?: ProjectTask;
  recommendation?: {
    completionId: string;
    recommendationId: string;
    text: string;
  };
  usageStatus?: UsageDueStatus;
}

const SEVERITY_ORDER: Record<AttentionSeverity, number> = {
  overdue: 0,
  'due-soon': 1,
  upcoming: 2,
};

function formatRelativeDays(daysUntil: number, verb: 'Due' | 'Expires' | 'Follow-up' = 'Due'): string {
  if (daysUntil < 0) {
    const daysPast = Math.abs(daysUntil);
    return verb === 'Expires' ? `Expired ${daysPast}d ago` : `Overdue ${daysPast}d`;
  }
  if (daysUntil === 0) return `${verb} today`;
  if (daysUntil === 1) return `${verb} tomorrow`;
  return `${verb} in ${daysUntil}d`;
}

/** Formats a local Date as YYYY-MM-DD without UTC conversion. */
export function formatLocalYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function mapReminderCategory(category: AttentionCategory): DailyReminderCategory {
  switch (category) {
    case 'home-maintenance':
    case 'vehicle-maintenance':
    case 'maintenance-recommendation':
      return 'maintenance';
    case 'warranty':
      return 'warranties';
    case 'vehicle-expiry':
      return 'vehicles';
    case 'pet-followup':
    case 'pet-care':
      return 'pets';
    case 'project-task':
    case 'project-target':
      return 'projects';
  }
}

export function toDailyReminderItem(item: AttentionItem): DailyReminderItem {
  const verb: DailyReminderItem['verb'] =
    item.category === 'warranty' || item.category === 'vehicle-expiry'
      ? 'Expires'
      : item.category === 'pet-followup' || item.category === 'maintenance-recommendation'
        ? 'Follow-up'
        : 'Due';

  const isUsageOnly = item.dueDate === null;
  return {
    id: item.id,
    category: mapReminderCategory(item.category),
    title: item.title,
    subtitle: item.subtitle,
    dueDate: item.dueDate ? formatLocalYmd(item.dueDate) : null,
    verb,
    usageLabel: isUsageOnly ? item.statusLabel : null,
    usageSeverity: isUsageOnly ? (item.severity === 'overdue' ? 'overdue' : 'due-soon') : null,
  };
}

export function useAttentionItems(options?: AttentionHorizonOptions): {
  items: AttentionItem[];
  overdueCount: number;
  dueSoonCount: number;
  isLoading: boolean;
} {
  const maintenanceHorizonDays = options?.maintenanceHorizonDays ?? 30;
  const expiryHorizonDays = options?.expiryHorizonDays ?? 60;
  const projectHorizonDays = options?.projectHorizonDays ?? 30;

  const { data: appliances = [], isLoading: loadingAppliances } = useAppliances();
  const { data: vehicles = [], isLoading: loadingVehicles } = useVehicles();
  const { data: warranties = [], isLoading: loadingWarranties } = useWarranties();
  const { data: maintenance = [], isLoading: loadingMaintenance } = useMaintenance();
  const { data: completions = [], isLoading: loadingCompletions } = useMaintenanceCompletions();
  const { data: openRecommendations, isLoading: loadingRecommendations } = useMaintenanceRecommendations({ status: 'open' });
  const { data: pets = [], isLoading: loadingPets } = usePets();
  const { data: vetVisits = [], isLoading: loadingVetVisits } = useVetVisits();
  const { data: projects = [], isLoading: loadingProjects } = useProjects();
  const { data: tasks = [], isLoading: loadingTasks } = useAllProjectTasks();

  const isLoading =
    loadingAppliances ||
    loadingVehicles ||
    loadingWarranties ||
    loadingMaintenance ||
    loadingCompletions ||
    loadingRecommendations ||
    loadingPets ||
    loadingVetVisits ||
    loadingProjects ||
    loadingTasks;

  const { items, overdueCount, dueSoonCount } = useMemo(() => {
    const list: AttentionItem[] = [];

    const applianceById = new Map(appliances.map((a) => [a.id, a]));
    const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
    const petById = new Map(pets.map((p) => [p.id, p]));
    const projectById = new Map(projects.map((p) => [p.id, p]));

    // Group vet visit timestamps per pet to suppress already-completed follow-ups
    const visitTimesByPet = new Map<string, number[]>();
    for (const visit of vetVisits) {
      const time = parseFlexDate(visit.visitDate)?.getTime();
      if (time === undefined) continue;
      const arr = visitTimesByPet.get(visit.petId);
      if (arr) arr.push(time);
      else visitTimesByPet.set(visit.petId, [time]);
    }

    // 1. Home & Vehicle Maintenance
    for (const maint of maintenance) {
      if (maint.isArchived || maint.isLogOnly) continue;

      if (maint.vehicleId) {
        const vehicle = vehicleById.get(maint.vehicleId);
        if (!vehicle || vehicle.isArchived) continue;

        const status = resolveCombinedMaintenanceStatus(maint, {
          fallbackReferenceDate: vehicle.purchaseDate,
          completions,
          vehicle,
        });

        const withinDateWindow = status.daysUntil !== null && status.daysUntil <= maintenanceHorizonDays;
        if (!status.overdue && !status.dueSoon && !withinDateWindow) continue;

        const severity: AttentionSeverity = status.overdue
          ? 'overdue'
          : status.dueSoon
            ? 'due-soon'
            : 'upcoming';

        const usageLabel = formatUsageRemaining(status.usage);
        const dateLabel = status.daysUntil !== null ? formatRelativeDays(status.daysUntil, 'Due') : null;
        let statusLabel: string;
        if (status.usage.overdue && status.dateOverdue && status.daysUntil !== null && status.usage.remaining !== null) {
          const past = Math.abs(status.usage.remaining);
          const unitLabel = status.usage.unit === 'hours' ? 'hrs' : 'mi';
          statusLabel = `Overdue ${Math.abs(status.daysUntil)}d · ${past.toLocaleString()} ${unitLabel} past`;
        } else if (status.usage.overdue && usageLabel) {
          statusLabel = usageLabel;
        } else if (status.dateOverdue && dateLabel) {
          statusLabel = usageLabel && status.usage.dueSoon ? `${dateLabel} · ${usageLabel}` : dateLabel;
        } else if (status.usage.dueSoon && usageLabel) {
          statusLabel = dateLabel && status.dateDueSoon ? `${dateLabel} · ${usageLabel}` : usageLabel;
        } else {
          statusLabel = dateLabel ?? usageLabel ?? 'Due soon';
        }

        list.push({
          id: `maint-${maint.id}`,
          category: 'vehicle-maintenance',
          severity,
          title: maint.description,
          subtitle: vehicle.name,
          statusLabel,
          dueDate: status.nextDue,
          daysUntil: status.daysUntil,
          maintenance: maint,
          vehicle,
          lastCompletion: status.lastCompletion,
          usageStatus: status.usage,
        });
      } else if (maint.petId) {
        const pet = petById.get(maint.petId);
        if (!pet || pet.isArchived) continue;

        const status = resolveCombinedMaintenanceStatus(maint, {
          fallbackReferenceDate: pet.adoptionDate || pet.birthDate,
          completions,
        });

        const petHorizon = Math.max(maintenanceHorizonDays, 30);
        const withinDateWindow = status.daysUntil !== null && status.daysUntil <= petHorizon;
        if (!status.overdue && !status.dueSoon && !withinDateWindow) continue;

        const severity: AttentionSeverity = status.overdue
          ? 'overdue'
          : status.dueSoon
            ? 'due-soon'
            : 'upcoming';

        list.push({
          id: `pet-care-${maint.id}`,
          category: 'pet-care',
          severity,
          title: maint.description,
          subtitle: [pet.name, getPetCareTypeMeta(maint.careType).shortLabel].join(' · '),
          statusLabel: status.daysUntil !== null ? formatRelativeDays(status.daysUntil, 'Due') : 'Due soon',
          dueDate: status.nextDue,
          daysUntil: status.daysUntil,
          maintenance: maint,
          lastCompletion: status.lastCompletion,
          route: `/pet/${encodeURIComponent(pet.id)}`,
        });
      } else if (maint.applianceId || maint.homeFeature) {
        const appliance = maint.applianceId ? applianceById.get(maint.applianceId) : undefined;
        if (maint.applianceId && (!appliance || appliance.isArchived)) continue;

        const status = resolveCombinedMaintenanceStatus(maint, {
          fallbackReferenceDate: appliance?.purchaseDate,
          completions,
        });

        const withinDateWindow = status.daysUntil !== null && status.daysUntil <= maintenanceHorizonDays;
        if (!status.overdue && !status.dueSoon && !withinDateWindow) continue;

        const severity: AttentionSeverity = status.overdue
          ? 'overdue'
          : status.dueSoon
            ? 'due-soon'
            : 'upcoming';

        const subtitle = appliance?.model
          ? (maint.homeFeature ? `${appliance.model} · ${maint.homeFeature}` : appliance.model)
          : (maint.homeFeature || 'Home');

        list.push({
          id: `maint-${maint.id}`,
          category: 'home-maintenance',
          severity,
          title: maint.description,
          subtitle,
          statusLabel: status.daysUntil !== null ? formatRelativeDays(status.daysUntil, 'Due') : 'Due soon',
          dueDate: status.nextDue,
          daysUntil: status.daysUntil,
          maintenance: maint,
          lastCompletion: status.lastCompletion,
        });
      }
    }

    // 2. Warranties (matches SCHEMA §3.2: -30 to +60 days)
    for (const warranty of warranties) {
      if (warranty.isArchived || warranty.isLifetime) continue;
      const endDate = parseWarrantyEndDate(warranty);
      if (!endDate) continue;
      const daysUntil = daysFromToday(endDate);
      if (daysUntil < -30 || daysUntil > expiryHorizonDays) continue;

      const severity: AttentionSeverity = daysUntil < 0
        ? 'overdue'
        : daysUntil <= 14
          ? 'due-soon'
          : 'upcoming';

      list.push({
        id: `warranty-${warranty.id}`,
        category: 'warranty',
        severity,
        title: warranty.name,
        subtitle: warranty.linkedItemName || warranty.warrantyType || 'Warranty',
        statusLabel: formatRelativeDays(daysUntil, 'Expires'),
        dueDate: endDate,
        daysUntil,
        route: `/asset/warranty/${encodeURIComponent(warranty.id)}`,
      });
    }

    // 3. Vehicle registration & warranty expiries
    for (const vehicle of vehicles) {
      if (vehicle.isArchived) continue;

      const regDate = parseFlexDate(vehicle.registrationExpiry);
      if (regDate) {
        const daysUntil = daysFromToday(regDate);
        if (daysUntil >= -60 && daysUntil <= expiryHorizonDays) {
          const severity: AttentionSeverity = daysUntil < 0
            ? 'overdue'
            : daysUntil <= 14
              ? 'due-soon'
              : 'upcoming';

          list.push({
            id: `veh-reg-${vehicle.id}`,
            category: 'vehicle-expiry',
            severity,
            title: 'Registration renewal',
            subtitle: [vehicle.name, vehicle.licensePlate || vehicle.registrationNumber].filter(Boolean).join(' · '),
            statusLabel: formatRelativeDays(daysUntil, 'Expires'),
            dueDate: regDate,
            daysUntil,
            route: `/asset/vehicle/${encodeURIComponent(vehicle.id)}`,
          });
        }
      }

      const warDate = parseFlexDate(vehicle.warrantyExpiry);
      if (warDate) {
        const daysUntil = daysFromToday(warDate);
        if (daysUntil >= -30 && daysUntil <= expiryHorizonDays) {
          const severity: AttentionSeverity = daysUntil < 0
            ? 'overdue'
            : daysUntil <= 14
              ? 'due-soon'
              : 'upcoming';

          list.push({
            id: `veh-war-${vehicle.id}`,
            category: 'vehicle-expiry',
            severity,
            title: 'Vehicle warranty',
            subtitle: vehicle.name,
            statusLabel: formatRelativeDays(daysUntil, 'Expires'),
            dueDate: warDate,
            daysUntil,
            route: `/asset/vehicle/${encodeURIComponent(vehicle.id)}`,
          });
        }
      }
    }

    // 4. Pet vet follow-ups
    for (const visit of vetVisits) {
      if (!visit.followUpDate) continue;
      const pet = petById.get(visit.petId);
      if (!pet || pet.isArchived) continue;

      const followUpDate = parseFlexDate(visit.followUpDate);
      if (!followUpDate) continue;
      const daysUntil = daysFromToday(followUpDate);
      if (daysUntil < -30 || daysUntil > expiryHorizonDays) continue;

      const visitTime = parseFlexDate(visit.visitDate)?.getTime() ?? 0;
      const followUpTime = followUpDate.getTime();
      const petVisitTimes = visitTimesByPet.get(visit.petId) ?? [];
      const alreadyFollowedUp = petVisitTimes.some((t) => t > visitTime && t >= followUpTime);
      if (alreadyFollowedUp) continue;

      const severity: AttentionSeverity = daysUntil < 0
        ? 'overdue'
        : daysUntil <= 14
          ? 'due-soon'
          : 'upcoming';

      list.push({
        id: `pet-followup-${visit.id}`,
        category: 'pet-followup',
        severity,
        title: visit.followUpNotes?.trim() || 'Vet follow-up',
        subtitle: [pet.name, visit.vetClinic || visit.reason].filter(Boolean).join(' · '),
        statusLabel: formatRelativeDays(daysUntil, 'Follow-up'),
        dueDate: followUpDate,
        daysUntil,
        route: `/pet/${encodeURIComponent(pet.id)}`,
      });
    }

    // 5. Project tasks with due dates
    for (const task of tasks) {
      if (task.isCompleted || !task.dueDate) continue;
      const project = projectById.get(task.projectId);
      if (!project || project.isArchived || project.status === 'completed') continue;

      const dueDate = parseFlexDate(task.dueDate);
      if (!dueDate) continue;
      const daysUntil = daysFromToday(dueDate);
      if (daysUntil > projectHorizonDays) continue;

      const severity: AttentionSeverity = daysUntil < 0
        ? 'overdue'
        : daysUntil <= 7
          ? 'due-soon'
          : 'upcoming';

      list.push({
        id: `task-${task.id}`,
        category: 'project-task',
        severity,
        title: task.description,
        subtitle: project.name,
        statusLabel: formatRelativeDays(daysUntil, 'Due'),
        dueDate,
        daysUntil,
        route: `/project/${encodeURIComponent(project.id)}`,
        task,
      });
    }

    // 6. Project target completion dates
    for (const project of projects) {
      if (project.isArchived || project.status === 'completed' || !project.targetCompletionDate) continue;
      const targetDate = parseFlexDate(project.targetCompletionDate);
      if (!targetDate) continue;
      const daysUntil = daysFromToday(targetDate);
      if (daysUntil > projectHorizonDays) continue;

      const severity: AttentionSeverity = daysUntil < 0
        ? 'overdue'
        : daysUntil <= 7
          ? 'due-soon'
          : 'upcoming';

      list.push({
        id: `project-target-${project.id}`,
        category: 'project-target',
        severity,
        title: `${project.name} target date`,
        subtitle: 'Project deadline',
        statusLabel: formatRelativeDays(daysUntil, 'Due'),
        dueDate: targetDate,
        daysUntil,
        route: `/project/${encodeURIComponent(project.id)}`,
      });
    }

    // 7. Actionable open maintenance recommendations (pure 'watch' without near target excluded)
    for (const rec of openRecommendations) {
      if (!isRecommendationAttentionWorthy(rec, maintenanceHorizonDays)) continue;

      const targetDate = parseFlexDate(rec.recommendation.targetDate);
      const unitShort = rec.usageUnit === 'hours' ? 'hrs' : 'mi';
      const usageOverdue = rec.usageRemaining !== null && rec.usageRemaining !== undefined && rec.usageRemaining <= 0;
      const dateOverdue = rec.daysUntilTarget !== null && rec.daysUntilTarget !== undefined && rec.daysUntilTarget < 0;
      const usageSoon =
        rec.usageRemaining !== null &&
        rec.usageRemaining !== undefined &&
        rec.usageRemaining > 0 &&
        rec.usageRemaining <= (rec.usageUnit === 'hours' ? 25 : 1000);
      const dateSoon =
        rec.daysUntilTarget !== null &&
        rec.daysUntilTarget !== undefined &&
        rec.daysUntilTarget >= 0 &&
        rec.daysUntilTarget <= 14;

      const severity: AttentionSeverity =
        usageOverdue || dateOverdue
          ? 'overdue'
          : rec.recommendation.urgency === 'urgent' ||
              rec.recommendation.urgency === 'soon' ||
              usageSoon ||
              dateSoon
            ? 'due-soon'
            : 'upcoming';

      let statusLabel: string;
      if (dateOverdue && rec.daysUntilTarget !== null && rec.daysUntilTarget !== undefined) {
        statusLabel = formatRelativeDays(rec.daysUntilTarget, 'Follow-up');
      } else if (usageOverdue && rec.usageRemaining !== null && rec.usageRemaining !== undefined) {
        statusLabel = `${Math.abs(rec.usageRemaining).toLocaleString()} ${unitShort} past target`;
      } else if (rec.daysUntilTarget !== null && rec.daysUntilTarget !== undefined) {
        statusLabel = formatRelativeDays(rec.daysUntilTarget, 'Follow-up');
      } else if (rec.usageRemaining !== null && rec.usageRemaining !== undefined) {
        statusLabel = `In ${rec.usageRemaining.toLocaleString()} ${unitShort}`;
      } else {
        statusLabel = rec.recommendation.urgency === 'urgent' ? 'Urgent follow-up' : 'Recommended soon';
      }

      const subtitle = [
        rec.subjectName,
        rec.recommendation.estimatedCost ? `Est. ${rec.recommendation.estimatedCost}` : undefined,
        `from ${rec.maintenance.description}`,
      ]
        .filter(Boolean)
        .join(' · ');

      list.push({
        id: `maint-rec-${rec.completion.id}-${rec.recommendation.id}`,
        category: 'maintenance-recommendation',
        severity,
        title: rec.recommendation.text,
        subtitle,
        statusLabel,
        dueDate: targetDate,
        daysUntil: rec.daysUntilTarget ?? null,
        route: rec.maintenanceRoute,
        recommendation: {
          completionId: rec.completion.id,
          recommendationId: rec.recommendation.id,
          text: rec.recommendation.text,
        },
        usageStatus:
          rec.usageRemaining !== null && rec.usageRemaining !== undefined
            ? {
                hasUsageSchedule: true,
                unit: rec.usageUnit ?? 'miles',
                interval: null,
                currentReading: rec.currentUsage ?? null,
                lastReading: rec.completion.mileageAtCompletion
                  ? Number(rec.completion.mileageAtCompletion.replace(/,/g, '')) || null
                  : null,
                nextDueReading: rec.recommendation.targetUsage ?? null,
                remaining: rec.usageRemaining,
                overdue: usageOverdue,
                dueSoon: usageSoon,
              }
            : undefined,
      });
    }

    list.sort((a, b) => {
      const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
      if (sevDiff !== 0) return sevDiff;

      if (a.daysUntil !== null && b.daysUntil !== null) {
        if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
      } else if (a.daysUntil !== null) {
        return -1;
      } else if (b.daysUntil !== null) {
        return 1;
      } else {
        const aRem = a.usageStatus?.remaining ?? Infinity;
        const bRem = b.usageStatus?.remaining ?? Infinity;
        if (aRem !== bRem) return aRem - bRem;
      }

      return a.title.localeCompare(b.title);
    });

    const overdue = list.filter((i) => i.severity === 'overdue').length;
    const dueSoon = list.filter((i) => i.severity === 'due-soon').length;

    return { items: list, overdueCount: overdue, dueSoonCount: dueSoon };
  }, [
    appliances,
    vehicles,
    warranties,
    maintenance,
    completions,
    openRecommendations,
    pets,
    vetVisits,
    projects,
    tasks,
    maintenanceHorizonDays,
    expiryHorizonDays,
    projectHorizonDays,
  ]);

  return { items, overdueCount, dueSoonCount, isLoading };
}
