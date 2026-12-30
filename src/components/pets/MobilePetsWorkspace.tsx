/**
 * MobilePetsWorkspace - Full-page-scroll hairline directory for Pets & Animals (< 1024px)
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bird,
  Cat,
  ChevronDown,
  ChevronRight,
  Clock,
  Dog,
  Edit,
  Fish,
  Heart,
  MoreVertical,
  PawPrint,
  Pill,
  Plus,
  Rabbit,
  Search,
  Stethoscope,
  Tractor,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { MediaImage } from '@/components/MediaDisplay';
import { PetDialog } from '@/components/PetDialog';
import { VetVisitDialog } from '@/components/VetVisitDialog';
import { usePets, usePetActions } from '@/hooks/usePets';
import { useVetVisits } from '@/hooks/useVetVisits';
import { useCompanies } from '@/hooks/useCompanies';
import { resolveCombinedMaintenanceStatus, usePetMaintenance } from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import type { Pet } from '@/lib/types';

function getPetIcon(type: string) {
  switch (type) {
    case 'Dog':
      return Dog;
    case 'Cat':
      return Cat;
    case 'Bird':
      return Bird;
    case 'Fish':
      return Fish;
    case 'Small Mammal':
      return Rabbit;
    case 'Horse':
    case 'Livestock':
      return Tractor;
    default:
      return PawPrint;
  }
}

function parseDate(dateStr: string): Date | null {
  const parts = dateStr.split('/');
  if (parts.length !== 3) return null;
  const parsed = new Date(parseInt(parts[2], 10), parseInt(parts[0], 10) - 1, parseInt(parts[1], 10));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

interface MobilePetsWorkspaceProps {
  scrollTarget?: string;
}

export function MobilePetsWorkspace({ scrollTarget }: MobilePetsWorkspaceProps) {
  const { data: pets = [], isLoading } = usePets();
  const { archivePet, deletePet } = usePetActions();
  const { data: allVetVisits = [] } = useVetVisits();
  const petMaintenance = usePetMaintenance();
  const { data: allCompletions = [] } = useMaintenanceCompletions();
  const { data: companies = [] } = useCompanies();

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [collapsedTypes, setCollapsedTypes] = useState<Set<string>>(new Set());

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<Pet | undefined>();
  const [vetVisitPetId, setVetVisitPetId] = useState<string | null>(null);
  const [petToDelete, setPetToDelete] = useState<Pet | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const companyById = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);
  const activePets = useMemo(() => pets.filter((p) => !p.isArchived), [pets]);
  const archivedPets = useMemo(() => pets.filter((p) => p.isArchived), [pets]);
  const archiveFiltered = showArchived ? archivedPets : activePets;

  const availableTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of archiveFiltered) {
      const type = p.petType || 'Uncategorized';
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort(([a], [b]) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
  }, [archiveFiltered]);

  // Honor scrollTarget="type-<name>"
  useEffect(() => {
    if (scrollTarget && scrollTarget.startsWith('type-') && !isLoading) {
      const targetType = scrollTarget.replace('type-', '');
      const hasType = availableTypes.some(([name]) => name === targetType);
      setTypeFilter(hasType ? targetType : 'all');
      if (hasType) {
        setCollapsedTypes((prev) => {
          if (!prev.has(targetType)) return prev;
          const next = new Set(prev);
          next.delete(targetType);
          return next;
        });
      }
    }
  }, [scrollTarget, isLoading, availableTypes]);

  const effectiveType =
    typeFilter !== 'all' && availableTypes.some(([name]) => name === typeFilter) ? typeFilter : 'all';

  const filteredPets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return archiveFiltered.filter((p) => {
      if (effectiveType !== 'all' && (p.petType || 'Uncategorized') !== effectiveType) return false;
      if (!q) return true;
      return [
        p.name,
        p.petType,
        p.species,
        p.breed,
        p.color,
        p.microchipId,
        p.licenseNumber,
        p.vetClinic,
        p.allergies,
        p.medications,
        p.medicalConditions,
        p.notes,
      ]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q));
    });
  }, [archiveFiltered, effectiveType, searchQuery]);

  const petsByType = useMemo(() => {
    const grouped: Record<string, Pet[]> = {};
    for (const pet of filteredPets) {
      const type = pet.petType || 'Uncategorized';
      if (!grouped[type]) grouped[type] = [];
      grouped[type].push(pet);
    }
    const sortedTypes = Object.keys(grouped).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
    return { grouped, sortedTypes };
  }, [filteredPets]);

  const vetStatsByPet = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const map = new Map<
      string,
      { visits: number; upcomingFollowUps: number; nextFollowUpTime: number; nextFollowUpDate?: string }
    >();

    for (const visit of allVetVisits) {
      const cur = map.get(visit.petId) ?? {
        visits: 0,
        upcomingFollowUps: 0,
        nextFollowUpTime: Number.POSITIVE_INFINITY,
      };
      cur.visits += 1;
      if (visit.followUpDate) {
        const followUpDate = parseDate(visit.followUpDate);
        if (followUpDate && followUpDate >= today) {
          cur.upcomingFollowUps += 1;
          if (followUpDate.getTime() < cur.nextFollowUpTime) {
            cur.nextFollowUpTime = followUpDate.getTime();
            cur.nextFollowUpDate = visit.followUpDate;
          }
        }
      }
      map.set(visit.petId, cur);
    }
    return map;
  }, [allVetVisits]);

  const careStatsByPet = useMemo(() => {
    const petById = new Map(pets.map((p) => [p.id, p]));
    const map = new Map<string, { overdue: number; dueSoon: number }>();
    for (const sched of petMaintenance) {
      if (sched.isArchived || !sched.petId) continue;
      const pet = petById.get(sched.petId);
      const status = resolveCombinedMaintenanceStatus(sched, {
        fallbackReferenceDate: pet?.adoptionDate || pet?.birthDate || '',
        completions: allCompletions,
      });
      if (!status.overdue && !status.dueSoon) continue;
      const cur = map.get(sched.petId) ?? { overdue: 0, dueSoon: 0 };
      if (status.overdue) cur.overdue += 1;
      else cur.dueSoon += 1;
      map.set(sched.petId, cur);
    }
    return map;
  }, [pets, petMaintenance, allCompletions]);

  const toggleType = (type: string) => {
    setCollapsedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const handleEditPet = (pet: Pet) => {
    setEditingPet(pet);
    setDialogOpen(true);
  };

  const handleArchivePet = async (pet: Pet) => {
    try {
      await archivePet(pet.id, !pet.isArchived);
      toast({
        title: pet.isArchived ? 'Pet restored' : 'Pet archived',
        description: pet.isArchived
          ? `${pet.name} has been restored from archive.`
          : `${pet.name} has been archived.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to update pet. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleDeletePet = async () => {
    if (!petToDelete) return;
    setIsDeleting(true);
    try {
      await deletePet(petToDelete.id);
      toast({ title: 'Pet removed', description: `${petToDelete.name} has been removed.` });
      setPetToDelete(null);
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete pet. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || effectiveType !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
  };

  return (
    <section className="flex flex-col flex-1 min-w-0">
      {/* Compact flush toolbar */}
      <div className="px-3 py-2.5 border-b border-border bg-card/75 space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search pets, breed, microchip, vet..."
              className="h-8 pl-8 pr-7 text-xs bg-background/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {(archivedPets.length > 0 || showArchived) && (
            <Button
              type="button"
              variant={showArchived ? 'outline' : 'ghost'}
              size="sm"
              onClick={() => setShowArchived((prev) => !prev)}
              className={cn(
                'h-8 px-2 text-xs shrink-0 gap-1',
                !showArchived && 'text-muted-foreground',
              )}
              aria-label={showArchived ? 'Back to active pets' : 'Show archived pets'}
            >
              {showArchived ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Active</span>
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  <span className="font-mono">{archivedPets.length}</span>
                </>
              )}
            </Button>
          )}

          {!showArchived && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditingPet(undefined);
                setDialogOpen(true);
              }}
              className="h-8 px-2.5 text-xs gap-1 shrink-0 bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </Button>
          )}
        </div>

        {/* Type filter chips */}
        {!isLoading && availableTypes.length >= 2 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                effectiveType === 'all'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background/60 text-muted-foreground border-border/60',
              )}
            >
              <span>All</span>
              <span className="font-mono text-[10px] opacity-80">{archiveFiltered.length}</span>
            </button>
            {availableTypes.map(([type, count]) => {
              const TypeIcon = getPetIcon(type);
              const active = effectiveType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeFilter(type)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                    active
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background/60 text-muted-foreground border-border/60',
                  )}
                >
                  <TypeIcon className="h-3 w-3" />
                  <span>{type}</span>
                  <span className="font-mono text-[10px] opacity-80">{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Full-page-scroll hairline directory */}
      <div className="flex-1 bg-card/45">
        {isLoading ? (
          <div className="divide-y divide-border/70">
            {[1, 2, 3].map((i) => (
              <div key={i} className="px-3 py-3 flex items-center gap-3">
                <Skeleton className="h-11 w-11 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-8 w-8 rounded-md shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredPets.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            {hasActiveFilters ? (
              <>
                <Search className="h-10 w-10 text-muted-foreground/35 mx-auto" />
                <p className="text-sm text-muted-foreground">No pets match your filters.</p>
                <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              </>
            ) : showArchived ? (
              <>
                <Archive className="h-10 w-10 text-muted-foreground/35 mx-auto" />
                <p className="text-sm text-muted-foreground">No archived pets.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Back to Pets
                </Button>
              </>
            ) : (
              <>
                <PawPrint className="h-10 w-10 text-primary/35 mx-auto" />
                <p className="text-sm text-muted-foreground">
                  No pets yet. Keep vet visits, vaccines, prescriptions, and care schedules.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingPet(undefined);
                    setDialogOpen(true);
                  }}
                  className="border-primary/30 hover:bg-primary/10"
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  Add a pet
                </Button>
              </>
            )}
          </div>
        ) : (
          <div>
            {petsByType.sortedTypes.map((type, groupIdx) => {
              const items = petsByType.grouped[type];
              const TypeIcon = getPetIcon(type);
              const isCollapsed = collapsedTypes.has(type);
              return (
                <div key={type}>
                  <button
                    type="button"
                    onClick={() => toggleType(type)}
                    className={cn(
                      'w-full px-3 py-1.5 bg-muted/40 border-y border-border/60 flex items-center gap-2 text-left hover:bg-muted/60 transition-colors',
                      groupIdx === 0 && 'border-t-0',
                    )}
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    )}
                    <TypeIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                      {type}
                    </span>
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                      {items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-border/70">
                      {items.map((pet) => {
                        const PetIcon = getPetIcon(pet.petType);
                        const stats = vetStatsByPet.get(pet.id);
                        const vetName =
                          (pet.vetCompanyId && companyById.get(pet.vetCompanyId)?.name) ||
                          pet.vetClinic;
                        const subtitle =
                          [pet.species, pet.breed].filter(Boolean).join(' · ') ||
                          (pet.birthDate
                            ? `Born ${pet.birthDate}`
                            : pet.adoptionDate
                              ? `Adopted ${pet.adoptionDate}`
                              : '');
                        const care = careStatsByPet.get(pet.id);
                        const hasBadges =
                          Boolean(care && (care.overdue > 0 || care.dueSoon > 0)) ||
                          Boolean(stats?.upcomingFollowUps) ||
                          Boolean(pet.allergies) ||
                          Boolean(pet.medications);
                        const vetMeta = [
                          vetName,
                          stats?.visits ? `${stats.visits} visit${stats.visits === 1 ? '' : 's'}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ');

                        return (
                          <div
                            key={pet.id}
                            className="flex items-center gap-2.5 px-3 py-3 hover:bg-primary/5 transition-colors min-w-0"
                          >
                            <Link
                              to={`/pet/${encodeURIComponent(pet.id)}`}
                              className="flex items-center gap-3 flex-1 min-w-0"
                            >
                              {pet.photoUrl ? (
                                <MediaImage
                                  src={pet.photoUrl}
                                  alt={pet.name}
                                  className="h-11 w-11 rounded-full object-cover border border-border shrink-0"
                                  showSkeleton={false}
                                  fallback={
                                    <div className="h-11 w-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                      <PetIcon className="h-5 w-5 text-primary" />
                                    </div>
                                  }
                                />
                              ) : (
                                <div className="h-11 w-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                  <PetIcon className="h-5 w-5 text-primary" />
                                </div>
                              )}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-sm font-medium text-foreground truncate">
                                    {pet.name}
                                  </span>
                                  {pet.isNeutered && (
                                    <Heart
                                      className="h-3.5 w-3.5 text-green-600 fill-green-600 shrink-0"
                                      aria-label="Spayed/Neutered"
                                    />
                                  )}
                                </div>
                                {subtitle && (
                                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                                    {subtitle}
                                  </p>
                                )}
                                {hasBadges ? (
                                  <div className="flex items-center gap-1 flex-wrap mt-1.5">
                                    {care && care.overdue > 0 && (
                                      <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                        {care.overdue} overdue
                                      </Badge>
                                    )}
                                    {care && care.overdue === 0 && care.dueSoon > 0 && (
                                      <Badge
                                        variant="secondary"
                                        className="text-[10px] px-1.5 py-0 gap-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                      >
                                        {care.dueSoon} due soon
                                      </Badge>
                                    )}
                                    {stats && stats.upcomingFollowUps > 0 && (
                                      <Badge
                                        variant="secondary"
                                        className="text-[10px] px-1.5 py-0 gap-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                      >
                                        <Clock className="h-2.5 w-2.5" />
                                        {stats.upcomingFollowUps === 1 && stats.nextFollowUpDate
                                          ? `Follow-up ${stats.nextFollowUpDate}`
                                          : `${stats.upcomingFollowUps} follow-ups`}
                                      </Badge>
                                    )}
                                    {pet.allergies && (
                                      <Badge
                                        variant="secondary"
                                        className="text-[10px] px-1.5 py-0 gap-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                      >
                                        <AlertTriangle className="h-2.5 w-2.5" />
                                        Allergies
                                      </Badge>
                                    )}
                                    {pet.medications && (
                                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 gap-1 font-normal">
                                        <Pill className="h-2.5 w-2.5" />
                                        Meds
                                      </Badge>
                                    )}
                                  </div>
                                ) : vetMeta ? (
                                  <p className="text-[11px] text-muted-foreground/80 truncate mt-0.5">
                                    {vetMeta}
                                  </p>
                                ) : null}
                              </div>
                            </Link>

                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                                  aria-label="Pet actions"
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setVetVisitPetId(pet.id)}>
                                  <Stethoscope className="h-4 w-4 mr-2" />
                                  Log Vet Visit
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleEditPet(pet)}>
                                  <Edit className="h-4 w-4 mr-2" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => void handleArchivePet(pet)}>
                                  {pet.isArchived ? (
                                    <>
                                      <ArchiveRestore className="h-4 w-4 mr-2" />
                                      Restore
                                    </>
                                  ) : (
                                    <>
                                      <Archive className="h-4 w-4 mr-2" />
                                      Archive
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onClick={() => setPetToDelete(pet)}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <PetDialog
        isOpen={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingPet(undefined);
        }}
        pet={editingPet}
      />

      {vetVisitPetId && (
        <VetVisitDialog
          isOpen={!!vetVisitPetId}
          onClose={() => setVetVisitPetId(null)}
          petId={vetVisitPetId}
        />
      )}

      <AlertDialog open={!!petToDelete} onOpenChange={(open) => !open && setPetToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete pet?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove {petToDelete?.name ?? 'this pet'} and all associated vet visits and records. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDeletePet()}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
