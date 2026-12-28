import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  VEHICLE_SERVICE_CATEGORY_CATALOG,
  getVehicleServiceCategories,
} from '@/lib/vehicleServiceCategories';
import { cn } from '@/lib/utils';
import type { VehicleServiceCategoryId } from '@/lib/types';

interface VehicleServiceCategoryPickerProps {
  vehicleType?: string;
  selected: VehicleServiceCategoryId[];
  onChange: (next: VehicleServiceCategoryId[]) => void;
  disabled?: boolean;
  onAutoFillDescription?: (suggested: string) => void;
}

export function VehicleServiceCategoryPicker({
  vehicleType,
  selected,
  onChange,
  disabled = false,
  onAutoFillDescription,
}: VehicleServiceCategoryPickerProps) {
  const categories = useMemo(() => getVehicleServiceCategories(vehicleType), [vehicleType]);
  const coreCategories = useMemo(() => categories.filter((c) => c.core), [categories]);
  const secondaryCategories = useMemo(() => categories.filter((c) => !c.core), [categories]);

  const hasSelectedSecondary = useMemo(
    () => secondaryCategories.some((c) => selected.includes(c.id)),
    [secondaryCategories, selected],
  );
  const [expanded, setExpanded] = useState(hasSelectedSecondary);

  useEffect(() => {
    if (hasSelectedSecondary) {
      setExpanded(true);
    }
  }, [hasSelectedSecondary]);

  const visibleCategories = expanded ? [...coreCategories, ...secondaryCategories] : coreCategories;

  const handleToggle = (id: VehicleServiceCategoryId) => {
    const isSelected = selected.includes(id);
    const next = isSelected ? selected.filter((item) => item !== id) : [...selected, id];
    onChange(next);
    if (!isSelected && onAutoFillDescription) {
      const titles = next
        .map((catId) => VEHICLE_SERVICE_CATEGORY_CATALOG[catId]?.defaultTitle)
        .filter(Boolean);
      if (titles.length > 0) {
        onAutoFillDescription(titles.join(' & '));
      }
    }
  };

  return (
    <div className="space-y-2">
      <div className="space-y-0.5">
        <Label className="text-sm">Service Component / Category (optional)</Label>
        <p className="text-xs text-muted-foreground">
          Updates the vehicle&apos;s at-a-glance status (select one or more).
        </p>
      </div>
      <div
        role="group"
        aria-label="Service Component Category"
        className="flex flex-wrap gap-1.5"
      >
        {visibleCategories.map((cat) => {
          const active = selected.includes(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => handleToggle(cat.id)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 disabled:cursor-not-allowed',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-background text-foreground hover:bg-muted',
              )}
            >
              {active && <Check className="h-3 w-3 shrink-0" />}
              <span>{cat.label}</span>
            </button>
          );
        })}
        {secondaryCategories.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => setExpanded((prev) => !prev)}
            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground rounded-full gap-1"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3 w-3" />
                Less
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3" />
                + More
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
