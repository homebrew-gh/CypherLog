import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Building,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit,
  FileText,
  Home,
  Image,
  Infinity as InfinityIcon,
  Package,
  Phone,
  Plus,
  Search,
  Shield,
  ShieldPlus,
  Tag,
  Trash2,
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
import { BlossomDocumentLink } from '@/components/BlossomMedia';
import { WarrantyDialog } from '@/components/WarrantyDialog';
import {
  useWarranties,
  useWarrantyActions,
  isWarrantyExpired,
  isWarrantyExpiringSoon,
  formatWarrantyTimeRemaining,
} from '@/hooks/useWarranties';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { useCompanies } from '@/hooks/useCompanies';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import type { Warranty } from '@/lib/types';

type WarrantyStatusFilter = 'all' | 'active' | 'expiring' | 'expired' | 'lifetime';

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

function WarrantyStatusBadge({ warranty, compact = false }: { warranty: Warranty; compact?: boolean }) {
  const status = getWarrantyStatusKey(warranty);
  const iconCls = compact ? 'h-2.5 w-2.5 mr-0.5' : 'h-3 w-3 mr-1';
  const sizeCls = compact ? 'text-[10px] px-1.5 py-0' : 'text-xs';

  if (status === 'expired') {
    return (
      <Badge variant="destructive" className={sizeCls}>
        <AlertTriangle className={iconCls} />
        Expired
      </Badge>
    );
  }
  if (status === 'lifetime') {
    return (
      <Badge
        variant="secondary"
        className={cn(sizeCls, 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200')}
      >
        <InfinityIcon className={iconCls} />
        Lifetime
      </Badge>
    );
  }
  if (status === 'expiring') {
    return (
      <Badge
        variant="secondary"
        className={cn(sizeCls, 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200')}
      >
        <Clock className={iconCls} />
        {compact ? 'Expiring' : 'Expiring Soon'}
      </Badge>
    );
  }
  return (
    <Badge
      variant="secondary"
      className={cn(sizeCls, 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200')}
    >
      <CheckCircle2 className={iconCls} />
      Active
    </Badge>
  );
}

interface DesktopWarrantiesWorkspaceProps {
  scrollTarget?: string;
}

export function DesktopWarrantiesWorkspace({ scrollTarget }: DesktopWarrantiesWorkspaceProps) {
  const { data: warranties = [], isLoading } = useWarranties();
  const { archiveWarranty, deleteWarranty } = useWarrantyActions();
  const { data: appliances = [] } = useAppliances();
  const { data: vehicles = [] } = useVehicles();
  const { data: companies = [] } = useCompanies();
  const { formatForDisplay } = useCurrency();

  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<WarrantyStatusFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'phone' | 'reg' | null>(null);

  // Dialog states
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingWarranty, setEditingWarranty] = useState<Warranty | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<Warranty | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);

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

  const statusCounts = useMemo(() => {
    const counts: Record<Exclude<WarrantyStatusFilter, 'all'>, number> = {
      active: 0,
      expiring: 0,
      expired: 0,
      lifetime: 0,
    };
    for (const w of activeWarranties) {
      counts[getWarrantyStatusKey(w)] += 1;
    }
    return counts;
  }, [activeWarranties]);

  const statusChips = useMemo<{ id: WarrantyStatusFilter; label: string; count: number }[]>(() => {
    const chips: { id: WarrantyStatusFilter; label: string; count: number }[] = [
      { id: 'all', label: 'All', count: activeWarranties.length },
      { id: 'active', label: 'Active', count: statusCounts.active },
      { id: 'expiring', label: 'Expiring Soon', count: statusCounts.expiring },
      { id: 'expired', label: 'Expired', count: statusCounts.expired },
      { id: 'lifetime', label: 'Lifetime', count: statusCounts.lifetime },
    ];
    return chips.filter((chip) => chip.id === 'all' || chip.count > 0);
  }, [activeWarranties.length, statusCounts]);

  const effectiveStatus: WarrantyStatusFilter =
    !showArchived && statusFilter !== 'all' && statusCounts[statusFilter] > 0 ? statusFilter : 'all';

  const filteredWarranties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return archiveFiltered.filter((w) => {
      if (effectiveType !== 'all' && (w.warrantyType || 'Uncategorized') !== effectiveType) return false;
      if (!showArchived && effectiveStatus !== 'all' && getWarrantyStatusKey(w) !== effectiveStatus) return false;
      if (!q) return true;
      const linkedName = getLinkedItemName(w);
      const companyName = getCompanyName(w);
      return [
        w.name,
        w.warrantyType,
        linkedName,
        companyName,
        w.registrationNumber,
        w.description,
        w.notes,
      ]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q));
    });
  }, [archiveFiltered, effectiveType, showArchived, effectiveStatus, searchQuery, getLinkedItemName, getCompanyName]);

  const warrantiesByType = useMemo(() => {
    const grouped: Record<string, Warranty[]> = {};
    for (const w of filteredWarranties) {
      const type = w.warrantyType || 'Uncategorized';
      if (!grouped[type]) grouped[type] = [];
      grouped[type].push(w);
    }
    const sortedTypes = Object.keys(grouped).sort((a, b) => {
      if (a === 'Uncategorized') return 1;
      if (b === 'Uncategorized') return -1;
      return a.localeCompare(b);
    });
    return { grouped, sortedTypes };
  }, [filteredWarranties]);

  const orderedWarranties = useMemo(
    () => warrantiesByType.sortedTypes.flatMap((type) => warrantiesByType.grouped[type]),
    [warrantiesByType],
  );

  // Live selection (auto-select first visible item when current selection is filtered/deleted)
  const selected = useMemo<Warranty | null>(() => {
    if (orderedWarranties.length === 0) return null;
    if (selectedId) {
      const match = orderedWarranties.find((w) => w.id === selectedId);
      if (match) return match;
    }
    return orderedWarranties[0];
  }, [orderedWarranties, selectedId]);

  useEffect(() => {
    setCopiedKey(null);
  }, [selected?.id]);

  const hasFilters = Boolean(searchQuery.trim()) || effectiveType !== 'all' || effectiveStatus !== 'all';

  const handleCopy = async (value: string, key: 'phone' | 'reg', label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
      toast({ title: `${label} copied`, description: value });
    } catch {
      toast({ title: 'Copy failed', description: `Could not copy ${label.toLowerCase()}.`, variant: 'destructive' });
    }
  };

  const handleToggleArchive = async (warranty: Warranty) => {
    setIsArchiving(true);
    const nextArchived = !warranty.isArchived;
    try {
      await archiveWarranty(warranty.id, nextArchived);
      toast({
        title: nextArchived ? 'Warranty archived' : 'Warranty restored',
        description: nextArchived
          ? `"${warranty.name}" has been moved to archived.`
          : `"${warranty.name}" has been restored.`,
      });
    } catch {
      toast({
        title: 'Error',
        description: `Failed to ${nextArchived ? 'archive' : 'restore'} warranty. Please try again.`,
        variant: 'destructive',
      });
    } finally {
      setIsArchiving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteWarranty(deleteTarget.id);
      toast({ title: 'Warranty deleted', description: `"${deleteTarget.name}" has been removed.` });
      if (selectedId === deleteTarget.id) setSelectedId(null);
      setDeleteTarget(null);
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete warranty. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const selectedLinkedCompany = selected?.companyId ? companyById.get(selected.companyId) : undefined;
  const selectedLinkedItem = useMemo(() => {
    if (!selected) return null;
    if (selected.linkedType === 'appliance' && selected.linkedItemId) {
      const app = applianceById.get(selected.linkedItemId);
      if (app) {
        return {
          label: 'Linked Item',
          name: app.model,
          to: `/asset/appliance/${encodeURIComponent(app.id)}`,
          icon: Package,
        };
      }
    }
    if (selected.linkedType === 'vehicle' && selected.linkedItemId) {
      const vehicle = vehicleById.get(selected.linkedItemId);
      if (vehicle) {
        return {
          label: 'Linked Vehicle',
          name: vehicle.name,
          to: `/asset/vehicle/${encodeURIComponent(vehicle.id)}`,
          icon: Car,
        };
      }
    }
    if (selected.linkedType === 'home_feature' && selected.linkedItemName) {
      return {
        label: 'Linked Home Feature',
        name: selected.linkedItemName,
        to: `/asset/home-feature/${encodeURIComponent(selected.linkedItemName)}`,
        icon: Home,
      };
    }
    if (selected.linkedItemName) {
      return {
        label: 'Linked Item',
        name: selected.linkedItemName,
        to: undefined,
        icon: Tag,
      };
    }
    return null;
  }, [selected, applianceById, vehicleById]);

  const selectedHasDocs = Boolean(
    selected && (selected.receiptUrl || (selected.documents && selected.documents.length > 0)),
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
              placeholder="Search warranties, item, provider..."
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
            <Select value={effectiveType} onValueChange={setTypeFilter}>
              <SelectTrigger className="h-8 w-44 text-xs bg-background/60">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types ({archiveFiltered.length})</SelectItem>
                {availableTypes.map(([type, count]) => (
                  <SelectItem key={type} value={type}>
                    {type} ({count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {!showArchived && activeWarranties.length > 0 && statusChips.length > 2 && (
            <div className="flex items-center gap-1 flex-wrap">
              {statusChips.map((chip) => {
                const active = effectiveStatus === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setStatusFilter(chip.id)}
                    className={cn(
                      'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                      active
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background/50 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted',
                    )}
                  >
                    <span>{chip.label}</span>
                    <span className="font-mono text-[10px] opacity-80">{chip.count}</span>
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
            archivedWarranties.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowArchived(true)}
                className="h-8 text-xs text-muted-foreground"
              >
                <Archive className="h-3.5 w-3.5 mr-1.5" />
                Archived ({archivedWarranties.length})
              </Button>
            )
          )}
          <Button
            size="sm"
            onClick={() => {
              setEditingWarranty(undefined);
              setDialogOpen(true);
            }}
            className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Add Warranty
          </Button>
        </div>
      </div>

      {/* Box-free 12-col split workspace */}
      <div className="flex-1 grid grid-cols-12 items-stretch min-h-0">
        {/* Left Master List */}
        <div className="col-span-7 border-r border-border bg-card/45 flex flex-col min-w-0 overflow-y-auto">
          {isLoading ? (
            <div className="divide-y divide-border">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="px-6 py-3.5 flex items-center gap-3">
                  <Skeleton className="h-8 w-8 rounded-md shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
              ))}
            </div>
          ) : orderedWarranties.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-3">
              {showArchived ? (
                <>
                  <Archive className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No archived warranties.</p>
                  <Button variant="outline" size="sm" onClick={() => setShowArchived(false)}>
                    <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                    Back to Active
                  </Button>
                </>
              ) : hasFilters ? (
                <>
                  <Search className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No warranties match the current filters.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setTypeFilter('all');
                      setStatusFilter('all');
                    }}
                  >
                    Clear filters
                  </Button>
                </>
              ) : (
                <>
                  <Shield className="h-10 w-10 text-primary/40" />
                  <p className="text-sm text-muted-foreground">
                    Store warranty documents, track expiration dates, and never miss a coverage deadline again.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingWarranty(undefined);
                      setDialogOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Add Your First Warranty
                  </Button>
                </>
              )}
            </div>
          ) : (
            warrantiesByType.sortedTypes.map((type) => {
              const items = warrantiesByType.grouped[type];
              return (
                <div key={type}>
                  <div className="px-6 py-2 bg-muted/35 border-b border-border/70 flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Shield className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{type}</span>
                    </span>
                    <span className="font-mono text-[11px]">{items.length}</span>
                  </div>
                  <div className="divide-y divide-border border-b border-border/60">
                    {items.map((warranty) => {
                      const isSelected = selected?.id === warranty.id;
                      const WarrantyIcon = getWarrantyIcon(warranty);
                      const expired = isWarrantyExpired(warranty);
                      const expiringSoon = isWarrantyExpiringSoon(warranty);
                      const timeRemaining = formatWarrantyTimeRemaining(warranty);
                      const linkedName = getLinkedItemName(warranty);
                      const companyName = getCompanyName(warranty);
                      const subtitleParts = [linkedName, companyName].filter(Boolean);

                      return (
                        <div
                          key={warranty.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedId(warranty.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedId(warranty.id);
                            }
                          }}
                          className={cn(
                            'px-6 py-3 flex items-center gap-3 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring border-l-2 border-l-transparent',
                            isSelected && 'bg-primary/10 hover:bg-primary/10 border-l-primary',
                            expired && !isSelected && 'opacity-75',
                          )}
                        >
                          <div
                            className={cn(
                              'h-8 w-8 rounded-md flex items-center justify-center shrink-0',
                              expired
                                ? 'bg-destructive/10'
                                : warranty.isLifetime
                                  ? 'bg-blue-100 dark:bg-blue-900/30'
                                  : expiringSoon
                                    ? 'bg-amber-100 dark:bg-amber-900/30'
                                    : 'bg-primary/10',
                            )}
                          >
                            <WarrantyIcon
                              className={cn(
                                'h-4 w-4',
                                expired
                                  ? 'text-destructive'
                                  : warranty.isLifetime
                                    ? 'text-blue-600 dark:text-blue-400'
                                    : expiringSoon
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-primary',
                              )}
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p
                                className={cn(
                                  'text-sm font-medium truncate',
                                  expired ? 'text-muted-foreground line-through' : 'text-foreground',
                                )}
                              >
                                {warranty.name}
                              </p>
                              {warranty.hasExtendedWarranty && (
                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 gap-0.5 shrink-0">
                                  <ShieldPlus className="h-2.5 w-2.5" />
                                  Extended
                                </Badge>
                              )}
                            </div>
                            {subtitleParts.length > 0 && (
                              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                {subtitleParts.join(' · ')}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <WarrantyStatusBadge warranty={warranty} compact />
                            <span
                              className={cn(
                                'font-mono text-[10px]',
                                expired
                                  ? 'text-destructive'
                                  : warranty.isLifetime
                                    ? 'text-blue-600 dark:text-blue-400'
                                    : expiringSoon
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-muted-foreground',
                              )}
                            >
                              {timeRemaining}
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
              <Shield className="h-8 w-8 text-muted-foreground/30" />
              <p className="text-sm">Select a warranty to inspect coverage, registration, and documents.</p>
            </div>
          ) : (
            <>
              {/* Inspector Header */}
              <div className="px-6 py-4 border-b border-border space-y-3 shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <WarrantyStatusBadge warranty={selected} compact />
                      {selected.warrantyType && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                          {selected.warrantyType}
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
                    <p
                      className={cn(
                        'font-mono text-xs',
                        isWarrantyExpired(selected)
                          ? 'text-destructive'
                          : selected.isLifetime
                            ? 'text-blue-600 dark:text-blue-400'
                            : isWarrantyExpiringSoon(selected)
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-muted-foreground',
                      )}
                    >
                      {formatWarrantyTimeRemaining(selected)}
                    </p>
                  </div>
                  <Link
                    to={`/asset/warranty/${encodeURIComponent(selected.id)}`}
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
                      setEditingWarranty(selected);
                      setDialogOpen(true);
                    }}
                    className="h-7 text-xs gap-1"
                  >
                    <Edit className="h-3 w-3" />
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={isArchiving}
                    onClick={() => void handleToggleArchive(selected)}
                    className="h-7 text-xs gap-1 text-muted-foreground hover:text-foreground"
                  >
                    {selected.isArchived ? (
                      <ArchiveRestore className="h-3 w-3" />
                    ) : (
                      <Archive className="h-3 w-3" />
                    )}
                    {isArchiving ? 'Saving...' : selected.isArchived ? 'Restore' : 'Archive'}
                  </Button>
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
                {/* Coverage & Details */}
                <section className="px-6 py-4 space-y-3 text-xs">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Coverage &amp; Details
                  </h3>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    {selectedLinkedItem && (
                      <div className="col-span-2">
                        <dt className="text-muted-foreground">{selectedLinkedItem.label}</dt>
                        <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-foreground">
                          <selectedLinkedItem.icon className="h-3.5 w-3.5 text-primary shrink-0" />
                          {selectedLinkedItem.to ? (
                            <Link to={selectedLinkedItem.to} className="text-primary hover:underline truncate">
                              {selectedLinkedItem.name}
                            </Link>
                          ) : (
                            <span className="truncate">{selectedLinkedItem.name}</span>
                          )}
                        </dd>
                      </div>
                    )}

                    {selected.purchaseDate && (
                      <div>
                        <dt className="text-muted-foreground">Purchase Date</dt>
                        <dd className="font-mono text-foreground font-medium mt-0.5">{selected.purchaseDate}</dd>
                      </div>
                    )}

                    {selected.purchasePrice && (
                      <div>
                        <dt className="text-muted-foreground">Purchase Price</dt>
                        <dd className="font-mono text-foreground font-medium mt-0.5">
                          {formatForDisplay(selected.purchasePrice)}
                        </dd>
                      </div>
                    )}

                    {selected.isLifetime ? (
                      <div className="col-span-2">
                        <dt className="text-muted-foreground">Duration</dt>
                        <dd className="text-blue-600 dark:text-blue-400 font-medium mt-0.5 inline-flex items-center gap-1">
                          <InfinityIcon className="h-3.5 w-3.5" />
                          Lifetime Warranty
                        </dd>
                      </div>
                    ) : (
                      <>
                        {selected.warrantyLengthValue && selected.warrantyLengthUnit && (
                          <div>
                            <dt className="text-muted-foreground">Duration</dt>
                            <dd className="text-foreground font-medium mt-0.5">
                              {selected.warrantyLengthValue} {selected.warrantyLengthUnit}
                            </dd>
                          </div>
                        )}
                        {!selected.warrantyLengthValue && selected.warrantyLength && (
                          <div>
                            <dt className="text-muted-foreground">Duration</dt>
                            <dd className="text-foreground font-medium mt-0.5">{selected.warrantyLength}</dd>
                          </div>
                        )}
                        {selected.warrantyEndDate && (
                          <div>
                            <dt className="text-muted-foreground">End Date</dt>
                            <dd className="font-mono text-foreground font-medium mt-0.5">
                              {selected.warrantyEndDate}
                            </dd>
                          </div>
                        )}
                      </>
                    )}

                    {(selectedLinkedCompany || selected.companyName) && (
                      <div className="col-span-2">
                        <dt className="text-muted-foreground">Company / Provider</dt>
                        <dd className="mt-0.5 space-y-1">
                          <div className="flex items-center gap-1.5 font-medium">
                            <Building className="h-3.5 w-3.5 text-primary shrink-0" />
                            {selectedLinkedCompany ? (
                              <Link
                                to={`/asset/company/${encodeURIComponent(selectedLinkedCompany.id)}`}
                                className="text-primary hover:underline truncate"
                              >
                                {selectedLinkedCompany.name}
                              </Link>
                            ) : (
                              <span className="text-foreground truncate">{selected.companyName}</span>
                            )}
                          </div>
                          {selectedLinkedCompany?.phone && (
                            <div className="flex items-center gap-1.5">
                              <a
                                href={`tel:${selectedLinkedCompany.phone}`}
                                className="font-mono text-muted-foreground hover:text-primary hover:underline inline-flex items-center gap-1"
                              >
                                <Phone className="h-3 w-3" />
                                {selectedLinkedCompany.phone}
                              </a>
                              <button
                                type="button"
                                onClick={() => void handleCopy(selectedLinkedCompany.phone!, 'phone', 'Phone')}
                                aria-label="Copy provider phone"
                                className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                              >
                                {copiedKey === 'phone' ? (
                                  <Check className="h-3 w-3 text-green-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          )}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {selected.description && (
                    <div className="pt-2 border-t border-border/60">
                      <p className="text-muted-foreground mb-0.5">Description</p>
                      <p className="text-foreground whitespace-pre-wrap">{selected.description}</p>
                    </div>
                  )}
                </section>

                {/* Product Registration */}
                {selected.isRegistered && (
                  <section className="px-6 py-4 space-y-3 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <BadgeCheck className="h-3.5 w-3.5 text-green-600" />
                      Product Registration
                    </h3>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                      {selected.registrationDate && (
                        <div>
                          <dt className="text-muted-foreground">Registered On</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {selected.registrationDate}
                          </dd>
                        </div>
                      )}
                      {selected.registrationNumber && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">Registration #</dt>
                          <dd className="flex items-center gap-1.5 mt-0.5">
                            <span className="font-mono text-foreground font-medium break-all">
                              {selected.registrationNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(selected.registrationNumber!, 'reg', 'Registration #')}
                              aria-label="Copy registration number"
                              className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                            >
                              {copiedKey === 'reg' ? (
                                <Check className="h-3.5 w-3.5 text-green-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </dd>
                        </div>
                      )}
                    </dl>
                    {selected.registrationNotes && (
                      <p className="text-foreground whitespace-pre-wrap pt-1">{selected.registrationNotes}</p>
                    )}
                  </section>
                )}

                {/* Extended Warranty */}
                {selected.hasExtendedWarranty && (
                  <section className="px-6 py-4 space-y-3 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <ShieldPlus className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                      Extended Warranty
                    </h3>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                      {selected.extendedWarrantyProvider && (
                        <div>
                          <dt className="text-muted-foreground">Provider</dt>
                          <dd className="text-foreground font-medium mt-0.5">
                            {selected.extendedWarrantyProvider}
                          </dd>
                        </div>
                      )}
                      {selected.extendedWarrantyEndDate && (
                        <div>
                          <dt className="text-muted-foreground">End Date</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {selected.extendedWarrantyEndDate}
                          </dd>
                        </div>
                      )}
                      {selected.extendedWarrantyCost && (
                        <div>
                          <dt className="text-muted-foreground">Cost</dt>
                          <dd className="font-mono text-foreground font-medium mt-0.5">
                            {formatForDisplay(selected.extendedWarrantyCost)}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {selected.extendedWarrantyNotes && (
                      <p className="text-foreground whitespace-pre-wrap pt-1">{selected.extendedWarrantyNotes}</p>
                    )}
                  </section>
                )}

                {/* Documents */}
                {selectedHasDocs && (
                  <section className="px-6 py-4 space-y-2.5 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Documents
                    </h3>
                    <div className="divide-y divide-border/60">
                      {selected.receiptUrl && (
                        <div className="py-2 first:pt-0 last:pb-0">
                          <BlossomDocumentLink
                            href={selected.receiptUrl}
                            icon={<Image className="h-4 w-4 text-primary shrink-0" />}
                            className="text-foreground hover:text-primary"
                          >
                            View Receipt
                          </BlossomDocumentLink>
                        </div>
                      )}
                      {selected.documents?.map((doc, index) => (
                        <div key={index} className="py-2 first:pt-0 last:pb-0">
                          <BlossomDocumentLink
                            href={doc.url}
                            icon={<FileText className="h-4 w-4 text-primary shrink-0" />}
                            className="text-foreground hover:text-primary"
                          >
                            {doc.name || `Document ${index + 1}`}
                          </BlossomDocumentLink>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Notes */}
                {selected.notes && (
                  <section className="px-6 py-4 space-y-1.5 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Notes
                    </h3>
                    <p className="text-foreground whitespace-pre-wrap leading-relaxed">{selected.notes}</p>
                  </section>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <WarrantyDialog
        isOpen={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingWarranty(undefined);
        }}
        warranty={editingWarranty}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Warranty?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the warranty for &quot;{deleteTarget?.name}&quot;. This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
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
