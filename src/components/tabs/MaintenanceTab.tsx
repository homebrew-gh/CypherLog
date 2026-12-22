import { DesktopMaintenanceWorkspace } from '@/components/maintenance/DesktopMaintenanceWorkspace';
import { MobileMaintenanceWorkspace } from '@/components/maintenance/MobileMaintenanceWorkspace';
import { useIsDesktop } from '@/hooks/useIsDesktop';

interface MaintenanceTabProps {
  scrollTarget?: string;
}

export function MaintenanceTab(props: MaintenanceTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopMaintenanceWorkspace {...props} />;
  }
  return <MobileMaintenanceWorkspace {...props} />;
}
