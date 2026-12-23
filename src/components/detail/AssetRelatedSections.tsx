import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  DollarSign,
  ExternalLink,
  FileText,
  Gauge,
  Hash,
  ImagePlus,
  Pencil,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { MediaDocumentLink } from '@/components/MediaDisplay';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { MaintenanceReceiptThumb } from '@/components/MaintenanceReceiptThumb';
import { QuickCompleteButton } from '@/components/maintenance/QuickCompleteButton';
import {
  formatDueDate,
  formatUsageReading,
  formatUsageRemaining,
  resolveCombinedMaintenanceStatus,
} from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useCanUploadFiles } from '@/hooks/useUploadFile';
import { formatWarrantyTimeRemaining, isWarrantyExpired, isWarrantyExpiringSoon } from '@/hooks/useWarranties';
import { useCurrency } from '@/hooks/useCurrency';
import type { Company, MaintenanceSchedule, Vehicle, Warranty } from '@/lib/types';

interface MaintenanceSectionProps {
  maintenance: MaintenanceSchedule[];
  startDate: string;
  companies: Company[];
  usageUnit?: 'miles' | 'hours';
  vehicle?: Vehicle;
}

export function MaintenanceSection({
  maintenance,
  startDate,
  companies,
  usageUnit,
  vehicle,
}: MaintenanceSectionProps) {
  const { data: completions = [] } = useMaintenanceCompletions();
  const canUploadReceipt = useCanUploadFiles();
  const [detailTarget, setDetailTarget] = useState<{
    maintenance: MaintenanceSchedule;
    initialEditCompletionId?: string | null;
  } | null>(null);
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceSchedule | undefined>();

  return (
    <>
      <div className="space-y-4">
        {maintenance.map((schedule) => {
          const {
            nextDue,
            overdue,
            dueSoon,
            usage,
            lastCompletion,
          } = resolveCombinedMaintenanceStatus(schedule, {
            fallbackReferenceDate: startDate,
            completions,
            vehicle,
          });
          const usageLabel = formatUsageRemaining(usage);
          const unit = schedule.intervalType || usageUnit || 'miles';
          const company = schedule.companyId
            ? companies.find((c) => c.id === schedule.companyId)
            : undefined;

          return (
            <Card
              key={schedule.id}
              role="button"
              tabIndex={0}
              onClick={() => setDetailTarget({ maintenance: schedule, initialEditCompletionId: null })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setDetailTarget({ maintenance: schedule, initialEditCompletionId: null });
                }
              }}
              className={`cursor-pointer transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                overdue
                  ? 'border-destructive/50 bg-destructive/5'
                  : dueSoon
                    ? 'border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/20'
                    : ''
              }`}
            >
              <CardContent className="py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-2">
                      <h4 className="font-semibold text-foreground">{schedule.description}</h4>
                      {overdue && (
                        <Badge variant="destructive" className="flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          Overdue
                        </Badge>
                      )}
                      {dueSoon && !overdue && (
                        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Due Soon
                        </Badge>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
                      {(schedule.isLogOnly || (schedule.frequency && schedule.frequencyUnit)) && (
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 shrink-0" />
                          <span>
                            {schedule.isLogOnly
                              ? 'Log only'
                              : `Every ${schedule.frequency} ${schedule.frequencyUnit}`}
                          </span>
                        </div>
                      )}
                      {!schedule.isLogOnly && nextDue && (
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 shrink-0" />
                          <span>Next due: {formatDueDate(nextDue)}</span>
                        </div>
                      )}
                      {schedule.partNumber && (
                        <div className="flex items-center gap-2">
                          <Hash className="h-4 w-4 shrink-0" />
                          <span>Part: {schedule.partNumber}</span>
                        </div>
                      )}
                      {schedule.mileageInterval && (
                        <div className="flex items-center gap-2 flex-wrap">
                          <Gauge className="h-4 w-4 shrink-0" />
                          <span>
                            Every {schedule.mileageInterval.toLocaleString()}{' '}
                            {schedule.intervalType === 'hours' ? 'hours' : 'miles'}
                          </span>
                          {usageLabel && (
                            <span
                              className={`text-xs font-medium ${
                                usage.overdue
                                  ? 'text-red-600 dark:text-red-400'
                                  : usage.dueSoon
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-muted-foreground'
                              }`}
                            >
                              ({usageLabel})
                            </span>
                          )}
                        </div>
                      )}
                      {company && (
                        <div className="flex items-center gap-2">
                          <Building2 className="h-4 w-4 shrink-0" />
                          <Link
                            to={`/asset/company/${encodeURIComponent(company.id)}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-primary hover:underline truncate"
                          >
                            {company.name}
                          </Link>
                        </div>
                      )}
                    </div>

                    {lastCompletion && (
                      <div className="mt-3 pt-3 border-t space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap text-sm text-green-600 dark:text-green-400">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>Last completed: {lastCompletion.completedDate}</span>
                          {lastCompletion.mileageAtCompletion && (
                            <span className="text-muted-foreground">
                              at {formatUsageReading(lastCompletion.mileageAtCompletion, unit)}
                            </span>
                          )}
                        </div>
                        {lastCompletion.notes && (
                          <p className="text-sm text-muted-foreground pl-6">{lastCompletion.notes}</p>
                        )}
                        <div
                          className="pl-6 flex items-center gap-3 flex-wrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {lastCompletion.receiptUrl && (
                            <MaintenanceReceiptThumb completion={lastCompletion} compact />
                          )}
                          {(lastCompletion.receiptUrl || canUploadReceipt) && (
                            <button
                              type="button"
                              onClick={() =>
                                setDetailTarget({
                                  maintenance: schedule,
                                  initialEditCompletionId: lastCompletion.id,
                                })
                              }
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                            >
                              {lastCompletion.receiptUrl ? (
                                <>
                                  <Pencil className="h-3 w-3 shrink-0" />
                                  Edit log
                                </>
                              ) : (
                                <>
                                  <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                                  + Add receipt
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0 mt-0.5">
                    {!schedule.isLogOnly && !schedule.isArchived && (
                      <QuickCompleteButton
                        maintenance={schedule}
                        vehicle={vehicle}
                        lastCompletion={lastCompletion}
                        compact
                      />
                    )}
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {detailTarget && (
        <MaintenanceDetailDialog
          isOpen={!!detailTarget}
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
          isOpen={!!editingMaintenance}
          onClose={() => setEditingMaintenance(undefined)}
          maintenance={editingMaintenance}
          mode={editingMaintenance.vehicleId ? 'vehicle' : 'appliance'}
        />
      )}
    </>
  );
}

export function WarrantySection({ warranties }: { warranties: Warranty[] }) {
  const { formatForDisplay } = useCurrency();

  return (
    <div className="space-y-4">
      {warranties.map((warranty) => {
        const expired = isWarrantyExpired(warranty);
        const expiringSoon = isWarrantyExpiringSoon(warranty);
        const timeRemaining = formatWarrantyTimeRemaining(warranty);

        return (
          <Card
            key={warranty.id}
            className={`transition-colors hover:border-primary/50 ${
              expired
                ? 'border-destructive/50 bg-destructive/5'
                : expiringSoon
                  ? 'border-amber-500/50 bg-amber-50/50 dark:bg-amber-950/20'
                  : ''
            }`}
          >
            <CardContent className="py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <Link
                      to={`/asset/warranty/${encodeURIComponent(warranty.id)}`}
                      className="font-semibold text-foreground hover:text-primary hover:underline inline-flex items-center gap-1"
                    >
                      <span>{warranty.name}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    </Link>
                    <Badge variant="outline">{warranty.warrantyType}</Badge>
                    {expired && <Badge variant="destructive">Expired</Badge>}
                    {expiringSoon && !expired && (
                      <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                        Expiring Soon
                      </Badge>
                    )}
                  </div>

                  {warranty.description && (
                    <p className="text-sm text-muted-foreground mb-2">{warranty.description}</p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 shrink-0" />
                      <span>{timeRemaining}</span>
                    </div>
                    {warranty.warrantyEndDate && (
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 shrink-0" />
                        <span>Expires: {warranty.warrantyEndDate}</span>
                      </div>
                    )}
                    {warranty.purchasePrice && (
                      <div className="flex items-center gap-2">
                        <DollarSign className="h-4 w-4 shrink-0" />
                        <span>Paid: {formatForDisplay(warranty.purchasePrice)}</span>
                      </div>
                    )}
                    {warranty.companyName && (
                      <div className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 shrink-0" />
                        <span>{warranty.companyName}</span>
                      </div>
                    )}
                    {warranty.isRegistered && (
                      <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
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
                          <MediaDocumentLink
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

export function CompanySection({
  companyIds,
  companies,
}: {
  companyIds: string[];
  companies: Company[];
}) {
  const linkedCompanies = companies.filter((c) => companyIds.includes(c.id));

  return (
    <div className="space-y-4">
      {linkedCompanies.map((company) => (
        <Card key={company.id} className="transition-colors hover:border-primary/50">
          <CardContent className="py-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <Link
                    to={`/asset/company/${encodeURIComponent(company.id)}`}
                    className="font-semibold text-foreground hover:text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>{company.name}</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground" />
                  </Link>
                  <Badge variant="outline">{company.serviceType}</Badge>
                  {company.rating && (
                    <Badge variant="secondary" className="bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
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
                      <a href={`mailto:${company.email}`} className="text-primary hover:underline truncate">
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
                    {[company.address, company.city, company.state, company.zipCode]
                      .filter(Boolean)
                      .join(', ')}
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
