import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  CalendarPlus,
  Check,
  Copy,
  Edit,
  FileText,
  Home,
  Image,
  Lightbulb,
  Package,
  Plus,
  Receipt,
  Search,
  Shield,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { ApplianceDialog } from '@/components/ApplianceDialog';
import { ArchiveConfirmDialog } from '@/components/ArchiveConfirmDialog';
import { MediaDocumentLink } from '@/components/MediaDisplay';
import { LogHomeMaintenanceDialog } from '@/components/LogHomeMaintenanceDialog';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { OpenRecommendationsCard } from '@/components/maintenance/OpenRecommendationsCard';
import { QuickCompleteButton } from '@/components/maintenance/QuickCompleteButton';
import { sortCompletionsNewestFirst, sortMaintenanceByDueDate } from '@/components/maintenance/maintenanceHelpers';
import { useAppliances, useApplianceActions } from '@/hooks/useAppliances';
import { useMaintenance, formatDueDate, resolveCombinedMaintenanceStatus } from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useMaintenanceRecommendations } from '@/hooks/useMaintenanceRecommendations';
import {
  useWarranties,
  formatWarrantyTimeRemaining,
  isWarrantyExpired,
  isWarrantyExpiringSoon,
} from '@/hooks/useWarranties';
import { useCompanies } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import { ITEM_CATEGORIES, type Appliance, type ItemCategory, type MaintenanceSchedule } from '@/lib/types';

function getCategoryLabel(category?: string): string {
  return ITEM_CATEGORIES.find((c) => c.value === category)?.label ?? 'Appliance';
}

interface DesktopAppliancesWorkspaceProps {
  scrollTarget?: string;
}

