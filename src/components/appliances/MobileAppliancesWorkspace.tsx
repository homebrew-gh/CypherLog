/**
 * MobileAppliancesWorkspace - Full-page-scroll hairline directory for "My Stuff" (< 1024px)
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Home,
  Lightbulb,
  Package,
  Plus,
  Search,
  Shield,
  Wrench,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApplianceDialog } from '@/components/ApplianceDialog';
import { useAppliances } from '@/hooks/useAppliances';
import { resolveCombinedMaintenanceStatus, useMaintenance } from '@/hooks/useMaintenance';
import { useMaintenanceCompletions } from '@/hooks/useMaintenanceCompletions';
import { useMaintenanceRecommendations } from '@/hooks/useMaintenanceRecommendations';
import { isWarrantyExpired, isWarrantyExpiringSoon, useWarranties } from '@/hooks/useWarranties';
import { cn } from '@/lib/utils';
import { ITEM_CATEGORIES, type Appliance, type ItemCategory } from '@/lib/types';

function getCategoryLabel(category?: string): string {
  return ITEM_CATEGORIES.find((c) => c.value === category)?.label ?? 'Appliance';
}

interface MobileAppliancesWorkspaceProps {
  scrollTarget?: string;
}

export function MobileAppliancesWorkspace({ scrollTarget }: MobileAppliancesWorkspaceProps) {
  const { data: appliances = [], isLoading } = useAppliances();
  const { data: allMaintenance = [] } = useMaintenance();
  const { data: completions = [] } = useMaintenanceCompletions();
  const { data: openRecommendations } = useMaintenanceRecommendations({ scope: 'home', status: 'open' });
  const { data: allWarranties = [] } = useWarranties();

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ItemCategory>('all');
  const [collapsedRooms, setCollapsedRooms] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);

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
      if (hasRoom) {
        setCollapsedRooms((prev) => {
          if (!prev.has(roomName)) return prev;
          const next = new Set(prev);
          next.delete(roomName);
          return next;
        });
      }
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

  const toggleRoom = (room: string) => {
    setCollapsedRooms((prev) => {
      const next = new Set(prev);
      if (next.has(room)) next.delete(room);
      else next.add(room);
      return next;
    });
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || effectiveRoom !== 'all' || effectiveCategory !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setRoomFilter('all');
    setCategoryFilter('all');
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
              placeholder="Search items, brand, model, serial..."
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

          {(archivedAppliances.length > 0 || showArchived) && (
            <Button
              type="button"
              variant={showArchived ? 'outline' : 'ghost'}
              size="sm"
              onClick={() => setShowArchived((prev) => !prev)}
              className={cn(
                'h-8 px-2 text-xs shrink-0 gap-1',
                !showArchived && 'text-muted-foreground',
              )}
              aria-label={showArchived ? 'Back to active items' : 'Show archived items'}
            >
              {showArchived ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Active</span>
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  <span className="font-mono">{archivedAppliances.length}</span>
                </>
              )}
            </Button>
          )}

          {!showArchived && (
            <Button
              type="button"
              size="sm"
              onClick={() => setDialogOpen(true)}
              className="h-8 px-2.5 text-xs gap-1 shrink-0 bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </Button>
          )}
        </div>

        {/* Room filter chips */}
        {!isLoading && availableRooms.length >= 2 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
            <button
              type="button"
              onClick={() => setRoomFilter('all')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                effectiveRoom === 'all'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background/60 text-muted-foreground border-border/60',
              )}
            >
              <span>All Rooms</span>
              <span className="font-mono text-[10px] opacity-80">{archiveFiltered.length}</span>
            </button>
            {availableRooms.map(([room, count]) => {
              const active = effectiveRoom === room;
              return (
                <button
                  key={room}
                  type="button"
                  onClick={() => setRoomFilter(room)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                    active
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background/60 text-muted-foreground border-border/60',
                  )}
                >
                  <Home className="h-3 w-3" />
                  <span>{room}</span>
                  <span className="font-mono text-[10px] opacity-80">{count}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Category filter chips */}
        {!isLoading && showCategoryFilters && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors shrink-0 whitespace-nowrap',
                effectiveCategory === 'all'
                  ? 'bg-foreground text-background border-foreground'
                  : 'bg-background/60 text-muted-foreground border-border/60',
              )}
            >
              <span>All Types</span>
              <span className="font-mono text-[10px] opacity-80">{archiveFiltered.length}</span>
            </button>
            {ITEM_CATEGORIES.filter((cat) => categoryCounts.has(cat.value)).map((cat) => {
              const active = effectiveCategory === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategoryFilter(cat.value)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors shrink-0 whitespace-nowrap',
                    active
                      ? 'bg-foreground text-background border-foreground'
                      : 'bg-background/60 text-muted-foreground border-border/60',
                  )}
                >
                  <span>{cat.label}</span>
                  <span className="font-mono text-[10px] opacity-80">
                    {categoryCounts.get(cat.value) ?? 0}
                  </span>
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
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="px-3 py-3 flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-4 w-4 shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredAppliances.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            {hasActiveFilters ? (
              <>
                <Search className="h-10 w-10 text-muted-foreground/35 mx-auto" />
                <p className="text-sm text-muted-foreground">No items match your filters.</p>
                <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              </>
            ) : showArchived ? (
              <>
                <Archive className="h-10 w-10 text-muted-foreground/35 mx-auto" />
                <p className="text-sm text-muted-foreground">No archived items.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Back to My Stuff
                </Button>
              </>
            ) : (
              <>
                <Package className="h-10 w-10 text-primary/35 mx-auto" />
                <p className="text-sm text-muted-foreground">
                  No items yet. Track your appliances, electronics, and home gear by room.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDialogOpen(true)}
                  className="border-primary/30 hover:bg-primary/10"
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  Add an item
                </Button>
              </>
            )}
          </div>
        ) : (
          <div>
            {appliancesByRoom.sortedRooms.map((room, groupIdx) => {
              const items = appliancesByRoom.grouped[room];
              const isCollapsed = collapsedRooms.has(room);
              return (
                <div key={room}>
                  <button
                    type="button"
                    onClick={() => toggleRoom(room)}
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
                    <Home className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                      {room}
                    </span>
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                      {items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-border/70">
                      {items.map((appliance) => {
                        const maintStats = maintStatsByAppliance.get(appliance.id);
                        const recCount = openRecCountByAppliance.get(appliance.id) ?? 0;
                        const warrantyState = warrantyStateByAppliance.get(appliance.id);
                        const subtitle =
                          [appliance.manufacturer, appliance.modelNumber]
                            .filter(Boolean)
                            .join(' · ') ||
                          (appliance.purchaseDate ? `Purchased ${appliance.purchaseDate}` : '');
                        const hasBadges =
                          Boolean(maintStats?.overdue) ||
                          Boolean(maintStats?.dueSoon) ||
                          recCount > 0 ||
                          Boolean(warrantyState);

                        return (
                          <Link
                            key={appliance.id}
                            to={`/asset/appliance/${encodeURIComponent(appliance.id)}`}
                            className="flex items-center gap-3 px-3 py-3 hover:bg-primary/5 active:bg-primary/10 transition-colors min-w-0"
                          >
                            <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                              <Package className="h-4 w-4 text-primary" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-sm font-medium text-foreground truncate">
                                  {appliance.model}
                                </span>
                                {appliance.category && appliance.category !== 'appliance' && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0 font-normal shrink-0"
                                  >
                                    {getCategoryLabel(appliance.category)}
                                  </Badge>
                                )}
                              </div>
                              {subtitle && (
                                <p className="text-xs text-muted-foreground truncate mt-0.5">
                                  {subtitle}
                                </p>
                              )}
                              {hasBadges && (
                                <div className="flex items-center gap-1 flex-wrap mt-1.5">
                                  {maintStats && maintStats.overdue > 0 && (
                                    <Badge variant="destructive" className="text-[10px] px-1.5 py-0 gap-1">
                                      <Wrench className="h-2.5 w-2.5" />
                                      {maintStats.overdue} overdue
                                    </Badge>
                                  )}
                                  {maintStats && maintStats.overdue === 0 && maintStats.dueSoon > 0 && (
                                    <Badge
                                      variant="secondary"
                                      className="text-[10px] px-1.5 py-0 gap-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                    >
                                      <Wrench className="h-2.5 w-2.5" />
                                      {maintStats.dueSoon} due soon
                                    </Badge>
                                  )}
                                  {recCount > 0 && (
                                    <Badge
                                      variant="secondary"
                                      className="text-[10px] px-1.5 py-0 gap-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                    >
                                      <Lightbulb className="h-2.5 w-2.5" />
                                      {recCount} rec{recCount === 1 ? '' : 's'}
                                    </Badge>
                                  )}
                                  {warrantyState === 'expiring' && (
                                    <Badge
                                      variant="secondary"
                                      className="text-[10px] px-1.5 py-0 gap-1 bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                                    >
                                      <Shield className="h-2.5 w-2.5" />
                                      Warranty expiring
                                    </Badge>
                                  )}
                                  {warrantyState === 'active' && (
                                    <Badge
                                      variant="secondary"
                                      className="text-[10px] px-1.5 py-0 gap-1 bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                                    >
                                      <Shield className="h-2.5 w-2.5" />
                                      Warranty
                                    </Badge>
                                  )}
                                  {warrantyState === 'expired' && (
                                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 gap-1 text-muted-foreground">
                                      <Shield className="h-2.5 w-2.5" />
                                      Warranty expired
                                    </Badge>
                                  )}
                                </div>
                              )}
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground/60 shrink-0" />
                          </Link>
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

      <ApplianceDialog isOpen={dialogOpen} onClose={() => setDialogOpen(false)} />
    </section>
  );
}
