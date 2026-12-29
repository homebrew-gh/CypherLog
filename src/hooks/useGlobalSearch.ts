import { useMemo } from 'react';
import { useAppliances } from './useAppliances';
import { useVehicles } from './useVehicles';
import { useCompanies } from './useCompanies';
import { useWarranties } from './useWarranties';
import { formatScheduleInterval, useMaintenance } from './useMaintenance';
import { useMaintenanceCompletions } from './useMaintenanceCompletions';
import { usePets } from './usePets';
import { useVetVisits } from './useVetVisits';
import { useCompanyWorkLogs } from './useCompanyWorkLogs';
import { useProjects } from './useProjects';
import { useAllProjectTasks } from './useProjectTasks';
import { useAllProjectMaterials } from './useProjectMaterials';
import { useAllProjectEntries } from './useProjectEntries';
import { useAllProjectResearch } from './useProjectResearch';
import { useProperty } from './useProperty';
import { useUtilityReadings } from './useUtilityReadings';
import { getPropertyWifiNetworks } from '@/lib/propertyWifi';
import { formatCurrency } from '@/lib/currency';
import { UTILITY_TYPE_META, UTILITY_UNIT_LABELS, formatPeriodSpan, formatUsageNumber } from '@/lib/utilityAnalytics';
import { useCustomHomeFeatures } from './useCustomHomeFeatures';
import { usePlaceRecords } from './server/usePlaces';
import type { ServerRecord } from '@/lib/api/records';
import {
  VET_VISIT_TYPES,
  type Appliance,
  type Vehicle,
  type Company,
  type CompanyWorkLog,
  type Warranty,
  type MaintenanceSchedule,
  type MaintenanceCompletion,
  type Pet,
  type VetVisit,
  type Project,
  type ProjectTask,
  type ProjectMaterial,
  type ProjectEntry,
  type ProjectResearchNote,
  type Property,
  type UtilityReading,
} from '@/lib/types';

// Search result types - extensible for future data types
export type SearchResultType =
  | 'property'
  | 'appliance'
  | 'vehicle'
  | 'home_feature'
  | 'company'
  | 'warranty'
  | 'maintenance'
  | 'maintenance_completion'
  | 'pet'
  | 'vet_visit'
  | 'work_log'
  | 'project'
  | 'project_item'
  | 'utility_reading';

export interface HomeFeatureSearchItem {
  name: string;
  notes?: string;
}

export interface SearchResult {
  type: SearchResultType;
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  isArchived?: boolean;
  parentId?: string;
  parentMaintenance?: MaintenanceSchedule;
  item:
    | Property
    | Appliance
    | Vehicle
    | HomeFeatureSearchItem
    | Company
    | CompanyWorkLog
    | Warranty
    | MaintenanceSchedule
    | MaintenanceCompletion
    | Pet
    | VetVisit
    | Project
    | ProjectTask
    | ProjectMaterial
    | ProjectEntry
    | ProjectResearchNote
    | UtilityReading;
}

export interface GroupedSearchResults {
  property: SearchResult[];
  appliances: SearchResult[];
  vehicles: SearchResult[];
  homeFeatures: SearchResult[];
  companies: SearchResult[];
  warranties: SearchResult[];
  maintenance: SearchResult[];
  maintenanceCompletions: SearchResult[];
  pets: SearchResult[];
  vetVisits: SearchResult[];
  workLogs: SearchResult[];
  projects: SearchResult[];
  projectItems: SearchResult[];
  utilityReadings: SearchResult[];
}

export interface GlobalSearchOptions {
  includeArchived?: boolean;
}