export function DesktopAppliancesWorkspace({ scrollTarget }: DesktopAppliancesWorkspaceProps) {
  const { data: appliances = [], isLoading } = useAppliances();
  const { archiveAppliance, deleteAppliance } = useApplianceActions();
  const { data: allMaintenance = [] } = useMaintenance();
  const { data: completions = [] } = useMaintenanceCompletions();
  const { data: openRecommendations } = useMaintenanceRecommendations({ scope: 'home', status: 'open' });
  const { data: allWarranties = [] } = useWarranties();
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ItemCategory>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedSerial, setCopiedSerial] = useState(false);

  // Dialog states
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAppliance, setEditingAppliance] = useState<Appliance | undefined>();
  const [archiveTarget, setArchiveTarget] = useState<Appliance | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Appliance | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [logServiceApplianceId, setLogServiceApplianceId] = useState<string | null>(null);
  const [scheduleApplianceId, setScheduleApplianceId] = useState<string | null>(null);
  const [detailMaintenance, setDetailMaintenance] = useState<{
    maintenance: MaintenanceSchedule;
    initialEditCompletionId?: string | null;
  } | null>(null);
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceSchedule | null>(null);

  const activeAppliances = useMemo(() => appliances.filter((a) => !a.isArchived), [appliances]);
  const archivedAppliances = useMemo(() => appliances.filter((a) => a.isArchived), [appliances]);
  const archiveFiltered = showArchived ? archivedAppliances : activeAppliances;

  const availableRooms = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of archiveFiltered) {
      const room = a.room || 'Uncategorized';
      counts.set(room, (counts.get(room) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort(([a], [b]) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
  }, [archiveFiltered]);

  // Honor scrollTarget="room-<name>" when navigating from Home
  useEffect(() => {
    if (scrollTarget && scrollTarget.startsWith('room-') && !isLoading) {
      const roomName = scrollTarget.replace('room-', '');
      const hasRoom = availableRooms.some(([name]) => name === roomName);
      setRoomFilter(hasRoom ? roomName : 'all');
    }
  }, [scrollTarget, isLoading, availableRooms]);

  const effectiveRoom =
    roomFilter !== 'all' && availableRooms.some(([name]) => name === roomFilter) ? roomFilter : 'all';

  const categoryCounts = useMemo(() => {
    const counts = new Map<ItemCategory, number>();
    for (const a of archiveFiltered) {
      const cat = a.category ?? 'appliance';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return counts;
  }, [archiveFiltered]);

  const showCategoryFilters = categoryCounts.size >= 2;
  const effectiveCategory: 'all' | ItemCategory =
    showCategoryFilters && categoryFilter !== 'all' && categoryCounts.has(categoryFilter)
      ? categoryFilter
      : 'all';

  const filteredAppliances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return archiveFiltered.filter((a) => {
      if (effectiveCategory !== 'all' && (a.category ?? 'appliance') !== effectiveCategory) return false;
      if (effectiveRoom !== 'all' && (a.room || 'Uncategorized') !== effectiveRoom) return false;
      if (!q) return true;
      return [a.model, a.manufacturer, a.modelNumber, a.serialNumber, a.room, a.notes]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q));
    });
  }, [archiveFiltered, effectiveCategory, effectiveRoom, searchQuery]);

  const appliancesByRoom = useMemo(() => {
    const grouped: Record<string, Appliance[]> = {};
    for (const appliance of filteredAppliances) {
      const room = appliance.room || 'Uncategorized';
      if (!grouped[room]) grouped[room] = [];
      grouped[room].push(appliance);
    }
    const sortedRooms = Object.keys(grouped).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
    return { grouped, sortedRooms };
  }, [filteredAppliances]);

  // Flat visible order so auto-selection follows visual order
  const orderedAppliances = useMemo(
    () => appliancesByRoom.sortedRooms.flatMap((room) => appliancesByRoom.grouped[room]),
    [appliancesByRoom],
  );

  // Live selection (auto-select first visible item when current selection is filtered/deleted)
  const selected = useMemo<Appliance | null>(() => {
    if (orderedAppliances.length === 0) return null;
    if (selectedId) {
      const match = orderedAppliances.find((a) => a.id === selectedId);
      if (match) return match;
    }
    return orderedAppliances[0];
  }, [orderedAppliances, selectedId]);

  useEffect(() => {
    setCopiedSerial(false);
  }, [selected?.id]);

  // Per-appliance badge maps
  const maintStatsByAppliance = useMemo(() => {
    const appById = new Map(appliances.map((a) => [a.id, a]));
    const stats = new Map<string, { count: number; overdue: number; dueSoon: number }>();
    for (const m of allMaintenance) {
      if (!m.applianceId || m.isArchived) continue;
      const app = appById.get(m.applianceId);
      const cur = stats.get(m.applianceId) ?? { count: 0, overdue: 0, dueSoon: 0 };
      cur.count += 1;
      if (!m.isLogOnly) {
        const status = resolveCombinedMaintenanceStatus(m, {
          fallbackReferenceDate: app?.purchaseDate,
          completions,
        });
        if (status.overdue) cur.overdue += 1;
        else if (status.dueSoon) cur.dueSoon += 1;
      }
      stats.set(m.applianceId, cur);
    }
    return stats;
  }, [allMaintenance, appliances, completions]);

  const openRecCountByAppliance = useMemo(() => {
    const map = new Map<string, number>();
    for (const rec of openRecommendations) {
      if (rec.appliance?.id) {
        map.set(rec.appliance.id, (map.get(rec.appliance.id) ?? 0) + 1);
      }
    }
    return map;
  }, [openRecommendations]);

  const warrantyStateByAppliance = useMemo(() => {
    const map = new Map<string, 'active' | 'expiring' | 'expired'>();
    for (const w of allWarranties) {
      if (w.isArchived || w.linkedType !== 'appliance' || !w.linkedItemId) continue;
      const prev = map.get(w.linkedItemId);
      if (isWarrantyExpiringSoon(w)) {
        map.set(w.linkedItemId, 'expiring');
      } else if (!isWarrantyExpired(w)) {
        if (prev !== 'expiring') map.set(w.linkedItemId, 'active');
      } else if (!prev) {
        map.set(w.linkedItemId, 'expired');
      }
    }
    return map;
  }, [allWarranties]);

  // Selected appliance derived details
  const selectedMaintenance = useMemo(() => {
    if (!selected) return [];
    const list = allMaintenance.filter((m) => m.applianceId === selected.id && !m.isArchived);
    return sortMaintenanceByDueDate(list, appliances, [], completions);
  }, [selected, allMaintenance, appliances, completions]);

  const selectedRecentCompletions = useMemo(() => {
    if (!selected) return [];
    const maintById = new Map(
      allMaintenance.filter((m) => m.applianceId === selected.id).map((m) => [m.id, m]),
    );
    const filtered = completions.filter((c) => maintById.has(c.maintenanceId));
    return sortCompletionsNewestFirst(filtered)
      .slice(0, 4)
      .map((completion) => ({
        completion,
        maintenance: maintById.get(completion.maintenanceId)!,
      }));
  }, [selected, allMaintenance, completions]);

  const selectedWarranties = useMemo(() => {
    if (!selected) return [];
    return allWarranties.filter(
      (w) => w.linkedType === 'appliance' && w.linkedItemId === selected.id,
    );
  }, [selected, allWarranties]);

  const selectedCompanies = useMemo(() => {
    if (!selected) return [];
    const ids = new Set<string>();
    for (const m of selectedMaintenance) {
      if (m.companyId) ids.add(m.companyId);
    }
    for (const w of selectedWarranties) {
      if (w.companyId) ids.add(w.companyId);
    }
    return companies.filter((c) => ids.has(c.id));
  }, [selected, selectedMaintenance, selectedWarranties, companies]);

  const selectedOpenRecCount = selected ? (openRecCountByAppliance.get(selected.id) ?? 0) : 0;
  const hasFilters = Boolean(searchQuery.trim()) || effectiveRoom !== 'all' || effectiveCategory !== 'all';

  const handleCopySerial = async (serial: string) => {
    try {
      await navigator.clipboard.writeText(serial);
      setCopiedSerial(true);
      toast({ title: 'Copied', description: 'Serial number copied to clipboard.' });
      setTimeout(() => setCopiedSerial(false), 1800);
    } catch {
      toast({
        title: 'Copy failed',
        description: 'Could not copy serial number.',
        variant: 'destructive',
      });
    }
  };

  const handleRestore = async (appliance: Appliance) => {
    setIsRestoring(true);
    try {
      await archiveAppliance(appliance.id, false);
      toast({
        title: 'Item restored',
        description: `"${appliance.model}" has been restored.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to restore item. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteAppliance(deleteTarget.id);
      toast({
        title: 'Item deleted',
        description: `"${deleteTarget.model}" has been deleted.`,
      });
      setDeleteTarget(null);
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete item. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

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
              placeholder="Search items, model, serial..."
              className="h-8 w-56 pl-8 pr-7 text-xs bg-background/60"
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

          {availableRooms.length > 1 && (
            <Select value={effectiveRoom} onValueChange={setRoomFilter}>
              <SelectTrigger className="h-8 w-44 text-xs bg-background/60">
                <SelectValue placeholder="All rooms" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All rooms ({archiveFiltered.length})</SelectItem>
                {availableRooms.map(([room, count]) => (
                  <SelectItem key={room} value={room}>
                    {room} ({count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {showCategoryFilters && (
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                  effectiveCategory === 'all'
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background/50 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted',
                )}
              >
                <span>All</span>
                <span className="font-mono text-[10px] opacity-80">{archiveFiltered.length}</span>
              </button>
              {ITEM_CATEGORIES.filter((cat) => categoryCounts.has(cat.value)).map((cat) => {
                const count = categoryCounts.get(cat.value) ?? 0;
                const active = effectiveCategory === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategoryFilter(cat.value)}
                    className={cn(
                      'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                      active
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background/50 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted',
                    )}
                  >
                    <span>{cat.label}</span>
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
            archivedAppliances.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowArchived(true)}
                className="h-8 text-xs text-muted-foreground"
              >
                <Archive className="h-3.5 w-3.5 mr-1.5" />
                Archived ({archivedAppliances.length})
              </Button>
            )
          )}
          <Button
            size="sm"
            onClick={() => {
              setEditingAppliance(undefined);
              setDialogOpen(true);
            }}
            className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Add Item
          </Button>
        </div>
      </div>

      {/* Box-free 12-col split workspace */}
      <div className="flex-1 grid grid-cols-12 items-stretch min-h-0">
        {/* Left Master List */}
        <div className="col-span-7 border-r border-border bg-card/45 flex flex-col min-w-0 overflow-y-auto">
          {isLoading ? (
            <div className="divide-y divide-border">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="px-6 py-3.5 flex items-center gap-3">
                  <Skeleton className="h-8 w-8 rounded-md shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-32" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
              ))}
            </div>
          ) : orderedAppliances.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-3">
              {showArchived ? (
                <>
                  <Archive className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No archived items.</p>
                  <Button variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                    <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                    Back to Active
                  </Button>
                </>
              ) : hasFilters ? (
                <>
                  <Search className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No items match the current filters.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setRoomFilter('all');
                      setCategoryFilter('all');
                    }}
                  >
                    Clear filters
                  </Button>
                </>
              ) : (
                <>
                  <Package className="h-10 w-10 text-primary/40" />
                  <p className="text-sm text-muted-foreground">
                    No items added yet. Start tracking your appliances, electronics, and home gear.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingAppliance(undefined);
                      setDialogOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Add Your First Item
                  </Button>
                </>
              )}
            </div>
          ) : (
            appliancesByRoom.sortedRooms.map((room) => {
              const items = appliancesByRoom.grouped[room];
              return (
                <div key={room}>
                  <div className="px-6 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Home className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{room}</span>
                    </span>
                    <span className="font-mono text-[11px]">{items.length}</span>
                  </div>
                  <div className="divide-y divide-border border-b border-border/60">
                    {items.map((appliance) => {
                      const isSelected = selected?.id === appliance.id;
                      const maintStats = maintStatsByAppliance.get(appliance.id);
                      const recCount = openRecCountByAppliance.get(appliance.id) ?? 0;
                      const warrantyState = warrantyStateByAppliance.get(appliance.id);
                      const metaParts = [
                        appliance.manufacturer,
                        appliance.purchaseDate ? `Bought ${appliance.purchaseDate}` : undefined,
                      ].filter(Boolean);

                      return (
                        <div
                          key={appliance.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedId(appliance.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedId(appliance.id);
                            }
                          }}
                          className={cn(
                            'px-6 py-3 flex items-center gap-3 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring border-l-2 border-l-transparent',
                            isSelected && 'bg-primary/10 hover:bg-primary/10 border-l-primary',
                          )}
                        >
                          <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                            <Package className="h-4 w-4 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium text-foreground truncate">
                                {appliance.model}
                              </p>
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal shrink-0">
                                {getCategoryLabel(appliance.category)}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 flex-wrap">
                              {metaParts.length > 0 && (
                                <span className="truncate">{metaParts.join(' · ')}</span>
                              )}
                              {appliance.modelNumber && (
                                <span className="font-mono text-[11px] bg-muted/70 px-1.5 py-0 rounded text-foreground/80">
                                  {appliance.modelNumber}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            {maintStats && maintStats.overdue > 0 && (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                                {maintStats.overdue} overdue
                              </Badge>
                            )}
                            {maintStats && maintStats.overdue === 0 && maintStats.dueSoon > 0 && (
                              <Badge className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200">
                                {maintStats.dueSoon} due soon
                              </Badge>
                            )}
                            {recCount > 0 && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 gap-0.5 border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                              >
                                <Lightbulb className="h-2.5 w-2.5" />
                                {recCount}
                              </Badge>
                            )}
                            {warrantyState === 'expiring' && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 gap-0.5 border-amber-300 text-amber-700 dark:text-amber-300"
                              >
                                <Shield className="h-2.5 w-2.5" />
                                Expiring
                              </Badge>
                            )}
                            {warrantyState === 'active' && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 gap-0.5 border-green-600/30 text-green-700 dark:text-green-400"
                              >
                                <Shield className="h-2.5 w-2.5" />
                                Warranty
                              </Badge>
                            )}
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
        <aside className="col-span-5 bg-background/35 flex flex-col min-w-0">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-2 text-muted-foreground">
              <Package className="h-8 w-8 opacity-40" />
              <p className="text-sm">Select an item to inspect specs, maintenance, and warranties.</p>
            </div>
          ) : (
            <>
              {/* Inspector Header */}
              <div className="px-6 py-4 border-b border-border bg-card/60 space-y-3 shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                        {getCategoryLabel(selected.category)}
                      </Badge>
                      {selected.room && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0 gap-1">
                          <Home className="h-2.5 w-2.5" />
                          {selected.room}
                        </Badge>
                      )}
                      {selected.isArchived && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                          Archived
                        </Badge>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-foreground leading-snug break-words">
                      {selected.model}
                    </h2>
                    {selected.manufacturer && (
                      <p className="text-xs text-muted-foreground">{selected.manufacturer}</p>
                    )}
                  </div>
                  <Link
                    to={`/asset/appliance/${encodeURIComponent(selected.id)}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0"
                  >
                    Full Page
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingAppliance(selected);
                      setDialogOpen(true);
                    }}
                    className="h-7 text-xs gap-1"
                  >
                    <Edit className="h-3 w-3" />
                    Edit
                  </Button>
                  {!selected.isArchived && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => setLogServiceApplianceId(selected.id)}
                        className="h-7 text-xs gap-1"
                      >
                        <Wrench className="h-3 w-3" />
                        Log Service
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setScheduleApplianceId(selected.id)}
                        className="h-7 text-xs gap-1"
                      >
                        <CalendarPlus className="h-3 w-3" />
                        Schedule
                      </Button>
                    </>
                  )}
                  {selected.isArchived ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isRestoring}
                      onClick={() => void handleRestore(selected)}
                      className="h-7 text-xs gap-1"
                    >
                      <ArchiveRestore className="h-3 w-3" />
                      {isRestoring ? 'Restoring...' : 'Restore'}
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
                {/* Key Specs */}
                <section className="px-6 py-4 space-y-3 text-xs">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Key Specs
                  </h3>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    {selected.room && (
                      <div>
                        <dt className="text-muted-foreground">Room</dt>
                        <dd className="text-foreground font-medium mt-0.5">{selected.room}</dd>
                      </div>
                    )}
                    {selected.manufacturer && (
                      <div>
                        <dt className="text-muted-foreground">Manufacturer</dt>
                        <dd className="text-foreground font-medium mt-0.5">{selected.manufacturer}</dd>
                      </div>
                    )}
                    {selected.modelNumber && (
                      <div>
                        <dt className="text-muted-foreground">Model #</dt>
                        <dd className="font-mono text-foreground font-medium mt-0.5 break-all">
                          {selected.modelNumber}
                        </dd>
                      </div>
                    )}
                    {selected.serialNumber && (
                      <div className="col-span-2">
                        <dt className="text-muted-foreground">Serial #</dt>
                        <dd className="flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-foreground font-medium break-all">
                            {selected.serialNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopySerial(selected.serialNumber!)}
                            aria-label="Copy serial number"
                            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                          >
                            {copiedSerial ? (
                              <Check className="h-3.5 w-3.5 text-green-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </dd>
                      </div>
                    )}
                    {selected.purchaseDate && (
                      <div>
                        <dt className="text-muted-foreground">Purchase Date</dt>
                        <dd className="font-mono text-foreground font-medium mt-0.5">
                          {selected.purchaseDate}
                        </dd>
                      </div>
                    )}
                    {selected.price && (
                      <div>
                        <dt className="text-muted-foreground">Purchase Price</dt>
                        <dd className="font-mono text-foreground font-medium mt-0.5">
                          {formatForDisplay(selected.price)}
                        </dd>
                      </div>
                    )}
                  </dl>
                  {selected.notes && (
                    <div className="pt-2 border-t border-border/60">
                      <p className="text-muted-foreground mb-0.5">Notes</p>
                      <p className="text-foreground whitespace-pre-wrap">{selected.notes}</p>
                    </div>
                  )}
                </section>

                {/* Documents */}
                {(selected.receiptUrl || selected.manualUrl) && (
                  <section className="px-6 py-4 space-y-2.5 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Documents
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selected.receiptUrl && (
                        <MediaDocumentLink
                          href={selected.receiptUrl}
                          showIcon={false}
                          className="flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-muted/50 transition-colors text-foreground"
                        >
                          <Image className="h-4 w-4 text-primary shrink-0" />
                          <span>View Receipt</span>
                        </MediaDocumentLink>
                      )}
                      {selected.manualUrl && (
                        <MediaDocumentLink
                          href={selected.manualUrl}
                          showIcon={false}
                          className="flex items-center gap-2 px-3 py-2 rounded-md border border-border hover:bg-muted/50 transition-colors text-foreground"
                        >
                          <FileText className="h-4 w-4 text-primary shrink-0" />
                          <span>View Manual</span>
                        </MediaDocumentLink>
                      )}
                    </div>
                  </section>
                )}

                {/* Open Recommendations */}
                {selectedOpenRecCount > 0 && (
                  <section className="px-6 py-4">
                    <OpenRecommendationsCard applianceId={selected.id} compact />
                  </section>
                )}

                {/* Maintenance Schedules & Recent Completions */}
                <section className="px-6 py-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Maintenance ({selectedMaintenance.length})
                    </h3>
                    <Link
                      to={`/appliance/${encodeURIComponent(selected.id)}/maintenance`}
                      className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-0.5"
                    >
                      Manage All
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </div>

                  {selectedMaintenance.length === 0 ? (
                    <p className="text-muted-foreground">No maintenance schedules yet.</p>
                  ) : (
                    <div className="divide-y divide-border/50">
                      {selectedMaintenance.map((sched) => {
                        const status = resolveCombinedMaintenanceStatus(sched, {
                          fallbackReferenceDate: selected.purchaseDate,
                          completions,
                        });
                        return (
                          <div
                            key={sched.id}
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              setDetailMaintenance({ maintenance: sched, initialEditCompletionId: null })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setDetailMaintenance({ maintenance: sched, initialEditCompletionId: null });
                              }
                            }}
                            className="py-2 first:pt-0 last:pb-0 flex items-center gap-2.5 cursor-pointer hover:opacity-85"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-foreground truncate">{sched.description}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {sched.isLogOnly || !sched.frequency || !sched.frequencyUnit
                                  ? 'Log only'
                                  : `Every ${sched.frequency} ${sched.frequencyUnit}`}
                                {status.nextDue && !sched.isLogOnly && ` · ${formatDueDate(status.nextDue)}`}
                              </p>
                            </div>
                            {status.overdue && (
                              <Badge variant="destructive" className="text-[10px] px-1.5 py-0 shrink-0">
                                Overdue
                              </Badge>
                            )}
                            {!status.overdue && status.dueSoon && (
                              <Badge className="text-[10px] px-1.5 py-0 bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200 shrink-0">
                                Due Soon
                              </Badge>
                            )}
                            {!sched.isLogOnly && !sched.isArchived && (
                              <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                                <QuickCompleteButton
                                  maintenance={sched}
                                  lastCompletion={status.lastCompletion}
                                  compact
                                  className="h-7 w-7"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {selectedRecentCompletions.length > 0 && (
                    <div className="pt-3 border-t border-border/60 space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Recent Service History
                      </p>
                      <div className="divide-y divide-border/50">
                        {selectedRecentCompletions.map(({ completion, maintenance: maint }) => (
                          <div
                            key={completion.id}
                            className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setDetailMaintenance({
                                  maintenance: maint,
                                  initialEditCompletionId: completion.id,
                                })
                              }
                              className="min-w-0 flex-1 text-left hover:opacity-80"
                            >
                              <p className="font-medium text-foreground truncate">{maint.description}</p>
                              <p className="text-[11px] text-muted-foreground font-mono">
                                {completion.completedDate}
                                {completion.cost
                                  ? ` · ${formatForDisplay(completion.cost, completion.currency)}`
                                  : ''}
                              </p>
                            </button>
                            {completion.receiptUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailMaintenance({
                                    maintenance: maint,
                                    initialEditCompletionId: completion.id,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-green-600/30 bg-green-50/70 text-green-700 dark:bg-green-950/30 dark:text-green-400 text-[10px] font-medium shrink-0 hover:opacity-85"
                              >
                                <Receipt className="h-3 w-3" />
                                Receipt
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setDetailMaintenance({
                                    maintenance: maint,
                                    initialEditCompletionId: completion.id,
                                  })
                                }
                                className="text-[11px] font-medium text-primary hover:underline shrink-0"
                              >
                                + Add receipt
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                {/* Warranties & Service Providers */}
                {(selectedWarranties.length > 0 || selectedCompanies.length > 0) && (
                  <section className="px-6 py-4 space-y-3 text-xs">
                    {selectedWarranties.length > 0 && (
                      <div className="space-y-2">
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Warranties ({selectedWarranties.length})
                        </h3>
                        <div className="divide-y divide-border/50">
                          {selectedWarranties.map((w) => {
                            const expired = isWarrantyExpired(w);
                            const expiring = isWarrantyExpiringSoon(w);
                            return (
                              <Link
                                key={w.id}
                                to={`/asset/warranty/${encodeURIComponent(w.id)}`}
                                className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 hover:text-primary"
                              >
                                <span className="flex items-center gap-1.5 min-w-0 font-medium">
                                  <Shield className="h-3.5 w-3.5 text-primary shrink-0" />
                                  <span className="truncate">{w.name}</span>
                                </span>
                                <span
                                  className={cn(
                                    'font-mono text-[11px] shrink-0',
                                    expired
                                      ? 'text-destructive'
                                      : expiring
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-muted-foreground',
                                  )}
                                >
                                  {formatWarrantyTimeRemaining(w)}
                                </span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {selectedCompanies.length > 0 && (
                      <div className={cn('space-y-2', selectedWarranties.length > 0 && 'pt-3 border-t border-border/60')}>
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Service Providers ({selectedCompanies.length})
                        </h3>
                        <div className="divide-y divide-border/50">
                          {selectedCompanies.map((c) => (
                            <Link
                              key={c.id}
                              to={`/asset/company/${encodeURIComponent(c.id)}`}
                              className="py-1.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 hover:text-primary"
                            >
                              <span className="flex items-center gap-1.5 min-w-0 font-medium">
                                <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                                <span className="truncate">{c.name}</span>
                              </span>
                              <span className="text-[11px] text-muted-foreground shrink-0">
                                {c.phone || c.serviceType}
                              </span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Dialogs */}
      <ApplianceDialog
        isOpen={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingAppliance(undefined);
        }}
        appliance={editingAppliance}
      />

      {archiveTarget && (
        <ArchiveConfirmDialog
          isOpen
          onClose={() => setArchiveTarget(null)}
          assetType="appliance"
          asset={archiveTarget}
          onConfirm={async () => {
            await archiveAppliance(archiveTarget.id, true);
            setArchiveTarget(null);
          }}
        />
      )}

      {logServiceApplianceId && (
        <LogHomeMaintenanceDialog
          isOpen
          onClose={() => setLogServiceApplianceId(null)}
          preselectedApplianceId={logServiceApplianceId}
        />
      )}

      {scheduleApplianceId && (
        <MaintenanceDialog
          isOpen
          onClose={() => setScheduleApplianceId(null)}
          mode="appliance"
          preselectedApplianceId={scheduleApplianceId}
        />
      )}

      {detailMaintenance && (
        <MaintenanceDetailDialog
          isOpen
          onClose={() => setDetailMaintenance(null)}
          maintenance={detailMaintenance.maintenance}
          initialEditCompletionId={detailMaintenance.initialEditCompletionId ?? null}
          onEdit={() => {
            const target = detailMaintenance.maintenance;
            setDetailMaintenance(null);
            setEditingMaintenance(target);
          }}
        />
      )}

      {editingMaintenance && (
        <MaintenanceDialog
          isOpen
          onClose={() => setEditingMaintenance(null)}
          maintenance={editingMaintenance}
          mode={editingMaintenance.vehicleId ? 'vehicle' : 'appliance'}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Item?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete "{deleteTarget?.model}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
