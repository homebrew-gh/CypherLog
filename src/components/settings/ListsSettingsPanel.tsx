import { useState } from 'react';
import { Building2, Car, DoorOpen, PawPrint, Shield, TreePine } from 'lucide-react';
import { ManagedListEditor } from '@/components/settings/ManagedListEditor';
import { useCustomRooms } from '@/hooks/useCustomRooms';
import { useAppliances } from '@/hooks/useAppliances';
import { useCustomHomeFeatures } from '@/hooks/useCustomHomeFeatures';
import { useMaintenance } from '@/hooks/useMaintenance';
import { useVehicleTypes } from '@/hooks/useVehicleTypes';
import { useVehicles } from '@/hooks/useVehicles';
import { useWarrantyTypes } from '@/hooks/useWarrantyTypes';
import { useWarranties } from '@/hooks/useWarranties';
import { usePetTypes } from '@/hooks/usePetTypes';
import { usePets } from '@/hooks/usePets';
import { useCompanyTypes } from '@/hooks/useCompanyTypes';
import { useCompanies } from '@/hooks/useCompanies';
import { cn } from '@/lib/utils';

type ListKey = 'rooms' | 'features' | 'vehicles' | 'warranties' | 'pets' | 'companies';

const LIST_OPTIONS: { key: ListKey; label: string; icon: React.ReactNode }[] = [
  { key: 'rooms', label: 'Rooms', icon: <DoorOpen className="h-3.5 w-3.5" /> },
  { key: 'features', label: 'Home Features', icon: <TreePine className="h-3.5 w-3.5" /> },
  { key: 'vehicles', label: 'Vehicle Types', icon: <Car className="h-3.5 w-3.5" /> },
  { key: 'warranties', label: 'Warranty Types', icon: <Shield className="h-3.5 w-3.5" /> },
  { key: 'pets', label: 'Pet Types', icon: <PawPrint className="h-3.5 w-3.5" /> },
  { key: 'companies', label: 'Company Types', icon: <Building2 className="h-3.5 w-3.5" /> },
];

function RoomsEditor() {
  const {
    customRooms,
    visibleDefaultRooms,
    hiddenDefaultRooms,
    allRooms,
    addCustomRoom,
    removeRoom,
    restoreDefaultRoom,
  } = useCustomRooms();
  const { data: appliances = [] } = useAppliances();

  return (
    <ManagedListEditor
      singularLabel="Room"
      pluralLabel="Rooms"
      usagePluralLabel="item(s) in My Stuff"
      placeholder="Enter room name"
      customItems={customRooms}
      visibleDefaults={visibleDefaultRooms}
      hiddenDefaults={hiddenDefaultRooms}
      allItems={allRooms}
      getInUseCount={(name) => appliances.filter((a) => a.room === name).length}
      onAdd={addCustomRoom}
      onRemove={removeRoom}
      onRestore={restoreDefaultRoom}
    />
  );
}

function HomeFeaturesEditor() {
  const {
    customHomeFeatures,
    visibleDefaultHomeFeatures,
    hiddenDefaultHomeFeatures,
    allHomeFeatures,
    addCustomHomeFeature,
    removeHomeFeature,
    restoreDefaultHomeFeature,
  } = useCustomHomeFeatures();
  const { data: maintenance = [] } = useMaintenance();

  return (
    <ManagedListEditor
      singularLabel="Home Feature"
      pluralLabel="Home Features"
      usagePluralLabel="maintenance schedule(s)"
      placeholder="Enter home feature name"
      customItems={customHomeFeatures}
      visibleDefaults={visibleDefaultHomeFeatures}
      hiddenDefaults={hiddenDefaultHomeFeatures}
      allItems={allHomeFeatures}
      getInUseCount={(name) => maintenance.filter((m) => m.homeFeature === name).length}
      onAdd={addCustomHomeFeature}
      onRemove={removeHomeFeature}
      onRestore={restoreDefaultHomeFeature}
    />
  );
}

