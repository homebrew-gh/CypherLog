import { DesktopVehiclesWorkspace } from '@/components/vehicles/DesktopVehiclesWorkspace';
import { MobileVehiclesWorkspace } from '@/components/vehicles/MobileVehiclesWorkspace';
import { useIsDesktop } from '@/hooks/useIsDesktop';

interface VehiclesTabProps {
  scrollTarget?: string;
}

export function VehiclesTab(props: VehiclesTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopVehiclesWorkspace {...props} />;
  }
  return <MobileVehiclesWorkspace {...props} />;
}
