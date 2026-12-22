import { Link } from 'react-router-dom';
import { useSeoMeta } from '@unhead/react';
import { Building2, Home, Shield, TreePine, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DetailField,
  DetailLoadingSkeleton,
  DetailPageShell,
} from '@/components/detail/DetailPageShell';
import {
  CompanySection,
  MaintenanceSection,
  WarrantySection,
} from '@/components/detail/AssetRelatedSections';
import { useMaintenance } from '@/hooks/useMaintenance';
import { useWarranties } from '@/hooks/useWarranties';
import { useCompanies } from '@/hooks/useCompanies';
import { OpenRecommendationsCard } from '@/components/maintenance/OpenRecommendationsCard';

export function HomeFeatureDetailContent({ featureName }: { featureName: string }) {
  const { data: allMaintenance = [], isLoading: isMaintenanceLoading } = useMaintenance();
  const { data: allWarranties = [] } = useWarranties();
  const { data: companies = [] } = useCompanies();

  useSeoMeta({
    title: `${featureName} - Cypher Log`,
    description: `Details for ${featureName} home feature`,
  });

  if (isMaintenanceLoading) {
    return <DetailLoadingSkeleton />;
  }

  const maintenance = allMaintenance.filter(
    (m) => m.homeFeature === featureName && !m.applianceId && !m.vehicleId,
  );
  const warranties = allWarranties.filter(
    (w) => w.linkedType === 'home_feature' && w.linkedItemName === featureName,
  );
  const companyIds = [
    ...maintenance.filter((m) => m.companyId).map((m) => m.companyId!),
    ...warranties.filter((w) => w.companyId).map((w) => w.companyId!),
  ];
  const uniqueCompanyIds = [...new Set(companyIds)];
  const startDate = new Date().toLocaleDateString('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric',
  });
  const maintenanceUrl = `/home-feature/${encodeURIComponent(featureName)}/maintenance`;

  return (
    <DetailPageShell
      backTo="/?tab=maintenance"
      backLabel="Back to Maintenance"
      icon={
        <div className="p-2 rounded-lg bg-primary/10">
          <TreePine className="h-6 w-6 text-primary" />
        </div>
      }
      title={featureName}
      subtitle="Home Feature"
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link to={maintenanceUrl}>Manage Maintenance</Link>
        </Button>
      }
    >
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
            <DetailField icon={<Home className="h-5 w-5" />} label="Feature Name">
              {featureName}
            </DetailField>
          </CardContent>
        </Card>
      </section>

      {/* Open Recommendations */}
      <OpenRecommendationsCard homeFeature={featureName} />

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
                  ? `${maintenance.length} maintenance schedule${maintenance.length !== 1 ? 's' : ''} for this home feature`
                  : 'Track seasonal and recurring upkeep'}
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
    </DetailPageShell>
  );
}
