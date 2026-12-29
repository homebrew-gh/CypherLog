import { DesktopUtilitiesWorkspace } from '@/components/utilities/DesktopUtilitiesWorkspace';
import { MobileUtilitiesWorkspace } from '@/components/utilities/MobileUtilitiesWorkspace';
import { useIsDesktop } from '@/hooks/useIsDesktop';

interface UtilitiesTabProps {
  scrollTarget?: string;
}

export function UtilitiesTab(props: UtilitiesTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopUtilitiesWorkspace {...props} />;
  }
  return <MobileUtilitiesWorkspace {...props} />;
}
