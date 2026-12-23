/**
 * AppliancesTab - "My Stuff" Tab
 *
 * NOTE: This tab is displayed as "My Stuff" in the UI, but the underlying
 * data model and variables still use "appliance" terminology for backwards
 * compatibility with existing data and to maintain code stability.
 *
 * UI Label: "My Stuff"
 * Code/Data: "appliance" / "appliances"
 */
import { DesktopAppliancesWorkspace } from '@/components/appliances/DesktopAppliancesWorkspace';
import { MobileAppliancesWorkspace } from '@/components/appliances/MobileAppliancesWorkspace';
import { useIsDesktop } from '@/hooks/useIsDesktop';

interface AppliancesTabProps {
  scrollTarget?: string;
}

export function AppliancesTab(props: AppliancesTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopAppliancesWorkspace {...props} />;
  }
  return <MobileAppliancesWorkspace {...props} />;
}