// Multi-token cross-field matcher: every whitespace-separated token must appear somewhere
export function matchesQuery(query: string, ...fields: (string | undefined)[]): boolean {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  const haystack = fields.filter(Boolean).join(' ').toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

function sortActiveFirst(results: SearchResult[]): SearchResult[] {
  return results.sort((a, b) => Number(!!a.isArchived) - Number(!!b.isArchived));
}

function countGroupResults(groups: GroupedSearchResults): number {
  return (
    groups.property.length +
    groups.appliances.length +
    groups.vehicles.length +
    groups.homeFeatures.length +
    groups.companies.length +
    groups.warranties.length +
    groups.maintenance.length +
    groups.maintenanceCompletions.length +
    groups.pets.length +
    groups.vetVisits.length +
    groups.workLogs.length +
    groups.projects.length +
    groups.projectItems.length +
    groups.utilityReadings.length
  );
}

const EMPTY_RESULTS: GroupedSearchResults = {
  property: [],
  appliances: [],
  vehicles: [],
  homeFeatures: [],
  companies: [],
  warranties: [],
  maintenance: [],
  maintenanceCompletions: [],
  pets: [],
  vetVisits: [],
  workLogs: [],
  projects: [],
  projectItems: [],
  utilityReadings: [],
};

// Individual search functions

function searchProperty(property: Property | null, query: string): SearchResult[] {
  if (!property) return [];
  const wifiNetworks = getPropertyWifiNetworks(property);
  // Do not index raw Wi-Fi passwords for safety.
  const matched = matchesQuery(
    query,
    property.name,
    property.address,
    property.yearBuilt != null ? String(property.yearBuilt) : undefined,
    property.squareFootage,
    property.roofType,
    property.roofAge,
    property.hvacType,
    property.heatingCooling,
    property.lotSize,
    property.waterSource,
    property.sewerType,
    property.notes,
    property.waterShutoff,
    property.gasShutoff,
    property.breakerPanel,
    ...wifiNetworks.flatMap((n) => [n.ssid, n.label, n.notes]),
    property.trashSchedule,
    property.entryNotes,
    property.emergencyContacts,
    property.waterShutoff ? 'water shutoff valve main' : undefined,
    property.gasShutoff ? 'gas shutoff valve' : undefined,
    property.breakerPanel ? 'breaker electrical panel fuse' : undefined,
    wifiNetworks.length > 0 ? 'wifi wi-fi internet network' : undefined,
    property.trashSchedule ? 'trash recycling garbage pickup' : undefined,
    property.emergencyContacts || property.entryNotes ? 'emergency sitter contacts house info' : undefined,
  );
  if (!matched) return [];

  return [
    {
      type: 'property',
      id: property.id,
      title: property.name,
      subtitle: property.address || 'Property Profile & Essentials',
      meta: 'Quick Reference',
      item: property,
    },
  ];
}

function searchAppliances(appliances: Appliance[], query: string, includeArchived: boolean): SearchResult[] {
  return sortActiveFirst(
    appliances
      .filter((a) => (includeArchived || !a.isArchived) && matchesQuery(
        query,
        a.model,
        a.category,
        a.manufacturer,
        a.modelNumber,
        a.serialNumber,
        a.room,
        a.purchaseDate,
        a.price,
        a.notes,
      ))
      .map((a) => ({
        type: 'appliance' as const,
        id: a.id,
        title: a.model,
        subtitle: a.manufacturer,
        meta: a.room,
        isArchived: !!a.isArchived,
        item: a,
      })),
  );
}

function searchVehicles(vehicles: Vehicle[], query: string, includeArchived: boolean): SearchResult[] {
  return sortActiveFirst(
    vehicles
      .filter((v) => (includeArchived || !v.isArchived) && matchesQuery(
        query,
        v.name,
        v.make,
        v.model,
        v.year,
        v.licensePlate,
        v.vehicleType,
        v.notes,
        v.purchaseDate,
        v.purchasePrice,
        v.purchaseLocation,
        v.mileage,
        v.fuelType,
        v.registrationExpiry,
        v.hullId,
        v.registrationNumber,
        v.engineHours,
        v.tailNumber,
        v.hobbsTime,
        v.serialNumber,
        v.warrantyExpiry,
      ))
      .map((v) => ({
        type: 'vehicle' as const,
        id: v.id,
        title: v.name,
        subtitle: [v.make, v.model, v.year].filter(Boolean).join(' '),
        meta: v.vehicleType,
        isArchived: !!v.isArchived,
        item: v,
      })),
  );
}

function searchHomeFeatures(
  allHomeFeatures: string[],
  featureRecords: ServerRecord[],
  maintenance: MaintenanceSchedule[],
  warranties: Warranty[],
  query: string,
  includeArchived: boolean,
): SearchResult[] {
  const byKey = new Map<string, HomeFeatureSearchItem>();
  const addFeature = (name: string | undefined, notes?: string) => {
    const trimmed = name?.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    const existing = byKey.get(key);
    if (existing) {
      if (notes && !existing.notes) existing.notes = notes;
    } else {
      byKey.set(key, { name: trimmed, notes });
    }
  };

  for (const name of allHomeFeatures) addFeature(name);
  for (const r of featureRecords) {
    addFeature(
      typeof r.name === 'string' ? r.name : undefined,
      typeof r.notes === 'string' && r.notes.trim() ? r.notes : undefined,
    );
  }
  for (const m of maintenance) {
    if (!includeArchived && m.isArchived) continue;
    addFeature(m.homeFeature);
  }
  for (const w of warranties) {
    if (!includeArchived && w.isArchived) continue;
    if (w.linkedType === 'home_feature') addFeature(w.linkedItemName);
  }

  const maintCount = new Map<string, number>();
  for (const m of maintenance) {
    if (!m.homeFeature || (!includeArchived && m.isArchived)) continue;
    const key = m.homeFeature.trim().toLowerCase();
    maintCount.set(key, (maintCount.get(key) ?? 0) + 1);
  }

  const results: SearchResult[] = [];
  for (const [key, feature] of byKey) {
    if (!matchesQuery(query, feature.name, feature.notes, 'home feature')) continue;
    const count = maintCount.get(key) ?? 0;
    results.push({
      type: 'home_feature',
      id: feature.name,
      title: feature.name,
      subtitle: feature.notes,
      meta: count > 0 ? `${count} task${count !== 1 ? 's' : ''}` : undefined,
      item: feature,
    });
  }
  return results.sort((a, b) => a.title.localeCompare(b.title));
}

function searchCompanies(companies: Company[], query: string): SearchResult[] {
  return companies
    .filter((c) => matchesQuery(
      query,
      c.name,
      c.contactName,
      c.serviceType,
      c.phone,
      c.email,
      c.notes,
      c.address,
      c.city,
      c.state,
      c.zipCode,
      c.website,
      c.licenseNumber,
      c.insuranceInfo,
    ))
    .map((c) => ({
      type: 'company' as const,
      id: c.id,
      title: c.name,
      subtitle: c.serviceType,
      meta: c.contactName,
      item: c,
    }));
}

function searchWorkLogs(
  workLogs: CompanyWorkLog[],
  companyMap: Map<string, Company>,
  query: string,
): SearchResult[] {
  const results: SearchResult[] = [];
  for (const log of workLogs) {
    const company = companyMap.get(log.companyId);
    if (!matchesQuery(
      query,
      log.description,
      log.notes,
      log.completedDate,
      log.completedDateStart,
      log.completedDateEnd,
      log.totalPrice,
      company?.name,
      company?.serviceType,
      'work log service',
    )) {
      continue;
    }
    const dateLabel =
      log.completedDate ||
      [log.completedDateStart, log.completedDateEnd].filter(Boolean).join(' – ') ||
      undefined;
    results.push({
      type: 'work_log',
      id: log.id,
      parentId: log.companyId,
      title: log.description,
      subtitle: company?.name,
      meta: [dateLabel, log.totalPrice].filter(Boolean).join(' • ') || undefined,
      item: log,
    });
  }
  return results;
}

function searchWarranties(warranties: Warranty[], query: string, includeArchived: boolean): SearchResult[] {
  return sortActiveFirst(
    warranties
      .filter((w) => (includeArchived || !w.isArchived) && matchesQuery(
        query,
        w.name,
        w.warrantyType,
        w.description,
        w.companyName,
        w.linkedItemName,
        w.notes,
        w.purchaseDate,
        w.purchasePrice,
        w.registrationNumber,
        w.registrationNotes,
        w.extendedWarrantyProvider,
        w.extendedWarrantyNotes,
      ))
      .map((w) => ({
        type: 'warranty' as const,
        id: w.id,
        title: w.name,
        subtitle: w.warrantyType,
        meta: w.warrantyEndDate ? `Expires: ${w.warrantyEndDate}` : undefined,
        isArchived: !!w.isArchived,
        item: w,
      })),
  );
}

// Flatten maintenance parts into searchable strings
function getMaintenanceSearchStrings(
  m: MaintenanceSchedule,
  applianceMap: Map<string, Appliance>,
  vehicleMap: Map<string, Vehicle>,
  companyMap: Map<string, Company>,
  petMap: Map<string, Pet>,
): (string | undefined)[] {
  const partStrings = m.parts?.flatMap((p) => [p.name, p.partNumber, p.cost].filter(Boolean)) ?? [];
  const frequencyStr = m.frequency != null && m.frequencyUnit
    ? `${m.frequency} ${m.frequencyUnit}`
    : undefined;
  const appliance = m.applianceId ? applianceMap.get(m.applianceId) : undefined;
  const vehicle = m.vehicleId ? vehicleMap.get(m.vehicleId) : undefined;
  const company = m.companyId ? companyMap.get(m.companyId) : undefined;
  const pet = m.petId ? petMap.get(m.petId) : undefined;
  return [
    m.description,
    m.partNumber,
    m.homeFeature,
    m.careType,
    m.dosage,
    m.pharmacy,
    m.rxNumber,
    frequencyStr,
    appliance?.model,
    appliance?.manufacturer,
    vehicle?.name,
    vehicle?.make,
    vehicle?.model,
    company?.name,
    pet?.name,
    ...partStrings,
  ];
}

function searchMaintenance(
  maintenance: MaintenanceSchedule[],
  applianceMap: Map<string, Appliance>,
  vehicleMap: Map<string, Vehicle>,
  companyMap: Map<string, Company>,
  petMap: Map<string, Pet>,
  query: string,
  includeArchived: boolean,
): SearchResult[] {
  return sortActiveFirst(
    maintenance
      .filter((m) => (includeArchived || !m.isArchived) && matchesQuery(
        query,
        ...getMaintenanceSearchStrings(m, applianceMap, vehicleMap, companyMap, petMap),
      ))
      .map((m) => {
        const subject =
          m.homeFeature ||
          (m.petId ? petMap.get(m.petId)?.name : undefined) ||
          (m.vehicleId ? vehicleMap.get(m.vehicleId)?.name : undefined) ||
          (m.applianceId ? applianceMap.get(m.applianceId)?.model : undefined);
        return {
          type: 'maintenance' as const,
          id: m.id,
          title: m.description,
          subtitle: subject || (m.partNumber ? `Part: ${m.partNumber}` : undefined),
          meta: formatScheduleInterval(m, { shortUsage: true }),
          isArchived: !!m.isArchived,
          item: m,
        };
      }),
  );
}

function searchMaintenanceCompletions(
  completions: MaintenanceCompletion[],
  maintenanceMap: Map<string, MaintenanceSchedule>,
  applianceMap: Map<string, Appliance>,
  vehicleMap: Map<string, Vehicle>,
  companyMap: Map<string, Company>,
  query: string,
  includeArchived: boolean,
): SearchResult[] {
  const results: SearchResult[] = [];
  for (const c of completions) {
    const parent = maintenanceMap.get(c.maintenanceId);
    if (!parent) continue;
    if (!includeArchived && parent.isArchived) continue;
    const partStrings = c.parts?.flatMap((p) => [p.name, p.partNumber, p.cost].filter(Boolean)) ?? [];
    const recStrings = c.recommendations?.flatMap((r) => [r.text, r.urgency, r.estimatedCost].filter(Boolean)) ?? [];
    const appliance = parent.applianceId ? applianceMap.get(parent.applianceId) : undefined;
    const vehicle = parent.vehicleId ? vehicleMap.get(parent.vehicleId) : undefined;
    const company = parent.companyId ? companyMap.get(parent.companyId) : undefined;
    if (!matchesQuery(
      query,
      c.notes,
      c.cost,
      c.completedDate,
      c.mileageAtCompletion,
      parent.description,
      parent.homeFeature,
      appliance?.model,
      appliance?.manufacturer,
      vehicle?.name,
      vehicle?.make,
      vehicle?.model,
      company?.name,
      c.recommendations && c.recommendations.length > 0 ? 'recommendation follow-up' : undefined,
      ...partStrings,
      ...recStrings,
    )) {
      continue;
    }
    const openRec = c.recommendations?.find((r) => r.status === 'open');
    results.push({
      type: 'maintenance_completion',
      id: c.id,
      parentId: parent.id,
      parentMaintenance: parent,
      title: parent.description,
      subtitle:
        c.notes ||
        (openRec ? `Follow-up: ${openRec.text}` : undefined) ||
        (c.mileageAtCompletion ? `Reading: ${c.mileageAtCompletion}` : 'Completed'),
      meta: c.completedDate,
      isArchived: !!parent.isArchived,
      item: c,
    });
  }
  return sortActiveFirst(results);
}

const PROJECT_STATUS_LABELS: Record<NonNullable<Project['status']>, string> = {
  planning: 'Planning',
  in_progress: 'In Progress',
  on_hold: 'On Hold',
  completed: 'Completed',
};

const VET_VISIT_TYPE_LABELS = new Map<string, string>(
  VET_VISIT_TYPES.map((t) => [t.value, t.label]),
);

function searchPets(pets: Pet[], query: string, includeArchived: boolean): SearchResult[] {
  return sortActiveFirst(
    pets
      .filter((p) => (includeArchived || !p.isArchived) && matchesQuery(
        query,
        p.name,
        p.petType,
        p.species,
        p.breed,
        p.birthDate,
        p.adoptionDate,
        p.weight,
        p.color,
        p.microchipId,
        p.licenseNumber,
        p.vetClinic,
        p.vetPhone,
        p.allergies,
        p.medications,
        p.medicalConditions,
        p.lastVetVisit,
        p.notes,
      ))
      .map((p) => ({
        type: 'pet' as const,
        id: p.id,
        title: p.name,
        subtitle: [p.species, p.breed].filter(Boolean).join(' • '),
        meta: p.petType,
        isArchived: !!p.isArchived,
        item: p,
      })),
  );
}

function searchVetVisits(
  vetVisits: VetVisit[],
  petMap: Map<string, Pet>,
  query: string,
  includeArchived: boolean,
): SearchResult[] {
  const results: SearchResult[] = [];
  for (const v of vetVisits) {
    const pet = petMap.get(v.petId);
    if (!includeArchived && pet?.isArchived) continue;
    const typeLabel = VET_VISIT_TYPE_LABELS.get(v.visitType) ?? v.visitType;
    if (!matchesQuery(
      query,
      v.reason,
      v.diagnosis,
      v.treatment,
      v.prescriptions,
      v.vetClinic,
      v.veterinarian,
      v.visitDate,
      v.followUpDate,
      v.followUpNotes,
      v.notes,
      v.vaccinations?.join(' '),
      typeLabel,
      pet?.name,
      'vet visit',
    )) {
      continue;
    }
    results.push({
      type: 'vet_visit',
      id: v.id,
      parentId: v.petId,
      title: v.reason || typeLabel,
      subtitle: [pet?.name, v.vetClinic].filter(Boolean).join(' • ') || typeLabel,
      meta: v.visitDate,
      isArchived: !!pet?.isArchived,
      item: v,
    });
  }
  return sortActiveFirst(results);
}

function searchProjects(projects: Project[], query: string, includeArchived: boolean): SearchResult[] {
  return sortActiveFirst(
    projects
      .filter((p) => (includeArchived || !p.isArchived) && matchesQuery(
        query,
        p.name,
        p.description,
        p.startDate,
        p.status,
        p.status ? PROJECT_STATUS_LABELS[p.status] : undefined,
        p.budget,
        p.completionDate,
        p.targetCompletionDate,
        p.notes,
      ))
      .map((p) => ({
        type: 'project' as const,
        id: p.id,
        title: p.name,
        subtitle: p.description,
        meta: p.status ? PROJECT_STATUS_LABELS[p.status] : undefined,
        isArchived: !!p.isArchived,
        item: p,
      })),
  );
}

function searchProjectItems(
  tasks: ProjectTask[],
  materials: ProjectMaterial[],
  entries: ProjectEntry[],
  research: ProjectResearchNote[],
  projectMap: Map<string, Project>,
  query: string,
  includeArchived: boolean,
): SearchResult[] {
  const results: SearchResult[] = [];

  for (const t of tasks) {
    const project = projectMap.get(t.projectId);
    if (!includeArchived && project?.isArchived) continue;
    if (!matchesQuery(
      query,
      t.description,
      t.priority,
      t.dueDate,
      t.completedDate,
      'task',
      project?.name,
    )) {
      continue;
    }
    results.push({
      type: 'project_item',
      id: `task-${t.id}`,
      parentId: t.projectId,
      title: t.description,
      subtitle: project?.name,
      meta: t.isCompleted ? 'Completed Task' : 'Task',
      isArchived: !!project?.isArchived,
      item: t,
    });
  }

  for (const m of materials) {
    const project = projectMap.get(m.projectId);
    if (!includeArchived && project?.isArchived) continue;
    if (!matchesQuery(
      query,
      m.name,
      m.category,
      m.vendor,
      m.notes,
      m.totalPrice,
      m.purchasedDate,
      'material',
      project?.name,
    )) {
      continue;
    }
    results.push({
      type: 'project_item',
      id: `material-${m.id}`,
      parentId: m.projectId,
      title: m.name,
      subtitle: [project?.name, m.vendor].filter(Boolean).join(' • ') || undefined,
      meta: 'Material',
      isArchived: !!project?.isArchived,
      item: m,
    });
  }

  for (const e of entries) {
    const project = projectMap.get(e.projectId);
    if (!includeArchived && project?.isArchived) continue;
    if (!matchesQuery(
      query,
      e.title,
      e.content,
      e.entryDate,
      'diary',
      project?.name,
    )) {
      continue;
    }
    results.push({
      type: 'project_item',
      id: `entry-${e.id}`,
      parentId: e.projectId,
      title: e.title || e.content.slice(0, 60) || 'Diary Entry',
      subtitle: [project?.name, e.entryDate].filter(Boolean).join(' • ') || undefined,
      meta: 'Diary',
      isArchived: !!project?.isArchived,
      item: e,
    });
  }

  for (const r of research) {
    const project = projectMap.get(r.projectId);
    if (!includeArchived && project?.isArchived) continue;
    const docNames = r.documents?.map((d) => d.name).filter(Boolean).join(' ');
    const quotesText = r.quotes?.join(' ');
    if (!matchesQuery(
      query,
      r.description,
      r.content,
      quotesText,
      docNames,
      'research',
      project?.name,
    )) {
      continue;
    }
    results.push({
      type: 'project_item',
      id: `research-${r.id}`,
      parentId: r.projectId,
      title: r.description,
      subtitle: project?.name,
      meta: 'Research',
      isArchived: !!project?.isArchived,
      item: r,
    });
  }

  return sortActiveFirst(results);
}

function searchUtilityReadings(
  readings: UtilityReading[],
  companyMap: Map<string, Company>,
  query: string,
  includeArchived: boolean,
): SearchResult[] {
  return sortActiveFirst(
    readings
      .filter((r) => {
        if (!includeArchived && r.isArchived) return false;
        const meta = UTILITY_TYPE_META[r.utilityType];
        const companyName = r.companyId ? companyMap.get(r.companyId)?.name : undefined;
        return matchesQuery(
          query,
          meta.label,
          r.utilityType,
          r.unit,
          UTILITY_UNIT_LABELS[r.unit],
          r.periodStart,
          r.periodEnd,
          r.meterId,
          r.notes,
          companyName,
          'utility bill reading meter',
        );
      })
      .map((r) => {
        const meta = UTILITY_TYPE_META[r.utilityType];
        const companyName = r.companyId ? companyMap.get(r.companyId)?.name : undefined;
        const parsedAmount = r.billAmount ? Number(r.billAmount) : NaN;
        const costText = Number.isFinite(parsedAmount)
          ? ` · ${formatCurrency(parsedAmount, r.currency ?? 'USD')}`
          : '';
        return {
          type: 'utility_reading' as const,
          id: r.id,
          title: `${meta.label} (${formatPeriodSpan(r.periodStart, r.periodEnd)})`,
          subtitle: companyName,
          meta: `${formatUsageNumber(r.usageAmount)} ${UTILITY_UNIT_LABELS[r.unit]}${costText}`,
          isArchived: !!r.isArchived,
          item: r,
        };
      }),
  );
}

/**
 * Global search hook that searches across all data types, child records,
 * home features, and property essentials with multi-token matching.
 */
export function useGlobalSearch(
  query: string,
  options?: GlobalSearchOptions,
): {
  results: GroupedSearchResults;
  totalCount: number;
  archivedMatchCount: number;
  isLoading: boolean;
  hasQuery: boolean;
} {
  const includeArchived = options?.includeArchived ?? false;

  const property = useProperty();
  const { allHomeFeatures } = useCustomHomeFeatures();
  const { data: featureRecords = [], isLoading: featuresLoading } = usePlaceRecords('feature');
  const { data: appliances = [], isLoading: appliancesLoading } = useAppliances();
  const { data: vehicles = [], isLoading: vehiclesLoading } = useVehicles();
  const { data: companies = [], isLoading: companiesLoading } = useCompanies();
  const { data: workLogs = [], isLoading: workLogsLoading } = useCompanyWorkLogs();
  const { data: warranties = [], isLoading: warrantiesLoading } = useWarranties();
  const { data: maintenance = [], isLoading: maintenanceLoading } = useMaintenance();
  const { data: completions = [], isLoading: completionsLoading } = useMaintenanceCompletions();
  const { data: pets = [], isLoading: petsLoading } = usePets();
  const { data: vetVisits = [], isLoading: vetVisitsLoading } = useVetVisits();
  const { data: projects = [], isLoading: projectsLoading } = useProjects();
  const { data: projectTasks = [], isLoading: tasksLoading } = useAllProjectTasks();
  const { data: projectMaterials = [], isLoading: materialsLoading } = useAllProjectMaterials();
  const { data: projectEntries = [], isLoading: entriesLoading } = useAllProjectEntries();
  const { data: projectResearch = [], isLoading: researchLoading } = useAllProjectResearch();
  const { data: utilityReadings = [], isLoading: utilitiesLoading } = useUtilityReadings();

  const isLoading =
    featuresLoading ||
    appliancesLoading ||
    vehiclesLoading ||
    companiesLoading ||
    workLogsLoading ||
    warrantiesLoading ||
    maintenanceLoading ||
    completionsLoading ||
    petsLoading ||
    vetVisitsLoading ||
    projectsLoading ||
    tasksLoading ||
    materialsLoading ||
    entriesLoading ||
    researchLoading ||
    utilitiesLoading;

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;

  const { results, totalCount, archivedMatchCount } = useMemo(() => {
    if (!hasQuery) {
      return { results: EMPTY_RESULTS, totalCount: 0, archivedMatchCount: 0 };
    }

    const applianceMap = new Map(appliances.map((a) => [a.id, a]));
    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
    const companyMap = new Map(companies.map((c) => [c.id, c]));
    const maintenanceMap = new Map(maintenance.map((m) => [m.id, m]));
    const petMap = new Map(pets.map((p) => [p.id, p]));
    const projectMap = new Map(projects.map((p) => [p.id, p]));

    const buildGroups = (withArchived: boolean): GroupedSearchResults => ({
      property: searchProperty(property, trimmedQuery),
      appliances: searchAppliances(appliances, trimmedQuery, withArchived),
      vehicles: searchVehicles(vehicles, trimmedQuery, withArchived),
      homeFeatures: searchHomeFeatures(allHomeFeatures, featureRecords, maintenance, warranties, trimmedQuery, withArchived),
      companies: searchCompanies(companies, trimmedQuery),
      warranties: searchWarranties(warranties, trimmedQuery, withArchived),
      maintenance: searchMaintenance(maintenance, applianceMap, vehicleMap, companyMap, petMap, trimmedQuery, withArchived),
      maintenanceCompletions: searchMaintenanceCompletions(completions, maintenanceMap, applianceMap, vehicleMap, companyMap, trimmedQuery, withArchived),
      pets: searchPets(pets, trimmedQuery, withArchived),
      vetVisits: searchVetVisits(vetVisits, petMap, trimmedQuery, withArchived),
      workLogs: searchWorkLogs(workLogs, companyMap, trimmedQuery),
      projects: searchProjects(projects, trimmedQuery, withArchived),
      projectItems: searchProjectItems(
        projectTasks,
        projectMaterials,
        projectEntries,
        projectResearch,
        projectMap,
        trimmedQuery,
        withArchived,
      ),
      utilityReadings: searchUtilityReadings(utilityReadings, companyMap, trimmedQuery, withArchived),
    });

    const activeResults = buildGroups(includeArchived);
    const activeCount = countGroupResults(activeResults);

    let extraArchived = 0;
    if (!includeArchived) {
      const allCount = countGroupResults(buildGroups(true));
      extraArchived = Math.max(0, allCount - activeCount);
    }

    return {
      results: activeResults,
      totalCount: activeCount,
      archivedMatchCount: extraArchived,
    };
  }, [
    hasQuery,
    trimmedQuery,
    includeArchived,
    property,
    allHomeFeatures,
    featureRecords,
    appliances,
    vehicles,
    companies,
    workLogs,
    warranties,
    maintenance,
    completions,
    pets,
    vetVisits,
    projects,
    projectTasks,
    projectMaterials,
    projectEntries,
    projectResearch,
    utilityReadings,
  ]);

  return {
    results,
    totalCount,
    archivedMatchCount,
    isLoading,
    hasQuery,
  };
}

/**
 * Get a flat list of all search results (useful for simple list rendering)
 */
export function useFlatSearchResults(
  query: string,
  options?: GlobalSearchOptions,
): {
  results: SearchResult[];
  isLoading: boolean;
  hasQuery: boolean;
} {
  const { results, isLoading, hasQuery } = useGlobalSearch(query, options);

  const flatResults = useMemo(() => {
    return [
      ...results.property,
      ...results.appliances,
      ...results.vehicles,
      ...results.homeFeatures,
      ...results.companies,
      ...results.workLogs,
      ...results.warranties,
      ...results.maintenance,
      ...results.maintenanceCompletions,
      ...results.pets,
      ...results.vetVisits,
      ...results.projects,
      ...results.projectItems,
      ...results.utilityReadings,
    ];
  }, [results]);

  return {
    results: flatResults,
    isLoading,
    hasQuery,
  };
}
