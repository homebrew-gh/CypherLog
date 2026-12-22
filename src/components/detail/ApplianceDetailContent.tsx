import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import {
  Archive,
  ArchiveRestore,
  Building2,
  Calendar,
  Check,
  Copy,
  DollarSign,
  Edit,
  Factory,
  FileText,
  Hash,
  Home,
  Image,
  Package,
  Shield,
  StickyNote,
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
import { ApplianceDialog } from '@/components/ApplianceDialog';
import { ArchiveConfirmDialog } from '@/components/ArchiveConfirmDialog';
import { BlossomDocumentLink } from '@/components/BlossomMedia';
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
import { useAppliances, useApplianceById, useApplianceActions } from '@/hooks/useAppliances';
import { useMaintenanceByAppliance } from '@/hooks/useMaintenance';
import { useWarrantiesByApplianceId } from '@/hooks/useWarranties';
import { useCompanies } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import { ITEM_CATEGORIES } from '@/lib/types';

function getStartDateForMaintenance(purchaseDate?: string): string {
  return (
    purchaseDate ||
    new Date().toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' })
  );
}

function getCategoryLabel(category?: string): string {
  const match = ITEM_CATEGORIES.find((c) => c.value === category);
  return match?.label ?? 'Appliance';
}

export function ApplianceDetailContent({ id }: { id: string }) {
  const navigate = useNavigate();
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [copiedSerial, setCopiedSerial] = useState(false);
  const { isLoading: isAppliancesLoading } = useAppliances();
  const { archiveAppliance, deleteAppliance } = useApplianceActions();
  const appliance = useApplianceById(id);
  const maintenance = useMaintenanceByAppliance(id);
  const warranties = useWarrantiesByApplianceId(id);
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();

  const companyIds = [
    ...maintenance.filter((m) => m.companyId).map((m) => m.companyId!),
    ...warranties.filter((w) => w.companyId).map((w) => w.companyId!),
  ];
  const uniqueCompanyIds = [...new Set(companyIds)];

  useSeoMeta({
    title: appliance ? `${appliance.model} - Cypher Log` : 'Item Details - Cypher Log',
    description: appliance
      ? `Details for ${appliance.model}${appliance.manufacturer ? ` by ${appliance.manufacturer}` : ''}`
      : 'View item details',
  });

  if (isAppliancesLoading) {
    return <DetailLoadingSkeleton />;
  }

  if (!appliance) {
    return (
      <DetailNotFound
        entityName="Item"
        backTo="/?tab=appliances"
        backLabel="Back to My Stuff"
      />
    );
  }

  const startDate = getStartDateForMaintenance(appliance.purchaseDate);
  const maintenanceUrl = `/appliance/${encodeURIComponent(appliance.id)}/maintenance`;

  const handleCopySerial = async () => {
    if (!appliance.serialNumber) return;
    try {
      await navigator.clipboard.writeText(appliance.serialNumber);
      setCopiedSerial(true);
      toast({ title: 'Copied', description: 'Serial number copied to clipboard.' });
      setTimeout(() => setCopiedSerial(false), 2000);
    } catch {
      toast({ title: 'Copy failed', description: 'Could not copy serial number.', variant: 'destructive' });
    }
  };

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      await archiveAppliance(appliance.id, false);
      toast({
        title: 'Item restored',
        description: `"${appliance.model}" has been restored.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to restore item. Please try again.',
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
        title: 'Item deleted',
        description: `"${appliance.model}" has been deleted.`,
      });
      navigate('/?tab=appliances');
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete item. Please try again.',
        variant: 'destructive',
      });
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  return (
    <DetailPageShell
      backTo="/?tab=appliances"
      backLabel="Back to My Stuff"
      icon={
        <div className="p-2 rounded-lg bg-primary/10">
          <Package className="h-6 w-6 text-primary" />
        </div>
      }
      title={appliance.model}
      badges={
        <>
          <Badge variant="outline">{getCategoryLabel(appliance.category)}</Badge>
          {appliance.isArchived && <Badge variant="secondary">Archived</Badge>}
        </>
      }
      subtitle={appliance.manufacturer || undefined}
      actions={
        <>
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
        </>
      }
    >
      {/* Basic Info Section */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary" />
              Item Information
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {appliance.manufacturer && (
              <DetailField icon={<Factory className="h-5 w-5" />} label="Manufacturer">
                {appliance.manufacturer}
              </DetailField>
            )}
            {appliance.modelNumber && (
              <DetailField icon={<Hash className="h-5 w-5" />} label="Model Number">
                <span className="font-mono text-sm">{appliance.modelNumber}</span>
              </DetailField>
            )}
            {appliance.serialNumber && (
              <DetailField icon={<Hash className="h-5 w-5" />} label="Serial Number">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm break-all">{appliance.serialNumber}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    aria-label="Copy serial number"
                    onClick={() => void handleCopySerial()}
                  >
                    {copiedSerial ? (
                      <Check className="h-3.5 w-3.5 text-green-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </DetailField>
            )}
            {appliance.room && (
              <DetailField icon={<Home className="h-5 w-5" />} label="Room">
                {appliance.room}
              </DetailField>
            )}
            {appliance.purchaseDate && (
              <DetailField icon={<Calendar className="h-5 w-5" />} label="Purchase Date">
                {appliance.purchaseDate}
              </DetailField>
            )}
            {appliance.price && (
              <DetailField icon={<DollarSign className="h-5 w-5" />} label="Purchase Price">
                {formatForDisplay(appliance.price)}
              </DetailField>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Notes Section */}
      {appliance.notes && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <StickyNote className="h-5 w-5 text-primary" />
                Notes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm whitespace-pre-wrap text-foreground">{appliance.notes}</p>
            </CardContent>
          </Card>
        </section>
      )}

      {/* Documents Section */}
      {(appliance.receiptUrl || appliance.manualUrl) && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Documents
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {appliance.receiptUrl && (
                <BlossomDocumentLink
                  href={appliance.receiptUrl}
                  className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                  showIcon={false}
                >
                  <Image className="h-5 w-5 text-primary" />
                  <span>View Receipt</span>
                </BlossomDocumentLink>
              )}
              {appliance.manualUrl && (
                <BlossomDocumentLink
                  href={appliance.manualUrl}
                  className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                  showIcon={false}
                >
                  <FileText className="h-5 w-5 text-primary" />
                  <span>View Manual</span>
                </BlossomDocumentLink>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Open Recommendations */}
      <OpenRecommendationsCard applianceId={appliance.id} />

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
                  ? `${maintenance.length} maintenance schedule${maintenance.length !== 1 ? 's' : ''} for this item`
                  : 'Track recurring upkeep and service logs'}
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
                {warranties.length} warrant{warranties.length !== 1 ? 'ies' : 'y'} linked to this item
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
            <AlertDialogTitle>Delete Item?</AlertDialogTitle>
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
    </DetailPageShell>
  );
}
