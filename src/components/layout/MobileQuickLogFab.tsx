import { useState } from 'react';
import {
  CalendarPlus,
  Car,
  FolderKanban,
  Package,
  PawPrint,
  Plus,
  Shield,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import type { QuickAddAction } from '@/components/GlobalSearchDialog';

type MobileQuickAction = QuickAddAction | 'log-vehicle-maintenance';

interface MobileQuickLogFabProps {
  onSelectAction: (action: MobileQuickAction) => void;
}

const LOG_ACTIONS: {
  action: MobileQuickAction;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    action: 'log-vehicle-maintenance',
    label: 'Log Vehicle Maintenance',
    description: 'Oil change, tires, shop recs & receipt photo',
    icon: Car,
  },
  {
    action: 'log-home-maintenance',
    label: 'Log Home Maintenance',
    description: 'Filter swap, repair notes & receipt photo',
    icon: Wrench,
  },
  {
    action: 'utility',
    label: 'Log Utility Bill',
    description: 'Electric, gas, water usage & bill PDF',
    icon: Zap,
  },
  {
    action: 'maintenance',
    label: 'Schedule Maintenance',
    description: 'Set a recurring date or mileage reminder',
    icon: CalendarPlus,
  },
];

const QUICK_ADD_ITEMS: {
  action: MobileQuickAction;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { action: 'appliance', label: 'Add Item', icon: Package },
  { action: 'vehicle', label: 'Add Vehicle', icon: Car },
  { action: 'warranty', label: 'Add Warranty', icon: Shield },
  { action: 'company', label: 'Add Company', icon: Users },
  { action: 'pet', label: 'Add Pet', icon: PawPrint },
  { action: 'project', label: 'Add Project', icon: FolderKanban },
];

export function MobileQuickLogFab({ onSelectAction }: MobileQuickLogFabProps) {
  const [open, setOpen] = useState(false);

  const handleSelect = (action: MobileQuickAction) => {
    setOpen(false);
    onSelectAction(action);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Quick Log and Add"
        className="fixed z-40 h-12 w-12 rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90 active:scale-95 transition-transform flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        style={{
          bottom: 'calc(4.75rem + var(--safe-area-bottom))',
          right: 'calc(1rem + var(--safe-area-right))',
        }}
      >
        <Plus className="h-5 w-5" strokeWidth={2.5} />
      </button>

      <Drawer open={open} onOpenChange={setOpen} shouldScaleBackground={false}>
        <DrawerContent
          className="max-h-[85vh]"
          style={{ paddingBottom: 'calc(1rem + var(--safe-area-bottom))' }}
        >
          <DrawerHeader className="text-left pb-2">
            <DrawerTitle>Quick Log &amp; Add</DrawerTitle>
            <DrawerDescription>
              Record maintenance, receipts, or add a new item
            </DrawerDescription>
          </DrawerHeader>

          <div className="px-4 pb-2 space-y-4 overflow-y-auto">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Log Service
              </p>
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden bg-card/60">
                {LOG_ACTIONS.map(({ action, label, description, icon: Icon }) => (
                  <button
                    key={action}
                    type="button"
                    onClick={() => handleSelect(action)}
                    className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-muted/50 active:bg-muted transition-colors"
                  >
                    <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{label}</p>
                      <p className="text-xs text-muted-foreground truncate">{description}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Quick Add
              </p>
              <div className="grid grid-cols-2 gap-2">
                {QUICK_ADD_ITEMS.map(({ action, label, icon: Icon }) => (
                  <button
                    key={action}
                    type="button"
                    onClick={() => handleSelect(action)}
                    className="px-3 py-2.5 rounded-xl border border-border bg-card/60 hover:bg-muted/50 active:bg-muted transition-colors flex items-center gap-2 text-left text-sm font-medium text-foreground"
                  >
                    <Icon className="h-4 w-4 text-primary shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
