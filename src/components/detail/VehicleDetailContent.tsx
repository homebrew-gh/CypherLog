import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import {
  Archive,
  ArchiveRestore,
  Building2,
  Calendar,
  Car,
  CreditCard,
  DollarSign,
  Edit,
  Factory,
  FileText,
  Fuel,
  Gauge,
  Hash,
  Image,
  MapPin,
  Plane,
  Shield,
  Ship,
  StickyNote,
  Tractor,
  Trash2,
  Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { ArchiveConfirmDialog } from '@/components/ArchiveConfirmDialog';
import { MediaDocumentLink } from '@/components/MediaDisplay';
import { VehicleDialog } from '@/components/VehicleDialog';
import { LogMaintenanceDialog } from '@/components/LogMaintenanceDialog';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { VehicleServiceSnapshotCard } from '@/components/vehicles/VehicleServiceSnapshotCard';
import { OpenRecommendationsCard } from '@/components/maintenance/OpenRecommendationsCard';
import {
  DetailField,
  DetailLoadingSkeleton,
  DetailNotFound,
  DetailPageShell,
} from '@/components/detail/DetailPageShell';
import {
  CompanySection,
  MaintenanceSection,
  WarrantySection,
} from '@/components/detail/AssetRelatedSections';
import { useVehicles, useVehicleById, useVehicleActions } from '@/hooks/useVehicles';
import { useMaintenanceByVehicle, getVehicleUsageUnit } from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useWarrantiesByVehicleId } from '@/hooks/useWarranties';
import { useCompanies } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import type { VehicleServiceCategoryDef } from '@/lib/vehicleServiceCategories';
import { FUEL_TYPES, type MaintenanceSchedule, type VehicleServiceCategoryId } from '@/lib/types';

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

function getFuelTypeLabel(value: string): string {
  const fuelType = FUEL_TYPES.find((f) => f.value === value);
  return fuelType?.label || value;
}

function getStartDateForMaintenance(purchaseDate?: string): string {
  return (
    purchaseDate ||
    new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
  );
}

