import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import {
  ArrowLeft,
  Package,
  Car,
  Plane,
  Ship,
  Tractor,
  Factory,
  Calendar,
  DollarSign,
  Home,
  FileText,
  Image,
  Wrench,
  Shield,
  Building2,
  CreditCard,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Hash,
  Gauge,
  Fuel,
  StickyNote,
  Edit,
  TreePine,
  Users,
  Phone,
  Mail,
  Globe,
  MapPin,
  Star,
  ScrollText,
  ExternalLink,
  Plus,
  ClipboardList,
  Trash2,
  Archive,
  ArchiveRestore,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { BlossomDocumentLink } from '@/components/BlossomMedia';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useAppliances, useApplianceById, useApplianceActions } from '@/hooks/useAppliances';
import { useVehicles, useVehicleById, useVehicleActions } from '@/hooks/useVehicles';
import { useMaintenance, useMaintenanceByAppliance, useMaintenanceByVehicle, useMaintenanceByCompanyId, formatDueDate, resolveMaintenanceDueStatus, formatUsageReading, getVehicleUsageUnit } from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useWarranties, useWarrantiesByApplianceId, useWarrantiesByVehicleId, useWarrantiesByCompanyId, formatWarrantyTimeRemaining, isWarrantyExpired, isWarrantyExpiringSoon } from '@/hooks/useWarranties';
import { useCompanyById, useCompanies, useCompanyActions } from '@/hooks/useCompanies';
import { useCompanyWorkLogsByCompanyId, useCompanyWorkLogActions } from '@/hooks/useCompanyWorkLogs';
import { useVetVisitsByCompanyId } from '@/hooks/useVetVisits';
import { usePets } from '@/hooks/usePets';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import { FUEL_TYPES, type MaintenanceSchedule, type Warranty, type Company, type CompanyWorkLog, type VetVisit } from '@/lib/types';
import { CompanyWorkLogDialog } from '@/components/CompanyWorkLogDialog';
import { CompanyDialog } from '@/components/CompanyDialog';
import { ApplianceDialog } from '@/components/ApplianceDialog';
import { VehicleDialog } from '@/components/VehicleDialog';
import { ArchiveConfirmDialog } from '@/components/ArchiveConfirmDialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import NotFound from './NotFound';

