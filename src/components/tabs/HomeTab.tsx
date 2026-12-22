/**
 * HomeTab - Dashboard/Home Tab
 *
 * NOTE: The "My Stuff" widget (previously "Appliances") uses "appliance"
 * terminology in the code/data model for backwards compatibility.
 *
 * UI Label: "My Stuff"
 * Code/Data: "appliance" / "appliances"
 */
import { DesktopHomeWorkspace } from '@/components/home/DesktopHomeWorkspace';
import { MobileHomeWorkspace } from '@/components/home/MobileHomeWorkspace';
import type { TabId } from '@/hooks/useTabPreferences';
import { useIsDesktop } from '@/hooks/useIsDesktop';

interface HomeTabProps {
  onNavigateToTab: (tabId: TabId, scrollTarget?: string) => void;
  onAddTab: () => void;
}

export function HomeTab(props: HomeTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopHomeWorkspace {...props} />;
  }
  return <MobileHomeWorkspace {...props} />;
}