export function VehicleDetailContent({ id }: { id: string }) {
  const navigate = useNavigate();
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [detailTarget, setDetailTarget] = useState<{
    maintenance: MaintenanceSchedule;
    initialEditCompletionId?: string | null;
  } | null>(null);
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceSchedule | null>(null);
  const [quickLogTarget, setQuickLogTarget] = useState<{
    initialDescription: string;
    initialServiceCategories: VehicleServiceCategoryId[];
  } | null>(null);
  const { isLoading: isVehiclesLoading } = useVehicles();
  const { archiveVehicle, deleteVehicle } = useVehicleActions();
  const vehicle = useVehicleById(id);
  const maintenance = useMaintenanceByVehicle(id);
  const { data: allCompletions = [] } = useMaintenanceCompletions();
  const warranties = useWarrantiesByVehicleId(id);
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();

  const companyIds = [
    ...maintenance.filter((m) => m.companyId).map((m) => m.companyId!),
    ...warranties.filter((w) => w.companyId).map((w) => w.companyId!),
  ];
  const uniqueCompanyIds = [...new Set(companyIds)];

  useSeoMeta({
    title: vehicle ? `${vehicle.name} - Cypher Log` : 'Vehicle Details - Cypher Log',
    description: vehicle ? `Details for ${vehicle.name}` : 'View vehicle details',
  });

  if (isVehiclesLoading) {
    return <DetailLoadingSkeleton />;
  }

  if (!vehicle) {
    return (
      <DetailNotFound
        entityName="Vehicle"
        backTo="/?tab=vehicles"
        backLabel="Back to Vehicles"
      />
    );
  }

  const VehicleIcon = getVehicleIcon(vehicle.vehicleType);
  const startDate = getStartDateForMaintenance(vehicle.purchaseDate);
  const maintenanceUrl = `/vehicle/${encodeURIComponent(vehicle.id)}/maintenance`;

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

  const attachedDocuments =
    vehicle.documents && vehicle.documents.length > 0
      ? vehicle.documents
      : vehicle.documentsUrls?.map((url) => ({ url, name: undefined })) ?? [];

  return (
    <DetailPageShell
      backTo="/?tab=vehicles"
      backLabel="Back to Vehicles"
      icon={
        <div className="p-2 rounded-lg bg-primary/10">
          <VehicleIcon className="h-6 w-6 text-primary" />
        </div>
      }
      title={vehicle.name}
      badges={
        <>
          <Badge variant="secondary">{vehicle.vehicleType}</Badge>
          {vehicle.isArchived && <Badge variant="outline">Archived</Badge>}
        </>
      }
      subtitle={
        vehicle.make || vehicle.model || vehicle.year
          ? [vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(' ')
          : undefined
      }
      actions={
        <>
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
        </>
      }
    >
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
              <DetailField icon={<Factory className="h-5 w-5" />} label="Make / Model / Year">
                {[vehicle.make, vehicle.model, vehicle.year].filter(Boolean).join(' ')}
              </DetailField>
            )}
            {vehicle.licensePlate && (
              <DetailField
                icon={<CreditCard className="h-5 w-5" />}
                label="License Plate"
                mono
                copyValue={vehicle.licensePlate}
              >
                {vehicle.licensePlate}
              </DetailField>
            )}
            {vehicle.serialNumber && (
              <DetailField
                icon={<Hash className="h-5 w-5" />}
                label="Serial Number"
                mono
                copyValue={vehicle.serialNumber}
              >
                {vehicle.serialNumber}
              </DetailField>
            )}
            {vehicle.hullId && (
              <DetailField
                icon={<Hash className="h-5 w-5" />}
                label="Hull ID (HIN)"
                mono
                copyValue={vehicle.hullId}
              >
                {vehicle.hullId}
              </DetailField>
            )}
            {vehicle.tailNumber && (
              <DetailField
                icon={<Plane className="h-5 w-5" />}
                label="Tail Number"
                mono
                copyValue={vehicle.tailNumber}
              >
                {vehicle.tailNumber}
              </DetailField>
            )}
            {(vehicle.mileage || vehicle.engineHours || vehicle.hobbsTime) && (
              <DetailField
                icon={<Gauge className="h-5 w-5" />}
                label={
                  vehicle.hobbsTime
                    ? 'Hobbs Time'
                    : vehicle.engineHours
                      ? 'Engine Hours'
                      : 'Mileage'
                }
              >
                {vehicle.hobbsTime
                  ? `${vehicle.hobbsTime} hours`
                  : vehicle.engineHours
                    ? `${vehicle.engineHours} hours`
                    : `${vehicle.mileage} miles`}
              </DetailField>
            )}
            {vehicle.fuelType && (
              <DetailField icon={<Fuel className="h-5 w-5" />} label="Fuel Type">
                {getFuelTypeLabel(vehicle.fuelType)}
              </DetailField>
            )}
            {vehicle.purchaseDate && (
              <DetailField icon={<Calendar className="h-5 w-5" />} label="Purchase Date">
                {vehicle.purchaseDate}
              </DetailField>
            )}
            {vehicle.purchasePrice && (
              <DetailField icon={<DollarSign className="h-5 w-5" />} label="Purchase Price">
                {formatForDisplay(vehicle.purchasePrice)}
              </DetailField>
            )}
            {vehicle.purchaseLocation && (
              <DetailField icon={<MapPin className="h-5 w-5" />} label="Where Bought">
                {vehicle.purchaseLocation}
              </DetailField>
            )}
            {vehicle.warrantyExpiry && (
              <DetailField icon={<Shield className="h-5 w-5" />} label="Warranty Expiry">
                {vehicle.warrantyExpiry}
              </DetailField>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Registration Section */}
      {(vehicle.registrationExpiry || vehicle.registrationNumber) && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" />
                Registration
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {vehicle.registrationNumber && (
                <DetailField
                  icon={<Hash className="h-5 w-5" />}
                  label="Registration Number"
                  mono
                  copyValue={vehicle.registrationNumber}
                >
                  {vehicle.registrationNumber}
                </DetailField>
              )}
              {vehicle.registrationExpiry && (
                <DetailField icon={<Calendar className="h-5 w-5" />} label="Registration Expiry">
                  {vehicle.registrationExpiry}
                </DetailField>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Documents Section */}
      {(vehicle.receiptUrl || vehicle.warrantyUrl || attachedDocuments.length > 0) && (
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
                <MediaDocumentLink
                  href={vehicle.receiptUrl}
                  className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                  showIcon={false}
                >
                  <Image className="h-5 w-5 text-primary" />
                  <span>View Receipt</span>
                </MediaDocumentLink>
              )}
              {vehicle.warrantyUrl && (
                <MediaDocumentLink
                  href={vehicle.warrantyUrl}
                  className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                  showIcon={false}
                >
                  <Shield className="h-5 w-5 text-primary" />
                  <span>View Warranty Document</span>
                </MediaDocumentLink>
              )}
              {attachedDocuments.map((doc, index) => (
                <MediaDocumentLink
                  key={index}
                  href={doc.url}
                  className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                  showIcon={false}
                >
                  <FileText className="h-5 w-5 text-primary" />
                  <span>{doc.name || `Document ${index + 1}`}</span>
                </MediaDocumentLink>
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

      {/* At-a-Glance Service Snapshot */}
      <VehicleServiceSnapshotCard
        vehicle={vehicle}
        maintenance={maintenance}
        completions={allCompletions}
        variant="card"
        onSelectEntry={(sched, editCompletionId) =>
          setDetailTarget({ maintenance: sched, initialEditCompletionId: editCompletionId ?? null })
        }
        onQuickLogCategory={(cat: VehicleServiceCategoryDef) =>
          setQuickLogTarget({
            initialDescription: cat.defaultTitle,
            initialServiceCategories: [cat.id],
          })
        }
      />

      {/* Open Recommendations */}
      <OpenRecommendationsCard vehicleId={vehicle.id} />

      {/* Maintenance Section */}
      <section>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2 sm:gap-4 space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Wrench className="h-5 w-5 text-primary" />
                Maintenance Schedules
              </CardTitle>
              <CardDescription>
                {maintenance.length > 0
                  ? `${maintenance.length} maintenance schedule${maintenance.length !== 1 ? 's' : ''} for this vehicle`
                  : 'Track recurring service and mileage logs'}
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild className="shrink-0">
              <Link to={maintenanceUrl}>Manage Maintenance</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {maintenance.length > 0 ? (
              <MaintenanceSection
                maintenance={maintenance}
                startDate={startDate}
                companies={companies}
                usageUnit={getVehicleUsageUnit(vehicle)}
                vehicle={vehicle}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                No maintenance schedules yet.{' '}
                <Link to={maintenanceUrl} className="text-primary hover:underline">
                  Add or log maintenance
                </Link>
                .
              </p>
            )}
          </CardContent>
        </Card>
      </section>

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

      <VehicleDialog
        isOpen={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        vehicle={vehicle}
      />

      {quickLogTarget && (
        <LogMaintenanceDialog
          isOpen
          onClose={() => setQuickLogTarget(null)}
          preselectedVehicleId={vehicle.id}
          initialDescription={quickLogTarget.initialDescription}
          initialServiceCategories={quickLogTarget.initialServiceCategories}
        />
      )}

      {detailTarget && (
        <MaintenanceDetailDialog
          isOpen
          onClose={() => setDetailTarget(null)}
          maintenance={detailTarget.maintenance}
          initialEditCompletionId={detailTarget.initialEditCompletionId ?? null}
          onEdit={() => {
            const target = detailTarget.maintenance;
            setDetailTarget(null);
            setEditingMaintenance(target);
          }}
        />
      )}

      {editingMaintenance && (
        <MaintenanceDialog
          isOpen
          onClose={() => setEditingMaintenance(null)}
          maintenance={editingMaintenance}
          mode={editingMaintenance.vehicleId ? 'vehicle' : 'appliance'}
        />
      )}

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
    </DetailPageShell>
  );
}
