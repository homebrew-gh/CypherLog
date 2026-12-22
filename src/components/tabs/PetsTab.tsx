import { DesktopPetsWorkspace } from '@/components/pets/DesktopPetsWorkspace';
import { MobilePetsWorkspace } from '@/components/pets/MobilePetsWorkspace';
import { useIsDesktop } from '@/hooks/useIsDesktop';

interface PetsTabProps {
  scrollTarget?: string;
}

export function PetsTab(props: PetsTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopPetsWorkspace {...props} />;
  }
  return <MobilePetsWorkspace {...props} />;
}
