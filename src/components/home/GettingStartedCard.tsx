import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ExternalLink, X } from 'lucide-react';

import { ApplianceDialog } from '@/components/ApplianceDialog';
import { VehicleDialog } from '@/components/VehicleDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useUserPreferences } from '@/contexts/UserPreferencesContext';
import { useAppliances } from '@/hooks/useAppliances';
import { useCompanies } from '@/hooks/useCompanies';
import { useMaintenance } from '@/hooks/useMaintenance';
import { usePets } from '@/hooks/usePets';
import { useProjects } from '@/hooks/useProjects';
import { useProperties } from '@/hooks/useProperty';
import { useUtilityReadings } from '@/hooks/useUtilityReadings';
import { useVehicles } from '@/hooks/useVehicles';
import { useWarranties } from '@/hooks/useWarranties';
import { isNativeApp } from '@/lib/api/server';

const PHONE_GUIDE_URL = 'https://scrappletown.com/start9/';

export function GettingStartedCard() {
  const native = isNativeApp();
  const { household } = useServerSession();
  const {
    preferences,
    hasSyncedFromRemote,
    updateOnboarding,
    addTab,
  } = useUserPreferences();

  const properties = useProperties();
  const appliances = useAppliances();
  const vehicles = useVehicles();
  const maintenance = useMaintenance();
  const warranties = useWarranties();
  const companies = useCompanies();
  const pets = usePets();
  const projects = useProjects();
  const utilityReadings = useUtilityReadings();

  const [openHelp, setOpenHelp] = useState<'phone' | 'backup' | null>(null);
  const [addKind, setAddKind] = useState<'vehicle' | 'appliance' | null>(null);
  const watchAddRef = useRef<{ kind: 'vehicle' | 'appliance'; baseline: number } | null>(null);
  const initCheckedRef = useRef(false);
  const wasAllDoneRef = useRef<boolean | null>(null);

  const anyLoading =
    properties.isLoading ||
    appliances.isLoading ||
    vehicles.isLoading ||
    maintenance.isLoading ||
    warranties.isLoading ||
    companies.isLoading ||
    pets.isLoading ||
    projects.isLoading ||
    utilityReadings.isLoading;

  const hasAnyRecord =
    (properties.data?.length ?? 0) > 0 ||
    (appliances.data?.length ?? 0) > 0 ||
    (vehicles.data?.length ?? 0) > 0 ||
    (maintenance.data?.length ?? 0) > 0 ||
    (warranties.data?.length ?? 0) > 0 ||
    (companies.data?.length ?? 0) > 0 ||
    (pets.data?.length ?? 0) > 0 ||
    (projects.data?.length ?? 0) > 0 ||
    (utilityReadings.data?.length ?? 0) > 0;

  const vehicleCount = vehicles.data?.length ?? 0;
  const applianceCount = appliances.data?.length ?? 0;
  const hasFirstRecord = vehicleCount > 0 || applianceCount > 0;
  const onboarding = preferences.onboarding;

  // Reset one-shot refs when switching households.
  useEffect(() => {
    initCheckedRef.current = false;
    wasAllDoneRef.current = null;
    watchAddRef.current = null;
  }, [household?.slug]);

  // Run the "household already has records" check only once after remote preferences and records load.
  useEffect(() => {
    if (native || !hasSyncedFromRemote || anyLoading) return;
    if (onboarding !== undefined) {
      initCheckedRef.current = true;
      return;
    }
    if (initCheckedRef.current) return;
    initCheckedRef.current = true;
    if (hasAnyRecord) {
      updateOnboarding({ started: false, dismissed: true });
    } else {
      updateOnboarding({
        started: true,
        phoneConnected: false,
        backupMade: false,
        dismissed: false,
      });
    }
  }, [native, hasSyncedFromRemote, anyLoading, onboarding, hasAnyRecord, updateOnboarding]);

  // Auto-add the corresponding section tab when the first record added from this card arrives.
  useEffect(() => {
    const watch = watchAddRef.current;
    if (!watch) return;
    const count = watch.kind === 'vehicle' ? vehicleCount : applianceCount;
    if (count > watch.baseline) {
      const tabId = watch.kind === 'vehicle' ? 'vehicles' : 'appliances';
      watchAddRef.current = null;
      if (!preferences.activeTabs.includes(tabId)) {
        addTab(tabId);
      }
    }
  }, [vehicleCount, applianceCount, preferences.activeTabs, addTab]);

  // Dismiss only when the checklist transitions from incomplete to complete while visible,
  // so reopening a completed card from Settings keeps it visible.
  useEffect(() => {
    if (native || !onboarding?.started || onboarding.dismissed) {
      wasAllDoneRef.current = null;
      return;
    }
    const allDone =
      hasFirstRecord && Boolean(onboarding.phoneConnected) && Boolean(onboarding.backupMade);
    if (wasAllDoneRef.current === null) {
      wasAllDoneRef.current = allDone;
      return;
    }
    if (!wasAllDoneRef.current && allDone) {
      wasAllDoneRef.current = true;
      updateOnboarding({ dismissed: true });
      return;
    }
    wasAllDoneRef.current = allDone;
  }, [native, onboarding, hasFirstRecord, updateOnboarding]);

  if (native || !onboarding?.started || onboarding.dismissed) {
    return null;
  }

  const handleOpenAdd = (kind: 'vehicle' | 'appliance') => {
    watchAddRef.current = {
      kind,
      baseline: kind === 'vehicle' ? vehicleCount : applianceCount,
    };
    setAddKind(kind);
  };

  const handleCloseAdd = (_kind: 'vehicle' | 'appliance') => {
    setAddKind(null);
  };

  const isOwner = household?.role === 'owner';

  return (
    <>
      <div className="px-4 sm:px-6 pt-4 pb-2 shrink-0">
        <Card className="border-primary/25 bg-card/90">
          <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-base font-semibold">Getting started</CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              aria-label="Close getting started"
              onClick={() => updateOnboarding({ dismissed: true })}
            >
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {/* Item 1: Add first vehicle or appliance */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border/70 p-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border ${
                    hasFirstRecord
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-muted-foreground/50'
                  }`}
                >
                  {hasFirstRecord && <Check className="h-3 w-3" />}
                </span>
                <span className={hasFirstRecord ? 'line-through text-muted-foreground' : 'font-medium'}>
                  Add your first vehicle or appliance
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 pl-6 sm:pl-0">
                <Button type="button" size="sm" variant="outline" onClick={() => handleOpenAdd('vehicle')}>
                  Add a vehicle
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => handleOpenAdd('appliance')}>
                  Add an item
                </Button>
              </div>
            </div>

            {/* Item 2: Connect your phone */}
            <div className="rounded-lg border border-border/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                  <Checkbox
                    checked={Boolean(onboarding.phoneConnected)}
                    onCheckedChange={(checked) =>
                      updateOnboarding({ phoneConnected: checked === true })
                    }
                  />
                  <span
                    className={
                      onboarding.phoneConnected ? 'line-through text-muted-foreground' : 'font-medium'
                    }
                  >
                    Connect your phone
                  </span>
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 text-xs shrink-0"
                  onClick={() => setOpenHelp((cur) => (cur === 'phone' ? null : 'phone'))}
                >
                  Steps
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${openHelp === 'phone' ? 'rotate-180' : ''}`}
                  />
                </Button>
              </div>
              {openHelp === 'phone' && (
                <div className="pl-6 space-y-2 text-xs text-muted-foreground leading-relaxed">
                  <p>
                    1. Install the CypherLog app. 2. In StartOS, open CypherLog and choose Interfaces.
                    3. Find the https:// address marked Private under your StartTunnel gateway. If
                    you don’t use StartTunnel, find the .local one. 4. Click QR next to it and scan
                    the code in the app.
                  </p>
                  <a
                    href={PHONE_GUIDE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    Phone setup guide
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>

            {/* Item 3: Make a backup */}
            <div className="rounded-lg border border-border/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2.5 min-w-0 cursor-pointer">
                  <Checkbox
                    checked={Boolean(onboarding.backupMade)}
                    onCheckedChange={(checked) =>
                      updateOnboarding({ backupMade: checked === true })
                    }
                  />
                  <span
                    className={
                      onboarding.backupMade ? 'line-through text-muted-foreground' : 'font-medium'
                    }
                  >
                    Make a backup
                  </span>
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 text-xs shrink-0"
                  onClick={() => setOpenHelp((cur) => (cur === 'backup' ? null : 'backup'))}
                >
                  Steps
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${openHelp === 'backup' ? 'rotate-180' : ''}`}
                  />
                </Button>
              </div>
              {openHelp === 'backup' && (
                <p className="pl-6 text-xs text-muted-foreground leading-relaxed">
                  In StartOS, open System, then Backups, and choose Create.
                </p>
              )}
            </div>

            {isOwner && (
              <p className="text-xs text-muted-foreground pt-1">
                You can also invite someone in{' '}
                <Link to="/household?tab=members" className="text-primary hover:underline">
                  Settings
                </Link>
                .
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {addKind === 'vehicle' && (
        <VehicleDialog isOpen onClose={() => handleCloseAdd('vehicle')} />
      )}
      {addKind === 'appliance' && (
        <ApplianceDialog isOpen onClose={() => handleCloseAdd('appliance')} />
      )}
    </>
  );
}
