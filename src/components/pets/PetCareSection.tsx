import { useMemo, useState } from 'react';
import { Heart, Pill, Plus, Syringe } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { PetCareDialog } from '@/components/pets/PetCareDialog';
import { QuickCompleteButton } from '@/components/maintenance/QuickCompleteButton';
import {
  formatDueDate,
  resolveCombinedMaintenanceStatus,
  useMaintenanceByPet,
} from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import {
  formatShortInterval,
  getPetCareTypeMeta,
} from '@/lib/petCarePresets';
import { cn } from '@/lib/utils';
import type { MaintenanceSchedule, Pet, PetCareType } from '@/lib/types';

interface PetCareSectionProps {
  pet: Pet;
  variant?: 'inspector' | 'card';
}

interface CareGroupConfig {
  type: PetCareType;
  title: string;
  addLabel: string;
  emptyText: string;
  icon: React.ComponentType<{ className?: string }>;
  alwaysShow: boolean;
}

const CARE_GROUPS: CareGroupConfig[] = [
  {
    type: 'vaccine',
    title: 'Vaccinations',
    addLabel: 'Vaccine',
    emptyText: 'No tracked vaccines yet. Add Rabies, DHPP, Bordetella, etc.',
    icon: Syringe,
    alwaysShow: true,
  },
  {
    type: 'prescription',
    title: 'Prescriptions & Preventatives',
    addLabel: 'Prescription',
    emptyText: 'No recurring prescriptions yet. Add flea/tick/heartworm refills.',
    icon: Pill,
    alwaysShow: true,
  },
  {
    type: 'care',
    title: 'General Care',
    addLabel: 'Care',
    emptyText: 'No general care schedules yet.',
    icon: Heart,
    alwaysShow: false,
  },
];

function statusText(daysUntil: number | null, overdue: boolean, dueSoon: boolean): string {
  if (daysUntil === null) return 'Scheduled';
  if (overdue) return `Overdue ${Math.abs(daysUntil)}d`;
  if (daysUntil === 0) return 'Due today';
  if (daysUntil === 1) return 'Due tomorrow';
  if (dueSoon) return `Due in ${daysUntil}d`;
  return 'Current';
}