function VehicleTypesEditor() {
  const {
    customVehicleTypes,
    visibleDefaultTypes,
    hiddenDefaultVehicleTypes,
    allVehicleTypes,
    addCustomVehicleType,
    removeType,
    restoreDefaultVehicleType,
  } = useVehicleTypes();
  const { data: vehicles = [] } = useVehicles();

  return (
    <ManagedListEditor
      singularLabel="Vehicle Type"
      pluralLabel="Vehicle Types"
      usagePluralLabel="vehicle(s)"
      placeholder="Enter vehicle type"
      customItems={customVehicleTypes}
      visibleDefaults={visibleDefaultTypes}
      hiddenDefaults={hiddenDefaultVehicleTypes}
      allItems={allVehicleTypes}
      getInUseCount={(name) => vehicles.filter((v) => v.vehicleType === name).length}
      onAdd={addCustomVehicleType}
      onRemove={removeType}
      onRestore={restoreDefaultVehicleType}
    />
  );
}

function WarrantyTypesEditor() {
  const {
    customWarrantyTypes,
    visibleDefaultTypes,
    hiddenDefaultWarrantyTypes,
    allWarrantyTypes,
    addCustomWarrantyType,
    removeType,
    restoreDefaultWarrantyType,
  } = useWarrantyTypes();
  const { data: warranties = [] } = useWarranties();

  return (
    <ManagedListEditor
      singularLabel="Warranty Type"
      pluralLabel="Warranty Types"
      usagePluralLabel="warrant(y/ies)"
      placeholder="Enter warranty type"
      customItems={customWarrantyTypes}
      visibleDefaults={visibleDefaultTypes}
      hiddenDefaults={hiddenDefaultWarrantyTypes}
      allItems={allWarrantyTypes}
      getInUseCount={(name) => warranties.filter((w) => w.warrantyType === name).length}
      onAdd={addCustomWarrantyType}
      onRemove={removeType}
      onRestore={restoreDefaultWarrantyType}
    />
  );
}

function PetTypesEditor() {
  const {
    customPetTypes,
    visibleDefaultTypes,
    hiddenDefaultPetTypes,
    allPetTypes,
    addCustomPetType,
    removeType,
    restoreDefaultPetType,
  } = usePetTypes();
  const { data: pets = [] } = usePets();

  return (
    <ManagedListEditor
      singularLabel="Pet Type"
      pluralLabel="Pet Types"
      usagePluralLabel="pet(s)"
      placeholder="Enter pet type"
      customItems={customPetTypes}
      visibleDefaults={visibleDefaultTypes}
      hiddenDefaults={hiddenDefaultPetTypes}
      allItems={allPetTypes}
      getInUseCount={(name) => pets.filter((p) => p.petType === name).length}
      onAdd={addCustomPetType}
      onRemove={removeType}
      onRestore={restoreDefaultPetType}
    />
  );
}

function CompanyTypesEditor() {
  const {
    customCompanyTypes,
    visibleDefaultTypes,
    hiddenDefaultCompanyTypes,
    allCompanyTypes,
    addCustomCompanyType,
    removeType,
    restoreDefaultCompanyType,
  } = useCompanyTypes();
  const { data: companies = [] } = useCompanies();

  return (
    <ManagedListEditor
      singularLabel="Company Type"
      pluralLabel="Company Types"
      usagePluralLabel="compan(y/ies)"
      placeholder="Enter company type"
      customItems={customCompanyTypes}
      visibleDefaults={visibleDefaultTypes}
      hiddenDefaults={hiddenDefaultCompanyTypes}
      allItems={allCompanyTypes}
      getInUseCount={(name) => companies.filter((c) => c.serviceType === name).length}
      onAdd={addCustomCompanyType}
      onRemove={removeType}
      onRestore={restoreDefaultCompanyType}
    />
  );
}

export function ListsSettingsPanel() {
  const [active, setActive] = useState<ListKey>('rooms');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5">
        {LIST_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setActive(opt.key)}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors',
              active === opt.key
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted',
            )}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        ))}
      </div>

      {active === 'rooms' && <RoomsEditor />}
      {active === 'features' && <HomeFeaturesEditor />}
      {active === 'vehicles' && <VehicleTypesEditor />}
      {active === 'warranties' && <WarrantyTypesEditor />}
      {active === 'pets' && <PetTypesEditor />}
      {active === 'companies' && <CompanyTypesEditor />}
    </div>
  );
}
