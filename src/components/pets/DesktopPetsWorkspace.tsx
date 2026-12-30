import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  Bird,
  Calendar,
  Cat,
  Check,
  Clock,
  Copy,
  Dog,
  DollarSign,
  Edit,
  FileText,
  Fish,
  Heart,
  PawPrint,
  Phone,
  Pill,
  Plus,
  Rabbit,
  Scale,
  Search,
  Stethoscope,
  Syringe,
  Tractor,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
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
import { ArchiveConfirmDialog } from '@/components/ArchiveConfirmDialog';
import { MediaDocumentLink, MediaImage } from '@/components/MediaDisplay';
import { PetDialog } from '@/components/PetDialog';
import { VetVisitDialog } from '@/components/VetVisitDialog';
import { PetCareSection } from '@/components/pets/PetCareSection';
import { usePets, usePetActions } from '@/hooks/usePets';
import { useVetVisits, useVetVisitActions } from '@/hooks/useVetVisits';
import { useCompanies } from '@/hooks/useCompanies';
import { resolveCombinedMaintenanceStatus, usePetMaintenance } from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useCurrency } from '@/hooks/useCurrency';
import { useWeight } from '@/hooks/useWeight';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import { VET_VISIT_TYPES, type Pet, type VetVisit } from '@/lib/types';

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

function getSexLabel(sex: string | undefined): string {
  switch (sex) {
    case 'male':
      return 'Male';
    case 'female':
      return 'Female';
    case 'unknown':
      return 'Unknown';
    default:
      return sex ?? '';
  }
}

function getVisitTypeLabel(type: string): string {
  return VET_VISIT_TYPES.find((t) => t.value === type)?.label || type;
}