// Get icon based on vehicle type
function getVehicleIcon(type: string) {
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

// Get fuel type label
function getFuelTypeLabel(value: string): string {
  const fuelType = FUEL_TYPES.find(f => f.value === value);
  return fuelType?.label || value;
}

// Parse date string to get a purchase date for maintenance calculations
function getStartDateForMaintenance(purchaseDate?: string): string {
  return purchaseDate || new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
}

// MaintenanceSection component
function MaintenanceSection({ 
  maintenance, 
  startDate,
  companies,
  usageUnit,
}: { 
  maintenance: MaintenanceSchedule[];
  startDate: string;
  companies: Company[];
  usageUnit?: 'miles' | 'hours';
}) {
  const { data: completions = [] } = useMaintenanceCompletions();

  return (
    <div className="space-y-4">
      {maintenance.map((schedule) => {
        const scheduleCompletions = completions.filter(c => c.maintenanceId === schedule.id);
        const lastCompletion = scheduleCompletions[0];
        const { nextDue, overdue, dueSoon } = resolveMaintenanceDueStatus(
          schedule,
          startDate,
          lastCompletion?.completedDate
        );
        const unit = schedule.intervalType || usageUnit || 'miles';
        
        const company = schedule.companyId ? companies.find(c => c.id === schedule.companyId) : undefined;

        return (
          <Card key={schedule.id} className={overdue ? 'border-destructive/50 bg-destructive/5' : dueSoon ? 'border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/20' : ''}>
            <CardContent className="py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <h4 className="font-semibold">{schedule.description}</h4>
                    {overdue && (
                      <Badge variant="destructive" className="flex items-center gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        Overdue
                      </Badge>
                    )}
                    {dueSoon && !overdue && (
                      <Badge className="bg-amber-100 text-amber-700 flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Due Soon
                      </Badge>
                    )}
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4" />
                      <span>
                        {schedule.isLogOnly || !schedule.frequency || !schedule.frequencyUnit
                          ? 'Log only'
                          : `Every ${schedule.frequency} ${schedule.frequencyUnit}`}
                      </span>
                    </div>
                    {!schedule.isLogOnly && (
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4" />
                        <span>Next due: {formatDueDate(nextDue)}</span>
                      </div>
                    )}
                    {schedule.partNumber && (
                      <div className="flex items-center gap-2">
                        <Hash className="h-4 w-4" />
                        <span>Part: {schedule.partNumber}</span>
                      </div>
                    )}
                    {schedule.mileageInterval && (
                      <div className="flex items-center gap-2">
                        <Gauge className="h-4 w-4" />
                        <span>Every {schedule.mileageInterval.toLocaleString()} {schedule.intervalType === 'hours' ? 'hours' : 'miles'}</span>
                      </div>
                    )}
                    {company && (
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        <span>{company.name}</span>
                      </div>
                    )}
                  </div>

                  {lastCompletion && (
                    <div className="mt-3 pt-3 border-t">
                      <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Last completed: {lastCompletion.completedDate}</span>
                        {lastCompletion.mileageAtCompletion && (
                          <span className="text-muted-foreground">at {formatUsageReading(lastCompletion.mileageAtCompletion, unit)}</span>
                        )}
                      </div>
                      {lastCompletion.notes && (
                        <p className="text-sm text-muted-foreground mt-1 pl-6">{lastCompletion.notes}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// WarrantySection component
function WarrantySection({ warranties }: { warranties: Warranty[] }) {
  return (
    <div className="space-y-4">
      {warranties.map((warranty) => {
        const expired = isWarrantyExpired(warranty);
        const expiringSoon = isWarrantyExpiringSoon(warranty);
        const timeRemaining = formatWarrantyTimeRemaining(warranty);

        return (
          <Card key={warranty.id} className={expired ? 'border-destructive/50 bg-destructive/5' : expiringSoon ? 'border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/20' : ''}>
            <CardContent className="py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <h4 className="font-semibold">{warranty.name}</h4>
                    <Badge variant="outline">{warranty.warrantyType}</Badge>
                    {expired && (
                      <Badge variant="destructive">Expired</Badge>
                    )}
                    {expiringSoon && !expired && (
                      <Badge className="bg-amber-100 text-amber-700">Expiring Soon</Badge>
                    )}
                  </div>

                  {warranty.description && (
                    <p className="text-sm text-muted-foreground mb-2">{warranty.description}</p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4" />
                      <span>{timeRemaining}</span>
                    </div>
                    {warranty.warrantyEndDate && (
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4" />
                        <span>Expires: {warranty.warrantyEndDate}</span>
                      </div>
                    )}
                    {warranty.purchasePrice && (
                      <div className="flex items-center gap-2">
                        <DollarSign className="h-4 w-4" />
                        <span>Paid: {warranty.purchasePrice}</span>
                      </div>
                    )}
                    {warranty.companyName && (
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        <span>{warranty.companyName}</span>
                      </div>
                    )}
                    {warranty.isRegistered && (
                      <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Registered</span>
                      </div>
                    )}
                  </div>

                  {warranty.hasExtendedWarranty && (
                    <div className="mt-3 pt-3 border-t">
                      <div className="text-sm">
                        <span className="font-medium text-primary">Extended Warranty</span>
                        {warranty.extendedWarrantyProvider && (
                          <span className="text-muted-foreground"> by {warranty.extendedWarrantyProvider}</span>
                        )}
                        {warranty.extendedWarrantyEndDate && (
                          <span className="text-muted-foreground"> until {warranty.extendedWarrantyEndDate}</span>
                        )}
                      </div>
                    </div>
                  )}

                  {warranty.documents && warranty.documents.length > 0 && (
                    <div className="mt-3 pt-3 border-t">
                      <p className="text-sm font-medium mb-2">Documents</p>
                      <div className="flex flex-wrap gap-2">
                        {warranty.documents.map((doc, index) => (
                          <BlossomDocumentLink
                            key={index}
                            href={doc.url}
                            name={doc.name || `Document ${index + 1}`}
                            icon={<FileText className="h-3 w-3" />}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// CompanySection component
function CompanySection({ companyIds, companies }: { companyIds: string[]; companies: Company[] }) {
  const linkedCompanies = companies.filter(c => companyIds.includes(c.id));

  return (
    <div className="space-y-4">
      {linkedCompanies.map((company) => (
        <Card key={company.id}>
          <CardContent className="py-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <h4 className="font-semibold">{company.name}</h4>
                  <Badge variant="outline">{company.serviceType}</Badge>
                  {company.rating && (
                    <Badge variant="secondary" className="bg-amber-100 text-amber-700">
                      {'★'.repeat(company.rating)}{'☆'.repeat(5 - company.rating)}
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
                  {company.contactName && (
                    <div className="flex items-center gap-2">
                      <span className="font-medium">Contact:</span>
                      <span>{company.contactName}</span>
                    </div>
                  )}
                  {company.phone && (
                    <div className="flex items-center gap-2">
                      <a href={`tel:${company.phone}`} className="text-primary hover:underline">
                        {company.phone}
                      </a>
                    </div>
                  )}
                  {company.email && (
                    <div className="flex items-center gap-2">
                      <a href={`mailto:${company.email}`} className="text-primary hover:underline">
                        {company.email}
                      </a>
                    </div>
                  )}
                  {company.website && (
                    <div className="flex items-center gap-2">
                      <a
                        href={company.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline flex items-center gap-1"
                      >
                        Website
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>

                {(company.address || company.city) && (
                  <p className="text-sm text-muted-foreground mt-2">
                    {[company.address, company.city, company.state, company.zipCode].filter(Boolean).join(', ')}
                  </p>
                )}

                {company.notes && (
                  <p className="text-sm text-muted-foreground mt-2 italic">"{company.notes}"</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// Appliance Detail Content
function ApplianceDetailContent({ id }: { id: string }) {
  const navigate = useNavigate();
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const { isLoading: isAppliancesLoading } = useAppliances();
  const { archiveAppliance, deleteAppliance } = useApplianceActions();
  const appliance = useApplianceById(id);
  const maintenance = useMaintenanceByAppliance(id);
  const warranties = useWarrantiesByApplianceId(id);
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();

  // Get company IDs from maintenance and warranties
  const companyIds = [
    ...maintenance.filter(m => m.companyId).map(m => m.companyId!),
    ...warranties.filter(w => w.companyId).map(w => w.companyId!),
  ];
  const uniqueCompanyIds = [...new Set(companyIds)];

  useSeoMeta({
    title: appliance ? `${appliance.model} - Cypher Log` : 'Appliance Details - Cypher Log',
    description: appliance ? `Details for ${appliance.model}${appliance.manufacturer ? ` by ${appliance.manufacturer}` : ''}` : 'View appliance details',
  });

  if (isAppliancesLoading) {
    return <LoadingSkeleton />;
  }

  if (!appliance) {
    return <NotFound />;
  }

  const startDate = getStartDateForMaintenance(appliance.purchaseDate);

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      await archiveAppliance(appliance.id, false);
      toast({
        title: 'Appliance restored',
        description: `"${appliance.model}" has been restored.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to restore appliance. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteAppliance(appliance.id);
      toast({
        title: 'Appliance deleted',
        description: `"${appliance.model}" has been deleted.`,
      });
      navigate('/?tab=appliances');
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete appliance. Please try again.',
        variant: 'destructive',
      });
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  return (
    <div className="min-h-screen bg-theme-gradient tool-pattern-bg">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4 flex-wrap">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Package className="h-6 w-6 text-primary" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl font-bold truncate">{appliance.model}</h1>
                    {appliance.isArchived && (
                      <Badge variant="secondary">Archived</Badge>
                    )}
                  </div>
                  {appliance.manufacturer && (
                    <p className="text-sm text-muted-foreground">{appliance.manufacturer}</p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="outline" size="sm" onClick={() => setEditDialogOpen(true)}>
                <Edit className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Edit</span>
              </Button>
              {appliance.isArchived ? (
                <Button variant="outline" size="sm" onClick={handleRestore} disabled={isRestoring}>
                  <ArchiveRestore className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">{isRestoring ? 'Restoring...' : 'Restore'}</span>
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setArchiveDialogOpen(true)}>
                  <Archive className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Archive</span>
                </Button>
              )}
              <Button variant="destructive" size="sm" onClick={() => setDeleteDialogOpen(true)}>
                <Trash2 className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Delete</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <ApplianceDialog
        isOpen={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        appliance={appliance}
      />

      <ArchiveConfirmDialog
        isOpen={archiveDialogOpen}
        onClose={() => setArchiveDialogOpen(false)}
        assetType="appliance"
        asset={appliance}
        onConfirm={async () => {
          await archiveAppliance(appliance.id, true);
          navigate('/?tab=appliances');
        }}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Appliance?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{appliance.model}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Basic Info Section */}
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5 text-primary" />
                Appliance Information
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {appliance.manufacturer && (
                <div className="flex items-start gap-3">
                  <Factory className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Manufacturer</p>
                    <p>{appliance.manufacturer}</p>
                  </div>
                </div>
              )}

              {appliance.room && (
                <div className="flex items-start gap-3">
                  <Home className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Room</p>
                    <p>{appliance.room}</p>
                  </div>
                </div>
              )}

              {appliance.purchaseDate && (
                <div className="flex items-start gap-3">
                  <Calendar className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Purchase Date</p>
                    <p>{appliance.purchaseDate}</p>
                  </div>
                </div>
              )}

              {appliance.price && (
                <div className="flex items-start gap-3">
                  <DollarSign className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Purchase Price</p>
                    <p>{formatForDisplay(appliance.price)}</p>
                  </div>
                </div>
              )}

              {appliance.receiptUrl && (
                <div className="flex items-start gap-3">
                  <Image className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Receipt</p>
                    <BlossomDocumentLink
                      href={appliance.receiptUrl}
                      name="View Receipt"
                      icon={null}
                    />
                  </div>
                </div>
              )}

              {appliance.manualUrl && (
                <div className="flex items-start gap-3">
                  <FileText className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Manual</p>
                    <BlossomDocumentLink
                      href={appliance.manualUrl}
                      name="View Manual"
                      icon={null}
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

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
                  {maintenance.length} maintenance schedule{maintenance.length !== 1 ? 's' : ''} for this appliance
                </CardDescription>
              </CardHeader>
              <CardContent>
                <MaintenanceSection maintenance={maintenance} startDate={startDate} companies={companies} />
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
                  {warranties.length} warrant{warranties.length !== 1 ? 'ies' : 'y'} linked to this appliance
                </CardDescription>
              </CardHeader>
              <CardContent>
                <WarrantySection warranties={warranties} />
              </CardContent>
            </Card>
          </section>
        )}

        {/* Companies Section */}
        {uniqueCompanyIds.length > 0 && (
          <section>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  Service Providers
                </CardTitle>
                <CardDescription>
                  {uniqueCompanyIds.length} compan{uniqueCompanyIds.length !== 1 ? 'ies' : 'y'} linked through maintenance or warranties
                </CardDescription>
              </CardHeader>
              <CardContent>
                <CompanySection companyIds={uniqueCompanyIds} companies={companies} />
              </CardContent>
            </Card>
          </section>
        )}

      </main>
    </div>
  );
}

// Vehicle Detail Content
function VehicleDetailContent({ id }: { id: string }) {
  const navigate = useNavigate();
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const { isLoading: isVehiclesLoading } = useVehicles();
  const { archiveVehicle, deleteVehicle } = useVehicleActions();
  const vehicle = useVehicleById(id);
  const maintenance = useMaintenanceByVehicle(id);
  const warranties = useWarrantiesByVehicleId(id);
  const { data: companies = [] } = useCompanies();

  // Get company IDs from maintenance and warranties
  const companyIds = [
    ...maintenance.filter(m => m.companyId).map(m => m.companyId!),
    ...warranties.filter(w => w.companyId).map(w => w.companyId!),
  ];
  const uniqueCompanyIds = [...new Set(companyIds)];

  useSeoMeta({
    title: vehicle ? `${vehicle.name} - Cypher Log` : 'Vehicle Details - Cypher Log',
    description: vehicle ? `Details for ${vehicle.name}` : 'View vehicle details',
  });

  if (isVehiclesLoading) {
    return <LoadingSkeleton />;
  }

  if (!vehicle) {
    return <NotFound />;
  }

  const VehicleIcon = getVehicleIcon(vehicle.vehicleType);
  const startDate = getStartDateForMaintenance(vehicle.purchaseDate);

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      await archiveVehicle(vehicle.id, false);
      toast({
        title: 'Vehicle restored',
        description: `"${vehicle.name}" has been restored.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to restore vehicle. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteVehicle(vehicle.id);
      toast({
        title: 'Vehicle deleted',
        description: `"${vehicle.name}" has been deleted.`,
      });
      navigate('/?tab=vehicles');
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete vehicle. Please try again.',
        variant: 'destructive',
      });
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  return (
    <div className="min-h-screen bg-theme-gradient tool-pattern-bg">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4 flex-wrap">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <VehicleIcon className="h-6 w-6 text-primary" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl font-bold truncate">{vehicle.name}</h1>
                    <Badge variant="secondary">{vehicle.vehicleType}</Badge>
                    {vehicle.isArchived && (
                      <Badge variant="outline">Archived</Badge>
                    )}
                  </div>
                  {(vehicle.make || vehicle.model || vehicle.year) && (
                    <p className="text-sm text-muted-foreground">
                      {[vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(' ')}
                    </p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="outline" size="sm" onClick={() => setEditDialogOpen(true)}>
                <Edit className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Edit</span>
              </Button>
              {vehicle.isArchived ? (
                <Button variant="outline" size="sm" onClick={handleRestore} disabled={isRestoring}>
                  <ArchiveRestore className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">{isRestoring ? 'Restoring...' : 'Restore'}</span>
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setArchiveDialogOpen(true)}>
                  <Archive className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Archive</span>
                </Button>
              )}
              <Button variant="destructive" size="sm" onClick={() => setDeleteDialogOpen(true)}>
                <Trash2 className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Delete</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <VehicleDialog
        isOpen={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        vehicle={vehicle}
      />

      <ArchiveConfirmDialog
        isOpen={archiveDialogOpen}
        onClose={() => setArchiveDialogOpen(false)}
        assetType="vehicle"
        asset={vehicle}
        onConfirm={async () => {
          await archiveVehicle(vehicle.id, true);
          navigate('/?tab=vehicles');
        }}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Vehicle?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{vehicle.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Basic Info Section */}
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <VehicleIcon className="h-5 w-5 text-primary" />
                Vehicle Information
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {(vehicle.make || vehicle.model || vehicle.year) && (
                <div className="flex items-start gap-3">
                  <Factory className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Make / Model / Year</p>
                    <p>{[vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(' ')}</p>
                  </div>
                </div>
              )}

              {vehicle.licensePlate && (
                <div className="flex items-start gap-3">
                  <CreditCard className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">License Plate</p>
                    <p>{vehicle.licensePlate}</p>
                  </div>
                </div>
              )}

              {vehicle.serialNumber && (
                <div className="flex items-start gap-3">
                  <Hash className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Serial Number</p>
                    <p className="font-mono text-sm">{vehicle.serialNumber}</p>
                  </div>
                </div>
              )}

              {vehicle.hullId && (
                <div className="flex items-start gap-3">
                  <Hash className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Hull ID (HIN)</p>
                    <p className="font-mono text-sm">{vehicle.hullId}</p>
                  </div>
                </div>
              )}

              {vehicle.tailNumber && (
                <div className="flex items-start gap-3">
                  <Plane className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Tail Number</p>
                    <p className="font-mono text-sm">{vehicle.tailNumber}</p>
                  </div>
                </div>
              )}

              {(vehicle.mileage || vehicle.engineHours || vehicle.hobbsTime) && (
                <div className="flex items-start gap-3">
                  <Gauge className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">
                      {vehicle.hobbsTime ? 'Hobbs Time' : vehicle.engineHours ? 'Engine Hours' : 'Mileage'}
                    </p>
                    <p>
                      {vehicle.hobbsTime ? `${vehicle.hobbsTime} hours` :
                       vehicle.engineHours ? `${vehicle.engineHours} hours` :
                       `${vehicle.mileage} miles`}
                    </p>
                  </div>
                </div>
              )}

              {vehicle.fuelType && (
                <div className="flex items-start gap-3">
                  <Fuel className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Fuel Type</p>
                    <p>{getFuelTypeLabel(vehicle.fuelType)}</p>
                  </div>
                </div>
              )}

              {vehicle.purchaseDate && (
                <div className="flex items-start gap-3">
                  <Calendar className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Purchase Date</p>
                    <p>{vehicle.purchaseDate}</p>
                  </div>
                </div>
              )}

              {vehicle.purchasePrice && (
                <div className="flex items-start gap-3">
                  <DollarSign className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Purchase Price</p>
                    <p>{vehicle.purchasePrice}</p>
                  </div>
                </div>
              )}

              {vehicle.purchaseLocation && (
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Where Bought</p>
                    <p>{vehicle.purchaseLocation}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Registration Section */}
        {vehicle.registrationExpiry && (
          <section>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-primary" />
                  Registration
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-start gap-3">
                  <Calendar className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Registration Expiry</p>
                    <p>{vehicle.registrationExpiry}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {/* Documents Section */}
        {(vehicle.receiptUrl || vehicle.warrantyUrl || (vehicle.documents && vehicle.documents.length > 0) || (vehicle.documentsUrls && vehicle.documentsUrls.length > 0)) && (
          <section>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  Documents
                </CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {vehicle.receiptUrl && (
                  <BlossomDocumentLink
                    href={vehicle.receiptUrl}
                    className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                    showIcon={false}
                  >
                    <Image className="h-5 w-5 text-primary" />
                    <span>View Receipt</span>
                  </BlossomDocumentLink>
                )}
                {vehicle.warrantyUrl && (
                  <BlossomDocumentLink
                    href={vehicle.warrantyUrl}
                    className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                    showIcon={false}
                  >
                    <Shield className="h-5 w-5 text-primary" />
                    <span>View Warranty Document</span>
                  </BlossomDocumentLink>
                )}
                {(vehicle.documents && vehicle.documents.length > 0
                  ? vehicle.documents
                  : vehicle.documentsUrls?.map(url => ({ url, name: undefined })) ?? []
                ).map((doc, index) => (
                  <BlossomDocumentLink
                    key={index}
                    href={typeof doc === 'object' ? doc.url : doc}
                    className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                    showIcon={false}
                  >
                    <FileText className="h-5 w-5 text-primary" />
                    <span>{typeof doc === 'object' && doc.name ? doc.name : `Document ${index + 1}`}</span>
                  </BlossomDocumentLink>
                ))}
              </CardContent>
            </Card>
          </section>
        )}

        {/* Notes Section */}
        {vehicle.notes && (
          <section>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <StickyNote className="h-5 w-5 text-primary" />
                  Notes
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap">{vehicle.notes}</p>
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
                  {maintenance.length} maintenance schedule{maintenance.length !== 1 ? 's' : ''} for this vehicle
                </CardDescription>
              </CardHeader>
              <CardContent>
                <MaintenanceSection
                  maintenance={maintenance}
                  startDate={startDate}
                  companies={companies}
                  usageUnit={getVehicleUsageUnit(vehicle)}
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
                  {warranties.length} warrant{warranties.length !== 1 ? 'ies' : 'y'} linked to this vehicle
                </CardDescription>
              </CardHeader>
              <CardContent>
                <WarrantySection warranties={warranties} />
              </CardContent>
            </Card>
          </section>
        )}

        {/* Companies Section */}
        {uniqueCompanyIds.length > 0 && (
          <section>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  Service Providers
                </CardTitle>
                <CardDescription>
                  {uniqueCompanyIds.length} compan{uniqueCompanyIds.length !== 1 ? 'ies' : 'y'} linked through maintenance or warranties
                </CardDescription>
              </CardHeader>
              <CardContent>
                <CompanySection companyIds={uniqueCompanyIds} companies={companies} />
              </CardContent>
            </Card>
          </section>
        )}

      </main>
    </div>
  );
}

// Home Feature Detail Content
function HomeFeatureDetailContent({ featureName }: { featureName: string }) {
  const navigate = useNavigate();
  const { data: allMaintenance = [] } = useMaintenance();
  const { data: allWarranties = [] } = useWarranties();
  const { data: companies = [] } = useCompanies();

  // Filter maintenance schedules for this home feature
  const maintenance = allMaintenance.filter(m => m.homeFeature === featureName && !m.applianceId && !m.vehicleId);
  
  // Filter warranties for this home feature
  const warranties = allWarranties.filter(w => w.linkedType === 'home_feature' && w.linkedItemName === featureName);

  // Get company IDs from maintenance and warranties
  const companyIds = [
    ...maintenance.filter(m => m.companyId).map(m => m.companyId!),
    ...warranties.filter(w => w.companyId).map(w => w.companyId!),
  ];
  const uniqueCompanyIds = [...new Set(companyIds)];

  useSeoMeta({
    title: `${featureName} - Cypher Log`,
    description: `Details for ${featureName} home feature`,
  });

  const startDate = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });

  return (
    <div className="min-h-screen bg-theme-gradient tool-pattern-bg">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <TreePine className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <h1 className="text-xl font-bold">{featureName}</h1>
                  <p className="text-sm text-muted-foreground">Home Feature</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Basic Info Section */}
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TreePine className="h-5 w-5 text-primary" />
                Home Feature Information
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-start gap-3">
                <Home className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Feature Name</p>
                  <p>{featureName}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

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
                  {maintenance.length} maintenance schedule{maintenance.length !== 1 ? 's' : ''} for this home feature
                </CardDescription>
              </CardHeader>
              <CardContent>
                <MaintenanceSection maintenance={maintenance} startDate={startDate} companies={companies} />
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
                  {warranties.length} warrant{warranties.length !== 1 ? 'ies' : 'y'} linked to this home feature
                </CardDescription>
              </CardHeader>
              <CardContent>
                <WarrantySection warranties={warranties} />
              </CardContent>
            </Card>
          </section>
        )}

        {/* Companies Section */}
        {uniqueCompanyIds.length > 0 && (
          <section>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  Service Providers
                </CardTitle>
                <CardDescription>
                  {uniqueCompanyIds.length} compan{uniqueCompanyIds.length !== 1 ? 'ies' : 'y'} linked through maintenance or warranties
                </CardDescription>
              </CardHeader>
              <CardContent>
                <CompanySection companyIds={uniqueCompanyIds} companies={companies} />
              </CardContent>
            </Card>
          </section>
        )}

      </main>
    </div>
  );
}

// Format work log date for display (single date or range)
function formatWorkLogDate(log: CompanyWorkLog): string {
  if (log.completedDate) return log.completedDate;
  if (log.completedDateStart && log.completedDateEnd) {
    return `${log.completedDateStart} – ${log.completedDateEnd}`;
  }
  if (log.completedDateStart) return log.completedDateStart;
  if (log.completedDateEnd) return log.completedDateEnd;
  return '';
}

// Parse MM/DD/YYYY to timestamp for sorting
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
  petIdToName: Map<string, string>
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

// Company Detail Content
function CompanyDetailContent({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data: companies = [], isLoading: isCompaniesLoading } = useCompanies();
  const { deleteCompany } = useCompanyActions();
  const company = useCompanyById(id);
  const maintenance = useMaintenanceByCompanyId(id);
  const warranties = useWarrantiesByCompanyId(id);
  const workLogs = useCompanyWorkLogsByCompanyId(id);
  const vetVisitsForCompany = useVetVisitsByCompanyId(id);
  const { data: allPets = [] } = usePets();
  const { deleteWorkLog } = useCompanyWorkLogActions();
  const { data: allAppliances = [] } = useAppliances();
  const { data: allVehicles = [] } = useVehicles();
  const { formatForDisplay } = useCurrency();

  const petIdToName = new Map(allPets.map((p) => [p.id, p.name]));
  const workHistoryItems = getWorkHistoryItems(workLogs, vetVisitsForCompany, petIdToName);

  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [workLogDialogOpen, setWorkLogDialogOpen] = useState(false);
  const [editingWorkLog, setEditingWorkLog] = useState<CompanyWorkLog | null>(null);
  const [deletingWorkLogId, setDeletingWorkLogId] = useState<string | null>(null);

  // Get linked appliances and vehicles from maintenance schedules
  const linkedApplianceIds = [...new Set(maintenance.filter(m => m.applianceId).map(m => m.applianceId!))];
  const linkedVehicleIds = [...new Set(maintenance.filter(m => m.vehicleId).map(m => m.vehicleId!))];
  const linkedAppliances = allAppliances.filter(a => linkedApplianceIds.includes(a.id));
  const linkedVehicles = allVehicles.filter(v => linkedVehicleIds.includes(v.id));

  // Get home features from maintenance
  const linkedHomeFeatures = [...new Set(maintenance.filter(m => m.homeFeature).map(m => m.homeFeature!))];

  useSeoMeta({
    title: company ? `${company.name} - Cypher Log` : 'Company Details - Cypher Log',
    description: company ? `Details for ${company.name}${company.serviceType ? ` - ${company.serviceType}` : ''}` : 'View company details',
  });

  if (isCompaniesLoading) {
    return <LoadingSkeleton />;
  }

  if (!company) {
    return <NotFound />;
  }

  const startDate = new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });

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
    <div className="min-h-screen bg-theme-gradient tool-pattern-bg">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4 flex-wrap">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Users className="h-6 w-6 text-primary" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl font-bold truncate">{company.name}</h1>
                    {company.rating && (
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
                    )}
                  </div>
                  {company.serviceType && (
                    <p className="text-sm text-muted-foreground">{company.serviceType}</p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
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
            </div>
          </div>
        </div>
      </header>

      <CompanyDialog
        isOpen={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        company={company}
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

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Basic Info Section */}
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                Company Information
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {company.contactName && (
                <div className="flex items-start gap-3">
                  <Users className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Contact Person</p>
                    <p>{company.contactName}</p>
                  </div>
                </div>
              )}

              {company.phone && (
                <div className="flex items-start gap-3">
                  <Phone className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Phone</p>
                    <a href={`tel:${company.phone}`} className="text-primary hover:underline">
                      {company.phone}
                    </a>
                  </div>
                </div>
              )}

              {company.email && (
                <div className="flex items-start gap-3">
                  <Mail className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Email</p>
                    <a href={`mailto:${company.email}`} className="text-primary hover:underline">
                      {company.email}
                    </a>
                  </div>
                </div>
              )}

              {company.website && (
                <div className="flex items-start gap-3">
                  <Globe className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Website</p>
                    <a
                      href={company.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline flex items-center gap-1"
                    >
                      {company.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              )}

              {(company.address || company.city || company.state || company.zipCode) && (
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Address</p>
                    <p>
                      {[company.address, company.city, company.state, company.zipCode]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                </div>
              )}

              {company.licenseNumber && (
                <div className="flex items-start gap-3">
                  <Hash className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">License Number</p>
                    <p className="font-mono text-sm">{company.licenseNumber}</p>
                  </div>
                </div>
              )}

              {company.insuranceInfo && (
                <div className="flex items-start gap-3">
                  <Shield className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Insurance Information</p>
                    <p>{company.insuranceInfo}</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Work History */}
        <section>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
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
                  <p className="text-sm mt-1">Click &quot;Log Work&quot; to record a job or service. Vet visits tagged with this company also appear here.</p>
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
                              <p className="text-sm text-muted-foreground mt-2 whitespace-pre-wrap">{item.log.notes}</p>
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
                          <div className="min-w-0 flex-1 flex items-center gap-2">
                            <span className="text-sm text-muted-foreground shrink-0">
                              <Calendar className="h-3.5 w-3.5 inline mr-1" />
                              {item.visit.visitDate}
                            </span>
                            <Link
                              to={`/pet/${item.visit.petId}`}
                              className="font-medium text-primary hover:underline truncate"
                            >
                              {item.petName}
                            </Link>
                            <span className="text-sm text-muted-foreground">— vet visit</span>
                          </div>
                        </div>
                      </li>
                    )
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
                      <FileText className="h-5 w-5 text-primary" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">
                          {invoice.description || `Invoice ${index + 1}`}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {invoice.date}
                          {invoice.amount != null && invoice.amount !== '' && ` • ${formatForDisplay(invoice.amount)}`}
                        </p>
                      </div>
                    </BlossomDocumentLink>
                  ))}
                </div>
              </CardContent>
            </Card>
          </section>
        )}

        {/* Linked Assets Section */}
        {(linkedAppliances.length > 0 || linkedVehicles.length > 0 || linkedHomeFeatures.length > 0) && (
          <section>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Package className="h-5 w-5 text-primary" />
                  Linked Assets
                </CardTitle>
                <CardDescription>
                  Assets that this company services or has worked on
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {linkedAppliances.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2 flex items-center gap-2">
                      <Package className="h-4 w-4 text-primary" />
                      Appliances
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {linkedAppliances.map((appliance) => (
                        <Link
                          key={appliance.id}
                          to={`/asset/appliance/${appliance.id}`}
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
                          to={`/asset/vehicle/${vehicle.id}`}
                          className="flex items-center gap-2 p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                        >
                          <Car className="h-4 w-4 text-primary shrink-0" />
                          <div className="min-w-0">
                            <p className="font-medium truncate">{vehicle.name}</p>
                            {vehicle.vehicleType && (
                              <p className="text-sm text-muted-foreground truncate">{vehicle.vehicleType}</p>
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
                <MaintenanceSection maintenance={maintenance} startDate={startDate} companies={companies} />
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

      </main>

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
    </div>
  );
}

// Loading Skeleton
function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-theme-gradient tool-pattern-bg">
      <header className="sticky top-0 z-50 bg-card/80 backdrop-blur-md border-b border-border">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <Skeleton className="h-10 w-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
        </div>
      </header>
      <main className="container mx-auto px-4 py-8 space-y-8">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-64" />
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            </CardContent>
          </Card>
        ))}
      </main>
    </div>
  );
}

// Main Page Component
export function AssetDetailPage() {
  const { type, id } = useParams<{ type: string; id: string }>();
  // Signed in to the server (the record screens no longer need a Nostr login).
  const { status: sessionStatus } = useServerSession();
  const user = sessionStatus !== 'signed-out' && sessionStatus !== 'no-server';

  // Require login
  if (!user) {
    return (
      <div className="min-h-screen bg-theme-gradient tool-pattern-bg flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="py-12 text-center">
            <Shield className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Login Required</h2>
            <p className="text-muted-foreground mb-6">
              Please log in to view your asset details.
            </p>
            <Button asChild>
              <Link to="/">Go to Home</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!id) {
    return <NotFound />;
  }

  if (type === 'appliance') {
    return <ApplianceDetailContent id={id} />;
  }

  if (type === 'vehicle') {
    return <VehicleDetailContent id={id} />;
  }

  if (type === 'home-feature') {
    const featureName = decodeURIComponent(id);
    return <HomeFeatureDetailContent featureName={featureName} />;
  }

  if (type === 'company') {
    return <CompanyDetailContent id={id} />;
  }

  return <NotFound />;
}

export default AssetDetailPage;
