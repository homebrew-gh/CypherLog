import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  BadgeCheck,
  Building,
  Calendar,
  Car,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit,
  FileText,
  Home,
  Image,
  Infinity as InfinityIcon,
  Package,
  Phone,
  Shield,
  ShieldPlus,
  StickyNote,
  Tag,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { WarrantyDialog } from '@/components/WarrantyDialog';
import {
  CopyValueButton,
  DetailField,
  DetailLoadingSkeleton,
  DetailNotFound,
  DetailPageShell,
} from '@/components/detail/DetailPageShell';
import {
  useWarranties,
  useWarrantyById,
  useWarrantyActions,
  formatWarrantyTimeRemaining,
  isWarrantyExpired,
  isWarrantyExpiringSoon,
} from '@/hooks/useWarranties';
import { useApplianceById } from '@/hooks/useAppliances';
import { useVehicleById } from '@/hooks/useVehicles';
import { useCompanyById } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';

export function WarrantyDetailContent({ id }: { id: string }) {
  const navigate = useNavigate();
  const { isLoading } = useWarranties();
  const warranty = useWarrantyById(id);
  const { deleteWarranty, archiveWarranty } = useWarrantyActions();
  const { formatForDisplay } = useCurrency();

  const linkedAppliance = useApplianceById(
    warranty?.linkedType === 'appliance' ? warranty.linkedItemId : undefined,
  );
  const linkedVehicle = useVehicleById(
    warranty?.linkedType === 'vehicle' ? warranty.linkedItemId : undefined,
  );
  const linkedCompany = useCompanyById(warranty?.companyId);

  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);

  useSeoMeta({
    title: warranty ? `${warranty.name} - Cypher Log` : 'Warranty Details - Cypher Log',
    description: warranty ? `Warranty details for ${warranty.name}` : 'View warranty details',
  });

  if (isLoading) {
    return <DetailLoadingSkeleton />;
  }

  if (!warranty) {
    return (
      <DetailNotFound
        entityName="Warranty"
        backTo="/?tab=warranties"
        backLabel="Back to Warranties"
      />
    );
  }

  const expired = isWarrantyExpired(warranty);
  const expiringSoon = isWarrantyExpiringSoon(warranty);
  const timeRemaining = formatWarrantyTimeRemaining(warranty);

  const linkedItem = (() => {
    if (warranty.linkedType === 'appliance' && linkedAppliance) {
      return {
        label: 'Linked Item',
        name: linkedAppliance.model,
        to: `/asset/appliance/${encodeURIComponent(linkedAppliance.id)}`,
        icon: <Package className="h-5 w-5" />,
      };
    }
    if (warranty.linkedType === 'vehicle' && linkedVehicle) {
      return {
        label: 'Linked Vehicle',
        name: linkedVehicle.name,
        to: `/asset/vehicle/${encodeURIComponent(linkedVehicle.id)}`,
        icon: <Car className="h-5 w-5" />,
      };
    }
    if (warranty.linkedType === 'home_feature' && warranty.linkedItemName) {
      return {
        label: 'Linked Home Feature',
        name: warranty.linkedItemName,
        to: `/asset/home-feature/${encodeURIComponent(warranty.linkedItemName)}`,
        icon: <Home className="h-5 w-5" />,
      };
    }
    if (warranty.linkedItemName) {
      return {
        label: 'Linked Item',
        name: warranty.linkedItemName,
        to: undefined,
        icon: <Tag className="h-5 w-5" />,
      };
    }
    return null;
  })();

  const handleToggleArchive = async () => {
    setIsArchiving(true);
    const nextArchived = !warranty.isArchived;
    try {
      await archiveWarranty(warranty.id, nextArchived);
      toast({
        title: nextArchived ? 'Warranty archived' : 'Warranty restored',
        description: nextArchived
          ? `"${warranty.name}" has been moved to archived.`
          : `"${warranty.name}" has been restored.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: `Failed to ${nextArchived ? 'archive' : 'restore'} warranty. Please try again.`,
        variant: 'destructive',
      });
    } finally {
      setIsArchiving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteWarranty(warranty.id);
      toast({
        title: 'Warranty deleted',
        description: `"${warranty.name}" has been removed.`,
      });
      navigate('/?tab=warranties');
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete warranty. Please try again.',
        variant: 'destructive',
      });
      setIsDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  const hasDocuments = !!warranty.receiptUrl || (warranty.documents && warranty.documents.length > 0);

  return (
    <DetailPageShell
      backTo="/?tab=warranties"
      backLabel="Back to Warranties"
      icon={
        <div className="p-2 rounded-lg bg-primary/10">
          <Shield className="h-6 w-6 text-primary" />
        </div>
      }
      title={warranty.name}
      badges={
        <>
          {expired ? (
            <Badge variant="destructive" className="flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" />
              Expired
            </Badge>
          ) : warranty.isLifetime ? (
            <Badge variant="secondary" className="bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 flex items-center gap-1">
              <InfinityIcon className="h-3 w-3" />
              Lifetime
            </Badge>
          ) : expiringSoon ? (
            <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Expiring Soon
            </Badge>
          ) : (
            <Badge variant="secondary" className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" />
              Active
            </Badge>
          )}
          <Badge variant="outline">{warranty.warrantyType}</Badge>
          {warranty.isArchived && <Badge variant="secondary">Archived</Badge>}
        </>
      }
      actions={
        <>
          <Button variant="outline" size="sm" onClick={() => setEditDialogOpen(true)}>
            <Edit className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Edit</span>
          </Button>
          <Button variant="outline" size="sm" onClick={handleToggleArchive} disabled={isArchiving}>
            {warranty.isArchived ? (
              <ArchiveRestore className="h-4 w-4 sm:mr-2" />
            ) : (
              <Archive className="h-4 w-4 sm:mr-2" />
            )}
            <span className="hidden sm:inline">
              {isArchiving ? 'Saving...' : warranty.isArchived ? 'Restore' : 'Archive'}
            </span>
          </Button>
          <Button variant="destructive" size="sm" onClick={() => setDeleteDialogOpen(true)}>
            <Trash2 className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Delete</span>
          </Button>
        </>
      }
    >
      {/* Coverage & Details */}
      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Coverage &amp; Details
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <DetailField icon={<Clock className="h-5 w-5" />} label="Warranty Status">
              <span
                className={
                  expired
                    ? 'text-destructive font-medium'
                    : expiringSoon
                      ? 'text-amber-600 dark:text-amber-400 font-medium'
                      : warranty.isLifetime
                        ? 'text-blue-600 dark:text-blue-400 font-medium'
                        : undefined
                }
              >
                {timeRemaining}
              </span>
            </DetailField>

            {warranty.description && (
              <DetailField icon={<FileText className="h-5 w-5" />} label="Description">
                {warranty.description}
              </DetailField>
            )}

            {linkedItem && (
              <DetailField icon={linkedItem.icon} label={linkedItem.label}>
                {linkedItem.to ? (
                  <Link to={linkedItem.to} className="text-primary hover:underline font-medium">
                    {linkedItem.name}
                  </Link>
                ) : (
                  linkedItem.name
                )}
              </DetailField>
            )}

            {warranty.purchaseDate && (
              <DetailField icon={<Calendar className="h-5 w-5" />} label="Purchase Date">
                {warranty.purchaseDate}
              </DetailField>
            )}

            {warranty.purchasePrice && (
              <DetailField icon={<DollarSign className="h-5 w-5" />} label="Purchase Price">
                {formatForDisplay(warranty.purchasePrice)}
              </DetailField>
            )}

            {warranty.isLifetime ? (
              <DetailField
                icon={<InfinityIcon className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
                label="Warranty Duration"
              >
                <span className="text-blue-600 dark:text-blue-400 font-medium">
                  Lifetime Warranty
                </span>
              </DetailField>
            ) : (
              <>
                {warranty.warrantyLengthValue && warranty.warrantyLengthUnit && (
                  <DetailField icon={<Shield className="h-5 w-5" />} label="Warranty Length">
                    {warranty.warrantyLengthValue} {warranty.warrantyLengthUnit}
                  </DetailField>
                )}
                {!warranty.warrantyLengthValue && warranty.warrantyLength && (
                  <DetailField icon={<Shield className="h-5 w-5" />} label="Warranty Length">
                    {warranty.warrantyLength}
                  </DetailField>
                )}
                {warranty.warrantyEndDate && (
                  <DetailField icon={<Calendar className="h-5 w-5" />} label="Warranty End Date">
                    {warranty.warrantyEndDate}
                  </DetailField>
                )}
              </>
            )}

            {(linkedCompany || warranty.companyName) && (
              <DetailField icon={<Building className="h-5 w-5" />} label="Company / Provider">
                <div className="space-y-0.5">
                  {linkedCompany ? (
                    <Link
                      to={`/asset/company/${encodeURIComponent(linkedCompany.id)}`}
                      className="text-primary hover:underline font-medium block"
                    >
                      {linkedCompany.name}
                    </Link>
                  ) : (
                    <p>{warranty.companyName}</p>
                  )}
                  {linkedCompany?.phone && (
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`tel:${linkedCompany.phone}`}
                        className="text-sm text-muted-foreground hover:text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        {linkedCompany.phone}
                      </a>
                      <CopyValueButton value={linkedCompany.phone} label="Provider phone" />
                    </div>
                  )}
                </div>
              </DetailField>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Product Registration */}
      {warranty.isRegistered && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BadgeCheck className="h-5 w-5 text-green-600" />
                Product Registration
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {warranty.registrationDate && (
                <DetailField icon={<Calendar className="h-5 w-5" />} label="Registration Date">
                  {warranty.registrationDate}
                </DetailField>
              )}
              {warranty.registrationNumber && (
                <DetailField
                  icon={<Tag className="h-5 w-5" />}
                  label="Registration Number"
                  mono
                  copyValue={warranty.registrationNumber}
                >
                  {warranty.registrationNumber}
                </DetailField>
              )}
              {warranty.registrationNotes && (
                <DetailField icon={<StickyNote className="h-5 w-5" />} label="Registration Notes">
                  <p className="whitespace-pre-wrap">{warranty.registrationNotes}</p>
                </DetailField>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Extended Warranty */}
      {warranty.hasExtendedWarranty && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldPlus className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                Extended Warranty
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {warranty.extendedWarrantyProvider && (
                <DetailField icon={<Building className="h-5 w-5" />} label="Provider">
                  {warranty.extendedWarrantyProvider}
                </DetailField>
              )}
              {warranty.extendedWarrantyEndDate && (
                <DetailField icon={<Calendar className="h-5 w-5" />} label="End Date">
                  {warranty.extendedWarrantyEndDate}
                </DetailField>
              )}
              {warranty.extendedWarrantyCost && (
                <DetailField icon={<DollarSign className="h-5 w-5" />} label="Cost">
                  {formatForDisplay(warranty.extendedWarrantyCost)}
                </DetailField>
              )}
              {warranty.extendedWarrantyNotes && (
                <DetailField icon={<StickyNote className="h-5 w-5" />} label="Notes">
                  <p className="whitespace-pre-wrap">{warranty.extendedWarrantyNotes}</p>
                </DetailField>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Documents */}
      {hasDocuments && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                Documents
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {warranty.receiptUrl && (
                <BlossomDocumentLink
                  href={warranty.receiptUrl}
                  className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                  showIcon={false}
                >
                  <Image className="h-5 w-5 text-primary" />
                  <span>View Receipt</span>
                </BlossomDocumentLink>
              )}
              {warranty.documents?.map((doc, index) => (
                <BlossomDocumentLink
                  key={index}
                  href={doc.url}
                  className="flex items-center gap-3 p-4 rounded-lg border hover:bg-muted/50 transition-colors text-foreground"
                  showIcon={false}
                >
                  <FileText className="h-5 w-5 text-primary" />
                  <span>{doc.name || `Document ${index + 1}`}</span>
                </BlossomDocumentLink>
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      {/* Notes */}
      {warranty.notes && (
        <section>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <StickyNote className="h-5 w-5 text-primary" />
                Notes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap">{warranty.notes}</p>
            </CardContent>
          </Card>
        </section>
      )}

      <WarrantyDialog
        isOpen={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        warranty={warranty}
      />

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Warranty?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the warranty for "{warranty.name}". This action cannot be undone.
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
