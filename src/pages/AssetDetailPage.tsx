import { useParams } from 'react-router-dom';
import { DetailNotFound, DetailPageGate } from '@/components/detail/DetailPageShell';
import { ApplianceDetailContent } from '@/components/detail/ApplianceDetailContent';
import { VehicleDetailContent } from '@/components/detail/VehicleDetailContent';
import { HomeFeatureDetailContent } from '@/components/detail/HomeFeatureDetailContent';
import { CompanyDetailContent } from '@/components/detail/CompanyDetailContent';
import { WarrantyDetailContent } from '@/components/detail/WarrantyDetailContent';

export function AssetDetailPage() {
  const { type, id } = useParams<{ type: string; id: string }>();

  return (
    <DetailPageGate>
      {!id ? (
        <DetailNotFound entityName="Record" backTo="/" backLabel="Return Home" />
      ) : type === 'appliance' ? (
        <ApplianceDetailContent id={id} />
      ) : type === 'vehicle' ? (
        <VehicleDetailContent id={id} />
      ) : type === 'home-feature' ? (
        <HomeFeatureDetailContent featureName={decodeURIComponent(id)} />
      ) : type === 'company' ? (
        <CompanyDetailContent id={id} />
      ) : type === 'warranty' ? (
        <WarrantyDetailContent id={id} />
      ) : (
        <DetailNotFound entityName="Record" backTo="/" backLabel="Return Home" />
      )}
    </DetailPageGate>
  );
}

export default AssetDetailPage;