function parseDate(dateStr: string): Date | null {
  const parts = dateStr.split('/');
  if (parts.length !== 3) return null;
  const parsed = new Date(parseInt(parts[2], 10), parseInt(parts[0], 10) - 1, parseInt(parts[1], 10));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatRelativeDate(dateStr: string): string {
  const date = parseDate(dateStr);
  if (!date) return dateStr;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((date.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays === -1) return 'Yesterday';
  if (diffDays > 0 && diffDays <= 7) return `In ${diffDays} days`;
  if (diffDays < 0 && diffDays >= -7) return `${Math.abs(diffDays)} days ago`;
  return dateStr;
}

interface DesktopPetsWorkspaceProps {
  scrollTarget?: string;
}

export function DesktopPetsWorkspace({ scrollTarget }: DesktopPetsWorkspaceProps) {
  const { data: pets = [], isLoading } = usePets();
  const { archivePet, deletePet } = usePetActions();
  const { data: allVetVisits = [] } = useVetVisits();
  const { deleteVetVisit } = useVetVisitActions();
  const petMaintenance = usePetMaintenance();
  const { data: allCompletions = [] } = useMaintenanceCompletions();
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();
  const { formatForDisplay: formatWeightForDisplay } = useWeight();

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'microchip' | 'license' | 'phone' | null>(null);

  // Dialog states
  const [petDialogOpen, setPetDialogOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<Pet | undefined>();
  const [vetVisitDialogOpen, setVetVisitDialogOpen] = useState(false);
  const [editingVetVisit, setEditingVetVisit] = useState<VetVisit | undefined>();
  const [archiveTarget, setArchiveTarget] = useState<Pet | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Pet | null>(null);
  const [deletingVetVisit, setDeletingVetVisit] = useState<VetVisit | null>(null);
  const [isDeletingPet, setIsDeletingPet] = useState(false);
  const [isRestoringPet, setIsRestoringPet] = useState(false);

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

  // Honor scrollTarget="type-<name>" when navigating from Home
  useEffect(() => {
    if (scrollTarget && scrollTarget.startsWith('type-') && !isLoading) {
      const targetType = scrollTarget.replace('type-', '');
      const hasType = availableTypes.some(([name]) => name === targetType);
      setTypeFilter(hasType ? targetType : 'all');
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

  const orderedPets = useMemo(
    () => petsByType.sortedTypes.flatMap((type) => petsByType.grouped[type]),
    [petsByType],
  );

  // Live selection (auto-select first visible pet when current selection is filtered/deleted)
  const selected = useMemo<Pet | null>(() => {
    if (orderedPets.length === 0) return null;
    if (selectedId) {
      const match = orderedPets.find((p) => p.id === selectedId);
      if (match) return match;
    }
    return orderedPets[0];
  }, [orderedPets, selectedId]);

  useEffect(() => {
    setCopiedKey(null);
  }, [selected?.id]);

  // Per-pet vet stats (total visits + upcoming follow-ups)
  const vetStatsByPet = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const map = new Map<string, { visits: number; upcomingFollowUps: number }>();

    for (const visit of allVetVisits) {
      const cur = map.get(visit.petId) ?? { visits: 0, upcomingFollowUps: 0 };
      cur.visits += 1;
      if (visit.followUpDate) {
        const followUpDate = parseDate(visit.followUpDate);
        if (followUpDate && followUpDate >= today) {
          cur.upcomingFollowUps += 1;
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

  const selectedVetVisits = useMemo(() => {
    if (!selected) return [];
    const list = allVetVisits.filter((v) => v.petId === selected.id);
    return [...list].sort((a, b) => {
      const timeA = parseDate(a.visitDate)?.getTime() ?? a.createdAt * 1000;
      const timeB = parseDate(b.visitDate)?.getTime() ?? b.createdAt * 1000;
      return timeB - timeA;
    });
  }, [selected, allVetVisits]);

  const selectedUpcomingFollowUps = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return selectedVetVisits
      .filter((v) => {
        if (!v.followUpDate) return false;
        const d = parseDate(v.followUpDate);
        return Boolean(d && d >= today);
      })
      .sort((a, b) => parseDate(a.followUpDate!)!.getTime() - parseDate(b.followUpDate!)!.getTime());
  }, [selectedVetVisits]);

  const selectedLinkedVet = selected?.vetCompanyId ? companyById.get(selected.vetCompanyId) : undefined;
  const hasFilters = Boolean(searchQuery.trim()) || effectiveType !== 'all';

  const handleCopy = async (value: string, key: 'microchip' | 'license' | 'phone', label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
      toast({ title: `${label} copied`, description: value });
    } catch {
      toast({ title: 'Copy failed', description: `Could not copy ${label.toLowerCase()}.`, variant: 'destructive' });
    }
  };

  const handleRestorePet = async (pet: Pet) => {
    setIsRestoringPet(true);
    try {
      await archivePet(pet.id, false);
      toast({ title: 'Pet restored', description: `"${pet.name}" has been restored from archive.` });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to restore pet. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsRestoringPet(false);
    }
  };

  const handleDeletePet = async () => {
    if (!deleteTarget) return;
    setIsDeletingPet(true);
    try {
      await deletePet(deleteTarget.id);
      toast({ title: 'Pet removed', description: `"${deleteTarget.name}" has been removed.` });
      if (selectedId === deleteTarget.id) setSelectedId(null);
      setDeleteTarget(null);
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete pet. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeletingPet(false);
    }
  };

  const handleDeleteVetVisit = async () => {
    if (!deletingVetVisit) return;
    try {
      await deleteVetVisit(deletingVetVisit.id);
      toast({ title: 'Vet visit deleted', description: 'The vet visit has been removed.' });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete vet visit. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setDeletingVetVisit(null);
    }
  };

  const SelectedPetIcon = selected ? getPetIcon(selected.petType) : PawPrint;
  const hasMedicalSection = Boolean(
    selected &&
      (selectedLinkedVet ||
        selected.vetClinic ||
        selected.vetPhone ||
        selected.lastVetVisit ||
        selected.allergies ||
        selected.medications ||
        selected.medicalConditions),
  );
  const hasProfileSection = Boolean(
    selected &&
      (selected.color ||
        selected.weight ||
        selected.sex ||
        selected.birthDate ||
        selected.adoptionDate ||
        selected.microchipId ||
        selected.licenseNumber ||
        (selected.documentsUrls && selected.documentsUrls.length > 0) ||
        selected.notes),
  );

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Flush desktop toolbar */}
      <div className="border-b border-border bg-card/65 backdrop-blur-sm px-6 py-3 flex items-center justify-between gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search pets, breed, microchip, vet..."
              className="h-8 w-60 pl-8 pr-7 text-xs bg-background/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {availableTypes.length >= 2 && (
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                  effectiveType === 'all'
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background/50 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted',
                )}
              >
                <span>All</span>
                <span className="font-mono text-[10px] opacity-80">{archiveFiltered.length}</span>
              </button>
              {availableTypes.map(([type, count]) => {
                const active = effectiveType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setTypeFilter(type)}
                    className={cn(
                      'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                      active
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background/50 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted',
                    )}
                  >
                    <span>{type}</span>
                    <span className="font-mono text-[10px] opacity-80">{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showArchived ? (
            <Button variant="outline" size="sm" onClick={() => setShowArchived(false)} className="h-8 text-xs">
              <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
              Back to Active
            </Button>
          ) : (
            archivedPets.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowArchived(true)}
                className="h-8 text-xs text-muted-foreground"
              >
                <Archive className="h-3.5 w-3.5 mr-1.5" />
                Archived ({archivedPets.length})
              </Button>
            )
          )}
          <Button
            size="sm"
            onClick={() => {
              setEditingPet(undefined);
              setPetDialogOpen(true);
            }}
            className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Add Pet
          </Button>
        </div>
      </div>

      {/* Box-free 12-col split workspace */}
      <div className="flex-1 grid grid-cols-12 items-stretch min-h-0">
        {/* Left Master List */}
        <div className="col-span-7 border-r border-border bg-card/45 flex flex-col min-w-0 overflow-y-auto">
          {isLoading ? (
            <div className="divide-y divide-border">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="px-6 py-3.5 flex items-center gap-3">
                  <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
              ))}
            </div>
          ) : orderedPets.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-3">
              {showArchived ? (
                <>
                  <Archive className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No archived pets.</p>
                  <Button variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                    <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                    Back to Active
                  </Button>
                </>
              ) : hasFilters ? (
                <>
                  <Search className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No pets match your filters.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setTypeFilter('all');
                    }}
                  >
                    Clear filters
                  </Button>
                </>
              ) : (
                <>
                  <PawPrint className="h-10 w-10 text-primary/40" />
                  <p className="text-sm text-muted-foreground">
                    No pets yet. Keep vet visits, vaccines, prescriptions, and care schedules.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingPet(undefined);
                      setPetDialogOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Add a pet
                  </Button>
                </>
              )}
            </div>
          ) : (
            petsByType.sortedTypes.map((type) => {
              const items = petsByType.grouped[type];
              const TypeIcon = getPetIcon(type);
              return (
                <div key={type}>
                  <div className="px-6 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <TypeIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{type}</span>
                    </span>
                    <span className="font-mono text-[11px]">{items.length}</span>
                  </div>
                  <div className="divide-y divide-border border-b border-border/60">
                    {items.map((pet) => {
                      const isSelected = selected?.id === pet.id;
                      const PetIcon = getPetIcon(pet.petType);
                      const stats = vetStatsByPet.get(pet.id) ?? { visits: 0, upcomingFollowUps: 0 };
                      const subtitleParts = [
                        pet.species,
                        pet.breed,
                        pet.weight ? formatWeightForDisplay(pet.weight) : undefined,
                      ].filter(Boolean);

                      return (
                        <div
                          key={pet.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedId(pet.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedId(pet.id);
                            }
                          }}
                          className={cn(
                            'px-6 py-3 flex items-center gap-3 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring border-l-2 border-l-transparent',
                            isSelected && 'bg-primary/10 hover:bg-primary/10 border-l-primary',
                          )}
                        >
                          {pet.photoUrl ? (
                            <MediaImage
                              src={pet.photoUrl}
                              alt={pet.name}
                              className="h-9 w-9 rounded-full object-cover shrink-0 border border-border"
                              showSkeleton={false}
                              fallback={
                                <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                                  <PetIcon className="h-4 w-4 text-primary" />
                                </div>
                              }
                            />
                          ) : (
                            <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                              <PetIcon className="h-4 w-4 text-primary" />
                            </div>
                          )}

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-medium text-foreground truncate">{pet.name}</p>
                              {pet.isNeutered && (
                                <Heart
                                  className="h-3 w-3 text-green-600 fill-green-600 shrink-0"
                                  aria-label="Spayed/Neutered"
                                />
                              )}
                            </div>
                            {subtitleParts.length > 0 && (
                              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                {subtitleParts.join(' · ')}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            {(() => {
                              const care = careStatsByPet.get(pet.id);
                              if (!care) return null;
                              if (care.overdue > 0) {
                                return (
                                  <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                    {care.overdue} overdue
                                  </Badge>
                                );
                              }
                              return (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                                >
                                  {care.dueSoon} due soon
                                </Badge>
                              );
                            })()}
                            {stats.upcomingFollowUps > 0 && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 gap-1 border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                              >
                                <Clock className="h-2.5 w-2.5" />
                                {stats.upcomingFollowUps} follow-up{stats.upcomingFollowUps === 1 ? '' : 's'}
                              </Badge>
                            )}
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {stats.visits} {stats.visits === 1 ? 'visit' : 'visits'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Live Inspector */}
        <div className="col-span-5 bg-card/35 flex flex-col min-w-0 overflow-y-auto">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center text-muted-foreground gap-2">
              <PawPrint className="h-8 w-8 text-muted-foreground/30" />
              <p className="text-sm">Select a pet to inspect profile details, medical info, and vet visits.</p>
            </div>
          ) : (
            <>
              {/* Inspector Header */}
              <div className="px-6 py-4 border-b border-border space-y-3 shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {selected.photoUrl ? (
                      <MediaImage
                        src={selected.photoUrl}
                        alt={selected.name}
                        className="h-12 w-12 rounded-full object-cover border-2 border-primary/20 shrink-0"
                        enableViewer
                        viewerTitle={`${selected.name} - Photo`}
                        fallback={
                          <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                            <SelectedPetIcon className="h-6 w-6 text-primary" />
                          </div>
                        }
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                        <SelectedPetIcon className="h-6 w-6 text-primary" />
                      </div>
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                          {selected.petType}
                        </Badge>
                        {selected.isNeutered && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] px-1.5 py-0 gap-1 bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                          >
                            <Heart className="h-2.5 w-2.5 fill-current" />
                            Spayed/Neutered
                          </Badge>
                        )}
                        {selected.isArchived && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                            Archived
                          </Badge>
                        )}
                      </div>
                      <h2 className="text-lg font-bold text-foreground leading-snug break-words">
                        {selected.name}
                      </h2>
                      {(selected.species || selected.breed) && (
                        <p className="text-xs text-muted-foreground">
                          {[selected.species, selected.breed].filter(Boolean).join(' - ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <Link
                    to={`/pet/${encodeURIComponent(selected.id)}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
                  >
                    Full Page
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingVetVisit(undefined);
                      setVetVisitDialogOpen(true);
                    }}
                    className="h-7 text-xs gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    Log Vet Visit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingPet(selected);
                      setPetDialogOpen(true);
                    }}
                    className="h-7 text-xs gap-1"
                  >
                    <Edit className="h-3 w-3" />
                    Edit
                  </Button>
                  {selected.isArchived ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isRestoringPet}
                      onClick={() => void handleRestorePet(selected)}
                      className="h-7 text-xs gap-1"
                    >
                      <ArchiveRestore className="h-3 w-3" />
                      {isRestoringPet ? 'Restoring...' : 'Restore'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setArchiveTarget(selected)}
                      className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
                    >
                      <Archive className="h-3 w-3" />
                      Archive
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDeleteTarget(selected)}
                    className="h-7 text-xs gap-1 text-destructive hover:text-destructive hover:bg-destructive/10 ml-auto"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </Button>
                </div>
              </div>

              {/* Inspector Body */}
              <div className="flex-1 overflow-y-auto divide-y divide-border">
                {/* Profile & IDs */}
                {hasProfileSection && (
                  <section className="px-6 py-4 space-y-3 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Profile &amp; IDs
                    </h3>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                      {selected.color && (
                        <div>
                          <dt className="text-muted-foreground">Color</dt>
                          <dd className="text-foreground font-medium mt-0.5">{selected.color}</dd>
                        </div>
                      )}
                      {selected.weight && (
                        <div>
                          <dt className="text-muted-foreground">Weight</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {formatWeightForDisplay(selected.weight)}
                          </dd>
                        </div>
                      )}
                      {selected.sex && (
                        <div>
                          <dt className="text-muted-foreground">Sex</dt>
                          <dd className="text-foreground font-medium mt-0.5">{getSexLabel(selected.sex)}</dd>
                        </div>
                      )}
                      {selected.birthDate && (
                        <div>
                          <dt className="text-muted-foreground">Birth Date</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">{selected.birthDate}</dd>
                        </div>
                      )}
                      {selected.adoptionDate && (
                        <div>
                          <dt className="text-muted-foreground">Adoption Date</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">{selected.adoptionDate}</dd>
                        </div>
                      )}
                      {selected.microchipId && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">Microchip ID</dt>
                          <dd className="flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono text-foreground font-medium break-all">
                              {selected.microchipId}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(selected.microchipId!, 'microchip', 'Microchip ID')}
                              aria-label="Copy microchip ID"
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                            >
                              {copiedKey === 'microchip' ? (
                                <Check className="h-3 w-3 text-green-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </dd>
                        </div>
                      )}
                      {selected.licenseNumber && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">License #</dt>
                          <dd className="flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono text-foreground font-medium break-all">
                              {selected.licenseNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(selected.licenseNumber!, 'license', 'License #')}
                              aria-label="Copy license number"
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                            >
                              {copiedKey === 'license' ? (
                                <Check className="h-3 w-3 text-green-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </dd>
                        </div>
                      )}
                    </dl>

                    {selected.documentsUrls && selected.documentsUrls.length > 0 && (
                      <div className="pt-2 border-t border-border/60 space-y-1">
                        <p className="text-muted-foreground mb-1">Documents</p>
                        {selected.documentsUrls.map((url, index) => (
                          <MediaDocumentLink
                            key={index}
                            href={url}
                            name={`Document ${index + 1}`}
                            className="text-xs"
                          />
                        ))}
                      </div>
                    )}

                    {selected.notes && (
                      <div className="pt-2 border-t border-border/60">
                        <p className="text-muted-foreground mb-0.5">Notes</p>
                        <p className="text-foreground whitespace-pre-wrap leading-relaxed">{selected.notes}</p>
                      </div>
                    )}
                  </section>
                )}

                {/* Medical & Vet Info */}
                {hasMedicalSection && (
                  <section className="px-6 py-4 space-y-3 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Stethoscope className="h-3.5 w-3.5 text-primary" />
                      Medical &amp; Vet Info
                    </h3>
                    <dl className="space-y-2.5">
                      {selectedLinkedVet ? (
                        <>
                          <div>
                            <dt className="text-muted-foreground">Vet Clinic</dt>
                            <dd className="mt-0.5">
                              <Link
                                to={`/asset/company/${encodeURIComponent(selectedLinkedVet.id)}`}
                                className="text-primary hover:underline font-medium"
                              >
                                {selectedLinkedVet.name}
                              </Link>
                            </dd>
                          </div>
                          {selectedLinkedVet.phone && (
                            <div>
                              <dt className="text-muted-foreground">Phone</dt>
                              <dd className="flex items-center gap-1.5 mt-0.5">
                                <a
                                  href={`tel:${selectedLinkedVet.phone}`}
                                  className="font-mono text-primary hover:underline inline-flex items-center gap-1"
                                >
                                  <Phone className="h-3 w-3" />
                                  {selectedLinkedVet.phone}
                                </a>
                                <button
                                  type="button"
                                  onClick={() => void handleCopy(selectedLinkedVet.phone!, 'phone', 'Vet phone')}
                                  aria-label="Copy vet phone"
                                  className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                                >
                                  {copiedKey === 'phone' ? (
                                    <Check className="h-3 w-3 text-green-600" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </dd>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          {selected.vetClinic && (
                            <div>
                              <dt className="text-muted-foreground">Vet Clinic</dt>
                              <dd className="text-foreground font-medium mt-0.5">{selected.vetClinic}</dd>
                            </div>
                          )}
                          {selected.vetPhone && (
                            <div>
                              <dt className="text-muted-foreground">Phone</dt>
                              <dd className="flex items-center gap-1.5 mt-0.5">
                                <a
                                  href={`tel:${selected.vetPhone}`}
                                  className="font-mono text-primary hover:underline inline-flex items-center gap-1"
                                >
                                  <Phone className="h-3 w-3" />
                                  {selected.vetPhone}
                                </a>
                                <button
                                  type="button"
                                  onClick={() => void handleCopy(selected.vetPhone!, 'phone', 'Vet phone')}
                                  aria-label="Copy vet phone"
                                  className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                                >
                                  {copiedKey === 'phone' ? (
                                    <Check className="h-3 w-3 text-green-600" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                </button>
                              </dd>
                            </div>
                          )}
                        </>
                      )}

                      {selected.lastVetVisit && (
                        <div>
                          <dt className="text-muted-foreground">Last Visit</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">{selected.lastVetVisit}</dd>
                        </div>
                      )}

                      {selected.allergies && (
                        <div className="flex items-start gap-2 pt-1">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                          <div>
                            <dt className="text-muted-foreground">Allergies</dt>
                            <dd className="text-foreground whitespace-pre-wrap">{selected.allergies}</dd>
                          </div>
                        </div>
                      )}

                      {selected.medications && (
                        <div className="flex items-start gap-2">
                          <Pill className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                          <div>
                            <dt className="text-muted-foreground">Medications</dt>
                            <dd className="text-foreground whitespace-pre-wrap">{selected.medications}</dd>
                          </div>
                        </div>
                      )}

                      {selected.medicalConditions && (
                        <div className="flex items-start gap-2">
                          <Stethoscope className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                          <div>
                            <dt className="text-muted-foreground">Medical Conditions</dt>
                            <dd className="text-foreground whitespace-pre-wrap">{selected.medicalConditions}</dd>
                          </div>
                        </div>
                      )}
                    </dl>
                  </section>
                )}

                {/* Upcoming Follow-Ups */}
                {selectedUpcomingFollowUps.length > 0 && (
                  <section className="px-6 py-4 space-y-2.5 text-xs bg-amber-500/5">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      Upcoming Follow-Ups ({selectedUpcomingFollowUps.length})
                    </h3>
                    <ul className="divide-y divide-amber-500/20">
                      {selectedUpcomingFollowUps.map((visit) => (
                        <li key={visit.id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 border-amber-300 text-amber-700 dark:text-amber-300"
                            >
                              {formatRelativeDate(visit.followUpDate!)}
                            </Badge>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {visit.followUpDate}
                            </span>
                          </div>
                          <p className="font-medium text-foreground">
                            Follow-up for: {getVisitTypeLabel(visit.visitType)}
                          </p>
                          {visit.followUpNotes && (
                            <p className="text-muted-foreground">{visit.followUpNotes}</p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {/* Care & Vaccines */}
                <PetCareSection pet={selected} variant="inspector" />

                {/* Vet Visit History */}
                <section className="px-6 py-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-primary" />
                      Vet Visit History
                      {selectedVetVisits.length > 0 && (
                        <span className="font-mono text-[11px]">({selectedVetVisits.length})</span>
                      )}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingVetVisit(undefined);
                        setVetVisitDialogOpen(true);
                      }}
                      className="text-[11px] font-medium text-primary hover:underline inline-flex items-center gap-0.5"
                    >
                      <Plus className="h-3 w-3" />
                      Log Visit
                    </button>
                  </div>

                  {selectedVetVisits.length === 0 ? (
                    <p className="text-muted-foreground py-2">No vet visits recorded yet.</p>
                  ) : (
                    <ul className="divide-y divide-border/60">
                      {selectedVetVisits.map((visit) => (
                        <li key={visit.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                {getVisitTypeLabel(visit.visitType)}
                              </Badge>
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {visit.visitDate}
                              </span>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => {
                                  setEditingVetVisit(visit);
                                  setVetVisitDialogOpen(true);
                                }}
                                aria-label="Edit vet visit"
                              >
                                <Edit className="h-3 w-3" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/10"
                                onClick={() => setDeletingVetVisit(visit)}
                                aria-label="Delete vet visit"
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>

                          {visit.reason && <p className="font-medium text-foreground">{visit.reason}</p>}

                          {(visit.vetClinic || visit.veterinarian || visit.weight || visit.cost) && (
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                              {visit.vetClinic && (
                                <span className="inline-flex items-center gap-1">
                                  <Stethoscope className="h-3 w-3" />
                                  {visit.vetClinic}
                                </span>
                              )}
                              {visit.veterinarian && (
                                <span className="inline-flex items-center gap-1">
                                  <User className="h-3 w-3" />
                                  {visit.veterinarian}
                                </span>
                              )}
                              {visit.weight && (
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <Scale className="h-3 w-3" />
                                  {formatWeightForDisplay(visit.weight)}
                                </span>
                              )}
                              {visit.cost && (
                                <span className="inline-flex items-center gap-1 font-mono">
                                  <DollarSign className="h-3 w-3" />
                                  {formatForDisplay(visit.cost)}
                                </span>
                              )}
                            </div>
                          )}

                          {visit.diagnosis && (
                            <p>
                              <span className="text-muted-foreground font-medium">Diagnosis: </span>
                              <span className="text-foreground">{visit.diagnosis}</span>
                            </p>
                          )}
                          {visit.treatment && (
                            <p>
                              <span className="text-muted-foreground font-medium">Treatment: </span>
                              <span className="text-foreground">{visit.treatment}</span>
                            </p>
                          )}
                          {visit.prescriptions && (
                            <p className="flex items-start gap-1.5">
                              <Pill className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                              <span>
                                <span className="text-muted-foreground font-medium">Rx: </span>
                                <span className="text-foreground">{visit.prescriptions}</span>
                              </span>
                            </p>
                          )}

                          {visit.vaccinations && visit.vaccinations.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                              <Syringe className="h-3 w-3 text-muted-foreground shrink-0" />
                              {visit.vaccinations.map((vax, idx) => (
                                <Badge key={idx} variant="outline" className="text-[10px] px-1.5 py-0">
                                  {vax}
                                </Badge>
                              ))}
                            </div>
                          )}

                          {visit.notes && (
                            <p className="text-muted-foreground whitespace-pre-wrap pt-0.5">{visit.notes}</p>
                          )}

                          {visit.documentsUrls && visit.documentsUrls.length > 0 && (
                            <div className="flex items-center gap-2 flex-wrap pt-1">
                              <FileText className="h-3 w-3 text-muted-foreground shrink-0" />
                              {visit.documentsUrls.map((url, idx) => (
                                <MediaDocumentLink
                                  key={idx}
                                  href={url}
                                  name={`Doc ${idx + 1}`}
                                  icon={null}
                                  className="text-xs"
                                />
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <PetDialog
        isOpen={petDialogOpen}
        onClose={() => {
          setPetDialogOpen(false);
          setEditingPet(undefined);
        }}
        pet={editingPet}
      />

      {selected && (
        <VetVisitDialog
          isOpen={vetVisitDialogOpen}
          onClose={() => {
            setVetVisitDialogOpen(false);
            setEditingVetVisit(undefined);
          }}
          petId={selected.id}
          vetVisit={editingVetVisit}
        />
      )}

      {archiveTarget && (
        <ArchiveConfirmDialog
          isOpen={!!archiveTarget}
          onClose={() => setArchiveTarget(null)}
          assetType="pet"
          asset={archiveTarget}
          onConfirm={async () => {
            const target = archiveTarget;
            await archivePet(target.id, true);
            if (selectedId === target.id) setSelectedId(null);
            setArchiveTarget(null);
          }}
        />
      )}

      <AlertDialog open={!!deletingVetVisit} onOpenChange={(open) => !open && setDeletingVetVisit(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Vet Visit?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this vet visit record. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteVetVisit}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Pet?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove &quot;{deleteTarget?.name}&quot; and all associated vet visits and records.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingPet}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeletePet}
              disabled={isDeletingPet}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingPet ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
