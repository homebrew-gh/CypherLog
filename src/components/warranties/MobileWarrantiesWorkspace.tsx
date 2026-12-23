/**
 * MobileWarrantiesWorkspace - Full-page-scroll hairline directory for Warranties (< 1024px)
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  BadgeCheck,
  Calendar,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Home,
  Infinity as InfinityIcon,
  Package,
  Plus,
  Search,
  Shield,
  ShieldPlus,
  Tag,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { WarrantyDialog } from '@/components/WarrantyDialog';
import {
  formatWarrantyTimeRemaining,
  isWarrantyExpired,
  isWarrantyExpiringSoon,
  useWarranties,
} from '@/hooks/useWarranties';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { useCompanies } from '@/hooks/useCompanies';
import { cn } from '@/lib/utils';
import type { Warranty } from '@/lib/types';

type WarrantyStatusFilter = 'all' | 'expiring' | 'expired' | 'active' | 'lifetime';

function getWarrantyIcon(warranty: Warranty) {
  if (warranty.linkedType === 'appliance') return Package;
  if (warranty.linkedType === 'vehicle') return Car;
  if (warranty.linkedType === 'home_feature') return Home;
  if (warranty.linkedType === 'custom') return Tag;

  const type = warranty.warrantyType.toLowerCase();
  if (type.includes('auto') || type.includes('vehicle')) return Car;
  if (type.includes('appliance') || type.includes('electronics') || type.includes('tool')) return Package;
  if (type.includes('furniture') || type.includes('outdoor') || type.includes('home')) return Home;
  return Shield;
}

function getWarrantyStatusKey(warranty: Warranty): Exclude<WarrantyStatusFilter, 'all'> {
  if (isWarrantyExpired(warranty)) return 'expired';
  if (warranty.isLifetime) return 'lifetime';
  if (isWarrantyExpiringSoon(warranty)) return 'expiring';
  return 'active';
}

interface MobileWarrantiesWorkspaceProps {
  scrollTarget?: string;
}

export function MobileWarrantiesWorkspace({ scrollTarget }: MobileWarrantiesWorkspaceProps) {
  const { data: warranties = [], isLoading } = useWarranties();
  const { data: appliances = [] } = useAppliances();
  const { data: vehicles = [] } = useVehicles();
  const { data: companies = [] } = useCompanies();

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<WarrantyStatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [collapsedTypes, setCollapsedTypes] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);

  const applianceById = useMemo(() => new Map(appliances.map((a) => [a.id, a])), [appliances]);
  const vehicleById = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const companyById = useMemo(() => new Map(companies.map((c) => [c.id, c])), [companies]);

  const activeWarranties = useMemo(() => warranties.filter((w) => !w.isArchived), [warranties]);
  const archivedWarranties = useMemo(() => warranties.filter((w) => w.isArchived), [warranties]);
  const archiveFiltered = showArchived ? archivedWarranties : activeWarranties;

  const getLinkedItemName = useMemo(
    () => (warranty: Warranty): string | null => {
      if (warranty.linkedType === 'appliance' && warranty.linkedItemId) {
        return applianceById.get(warranty.linkedItemId)?.model || warranty.linkedItemName || null;
      }
      if (warranty.linkedType === 'vehicle' && warranty.linkedItemId) {
        return vehicleById.get(warranty.linkedItemId)?.name || warranty.linkedItemName || null;
      }
      if (warranty.linkedType === 'home_feature' || warranty.linkedType === 'custom') {
        return warranty.linkedItemName || null;
      }
      return null;
    },
    [applianceById, vehicleById],
  );

  const getCompanyName = useMemo(
    () => (warranty: Warranty): string | undefined => {
      if (warranty.companyId) {
        return companyById.get(warranty.companyId)?.name || warranty.companyName;
      }
      return warranty.companyName;
    },
    [companyById],
  );

  const availableTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const w of archiveFiltered) {
      const type = w.warrantyType || 'Uncategorized';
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

  const statusCounts = useMemo(() => {
    const counts: Record<Exclude<WarrantyStatusFilter, 'all'>, number> = {
      expiring: 0,
      expired: 0,
      active: 0,
      lifetime: 0,
    };
    for (const w of activeWarranties) {
      counts[getWarrantyStatusKey(w)] += 1;
    }
    return counts;
  }, [activeWarranties]);

  const statusChips = useMemo<{ id: WarrantyStatusFilter; label: string; count: number }[]>(() => {
    const nonZero: { id: WarrantyStatusFilter; label: string; count: number }[] = [
      { id: 'expiring' as const, label: 'Expiring Soon', count: statusCounts.expiring },
      { id: 'expired' as const, label: 'Expired', count: statusCounts.expired },
      { id: 'active' as const, label: 'Active', count: statusCounts.active },
      { id: 'lifetime' as const, label: 'Lifetime', count: statusCounts.lifetime },
    ].filter((chip) => chip.count > 0);
    if (nonZero.length <= 1) return [];
    return [{ id: 'all', label: 'All', count: activeWarranties.length }, ...nonZero];
  }, [activeWarranties.length, statusCounts]);

  const effectiveStatus: WarrantyStatusFilter =
    !showArchived && statusFilter !== 'all' && statusCounts[statusFilter] > 0 ? statusFilter : 'all';

  const filteredWarranties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return archiveFiltered.filter((w) => {
      if (effectiveType !== 'all' && (w.warrantyType || 'Uncategorized') !== effectiveType) return false;
      if (!showArchived && effectiveStatus !== 'all' && getWarrantyStatusKey(w) !== effectiveStatus) return false;
      if (!q) return true;
      return [
        w.name,
        w.warrantyType,
        getLinkedItemName(w),
        getCompanyName(w),
        w.description,
        w.registrationNumber,
        w.notes,
      ]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q));
    });
  }, [archiveFiltered, effectiveType, effectiveStatus, showArchived, searchQuery, getLinkedItemName, getCompanyName]);

  const warrantiesByType = useMemo(() => {
    const grouped: Record<string, Warranty[]> = {};
    for (const warranty of filteredWarranties) {
      const type = warranty.warrantyType || 'Uncategorized';
      if (!grouped[type]) grouped[type] = [];
      grouped[type].push(warranty);
    }
    const sortedTypes = Object.keys(grouped).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
    return { grouped, sortedTypes };
  }, [filteredWarranties]);

  const toggleType = (type: string) => {
    setCollapsedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || effectiveStatus !== 'all' || effectiveType !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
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
              placeholder="Search warranties, item, provider..."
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

          {(archivedWarranties.length > 0 || showArchived) && (
            <Button
              type="button"
              variant={showArchived ? 'outline' : 'ghost'}
              size="sm"
              onClick={() => setShowArchived((prev) => !prev)}
              className={cn(
                'h-8 px-2 text-xs shrink-0 gap-1',
                !showArchived && 'text-muted-foreground',
              )}
              aria-label={showArchived ? 'Back to active warranties' : 'Show archived warranties'}
            >
              {showArchived ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Active</span>
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  <span className="font-mono">{archivedWarranties.length}</span>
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

        {/* Status chips */}
        {!isLoading && !showArchived && statusChips.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
            {statusChips.map((chip) => {
              const active = effectiveStatus === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setStatusFilter(chip.id)}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                    active
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background/60 text-muted-foreground border-border/60',
                  )}
                >
                  <span>{chip.label}</span>
                  <span className="font-mono text-[10px] opacity-80">{chip.count}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Type filter chips */}
        {!isLoading && availableTypes.length >= 2 && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors shrink-0 whitespace-nowrap',
                effectiveType === 'all'
                  ? 'bg-foreground text-background border-foreground'
                  : 'bg-background/60 text-muted-foreground border-border/60',
              )}
            >
              <span>All Types</span>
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
                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors shrink-0 whitespace-nowrap',
                    active
                      ? 'bg-foreground text-background border-foreground'
                      : 'bg-background/60 text-muted-foreground border-border/60',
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

      {/* Full-page-scroll hairline directory */}
      <div className="flex-1 bg-card/45">
        {isLoading ? (
          <div className="divide-y divide-border/70">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="px-3 py-3 flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-32" />
                </div>
                <Skeleton className="h-4 w-4 shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredWarranties.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            {hasActiveFilters ? (
              <>
                <Search className="h-10 w-10 text-muted-foreground/35 mx-auto" />
                <p className="text-sm text-muted-foreground">No warranties match your current filter.</p>
                <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              </>
            ) : showArchived ? (
              <>
                <Archive className="h-10 w-10 text-muted-foreground/35 mx-auto" />
                <p className="text-sm text-muted-foreground">No archived warranties.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Back to Warranties
                </Button>
              </>
            ) : (
              <>
                <Shield className="h-10 w-10 text-primary/35 mx-auto" />
                <p className="text-sm text-muted-foreground">
                  Store warranty documents, track expiration dates, and never miss a coverage deadline again.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDialogOpen(true)}
                  className="border-primary/30 hover:bg-primary/10"
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  Add Your First Warranty
                </Button>
              </>
            )}
          </div>
        ) : (
          <div>
            {warrantiesByType.sortedTypes.map((type, groupIdx) => {
              const items = warrantiesByType.grouped[type];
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
                    <Shield className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                      {type}
                    </span>
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                      {items.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-border/70">
                      {items.map((warranty) => {
                        const WarrantyIcon = getWarrantyIcon(warranty);
                        const statusKey = getWarrantyStatusKey(warranty);
                        const expired = statusKey === 'expired';
                        const expiringSoon = statusKey === 'expiring';
                        const linkedName = getLinkedItemName(warranty);
                        const companyName = getCompanyName(warranty);
                        const subtitle = [linkedName, companyName].filter(Boolean).join(' · ');
                        const timeRemaining = formatWarrantyTimeRemaining(warranty);

                        return (
                          <Link
                            key={warranty.id}
                            to={`/asset/warranty/${encodeURIComponent(warranty.id)}`}
                            className="flex items-center gap-3 px-3 py-3 hover:bg-primary/5 active:bg-primary/10 transition-colors min-w-0"
                          >
                            <div
                              className={cn(
                                'h-9 w-9 rounded-lg flex items-center justify-center shrink-0',
                                statusKey === 'expired'
                                  ? 'bg-destructive/10 text-destructive'
                                  : statusKey === 'lifetime'
                                    ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                                    : statusKey === 'expiring'
                                      ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400'
                                      : 'bg-primary/10 text-primary',
                              )}
                            >
                              <WarrantyIcon className="h-4 w-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={cn(
                                    'text-sm font-medium truncate',
                                    expired ? 'text-muted-foreground line-through' : 'text-foreground',
                                  )}
                                >
                                  {warranty.name}
                                </span>
                                {statusKey === 'expired' ? (
                                  <Badge variant="destructive" className="text-[10px] px-1.5 py-0 shrink-0 gap-0.5">
                                    <AlertTriangle className="h-2.5 w-2.5" />
                                    Expired
                                  </Badge>
                                ) : statusKey === 'lifetime' ? (
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] px-1.5 py-0 shrink-0 gap-0.5 bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                                  >
                                    <InfinityIcon className="h-2.5 w-2.5" />
                                    Lifetime
                                  </Badge>
                                ) : statusKey === 'expiring' ? (
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] px-1.5 py-0 shrink-0 gap-0.5 bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200"
                                  >
                                    <Clock className="h-2.5 w-2.5" />
                                    Expiring
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] px-1.5 py-0 shrink-0 gap-0.5 bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                                  >
                                    <CheckCircle2 className="h-2.5 w-2.5" />
                                    Active
                                  </Badge>
                                )}
                              </div>
                              {subtitle && (
                                <p className="text-xs text-muted-foreground truncate mt-0.5">
                                  {subtitle}
                                </p>
                              )}
                              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                <span
                                  className={cn(
                                    'text-[11px] inline-flex items-center gap-1',
                                    expired
                                      ? 'text-destructive'
                                      : warranty.isLifetime
                                        ? 'text-blue-600 dark:text-blue-400'
                                        : expiringSoon
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : 'text-muted-foreground',
                                  )}
                                >
                                  <Calendar className="h-3 w-3 shrink-0" />
                                  {timeRemaining}
                                </span>
                                {warranty.hasExtendedWarranty && (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 gap-0.5 font-normal">
                                    <ShieldPlus className="h-2.5 w-2.5" />
                                    Extended
                                  </Badge>
                                )}
                                {warranty.isRegistered && (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0 gap-0.5 font-normal text-green-700 dark:text-green-400 border-green-300 dark:border-green-800">
                                    <BadgeCheck className="h-2.5 w-2.5" />
                                    Registered
                                  </Badge>
                                )}
                              </div>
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

      <WarrantyDialog isOpen={dialogOpen} onClose={() => setDialogOpen(false)} />
    </section>
  );
}
