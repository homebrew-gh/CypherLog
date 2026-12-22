import { getPropertyWifiNetworks } from '@/lib/propertyWifi';
import type { Company, Pet, Property } from '@/lib/types';

export const EMERGENCY_SERVICE_TYPES = new Set<string>([
  'vet',
  'plumber',
  'electrician',
  'hvac',
  'security',
  'babysitter',
  'healthcare',
  'roofing',
  'septic/sewer',
  'handyman',
  'appliance repair',
]);

export interface QuickReferenceOptions {
  tripNote: string;
  includeWifiPassword: boolean;
  includeEntryNotes: boolean;
  includePets: boolean;
  includeCompanies: boolean;
  showAllCompanies: boolean;
  includeSystems: boolean;
}

export function isEmergencyCompany(company: Company, linkedVetCompanyIds?: Set<string>): boolean {
  if (linkedVetCompanyIds?.has(company.id)) return true;
  return EMERGENCY_SERVICE_TYPES.has((company.serviceType || '').trim().toLowerCase());
}

export function buildQuickReferenceText({
  property,
  pets,
  companies,
  options,
}: {
  property: Property | null;
  pets: Pet[];
  companies: Company[];
  options: QuickReferenceOptions;
}): string {
  const sections: string[] = [];
  const companyMap = new Map(companies.map((c) => [c.id, c]));
  const activePets = pets.filter((p) => !p.isArchived);
  const linkedVetIds = new Set(
    activePets.map((p) => p.vetCompanyId).filter((id): id is string => Boolean(id)),
  );
  const filteredCompanies = options.showAllCompanies
    ? companies
    : companies.filter((c) => isEmergencyCompany(c, linkedVetIds));

  // Title header
  const headerLines = [property?.name || 'House & Pet Sitter Reference'];
  if (property?.address) headerLines.push(property.address);
  if (options.tripNote.trim()) headerLines.push(`Note: ${options.tripNote.trim()}`);
  sections.push(headerLines.join('\n'));

  // Emergency & neighbor contacts
  if (property?.emergencyContacts) {
    sections.push(`EMERGENCY & NEIGHBOR CONTACTS\n${property.emergencyContacts}`);
  }

  // Shutoffs & house essentials
  const essentialLines: string[] = [];
  if (property?.waterShutoff) essentialLines.push(`Water shutoff: ${property.waterShutoff}`);
  if (property?.gasShutoff) essentialLines.push(`Gas shutoff: ${property.gasShutoff}`);
  if (property?.breakerPanel) essentialLines.push(`Breaker panel: ${property.breakerPanel}`);
  for (const net of getPropertyWifiNetworks(property)) {
    const prefix = net.label ? `Wi-Fi (${net.label})` : 'Wi-Fi';
    const body =
      options.includeWifiPassword && net.password
        ? `${net.ssid} (Password: ${net.password})`
        : net.ssid;
    const noteSuffix = net.notes ? ` — ${net.notes}` : '';
    essentialLines.push(`${prefix}: ${body}${noteSuffix}`);
  }
  if (property?.trashSchedule) essentialLines.push(`Trash & recycling: ${property.trashSchedule}`);
  if (options.includeEntryNotes && property?.entryNotes) {
    essentialLines.push(`Entry & house instructions:\n${property.entryNotes}`);
  }
  if (essentialLines.length > 0) {
    sections.push(`SHUTOFFS, UTILITIES & HOUSE INFO\n${essentialLines.join('\n')}`);
  }

  // Pets & care
  if (options.includePets && activePets.length > 0) {
    const petBlocks = activePets.map((pet) => {
      const lines: string[] = [];
      const meta = [pet.petType, pet.species, pet.breed, pet.weight].filter(Boolean).join(' · ');
      lines.push(meta ? `- ${pet.name} (${meta})` : `- ${pet.name}`);
      if (pet.microchipId) lines.push(`  Microchip: ${pet.microchipId}`);
      if (pet.licenseNumber) lines.push(`  License: ${pet.licenseNumber}`);
      if (pet.allergies) lines.push(`  Allergies: ${pet.allergies}`);
      if (pet.medications) lines.push(`  Medications: ${pet.medications}`);
      if (pet.medicalConditions) lines.push(`  Medical conditions: ${pet.medicalConditions}`);

      const linkedVet = pet.vetCompanyId ? companyMap.get(pet.vetCompanyId) : undefined;
      const vetName = linkedVet?.name || pet.vetClinic;
      const vetPhone = linkedVet?.phone || pet.vetPhone;
      if (vetName || vetPhone) {
        lines.push(`  Vet: ${[vetName, vetPhone].filter(Boolean).join(' · ')}`);
      }
      if (pet.notes) lines.push(`  Notes: ${pet.notes}`);
      return lines.join('\n');
    });
    sections.push(`PETS & CARE\n${petBlocks.join('\n\n')}`);
  }

  // Key contacts & service providers
  if (options.includeCompanies && filteredCompanies.length > 0) {
    const companyLines = filteredCompanies.map((c) => {
      const parts = [`- ${c.name} (${c.serviceType})`];
      const details = [c.contactName, c.phone, c.email].filter(Boolean).join(' · ');
      if (details) parts.push(`  ${details}`);
      if (c.notes) parts.push(`  ${c.notes}`);
      return parts.join('\n');
    });
    sections.push(`KEY CONTACTS & SERVICE PROVIDERS\n${companyLines.join('\n')}`);
  }

  // Home systems snapshot
  if (options.includeSystems && property) {
    const sysLines: string[] = [];
    if (property.yearBuilt != null) sysLines.push(`Year built: ${property.yearBuilt}`);
    if (property.squareFootage) sysLines.push(`Square footage: ${property.squareFootage}`);
    if (property.lotSize) sysLines.push(`Lot size: ${property.lotSize}`);
    if (property.bedrooms != null || property.bathrooms != null) {
      sysLines.push(
        [
          property.bedrooms != null && `${property.bedrooms} bed`,
          property.bathrooms != null && `${property.bathrooms} bath`,
        ]
          .filter(Boolean)
          .join(', '),
      );
    }
    if (property.roofType || property.roofAge) {
      sysLines.push(
        `Roof: ${property.roofType || 'Unknown type'}${property.roofAge ? ` (${property.roofAge})` : ''}`,
      );
    }
    if (property.hvacType) sysLines.push(`HVAC: ${property.hvacType}`);
    if (property.heatingCooling) sysLines.push(`Heating / cooling: ${property.heatingCooling}`);
    if (property.waterSource || property.sewerType) {
      sysLines.push(`Water: ${property.waterSource ?? '—'} · Sewer: ${property.sewerType ?? '—'}`);
    }
    if (property.notes) sysLines.push(`Notes: ${property.notes}`);
    if (sysLines.length > 0) {
      sections.push(`HOME SYSTEMS SNAPSHOT\n${sysLines.join('\n')}`);
    }
  }

  return sections.join('\n\n');
}
