import { DesktopWarrantiesWorkspace } from '@/components/warranties/DesktopWarrantiesWorkspace';
import { MobileWarrantiesWorkspace } from '@/components/warranties/MobileWarrantiesWorkspace';
import { useIsDesktop } from '@/hooks/useIsDesktop';

interface WarrantiesTabProps {
  scrollTarget?: string;
}

export function WarrantiesTab(props: WarrantiesTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopWarrantiesWorkspace {...props} />;
  }
  return <MobileWarrantiesWorkspace {...props} />;
}