export function PetCareSection({ pet, variant = 'inspector' }: PetCareSectionProps) {
  const schedules = useMaintenanceByPet(pet.id);
  const { data: completions = [] } = useMaintenanceCompletions();

  const [addType, setAddType] = useState<PetCareType | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<MaintenanceSchedule | null>(null);
  const [detailSchedule, setDetailSchedule] = useState<MaintenanceSchedule | null>(null);

  const grouped = useMemo(() => {
    const fallback = pet.adoptionDate || pet.birthDate || '';
    const map: Record<
      PetCareType,
      Array<{
        schedule: MaintenanceSchedule;
        status: ReturnType<typeof resolveCombinedMaintenanceStatus>;
      }>
    > = {
      vaccine: [],
      prescription: [],
      care: [],
    };

    for (const schedule of schedules) {
      const status = resolveCombinedMaintenanceStatus(schedule, {
        fallbackReferenceDate: fallback,
        completions,
      });
      const key: PetCareType = schedule.careType || 'care';
      map[key].push({ schedule, status });
    }

    for (const key of ['vaccine', 'prescription', 'care'] as const) {
      map[key].sort((a, b) => {
        if (a.status.overdue !== b.status.overdue) return a.status.overdue ? -1 : 1;
        if (a.status.dueSoon !== b.status.dueSoon) return a.status.dueSoon ? -1 : 1;
        const ta = a.status.nextDue?.getTime() ?? Infinity;
        const tb = b.status.nextDue?.getTime() ?? Infinity;
        if (ta !== tb) return ta - tb;
        return a.schedule.description.localeCompare(b.schedule.description);
      });
    }

    return map;
  }, [schedules, completions, pet.adoptionDate, pet.birthDate]);

  const renderGroup = (group: CareGroupConfig) => {
    const items = grouped[group.type];
    if (!group.alwaysShow && items.length === 0) return null;
    const Icon = group.icon;
    const meta = getPetCareTypeMeta(group.type);

    return (
      <div key={group.type} className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4
            className={cn(
              'font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5',
              variant === 'inspector' ? 'text-[11px]' : 'text-xs',
            )}
          >
            <Icon className="h-3.5 w-3.5 text-primary" />
            {group.title}
            {items.length > 0 && (
              <span className="font-mono text-[11px]">({items.length})</span>
            )}
          </h4>
          <button
            type="button"
            onClick={() => setAddType(group.type)}
            className="text-[11px] font-medium text-primary hover:underline inline-flex items-center gap-0.5"
          >
            <Plus className="h-3 w-3" />
            {group.addLabel}
          </button>
        </div>

        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground py-1">{group.emptyText}</p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background/50">
            {items.map(({ schedule, status }) => {
              const dotClass = status.overdue
                ? 'bg-destructive'
                : status.dueSoon
                  ? 'bg-amber-500'
                  : 'bg-green-500';
              const shortFreq = formatShortInterval(schedule.frequency, schedule.frequencyUnit);
              const subParts = [
                status.lastCompletion?.completedDate
                  ? `${meta.emptyVerb}: ${status.lastCompletion.completedDate}`
                  : undefined,
                schedule.dosage,
                schedule.pharmacy,
              ].filter(Boolean);

              return (
                <li
                  key={schedule.id}
                  className="px-3 py-2.5 flex items-center gap-2.5 hover:bg-muted/30 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setDetailSchedule(schedule)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                  >
                    <span className={cn('h-2 w-2 rounded-full shrink-0', dotClass)} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-medium text-foreground truncate">
                          {schedule.description}
                        </span>
                        {shortFreq && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal shrink-0">
                            {shortFreq}
                          </Badge>
                        )}
                      </div>
                      {subParts.length > 0 && (
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                          {subParts.join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      {status.nextDue && (
                        <p className="font-mono text-xs text-foreground whitespace-nowrap">
                          {formatDueDate(status.nextDue)}
                        </p>
                      )}
                      <p
                        className={cn(
                          'text-[10px] font-medium whitespace-nowrap',
                          status.overdue
                            ? 'text-destructive'
                            : status.dueSoon
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-green-600 dark:text-green-400',
                        )}
                      >
                        {statusText(status.daysUntil, status.overdue, status.dueSoon)}
                      </p>
                    </div>
                  </button>
                  <QuickCompleteButton
                    maintenance={schedule}
                    lastCompletion={status.lastCompletion}
                    compact
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  const dialogs = (
    <>
      <PetCareDialog
        isOpen={addType !== null}
        onClose={() => setAddType(null)}
        petId={pet.id}
        initialCareType={addType ?? 'vaccine'}
      />

      {editingSchedule && (
        <PetCareDialog
          isOpen
          onClose={() => setEditingSchedule(null)}
          petId={pet.id}
          maintenance={editingSchedule}
        />
      )}

      {detailSchedule && (
        <MaintenanceDetailDialog
          isOpen
          onClose={() => setDetailSchedule(null)}
          maintenance={detailSchedule}
          onEdit={() => {
            const target = detailSchedule;
            setDetailSchedule(null);
            setEditingSchedule(target);
          }}
        />
      )}
    </>
  );

  if (variant === 'card') {
    return (
      <>
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Syringe className="h-5 w-5 text-primary" />
              Vaccines &amp; Care Trackers
            </CardTitle>
            {grouped.care.length === 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setAddType('care')}
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                General Care
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-5">
            {CARE_GROUPS.map(renderGroup)}
          </CardContent>
        </Card>
        {dialogs}
      </>
    );
  }

  return (
    <>
      <section className="px-6 py-4 space-y-4 text-xs">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Syringe className="h-3.5 w-3.5 text-primary" />
            Care &amp; Vaccines
          </h3>
          {grouped.care.length === 0 && (
            <button
              type="button"
              onClick={() => setAddType('care')}
              className="text-[11px] font-medium text-primary hover:underline inline-flex items-center gap-0.5"
            >
              <Plus className="h-3 w-3" />
              General Care
            </button>
          )}
        </div>
        <div className="space-y-4">{CARE_GROUPS.map(renderGroup)}</div>
      </section>
      {dialogs}
    </>
  );
}
