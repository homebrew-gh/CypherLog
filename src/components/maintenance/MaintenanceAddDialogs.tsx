import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Car,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Package,
  Plus,
  TreePine,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { getVehicleTypeIcon } from './maintenanceHelpers';
import type { Appliance, Vehicle } from '@/lib/types';

export function AddHomeMaintenanceDialog({
  isOpen,
  onClose,
  appliances,
  homeFeatures,
  onLogTask,
  onAddRecurring,
}: {
  isOpen: boolean;
  onClose: () => void;
  appliances: Appliance[];
  homeFeatures: string[];
  onLogTask: (applianceId?: string, homeFeature?: string) => void;
  onAddRecurring: (applianceId?: string, homeFeature?: string) => void;
}) {
  const [selectionType, setSelectionType] = useState<'appliance' | 'feature'>('appliance');
  const [selectedApplianceId, setSelectedApplianceId] = useState<string>('');
  const [selectedHomeFeature, setSelectedHomeFeature] = useState<string>('');
  const [step, setStep] = useState<'selection' | 'type'>('selection');

  useEffect(() => {
    if (isOpen) {
      setSelectionType('appliance');
      setSelectedApplianceId('');
      setSelectedHomeFeature('');
      setStep('selection');
    }
  }, [isOpen]);

  const handleContinue = () => {
    if ((selectionType === 'appliance' && selectedApplianceId) || (selectionType === 'feature' && selectedHomeFeature)) {
      setStep('type');
    }
  };

  const handleLogTask = () => {
    onLogTask(
      selectionType === 'appliance' ? selectedApplianceId : undefined,
      selectionType === 'feature' ? selectedHomeFeature : undefined,
    );
    onClose();
  };

  const handleAddRecurring = () => {
    onAddRecurring(
      selectionType === 'appliance' ? selectedApplianceId : undefined,
      selectionType === 'feature' ? selectedHomeFeature : undefined,
    );
    onClose();
  };

  const selectedAppliance = appliances.find((a) => a.id === selectedApplianceId);
  const canContinue = (selectionType === 'appliance' && selectedApplianceId) || (selectionType === 'feature' && selectedHomeFeature);

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-primary" />
            Add Home Maintenance
          </DialogTitle>
        </DialogHeader>

        {step === 'selection' ? (
          <>
            <div className="space-y-4 py-4">
              <div className="flex items-center justify-center">
                <ToggleGroup
                  type="single"
                  value={selectionType}
                  onValueChange={(value) => {
                    if (value) {
                      setSelectionType(value as 'appliance' | 'feature');
                      setSelectedApplianceId('');
                      setSelectedHomeFeature('');
                    }
                  }}
                  className="bg-slate-100 dark:bg-slate-800 rounded-lg p-1"
                >
                  <ToggleGroupItem
                    value="appliance"
                    aria-label="Appliance"
                    className="data-[state=on]:bg-white dark:data-[state=on]:bg-slate-700 data-[state=on]:shadow-sm rounded-md px-4 py-2"
                  >
                    <Package className="h-4 w-4 mr-2" />
                    My Stuff
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="feature"
                    aria-label="Home Feature"
                    className="data-[state=on]:bg-white dark:data-[state=on]:bg-slate-700 data-[state=on]:shadow-sm rounded-md px-4 py-2"
                  >
                    <TreePine className="h-4 w-4 mr-2" />
                    Home Feature
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              {selectionType === 'appliance' ? (
                appliances.length === 0 ? (
                  <div className="text-center py-6">
                    <Package className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                    <p className="text-muted-foreground">No appliances available. Add one in My Stuff first.</p>
                  </div>
                ) : (
                  <ScrollArea className={appliances.length > 4 ? 'h-[240px]' : ''}>
                    <div className="space-y-2 pr-4">
                      {appliances.map((appliance) => {
                        const isSelected = selectedApplianceId === appliance.id;
                        return (
                          <button
                            key={appliance.id}
                            type="button"
                            onClick={() => setSelectedApplianceId(appliance.id)}
                            className={`w-full p-3 rounded-lg border text-left transition-colors ${
                              isSelected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-lg shrink-0 ${isSelected ? 'bg-primary/20' : 'bg-muted'}`}>
                                <Package className={`h-5 w-5 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-medium truncate">{appliance.model}</p>
                                <p className="text-xs text-muted-foreground">{appliance.room || 'No room'}</p>
                              </div>
                              {isSelected && <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </ScrollArea>
                )
              ) : homeFeatures.length === 0 ? (
                <div className="text-center py-6">
                  <TreePine className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-muted-foreground">No home features available.</p>
                </div>
              ) : (
                <ScrollArea className={homeFeatures.length > 6 ? 'h-[240px]' : ''}>
                  <div className="space-y-2 pr-4">
                    {homeFeatures.map((feature) => {
                      const isSelected = selectedHomeFeature === feature;
                      return (
                        <button
                          key={feature}
                          type="button"
                          onClick={() => setSelectedHomeFeature(feature)}
                          className={`w-full p-3 rounded-lg border text-left transition-colors ${
                            isSelected ? 'border-green-500 bg-green-50 dark:bg-green-950/30' : 'border-border hover:bg-muted/50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`p-2 rounded-lg shrink-0 ${isSelected ? 'bg-green-500/20' : 'bg-muted'}`}>
                              <TreePine className={`h-5 w-5 ${isSelected ? 'text-green-600' : 'text-muted-foreground'}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate">{feature}</p>
                            </div>
                            {isSelected && <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={handleContinue} disabled={!canContinue} className="gap-2">
                Continue
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-4 py-4">
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border">
                <div className={`p-2 rounded-lg shrink-0 ${selectionType === 'feature' ? 'bg-green-500/20' : 'bg-primary/20'}`}>
                  {selectionType === 'feature' ? (
                    <TreePine className="h-5 w-5 text-green-600" />
                  ) : (
                    <Package className="h-5 w-5 text-primary" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">
                    {selectionType === 'feature' ? selectedHomeFeature : selectedAppliance?.model}
                  </p>
                  {selectionType === 'appliance' && selectedAppliance?.room && (
                    <p className="text-xs text-muted-foreground">{selectedAppliance.room}</p>
                  )}
                </div>
              </div>

              <p className="text-sm text-muted-foreground">What would you like to do?</p>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleLogTask}
                  className="w-full p-4 rounded-lg border border-border hover:bg-muted/50 text-left transition-colors group"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30 shrink-0 group-hover:bg-green-200 dark:group-hover:bg-green-900/50 transition-colors">
                      <ClipboardList className="h-5 w-5 text-green-600 dark:text-green-400" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">Log a Maintenance Task</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Record a one-time maintenance task that was completed.
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleAddRecurring}
                  className="w-full p-4 rounded-lg border border-border hover:bg-muted/50 text-left transition-colors group"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30 shrink-0 group-hover:bg-blue-200 dark:group-hover:bg-blue-900/50 transition-colors">
                      <Calendar className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">Setup Recurring Maintenance</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Create a recurring maintenance schedule with reminders.
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex justify-between gap-2">
              <Button variant="outline" onClick={() => setStep('selection')}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function AddVehicleToMaintenanceDialog({
  isOpen,
  onClose,
  untrackedVehicles,
}: {
  isOpen: boolean;
  onClose: () => void;
  untrackedVehicles: Vehicle[];
}) {
  const navigate = useNavigate();
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setSelectedVehicleId('');
    }
  }, [isOpen]);

  const handleAdd = () => {
    if (selectedVehicleId) {
      navigate(`/vehicle/${encodeURIComponent(selectedVehicleId)}/maintenance`);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-primary" />
            Add Vehicle to Maintenance
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <p className="text-sm text-muted-foreground">
            Select a vehicle to start tracking its maintenance.
          </p>

          {untrackedVehicles.length === 0 ? (
            <div className="text-center py-6">
              <Car className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">All your vehicles are already being tracked.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {untrackedVehicles.map((vehicle) => {
                const Icon = getVehicleTypeIcon(vehicle.vehicleType);
                const isSelected = selectedVehicleId === vehicle.id;

                return (
                  <button
                    key={vehicle.id}
                    type="button"
                    onClick={() => setSelectedVehicleId(vehicle.id)}
                    className={`w-full p-3 rounded-lg border text-left transition-colors ${
                      isSelected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg shrink-0 ${isSelected ? 'bg-primary/20' : 'bg-muted'}`}>
                        <Icon className={`h-5 w-5 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{vehicle.name}</p>
                        <p className="text-xs text-muted-foreground">{vehicle.vehicleType}</p>
                      </div>
                      {isSelected && <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleAdd} disabled={!selectedVehicleId} className="gap-2">
            <ChevronRight className="h-4 w-4" />
            Add & Configure
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AddVehicleMaintenanceDialog({
  isOpen,
  onClose,
  vehicles,
  onLogTask,
  onAddRecurring,
}: {
  isOpen: boolean;
  onClose: () => void;
  vehicles: Vehicle[];
  onLogTask: (vehicleId: string) => void;
  onAddRecurring: (vehicleId: string) => void;
}) {
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [step, setStep] = useState<'vehicle' | 'type'>('vehicle');

  const activeVehicles = vehicles.filter((v) => !v.isArchived);

  useEffect(() => {
    if (isOpen) {
      setSelectedVehicleId('');
      setStep('vehicle');
    }
  }, [isOpen]);

  const selectedVehicle = activeVehicles.find((v) => v.id === selectedVehicleId);
  const VehicleIcon = selectedVehicle ? getVehicleTypeIcon(selectedVehicle.vehicleType) : Car;

  const handleLogTask = () => {
    onLogTask(selectedVehicleId);
    onClose();
  };

  const handleAddRecurring = () => {
    onAddRecurring(selectedVehicleId);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-primary" />
            Add Vehicle Maintenance
          </DialogTitle>
        </DialogHeader>

        {step === 'vehicle' ? (
          <>
            <div className="space-y-4 py-4">
              <p className="text-sm text-muted-foreground">
                Select a vehicle to add maintenance for.
              </p>

              {activeVehicles.length === 0 ? (
                <div className="text-center py-6">
                  <Car className="h-10 w-10 text-muted-foreground/30 mx-auto mb-3" />
                  <p className="text-muted-foreground">No vehicles available. Add a vehicle first.</p>
                </div>
              ) : (
                <ScrollArea className={activeVehicles.length > 4 ? 'h-[240px]' : ''}>
                  <div className="space-y-2 pr-4">
                    {activeVehicles.map((vehicle) => {
                      const Icon = getVehicleTypeIcon(vehicle.vehicleType);
                      const isSelected = selectedVehicleId === vehicle.id;

                      return (
                        <button
                          key={vehicle.id}
                          type="button"
                          onClick={() => setSelectedVehicleId(vehicle.id)}
                          className={`w-full p-3 rounded-lg border text-left transition-colors ${
                            isSelected ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`p-2 rounded-lg shrink-0 ${isSelected ? 'bg-primary/20' : 'bg-muted'}`}>
                              <Icon className={`h-5 w-5 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium truncate">{vehicle.name}</p>
                              <p className="text-xs text-muted-foreground">{vehicle.vehicleType}</p>
                            </div>
                            {isSelected && <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                onClick={() => selectedVehicleId && setStep('type')}
                disabled={!selectedVehicleId}
                className="gap-2"
              >
                Continue
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-4 py-4">
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border">
                <div className="p-2 rounded-lg bg-primary/20 shrink-0">
                  <VehicleIcon className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{selectedVehicle?.name}</p>
                  <p className="text-xs text-muted-foreground">{selectedVehicle?.vehicleType}</p>
                </div>
              </div>

              <p className="text-sm text-muted-foreground">What would you like to do?</p>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleLogTask}
                  className="w-full p-4 rounded-lg border border-border hover:bg-muted/50 text-left transition-colors group"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30 shrink-0 group-hover:bg-green-200 dark:group-hover:bg-green-900/50 transition-colors">
                      <ClipboardList className="h-5 w-5 text-green-600 dark:text-green-400" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">Log a Maintenance Task</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Record a one-time maintenance task that was completed (e.g., oil change, tire rotation).
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleAddRecurring}
                  className="w-full p-4 rounded-lg border border-border hover:bg-muted/50 text-left transition-colors group"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-900/30 shrink-0 group-hover:bg-blue-200 dark:group-hover:bg-blue-900/50 transition-colors">
                      <Calendar className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">Setup Recurring Maintenance</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Create a recurring maintenance schedule with reminders (e.g., every 5,000 miles or 6 months).
                      </p>
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex justify-between gap-2">
              <Button variant="outline" onClick={() => setStep('vehicle')}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
