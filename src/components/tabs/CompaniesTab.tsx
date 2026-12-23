import { DesktopCompaniesWorkspace } from '@/components/companies/DesktopCompaniesWorkspace';
import { MobileCompaniesWorkspace } from '@/components/companies/MobileCompaniesWorkspace';
import { useIsDesktop } from '@/hooks/useIsDesktop';

interface CompaniesTabProps {
  scrollTarget?: string;
}

export function CompaniesTab(props: CompaniesTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopCompaniesWorkspace {...props} />;
  }
  return <MobileCompaniesWorkspace {...props} />;
}
