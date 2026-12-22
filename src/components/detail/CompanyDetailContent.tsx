import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import {
  Bitcoin,
  Calendar,
  Car,
  ClipboardList,
  DollarSign,
  Edit,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  Hash,
  Mail,
  MapPin,
  Package,
  PawPrint,
  Phone,
  Plus,
  ScrollText,
  Shield,
  Star,
  StickyNote,
  Trash2,
  TreePine,
  Users,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { BlossomDocumentLink } from '@/components/BlossomMedia';
import { CompanyDialog } from '@/components/CompanyDialog';
import { CompanyWorkLogDialog } from '@/components/CompanyWorkLogDialog';
import {
  DetailField,
  DetailLoadingSkeleton,
  DetailNotFound,
  DetailPageShell,
} from '@/components/detail/DetailPageShell';
import { PaymentsCard } from '@/components/payments/PaymentsCard';
import { MaintenanceSection, WarrantySection } from '@/components/detail/AssetRelatedSections';
import { useCompanies, useCompanyById, useCompanyActions } from '@/hooks/useCompanies';
import { useCompanyWorkLogsByCompanyId, useCompanyWorkLogActions } from '@/hooks/useCompanyWorkLogs';
import { useMaintenanceByCompanyId } from '@/hooks/useMaintenance';
import { useWarrantiesByCompanyId } from '@/hooks/useWarranties';
import { useVetVisitsByCompanyId } from '@/hooks/useVetVisits';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { usePets } from '@/hooks/usePets';
import { useProjects } from '@/hooks/useProjects';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import type { CompanyWorkLog, VetVisit } from '@/lib/types';

function formatWorkLogDate(log: CompanyWorkLog): string {
  if (log.completedDate) return log.completedDate;
  if (log.completedDateStart && log.completedDateEnd) {
    return `${log.completedDateStart} – ${log.completedDateEnd}`;
  }
  if (log.completedDateStart) return log.completedDateStart;
  if (log.completedDateEnd) return log.completedDateEnd;
  return '';
}

function parseDateSortKey(dateStr: string | undefined): number {
  if (!dateStr) return 0;
  const parts = dateStr.split('/');
  if (parts.length !== 3) return 0;
  return new Date(parseInt(parts[2], 10), parseInt(parts[0], 10) - 1, parseInt(parts[1], 10)).getTime();
}

type WorkHistoryItem =
  | { type: 'work_log'; log: CompanyWorkLog }
  | { type: 'vet_visit'; visit: VetVisit; petName: string };

function getWorkHistoryItems(
  workLogs: CompanyWorkLog[],
  vetVisits: VetVisit[],
  petIdToName: Map<string, string>,
): WorkHistoryItem[] {
  const items: WorkHistoryItem[] = [
    ...workLogs.map((log) => ({ type: 'work_log' as const, log })),
    ...vetVisits.map((visit) => ({
      type: 'vet_visit' as const,
      visit,
      petName: petIdToName.get(visit.petId) ?? 'Pet',
    })),
  ];
  items.sort((a, b) => {
    const aTime =
      a.type === 'work_log'
        ? a.log.completedDate
          ? parseDateSortKey(a.log.completedDate)
          : parseDateSortKey(a.log.completedDateEnd) || a.log.createdAt * 1000
        : parseDateSortKey(a.visit.visitDate);
    const bTime =
      b.type === 'work_log'
        ? b.log.completedDate
          ? parseDateSortKey(b.log.completedDate)
          : parseDateSortKey(b.log.completedDateEnd) || b.log.createdAt * 1000
        : parseDateSortKey(b.visit.visitDate);
    return bTime - aTime;
  });
  return items;
}

export function CompanyDetailContent({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data: companies = [], isLoading: isCompaniesLoading } = useCompanies();
  const { deleteCompany } = useCompanyActions();
  const company = useCompanyById(id);
  const maintenance = useMaintenanceByCompanyId(id);
  const warranties = useWarrantiesByCompanyId(id);
  const workLogs = useCompanyWorkLogsByCompanyId(id);
  const vetVisitsForCompany = useVetVisitsByCompanyId(id);
  const { data: allPets = [] } = usePets();
  const { data: allProjects = [] } = useProjects();
  const { deleteWorkLog } = useCompanyWorkLogActions();
  const { data: allAppliances = [] } = useAppliances();
  const { data: allVehicles = [] } = useVehicles();
  const { formatForDisplay } = useCurrency();

  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [workLogDialogOpen, setWorkLogDialogOpen] = useState(false);
  const [editingWorkLog, setEditingWorkLog] = useState<CompanyWorkLog | null>(null);
  const [deletingWorkLogId, setDeletingWorkLogId] = useState<string | null>(null);

  useSeoMeta({
    title: company ? `${company.name} - Cypher Log` : 'Company Details - Cypher Log',
    description: company
      ? `Details for ${company.name}${company.serviceType ? ` - ${company.serviceType}` : ''}`
      : 'View company details',
  });

  if (isCompaniesLoading) {
    return <DetailLoadingSkeleton />;
  }

  if (!company) {
    return (
      <DetailNotFound
        entityName="Company"
        backTo="/?tab=companies"
        backLabel="Back to Companies"
      />
    );
  }

  const petIdToName = new Map(allPets.map((p) => [p.id, p.name]));
  const workHistoryItems = getWorkHistoryItems(workLogs, vetVisitsForCompany, petIdToName);

  const linkedApplianceIds = [...new Set(maintenance.filter((m) => m.applianceId).map((m) => m.applianceId!))];
  const linkedVehicleIds = [...new Set(maintenance.filter((m) => m.vehicleId).map((m) => m.vehicleId!))];
  const linkedAppliances = allAppliances.filter((a) => linkedApplianceIds.includes(a.id));
  const linkedVehicles = allVehicles.filter((v) => linkedVehicleIds.includes(v.id));
  const linkedHomeFeatures = [...new Set(maintenance.filter((m) => m.homeFeature).map((m) => m.homeFeature!))];
  const linkedPets = allPets.filter((p) => p.vetCompanyId === id);
  const linkedProjects = allProjects.filter((p) => p.companyIds?.includes(id));

  const hasLinkedRecords =
    linkedAppliances.length > 0 ||
    linkedVehicles.length > 0 ||
    linkedHomeFeatures.length > 0 ||
    linkedPets.length > 0 ||
    linkedProjects.length > 0;

  const startDate = new Date().toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  });

  const handleDeleteCompany = async () => {
    setIsDeleting(true);
    try {
      await deleteCompany(company.id);
      toast({
        title: 'Company deleted',
        description: `"${company.name}" has been deleted.`,
      });
      navigate('/?tab=companies');
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete company. Please try again.',
        variant: 'destructive',
      });
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  return (
    <DetailPageShell
      backTo="/?tab=companies"
      backLabel="Back to Companies"
      icon={
        <div className="p-2 rounded-lg bg-primary/10">
          <Users className="h-6 w-6 text-primary" />
        </div>
      }
      title={company.name}
      badges={
        company.rating ? (
          <div className="flex items-center gap-0.5">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={`h-4 w-4 ${
                  star <= company.rating!
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
              />
            ))}
          </div>
        ) : undefined
      }
      subtitle={company.serviceType || undefined}
      actions={
        <>
          <Button
            size="sm"
            onClick={() => {
              setEditingWorkLog(null);
              setWorkLogDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Log Work</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setEditDialogOpen(true)}>
            <Edit className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Edit</span>
          </Button>
          <Button variant="destructive" size="sm" onClick={() => setDeleteDialogOpen(true)}>
            <Trash2 className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Delete</span>
          </Button>
        </>
      }
    >
      {/* Basic Info Section */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              Company Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {company.contactName && (
                <DetailField icon={<Users className="h-5 w-5" />} label="Contact Person">
                  {company.contactName}
                </DetailField>
              )}
              {company.phone && (
                <DetailField icon={<Phone className="h-5 w-5" />} label="Phone" copyValue={company.phone}>
                  <a href={`tel:${company.phone}`} className="text-primary hover:underline">
                    {company.phone}
                  </a>
                </DetailField>
              )}
              {company.email && (
                <DetailField icon={<Mail className="h-5 w-5" />} label="Email" copyValue={company.email}>
                  <a href={`mailto:${company.email}`} className="text-primary hover:underline break-all">
                    {company.email}
                  </a>
                </DetailField>
              )}
              {company.website && (
                <DetailField icon={<Globe className="h-5 w-5" />} label="Website">
                  <a
                    href={company.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>{company.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </DetailField>
              )}
              {(company.address || company.city || company.state || company.zipCode) && (
                <DetailField
                  icon={<MapPin className="h-5 w-5" />}
                  label="Address"
                  copyValue={[company.address, company.city, company.state, company.zipCode]
                    .filter(Boolean)
                    .join(', ')}
                >
                  {[company.address, company.city, company.state, company.zipCode]
                    .filter(Boolean)
                    .join(', ')}
                </DetailField>
              )}
              {company.licenseNumber && (
                <DetailField
                  icon={<Hash className="h-5 w-5" />}
                  label="License Number"
                  mono
                  copyValue={company.licenseNumber}
                >
                  {company.licenseNumber}
                </DetailField>
              )}
              {company.insuranceInfo && (
                <DetailField icon={<Shield className="h-5 w-5" />} label="Insurance Information">
                  {company.insuranceInfo}
                </DetailField>
              )}
            </div>

            {company.acceptsBitcoin && (
              <>
                <Separator />
                <div className="flex items-start gap-3 p-3 rounded-lg bg-gradient-to-r from-orange-500/10 to-orange-500/5">
                  <Bitcoin className="h-5 w-5 text-orange-500 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-orange-600 dark:text-orange-400">
                      Accepts Bitcoin
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      This business accepts Bitcoin as payment.{' '}
                      <a
                        href={`https://btcmap.org/map?search=${encodeURIComponent(
                          [company.name, company.city, company.state].filter(Boolean).join(' '),
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline inline-flex items-center gap-1"
                      >
                        View on BTCMap
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </p>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </section>

      <PaymentsCard type="company" id={company.id} />

      {/* Work History */}
      <section>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2 sm:gap-4 space-y-0 pb-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-primary" />
                Work History
              </CardTitle>
              <CardDescription>
                Log work done by this company and view past jobs
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => {
                setEditingWorkLog(null);
                setWorkLogDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4 mr-2" />
              Log Work
            </Button>
          </CardHeader>
          <CardContent>
            {workHistoryItems.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground">
                <ClipboardList className="h-10 w-10 mx-auto mb-3 opacity-50" />
                <p>No work logged yet.</p>
                <p className="text-sm mt-1">
                  Click &quot;Log Work&quot; to record a job or service. Vet visits tagged with this company also appear here.
                </p>
              </div>
            ) : (
              <ul className="space-y-4">
                {workHistoryItems.map((item) =>
                  item.type === 'work_log' ? (
                    <li
                      key={item.log.id}
                      className="p-4 rounded-lg border bg-card hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-medium">{item.log.description}</p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
                            {item.log.totalPrice && (
                              <span className="flex items-center gap-1">
                                <DollarSign className="h-3.5 w-3.5" />
                                {formatForDisplay(item.log.totalPrice)}
                              </span>
                            )}
                            {formatWorkLogDate(item.log) && (
                              <span className="flex items-center gap-1">
                                <Calendar className="h-3.5 w-3.5" />
                                {formatWorkLogDate(item.log)}
                              </span>
                            )}
                          </div>
                          {item.log.notes && (
                            <p className="text-sm text-muted-foreground mt-2 whitespace-pre-wrap">
                              {item.log.notes}
                            </p>
                          )}
                          {item.log.invoiceUrl && (
                            <div className="mt-2">
                              <BlossomDocumentLink
                                href={item.log.invoiceUrl}
                                className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
                              >
                                <FileText className="h-4 w-4" />
                                View invoice
                              </BlossomDocumentLink>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditingWorkLog(item.log);
                              setWorkLogDialogOpen(true);
                            }}
                            aria-label="Edit work log"
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletingWorkLogId(item.log.id)}
                            aria-label="Delete work log"
                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </li>
                  ) : (
                    <li
                      key={item.visit.id}
                      className="p-4 rounded-lg border bg-card hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
                          <span className="text-sm text-muted-foreground shrink-0">
                            <Calendar className="h-3.5 w-3.5 inline mr-1" />
                            {item.visit.visitDate}
                          </span>
                          <Link
                            to={`/pet/${encodeURIComponent(item.visit.petId)}`}
                            className="font-medium text-primary hover:underline truncate"
                          >
                            {item.petName}
                          </Link>
                          <span className="text-sm text-muted-foreground">— vet visit</span>
                        </div>
                      </div>
                    </li>
                  ),
                )}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Notes Section */}
      {company.notes && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <StickyNote className="h-5 w-5 text-primary" />
                Notes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap">{company.notes}</p>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Invoices Section */}
      {company.invoices && company.invoices.length > 0 && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ScrollText className="h-5 w-5 text-primary" />
                Invoices
              </CardTitle>
              <CardDescription>
                {company.invoices.length} invoice{company.invoices.length !== 1 ? 's' : ''} on file
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {company.invoices.map((invoice, index) => (
                  <BlossomDocumentLink
                    key={index}
                    href={invoice.url}
                    className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                  >
                    <FileText className="h-5 w-5 text-primary shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">
                        {invoice.description || `Invoice ${index + 1}`}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {invoice.date}
                        {invoice.amount != null &&
                          invoice.amount !== '' &&
                          ` • ${formatForDisplay(invoice.amount)}`}
                      </p>
                    </div>
                  </BlossomDocumentLink>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Linked Records Section */}
      {hasLinkedRecords && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5 text-primary" />
                Linked Records
              </CardTitle>
              <CardDescription>
                Assets, pets, and projects linked to this company
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {linkedAppliances.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2 flex items-center gap-2">
                    <Package className="h-4 w-4 text-primary" />
                    My Stuff
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {linkedAppliances.map((appliance) => (
                      <Link
                        key={appliance.id}
                        to={`/asset/appliance/${encodeURIComponent(appliance.id)}`}
                        className="flex items-center gap-2 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                      >
                        <Package className="h-4 w-4 text-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium truncate">{appliance.model}</p>
                          {appliance.room && (
                            <p className="text-sm text-muted-foreground truncate">{appliance.room}</p>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {linkedVehicles.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2 flex items-center gap-2">
                    <Car className="h-4 w-4 text-primary" />
                    Vehicles
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {linkedVehicles.map((vehicle) => (
                      <Link
                        key={vehicle.id}
                        to={`/asset/vehicle/${encodeURIComponent(vehicle.id)}`}
                        className="flex items-center gap-2 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                      >
                        <Car className="h-4 w-4 text-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium truncate">{vehicle.name}</p>
                          {vehicle.vehicleType && (
                            <p className="text-sm text-muted-foreground truncate">
                              {vehicle.vehicleType}
                            </p>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {linkedHomeFeatures.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2 flex items-center gap-2">
                    <TreePine className="h-4 w-4 text-primary" />
                    Home Features
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {linkedHomeFeatures.map((feature) => (
                      <Link
                        key={feature}
                        to={`/asset/home-feature/${encodeURIComponent(feature)}`}
                        className="flex items-center gap-2 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                      >
                        <TreePine className="h-4 w-4 text-primary shrink-0" />
                        <p className="font-medium truncate">{feature}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {linkedPets.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2 flex items-center gap-2">
                    <PawPrint className="h-4 w-4 text-primary" />
                    Pets
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {linkedPets.map((pet) => (
                      <Link
                        key={pet.id}
                        to={`/pet/${encodeURIComponent(pet.id)}`}
                        className="flex items-center gap-2 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                      >
                        <PawPrint className="h-4 w-4 text-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium truncate">{pet.name}</p>
                          {pet.petType && (
                            <p className="text-sm text-muted-foreground truncate">{pet.petType}</p>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {linkedProjects.length > 0 && (
                <div>
                  <h4 className="font-medium mb-2 flex items-center gap-2">
                    <FolderKanban className="h-4 w-4 text-primary" />
                    Projects
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {linkedProjects.map((project) => (
                      <Link
                        key={project.id}
                        to={`/project/${encodeURIComponent(project.id)}`}
                        className="flex items-center gap-2 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                      >
                        <FolderKanban className="h-4 w-4 text-primary shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium truncate">{project.name}</p>
                          {project.status && (
                            <p className="text-sm text-muted-foreground capitalize truncate">
                              {project.status.replace('_', ' ')}
                            </p>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Maintenance Section */}
      {maintenance.length > 0 && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-primary" />
                Maintenance Schedules
              </CardTitle>
              <CardDescription>
                {maintenance.length} maintenance schedule{maintenance.length !== 1 ? 's' : ''} assigned to this company
              </CardDescription>
            </CardHeader>
            <CardContent>
              <MaintenanceSection
                maintenance={maintenance}
                startDate={startDate}
                companies={companies}
              />
            </CardContent>
          </Card>
        </section>
      )}

      {/* Warranties Section */}
      {warranties.length > 0 && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                Warranties
              </CardTitle>
              <CardDescription>
                {warranties.length} warrant{warranties.length !== 1 ? 'ies' : 'y'} linked to this company
              </CardDescription>
            </CardHeader>
            <CardContent>
              <WarrantySection warranties={warranties} />
            </CardContent>
          </Card>
        </section>
      )}

      <CompanyDialog
        isOpen={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        company={company}
      />

      <CompanyWorkLogDialog
        isOpen={workLogDialogOpen}
        onClose={() => {
          setWorkLogDialogOpen(false);
          setEditingWorkLog(null);
        }}
        companyId={id}
        companyName={company.name}
        workLog={editingWorkLog}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Company?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{company.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCompany}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deletingWorkLogId} onOpenChange={() => setDeletingWorkLogId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete work log?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this work log. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (deletingWorkLogId) {
                  await deleteWorkLog(deletingWorkLogId);
                  setDeletingWorkLogId(null);
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DetailPageShell>
  );
}
