import { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ArrowLeft, CalendarPlus, Car, Home, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { CalendarExportDialog } from '@/components/CalendarExportDialog';
import { HomeMaintenanceSection } from '@/components/maintenance/HomeMaintenanceSection';
import { VehicleMaintenanceSection } from '@/components/maintenance/VehicleMaintenanceSection';
import { DesktopMaintenanceWorkspace } from '@/components/maintenance/DesktopMaintenanceWorkspace';
import { sortMaintenanceByDueDate } from '@/components/maintenance/maintenanceHelpers';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { useMaintenance } from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import type { MaintenanceSchedule } from '@/lib/types';

interface MaintenanceTabProps {
  scrollTarget?: string;
}

export function MaintenanceTab(props: MaintenanceTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopMaintenanceWorkspace {...props} />;
  }
  return <MobileMaintenanceTab {...props} />;
}

function MobileMaintenanceTab({ scrollTarget }: MaintenanceTabProps) {
  const { data: appliances = [] } = useAppliances();
  const { data: vehicles = [] } = useVehicles();
  const { data: allMaintenance = [], isLoading } = useMaintenance();
  const { data: completions = [] } = useMaintenanceCompletions();

  const [showArchived, setShowArchived] = useState(false);
  const [activeTab, setActiveTab] = useState<'home' | 'vehicle'>('home');

  const { applianceMaintenance, vehicleMaintenance, archivedCount } = useMemo(() => {
    const applianceMaintenanceRaw = allMaintenance.filter((m) => (m.applianceId || m.homeFeature) && !m.vehicleId);
    const vehicleMaintenanceRaw = allMaintenance.filter((m) => m.vehicleId && !m.applianceId);

    const activeAppliance = applianceMaintenanceRaw.filter((m) => !m.isArchived);
    const archivedAppliance = applianceMaintenanceRaw.filter((m) => m.isArchived);
    const activeVehicle = vehicleMaintenanceRaw.filter((m) => !m.isArchived);
    const archivedVehicle = vehicleMaintenanceRaw.filter((m) => m.isArchived);

    return {
      applianceMaintenance: sortMaintenanceByDueDate(
        showArchived ? archivedAppliance : activeAppliance,
        appliances,
        vehicles,
        completions,
      ),
      vehicleMaintenance: sortMaintenanceByDueDate(
        showArchived ? archivedVehicle : activeVehicle,
        appliances,
        vehicles,
        completions,
      ),
      archivedCount: archivedAppliance.length + archivedVehicle.length,
    };
  }, [allMaintenance, appliances, vehicles, completions, showArchived]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'appliance' | 'vehicle'>('appliance');
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceSchedule | undefined>();
  const [viewingMaintenance, setViewingMaintenance] = useState<MaintenanceSchedule | undefined>();
  const [exportDialogOpen, setExportDialogOpen] = useState(false);

  const homeMaintenanceRef = useRef<HTMLDivElement | null>(null);
  const vehicleMaintenanceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollTarget && !isLoading) {
      if (scrollTarget === 'home-maintenance') {
        setActiveTab('home');
      } else if (scrollTarget === 'vehicle-maintenance') {
        setActiveTab('vehicle');
      }

      const timer = setTimeout(() => {
        const element = scrollTarget === 'home-maintenance'
          ? homeMaintenanceRef.current
          : scrollTarget === 'vehicle-maintenance'
            ? vehicleMaintenanceRef.current
            : null;

        if (element) {
          const rect = element.getBoundingClientRect();
          const viewportHeight = window.innerHeight;
          const headerOffset = 120;
          const halfwayPoint = viewportHeight / 2;

          if (rect.top < headerOffset || rect.top > viewportHeight || rect.top > halfwayPoint) {
            const targetY = window.scrollY + rect.top - headerOffset;
            window.scrollTo({ top: targetY, behavior: 'smooth' });
          }
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [scrollTarget, isLoading]);

  const handleEditMaintenance = (maint: MaintenanceSchedule) => {
    setEditingMaintenance(maint);
    setDialogMode(maint.vehicleId ? 'vehicle' : 'appliance');
    setDialogOpen(true);
  };

  const homeCount = applianceMaintenance.length;
  const vehicleCount = vehicleMaintenance.length;

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
          {showArchived ? (
            <>
              <Archive className="h-6 w-6 text-muted-foreground" />
              Archived Maintenance
            </>
          ) : (
            <>
              <Wrench className="h-6 w-6 text-primary" />
              Maintenance
            </>
          )}
        </h2>
        <div className="flex items-center gap-2">
          {showArchived ? (
            <Button variant="outline" size="sm" onClick={() => setShowArchived(false)}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Maintenance
            </Button>
          ) : (
            <>
              {archivedCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowArchived(true)}
                  className="text-muted-foreground"
                >
                  <Archive className="h-4 w-4 mr-2" />
                  Archived ({archivedCount})
                </Button>
              )}
              {((activeTab === 'home' && homeCount > 0) || (activeTab === 'vehicle' && vehicleCount > 0)) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setExportDialogOpen(true)}
                  className="gap-2"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span className="hidden sm:inline">Export to Calendar</span>
                  <span className="sm:hidden">Export</span>
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'home' | 'vehicle')} className="w-full">
        <TabsList className="grid w-full grid-cols-2 max-w-md">
          <TabsTrigger value="home" className="flex items-center gap-2">
            <Home className="h-4 w-4" />
            <span>Home</span>
            <Badge variant="secondary" className="ml-1 bg-primary/10 text-primary text-xs px-1.5">
              {homeCount}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="vehicle" className="flex items-center gap-2">
            <Car className="h-4 w-4" />
            <span>Vehicle</span>
            <Badge variant="secondary" className="ml-1 bg-primary/10 text-primary text-xs px-1.5">
              {vehicleCount}
            </Badge>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <Card className="bg-card border-border">
          <CardContent className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-32" />
                </div>
                <Skeleton className="h-6 w-24" />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <>
          {activeTab === 'home' && (
            <HomeMaintenanceSection
              ref={homeMaintenanceRef}
              appliances={appliances}
              homeMaintenance={applianceMaintenance}
              completions={completions}
              showArchived={showArchived}
              onViewMaintenance={setViewingMaintenance}
            />
          )}

          {activeTab === 'vehicle' && (
            <VehicleMaintenanceSection
              ref={vehicleMaintenanceRef}
              vehicles={vehicles}
              vehicleMaintenance={vehicleMaintenance}
              completions={completions}
              showArchived={showArchived}
              onViewMaintenance={setViewingMaintenance}
            />
          )}
        </>
      )}

      <MaintenanceDialog
        isOpen={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingMaintenance(undefined);
        }}
        maintenance={editingMaintenance}
        mode={dialogMode}
      />

      {viewingMaintenance && (
        <MaintenanceDetailDialog
          isOpen={!!viewingMaintenance}
          onClose={() => setViewingMaintenance(undefined)}
          maintenance={viewingMaintenance}
          onEdit={() => handleEditMaintenance(viewingMaintenance)}
        />
      )}

      <CalendarExportDialog
        isOpen={exportDialogOpen}
        onClose={() => setExportDialogOpen(false)}
        filter={activeTab}
      />
    </section>
  );
}
