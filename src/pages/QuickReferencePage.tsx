import { useMemo, useState } from 'react';
import { useSeoMeta } from '@unhead/react';
import {
  AlertTriangle,
  Building2,
  ClipboardCheck,
  Copy,
  Droplets,
  Flame,
  Home,
  KeyRound,
  PawPrint,
  Pencil,
  Phone,
  Printer,
  ShieldAlert,
  Stethoscope,
  Trash2,
  Wifi,
  Zap,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  DetailLoadingSkeleton,
  DetailPageGate,
  DetailPageShell,
} from '@/components/detail/DetailPageShell';
import { PropertyEditDialog } from '@/components/PropertyEditDialog';
import { useProperty, useProperties } from '@/hooks/useProperty';
import { usePets } from '@/hooks/usePets';
import { useCompanies } from '@/hooks/useCompanies';
import { toast } from '@/hooks/useToast';
import { getPropertyWifiNetworks } from '@/lib/propertyWifi';
import {
  buildQuickReferenceText,
  isEmergencyCompany,
  type QuickReferenceOptions,
} from '@/lib/quickReference';

function QuickReferenceContent() {
  useSeoMeta({
    title: 'House & Pet Sitter Reference | Cypher Log',
    description: 'Printable emergency shutoffs, utility info, pet care, and key service contacts.',
  });

  const property = useProperty();
  const { isLoading: propertyLoading } = useProperties();
  const { data: pets = [], isLoading: petsLoading } = usePets();
  const { data: companies = [], isLoading: companiesLoading } = useCompanies();

  const [editOpen, setEditOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [options, setOptions] = useState<QuickReferenceOptions>({
    tripNote: '',
    includeWifiPassword: false,
    includeEntryNotes: true,
    includePets: true,
    includeCompanies: true,
    showAllCompanies: false,
    includeSystems: false,
  });

  const activePets = useMemo(() => pets.filter((p) => !p.isArchived), [pets]);
  const companyMap = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);
  const linkedVetIds = useMemo(
    () =>
      new Set(
        activePets.map((p) => p.vetCompanyId).filter((id): id is string => Boolean(id)),
      ),
    [activePets],
  );
  const filteredCompanies = useMemo(
    () =>
      options.showAllCompanies
        ? companies
        : companies.filter((c) => isEmergencyCompany(c, linkedVetIds)),
    [companies, options.showAllCompanies, linkedVetIds],
  );

  const handleCopyText = async () => {
    try {
      const text = buildQuickReferenceText({
        property,
        pets: activePets,
        companies,
        options,
      });
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast({ title: 'Copied', description: 'Quick reference copied as plain text.' });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy to clipboard.',
        variant: 'destructive',
      });
    }
  };

  if (propertyLoading || petsLoading || companiesLoading) {
    return <DetailLoadingSkeleton />;
  }

  const wifiNetworks = getPropertyWifiNetworks(property);

  const hasAnyEssentials = Boolean(
    property?.waterShutoff ||
      property?.gasShutoff ||
      property?.breakerPanel ||
      wifiNetworks.length > 0 ||
      property?.trashSchedule ||
      (options.includeEntryNotes && property?.entryNotes),
  );

  const hasAnySystems = Boolean(
    property &&
      (property.yearBuilt != null ||
        property.squareFootage ||
        property.lotSize ||
        property.bedrooms != null ||
        property.bathrooms != null ||
        property.roofType ||
        property.roofAge ||
        property.hvacType ||
        property.heatingCooling ||
        property.waterSource ||
        property.sewerType ||
        property.notes),
  );

  const generatedDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <DetailPageShell
      backTo="/"
      backLabel="Back to Home"
      icon={
        <div className="p-2 rounded-lg bg-primary/10">
          <ShieldAlert className="h-6 w-6 text-primary" />
        </div>
      }
      title="House & Pet Sitter Reference"
      subtitle="Emergency shutoffs, pet care, and key contacts"
      actions={
        <div className="flex items-center gap-2 flex-wrap print:hidden">
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Edit Essentials</span>
          </Button>
          <Button variant="outline" size="sm" onClick={handleCopyText}>
            {copied ? (
              <ClipboardCheck className="h-4 w-4 sm:mr-2 text-green-600" />
            ) : (
              <Copy className="h-4 w-4 sm:mr-2" />
            )}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy Text'}</span>
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4 sm:mr-2" />
            <span>Print / PDF</span>
          </Button>
        </div>
      }
    >
      {/* Screen-only Customize Sheet controls */}
      <Card className="print:hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Customize Sheet</CardTitle>
          <CardDescription>
            Choose what to include before printing or copying for a house or pet sitter.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="trip-note">Trip / Sitter Note (optional, not saved)</Label>
            <Input
              id="trip-note"
              value={options.tripNote}
              onChange={(e) => setOptions((o) => ({ ...o, tripNote: e.target.value }))}
              placeholder="e.g. Away Dec 24–28 • Call or text anytime"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="opt-wifi" className="text-sm font-normal cursor-pointer">
                Wi-Fi password
              </Label>
              <Switch
                id="opt-wifi"
                checked={options.includeWifiPassword}
                onCheckedChange={(checked) =>
                  setOptions((o) => ({ ...o, includeWifiPassword: checked }))
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="opt-entry" className="text-sm font-normal cursor-pointer">
                Entry &amp; house notes
              </Label>
              <Switch
                id="opt-entry"
                checked={options.includeEntryNotes}
                onCheckedChange={(checked) =>
                  setOptions((o) => ({ ...o, includeEntryNotes: checked }))
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="opt-pets" className="text-sm font-normal cursor-pointer">
                Pets &amp; care
              </Label>
              <Switch
                id="opt-pets"
                checked={options.includePets}
                onCheckedChange={(checked) => setOptions((o) => ({ ...o, includePets: checked }))}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="opt-companies" className="text-sm font-normal cursor-pointer">
                Key service contacts
              </Label>
              <Switch
                id="opt-companies"
                checked={options.includeCompanies}
                onCheckedChange={(checked) =>
                  setOptions((o) => ({ ...o, includeCompanies: checked }))
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="opt-all-companies" className="text-sm font-normal cursor-pointer">
                Include all companies
              </Label>
              <Switch
                id="opt-all-companies"
                checked={options.showAllCompanies}
                disabled={!options.includeCompanies}
                onCheckedChange={(checked) =>
                  setOptions((o) => ({ ...o, showAllCompanies: checked }))
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="opt-systems" className="text-sm font-normal cursor-pointer">
                Home systems
              </Label>
              <Switch
                id="opt-systems"
                checked={options.includeSystems}
                onCheckedChange={(checked) =>
                  setOptions((o) => ({ ...o, includeSystems: checked }))
                }
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Printable Sheet Container */}
      <div className="space-y-5">
        {/* Print-only title header */}
        <div className="hidden print:block border-b-2 border-black pb-3 mb-4">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="text-2xl font-bold text-black">
              {property?.name || 'House & Pet Sitter Reference'}
            </h1>
            <span className="text-xs text-gray-600 shrink-0">Updated {generatedDate}</span>
          </div>
          {property?.address && <p className="text-sm text-gray-800 mt-1">{property.address}</p>}
        </div>

        {/* Optional Trip Note Callout */}
        {options.tripNote.trim() && (
          <div className="print-avoid-break rounded-lg border border-primary/40 bg-primary/5 px-4 py-3 text-sm font-medium text-foreground print:border-black print:bg-gray-100">
            {options.tripNote.trim()}
          </div>
        )}

        {/* Home & Emergency Contacts */}
        <Card className="print-avoid-break">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Home className="h-5 w-5 text-primary" />
              Home &amp; Emergency Contacts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {property ? (
              <div className="space-y-1">
                <p className="font-semibold text-base text-foreground">{property.name}</p>
                {property.address && <p className="text-muted-foreground">{property.address}</p>}
              </div>
            ) : (
              <p className="text-muted-foreground">
                No property profile added yet.{' '}
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="text-primary hover:underline print:hidden"
                >
                  Add property &amp; essentials
                </button>
              </p>
            )}

            {property?.emergencyContacts ? (
              <div className="pt-2 border-t border-border/60">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                  Emergency &amp; Neighbor Contacts
                </p>
                <p className="whitespace-pre-wrap text-foreground">{property.emergencyContacts}</p>
              </div>
            ) : (
              property && (
                <p className="text-xs text-muted-foreground print:hidden">
                  No emergency or neighbor contacts added yet.{' '}
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="text-primary hover:underline"
                  >
                    Add contacts
                  </button>
                </p>
              )
            )}
          </CardContent>
        </Card>

        {/* Shutoffs, Utilities & House Info */}
        <Card className="print-avoid-break">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <KeyRound className="h-5 w-5 text-primary" />
              Shutoffs, Utilities &amp; House Info
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {!hasAnyEssentials ? (
              <p className="text-muted-foreground">
                No shutoff locations or house essentials saved yet.{' '}
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="text-primary hover:underline print:hidden"
                >
                  Edit Essentials
                </button>
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {property?.waterShutoff && (
                    <div className="flex items-start gap-2.5">
                      <Droplets className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Water Main Shutoff
                        </p>
                        <p className="text-foreground">{property.waterShutoff}</p>
                      </div>
                    </div>
                  )}

                  {property?.gasShutoff && (
                    <div className="flex items-start gap-2.5">
                      <Flame className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Gas Shutoff
                        </p>
                        <p className="text-foreground">{property.gasShutoff}</p>
                      </div>
                    </div>
                  )}

                  {property?.breakerPanel && (
                    <div className="flex items-start gap-2.5">
                      <Zap className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Breaker Panel
                        </p>
                        <p className="text-foreground">{property.breakerPanel}</p>
                      </div>
                    </div>
                  )}

                  {wifiNetworks.length > 0 && (
                    <div className={wifiNetworks.length > 1 ? 'flex items-start gap-2.5 sm:col-span-2' : 'flex items-start gap-2.5'}>
                      <Wifi className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <div className="space-y-2 min-w-0 flex-1">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          {wifiNetworks.length > 1 ? 'Wi-Fi Networks' : 'Wi-Fi'}
                        </p>
                        <div className="space-y-1.5">
                          {wifiNetworks.map((net) => (
                            <div key={net.id} className="text-foreground">
                              <p className="flex items-center flex-wrap gap-1.5">
                                {net.label && (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-medium">
                                    {net.label}
                                  </Badge>
                                )}
                                <span>{net.ssid}</span>
                                {net.notes && (
                                  <span className="text-xs text-muted-foreground">— {net.notes}</span>
                                )}
                              </p>
                              {options.includeWifiPassword && net.password && (
                                <p className="font-mono text-xs mt-0.5 text-muted-foreground">
                                  Password: <span className="text-foreground">{net.password}</span>
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {property?.trashSchedule && (
                    <div className="flex items-start gap-2.5 sm:col-span-2">
                      <Trash2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                          Trash &amp; Recycling
                        </p>
                        <p className="text-foreground">{property.trashSchedule}</p>
                      </div>
                    </div>
                  )}
                </div>

                {options.includeEntryNotes && property?.entryNotes && (
                  <div className="pt-3 border-t border-border/60">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                      Entry &amp; House Instructions
                    </p>
                    <p className="whitespace-pre-wrap text-foreground">{property.entryNotes}</p>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Pets & Care */}
        {options.includePets && activePets.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <PawPrint className="h-5 w-5 text-primary" />
              Pets &amp; Care
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activePets.map((pet) => {
                const linkedVet = pet.vetCompanyId ? companyMap.get(pet.vetCompanyId) : undefined;
                const vetName = linkedVet?.name || pet.vetClinic;
                const vetPhone = linkedVet?.phone || pet.vetPhone;
                const hasMedicalAlert = Boolean(
                  pet.allergies || pet.medications || pet.medicalConditions,
                );

                return (
                  <Card key={pet.id} className="print-avoid-break">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-base">{pet.name}</CardTitle>
                        <Badge variant="secondary">{pet.petType}</Badge>
                      </div>
                      {(pet.species || pet.breed || pet.weight) && (
                        <CardDescription>
                          {[pet.species, pet.breed, pet.weight].filter(Boolean).join(' • ')}
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-2.5 text-sm">
                      {(pet.microchipId || pet.licenseNumber) && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          {pet.microchipId && (
                            <span>
                              Microchip: <span className="font-mono text-foreground">{pet.microchipId}</span>
                            </span>
                          )}
                          {pet.licenseNumber && (
                            <span>
                              License: <span className="font-mono text-foreground">{pet.licenseNumber}</span>
                            </span>
                          )}
                        </div>
                      )}

                      {hasMedicalAlert && (
                        <div className="rounded-md border border-amber-300/70 bg-amber-50/70 dark:bg-amber-950/20 p-2.5 space-y-1 text-xs print:border-black print:bg-gray-100">
                          {pet.allergies && (
                            <p className="flex items-start gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5 print:text-black" />
                              <span>
                                <strong className="font-semibold">Allergies:</strong> {pet.allergies}
                              </span>
                            </p>
                          )}
                          {pet.medications && (
                            <p>
                              <strong className="font-semibold">Medications:</strong> {pet.medications}
                            </p>
                          )}
                          {pet.medicalConditions && (
                            <p>
                              <strong className="font-semibold">Conditions:</strong>{' '}
                              {pet.medicalConditions}
                            </p>
                          )}
                        </div>
                      )}

                      {(vetName || vetPhone) && (
                        <div className="flex items-start gap-2 text-xs">
                          <Stethoscope className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold text-foreground">Vet: </span>
                            <span className="text-muted-foreground">
                              {vetName}
                              {vetName && vetPhone ? ' • ' : ''}
                              {vetPhone && (
                                <a
                                  href={`tel:${vetPhone}`}
                                  className="text-primary hover:underline print:text-black print:no-underline"
                                >
                                  {vetPhone}
                                </a>
                              )}
                            </span>
                          </div>
                        </div>
                      )}

                      {pet.notes && (
                        <div className="pt-2 border-t border-border/60">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-0.5">
                            Care &amp; Feeding Notes
                          </p>
                          <p className="text-xs whitespace-pre-wrap text-foreground">{pet.notes}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        )}

        {/* Key Contacts & Service Providers */}
        {options.includeCompanies && filteredCompanies.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              {options.showAllCompanies ? 'All Service Providers' : 'Key Contacts & Service Providers'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCompanies.map((company) => (
                <Card key={company.id} className="print-avoid-break">
                  <CardContent className="pt-4 space-y-1.5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-foreground">{company.name}</p>
                      <Badge variant="outline" className="shrink-0 text-xs">
                        {company.serviceType}
                      </Badge>
                    </div>
                    {company.contactName && (
                      <p className="text-xs text-muted-foreground">{company.contactName}</p>
                    )}
                    {company.phone && (
                      <p className="text-xs flex items-center gap-1.5">
                        <Phone className="h-3 w-3 text-muted-foreground shrink-0" />
                        <a
                          href={`tel:${company.phone}`}
                          className="text-primary hover:underline print:text-black print:no-underline"
                        >
                          {company.phone}
                        </a>
                      </p>
                    )}
                    {company.email && (
                      <p className="text-xs text-muted-foreground truncate">{company.email}</p>
                    )}
                    {company.notes && (
                      <p className="text-xs text-muted-foreground whitespace-pre-wrap pt-1 border-t border-border/50">
                        {company.notes}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Home Systems Snapshot */}
        {options.includeSystems && hasAnySystems && property && (
          <Card className="print-avoid-break">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Home className="h-5 w-5 text-primary" />
                Home Systems Snapshot
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-muted-foreground">
                {property.yearBuilt != null && <li>Year built: {property.yearBuilt}</li>}
                {property.squareFootage && <li>Square footage: {property.squareFootage}</li>}
                {property.lotSize && <li>Lot size: {property.lotSize}</li>}
                {(property.bedrooms != null || property.bathrooms != null) && (
                  <li>
                    {[
                      property.bedrooms != null && `${property.bedrooms} bed`,
                      property.bathrooms != null && `${property.bathrooms} bath`,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </li>
                )}
                {(property.roofType || property.roofAge) && (
                  <li>
                    Roof: {property.roofType || 'Unknown type'}
                    {property.roofAge ? ` (${property.roofAge})` : ''}
                  </li>
                )}
                {property.hvacType && <li>HVAC: {property.hvacType}</li>}
                {property.heatingCooling && <li>Heating / cooling: {property.heatingCooling}</li>}
                {(property.waterSource || property.sewerType) && (
                  <li>
                    Water: {property.waterSource ?? '—'} · Sewer: {property.sewerType ?? '—'}
                  </li>
                )}
              </ul>
              {property.notes && (
                <p className="mt-3 pt-2 border-t border-border/60 whitespace-pre-wrap text-muted-foreground">
                  {property.notes}
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <PropertyEditDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        defaultTab="essentials"
      />
    </DetailPageShell>
  );
}

export function QuickReferencePage() {
  return (
    <DetailPageGate>
      <QuickReferenceContent />
    </DetailPageGate>
  );
}

export default QuickReferencePage;
