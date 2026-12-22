import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bitcoin,
  Bug,
  Building,
  Calendar,
  Car,
  Check,
  ChevronDown,
  CircleDot,
  ClipboardList,
  Copy,
  Droplets,
  Edit,
  ExternalLink,
  FileText,
  FileUp,
  FolderKanban,
  Globe,
  Hammer,
  Leaf,
  Mail,
  MapPin,
  Package,
  PaintBucket,
  PawPrint,
  Phone,
  Plus,
  ScrollText,
  Search,
  Shield,
  Sparkles,
  Star,
  Trash2,
  TreeDeciduous,
  TreePine,
  UserPlus,
  Users,
  Wind,
  Wrench,
  X,
  Zap,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { BlossomDocumentLink } from '@/components/BlossomMedia';
import { CompanyDialog, parseVcf, type VcfData } from '@/components/CompanyDialog';
import { CompanyWorkLogDialog } from '@/components/CompanyWorkLogDialog';
import { useCompanies, useCompanyActions } from '@/hooks/useCompanies';
import { useCompanyWorkLogs, useCompanyWorkLogActions } from '@/hooks/useCompanyWorkLogs';
import { useVetVisits } from '@/hooks/useVetVisits';
import { usePets } from '@/hooks/usePets';
import { useMaintenance } from '@/hooks/useMaintenance';
import {
  useWarranties,
  formatWarrantyTimeRemaining,
  isWarrantyExpired,
  isWarrantyExpiringSoon,
} from '@/hooks/useWarranties';
import { useAppliances } from '@/hooks/useAppliances';
import { useVehicles } from '@/hooks/useVehicles';
import { useProjects } from '@/hooks/useProjects';
import { PaymentsCard } from '@/components/payments/PaymentsCard';
import { useCurrency } from '@/hooks/useCurrency';
import { toast } from '@/hooks/useToast';
import { logger } from '@/lib/logger';
import { cn } from '@/lib/utils';
import type { Company, CompanyWorkLog, VetVisit } from '@/lib/types';

function getServiceIcon(type: string) {
  const lowerType = type.toLowerCase();
  if (lowerType.includes('plumb') || lowerType.includes('pool') || lowerType.includes('spa')) return Droplets;
  if (lowerType.includes('electric')) return Zap;
  if (lowerType.includes('hvac') || lowerType.includes('heating') || lowerType.includes('cooling') || lowerType.includes('air')) return Wind;
  if (lowerType.includes('landscap') || lowerType.includes('lawn') || lowerType.includes('garden')) return Leaf;
  if (lowerType.includes('roof') || lowerType.includes('general') || lowerType.includes('contractor') || lowerType.includes('floor')) return Building;
  if (lowerType.includes('pest') || lowerType.includes('exterminator')) return Bug;
  if (lowerType.includes('clean')) return Sparkles;
  if (lowerType.includes('appliance')) return Wrench;
  if (lowerType.includes('handy')) return Hammer;
  if (lowerType.includes('paint')) return PaintBucket;
  if (lowerType.includes('tree')) return TreeDeciduous;
  if (lowerType.includes('septic') || lowerType.includes('sewer')) return CircleDot;
  return Users;
}

function formatWorkLogDate(log: CompanyWorkLog): string {
  if (log.completedDate) return log.completedDate;
  if (log.completedDateStart && log.completedDateEnd) {
    return `${log.completedDateStart} – ${log.completedDateEnd}`;
  }
  if (log.completedDateStart) return log.completedDateStart;
  if (log.completedDateEnd) return log.completedDateEnd;
  return '';
}

function parseDateSortKey(dateStr: string | undefined): number {
  if (!dateStr) return 0;
  const parts = dateStr.split('/');
  if (parts.length !== 3) return 0;
  return new Date(parseInt(parts[2], 10), parseInt(parts[0], 10) - 1, parseInt(parts[1], 10)).getTime();
}

type WorkHistoryItem =
  | { type: 'work_log'; log: CompanyWorkLog }
  | { type: 'vet_visit'; visit: VetVisit; petName: string };

interface DesktopCompaniesWorkspaceProps {
  scrollTarget?: string;
}

export function DesktopCompaniesWorkspace({ scrollTarget }: DesktopCompaniesWorkspaceProps) {
  const { data: companies = [], isLoading } = useCompanies();
  const { deleteCompany } = useCompanyActions();
  const { data: allWorkLogs = [] } = useCompanyWorkLogs();
  const { deleteWorkLog } = useCompanyWorkLogActions();
  const { data: allVetVisits = [] } = useVetVisits();
  const { data: allPets = [] } = usePets();
  const { data: allMaintenance = [] } = useMaintenance();
  const { data: allWarranties = [] } = useWarranties();
  const { data: allAppliances = [] } = useAppliances();
  const { data: allVehicles = [] } = useVehicles();
  const { data: allProjects = [] } = useProjects();
  const { formatForDisplay } = useCurrency();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [bitcoinOnly, setBitcoinOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedState, setCopiedState] = useState<string | null>(null);

  // Dialog states
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<Company | undefined>();
  const [vcfImportData, setVcfImportData] = useState<VcfData | undefined>();
  const [workLogDialogOpen, setWorkLogDialogOpen] = useState(false);
  const [editingWorkLog, setEditingWorkLog] = useState<CompanyWorkLog | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Company | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletingWorkLogId, setDeletingWorkLogId] = useState<string | null>(null);

  const vcfInputRef = useRef<HTMLInputElement>(null);

  const hasAnyBitcoin = useMemo(() => companies.some((c) => c.acceptsBitcoin), [companies]);
  const effectiveBitcoinOnly = hasAnyBitcoin && bitcoinOnly;

  const availableTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of companies) {
      const type = c.serviceType || 'Uncategorized';
      counts.set(type, (counts.get(type) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort(([a], [b]) => {
      if (a === 'Uncategorized' || a === 'Other') return 1;
      if (b === 'Uncategorized' || b === 'Other') return -1;
      return a.localeCompare(b);
    });
  }, [companies]);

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

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return companies.filter((c) => {
      if (effectiveType !== 'all' && (c.serviceType || 'Uncategorized') !== effectiveType) return false;
      if (effectiveBitcoinOnly && !c.acceptsBitcoin) return false;
      if (!q) return true;
      return [c.name, c.serviceType, c.contactName, c.phone, c.email, c.address, c.city, c.notes]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(q));
    });
  }, [companies, effectiveType, effectiveBitcoinOnly, searchQuery]);

  const companiesByType = useMemo(() => {
    const grouped: Record<string, Company[]> = {};
    for (const company of filteredCompanies) {
      const type = company.serviceType || 'Uncategorized';
      if (!grouped[type]) grouped[type] = [];
      grouped[type].push(company);
    }
    const sortedTypes = Object.keys(grouped).sort((a, b) => {
      if (a === 'Uncategorized' || a === 'Other') return 1;
      if (b === 'Uncategorized' || b === 'Other') return -1;
      return a.localeCompare(b);
    });
    return { grouped, sortedTypes };
  }, [filteredCompanies]);

  const orderedCompanies = useMemo(
    () => companiesByType.sortedTypes.flatMap((type) => companiesByType.grouped[type]),
    [companiesByType],
  );

  // Live selection (auto-select first visible company when current selection is filtered/deleted)
  const selected = useMemo<Company | null>(() => {
    if (orderedCompanies.length === 0) return null;
    if (selectedId) {
      const match = orderedCompanies.find((c) => c.id === selectedId);
      if (match) return match;
    }
    return orderedCompanies[0];
  }, [orderedCompanies, selectedId]);

  useEffect(() => {
    setCopiedState(null);
  }, [selected?.id]);

  // Per-company job count map (work logs + tagged vet visits)
  const workCountByCompany = useMemo(() => {
    const map = new Map<string, number>();
    for (const log of allWorkLogs) {
      map.set(log.companyId, (map.get(log.companyId) ?? 0) + 1);
    }
    for (const visit of allVetVisits) {
      if (visit.companyId) {
        map.set(visit.companyId, (map.get(visit.companyId) ?? 0) + 1);
      }
    }
    return map;
  }, [allWorkLogs, allVetVisits]);

  const petIdToName = useMemo(() => new Map(allPets.map((p) => [p.id, p.name])), [allPets]);

  // Selected company derived details
  const selectedWorkHistory = useMemo<WorkHistoryItem[]>(() => {
    if (!selected) return [];
    const logs = allWorkLogs.filter((l) => l.companyId === selected.id);
    const visits = allVetVisits.filter((v) => v.companyId === selected.id);
    const items: WorkHistoryItem[] = [
      ...logs.map((log) => ({ type: 'work_log' as const, log })),
      ...visits.map((visit) => ({
        type: 'vet_visit' as const,
        visit,
        petName: petIdToName.get(visit.petId) ?? 'Pet',
      })),
    ];
    items.sort((a, b) => {
      const aTime =
        a.type === 'work_log'
          ? a.log.completedDate
            ? parseDateSortKey(a.log.completedDate)
            : parseDateSortKey(a.log.completedDateEnd) || a.log.createdAt * 1000
          : parseDateSortKey(a.visit.visitDate);
      const bTime =
        b.type === 'work_log'
          ? b.log.completedDate
            ? parseDateSortKey(b.log.completedDate)
            : parseDateSortKey(b.log.completedDateEnd) || b.log.createdAt * 1000
          : parseDateSortKey(b.visit.visitDate);
      return bTime - aTime;
    });
    return items;
  }, [selected, allWorkLogs, allVetVisits, petIdToName]);

  const selectedLinks = useMemo(() => {
    if (!selected) {
      return {
        maintenance: [],
        warranties: [],
        appliances: [],
        vehicles: [],
        homeFeatures: [] as string[],
        pets: [],
        projects: [],
        hasAny: false,
      };
    }
    const maintenance = allMaintenance.filter((m) => m.companyId === selected.id);
    const warranties = allWarranties.filter((w) => w.companyId === selected.id);
    const linkedAppIds = new Set(maintenance.filter((m) => m.applianceId).map((m) => m.applianceId!));
    const linkedVehIds = new Set(maintenance.filter((m) => m.vehicleId).map((m) => m.vehicleId!));
    const appliances = allAppliances.filter((a) => linkedAppIds.has(a.id));
    const vehicles = allVehicles.filter((v) => linkedVehIds.has(v.id));
    const homeFeatures = [...new Set(maintenance.filter((m) => m.homeFeature).map((m) => m.homeFeature!))];
    const pets = allPets.filter((p) => p.vetCompanyId === selected.id);
    const projects = allProjects.filter((p) => p.companyIds?.includes(selected.id));
    const hasAny =
      maintenance.length > 0 ||
      warranties.length > 0 ||
      appliances.length > 0 ||
      vehicles.length > 0 ||
      homeFeatures.length > 0 ||
      pets.length > 0 ||
      projects.length > 0;
    return { maintenance, warranties, appliances, vehicles, homeFeatures, pets, projects, hasAny };
  }, [selected, allMaintenance, allWarranties, allAppliances, allVehicles, allPets, allProjects]);

  const hasFilters = Boolean(searchQuery.trim()) || effectiveType !== 'all' || effectiveBitcoinOnly;

  const handleCopy = async (value: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedState(key);
      window.setTimeout(() => setCopiedState((prev) => (prev === key ? null : prev)), 1500);
      toast({ title: `${label} copied`, description: value });
    } catch {
      toast({ title: 'Copy failed', description: `Could not copy ${label.toLowerCase()}.`, variant: 'destructive' });
    }
  };

  const handleAddManually = () => {
    setEditingCompany(undefined);
    setVcfImportData(undefined);
    setDialogOpen(true);
  };

  const handleVcfImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const content = await file.text();
      const data = parseVcf(content);

      if (!data.name && !data.phone && !data.email) {
        toast({
          title: 'Import failed',
          description: 'Could not extract contact information from the VCF file.',
          variant: 'destructive',
        });
        return;
      }

      setEditingCompany(undefined);
      setVcfImportData(data);
      setDialogOpen(true);

      toast({
        title: 'Contact imported',
        description: `Imported "${data.name || 'contact'}". Please select a service type and review the details.`,
      });
    } catch (error) {
      logger.error('VCF import error:', error);
      toast({
        title: 'Import failed',
        description: 'Could not read the VCF file. Please check the file format.',
        variant: 'destructive',
      });
    }

    e.target.value = '';
  };

  const handleDeleteCompany = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteCompany(deleteTarget.id);
      toast({ title: 'Company deleted', description: `"${deleteTarget.name}" has been deleted.` });
      if (selectedId === deleteTarget.id) setSelectedId(null);
      setDeleteTarget(null);
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete company. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Hidden file input for VCF import */}
      <input
        type="file"
        accept=".vcf,.vcard"
        className="hidden"
        ref={vcfInputRef}
        onChange={handleVcfImport}
      />

      {/* Flush desktop toolbar */}
      <div className="border-b border-border bg-card/65 backdrop-blur-sm px-6 py-3 flex items-center justify-between gap-3 flex-wrap shrink-0">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search company, contact, phone..."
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
              <SelectTrigger className="h-8 w-48 text-xs bg-background/60">
                <SelectValue placeholder="All services" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All services ({companies.length})</SelectItem>
                {availableTypes.map(([type, count]) => (
                  <SelectItem key={type} value={type}>
                    {type} ({count})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {hasAnyBitcoin && (
            <button
              type="button"
              onClick={() => setBitcoinOnly((prev) => !prev)}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors border',
                effectiveBitcoinOnly
                  ? 'bg-orange-500 text-white border-orange-500'
                  : 'bg-background/50 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted',
              )}
            >
              <Bitcoin className="h-3 w-3" />
              <span>Accepts Bitcoin</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="h-8 text-xs bg-primary hover:bg-primary/90 text-primary-foreground">
                <Plus className="h-3.5 w-3.5 mr-1.5" />
                Add
                <ChevronDown className="h-3.5 w-3.5 ml-1" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleAddManually}>
                <UserPlus className="h-4 w-4 mr-2" />
                Add Manually
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => vcfInputRef.current?.click()}>
                <FileUp className="h-4 w-4 mr-2" />
                Import from Contact (.vcf)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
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
                  <Skeleton className="h-4 w-24" />
                </div>
              ))}
            </div>
          ) : orderedCompanies.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center px-6 py-16 text-center gap-3">
              {hasFilters ? (
                <>
                  <Search className="h-10 w-10 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No companies match the current filters.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('');
                      setTypeFilter('all');
                      setBitcoinOnly(false);
                    }}
                  >
                    Clear filters
                  </Button>
                </>
              ) : (
                <>
                  <Users className="h-10 w-10 text-primary/40" />
                  <p className="text-sm text-muted-foreground">
                    Keep contact information, service history, and invoices for all your trusted companies and service
                    providers.
                  </p>
                  <Button size="sm" onClick={handleAddManually}>
                    <Plus className="h-3.5 w-3.5 mr-1.5" />
                    Add Your First Service
                  </Button>
                </>
              )}
            </div>
          ) : (
            companiesByType.sortedTypes.map((type) => {
              const items = companiesByType.grouped[type];
              const TypeIcon = getServiceIcon(type);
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
                    {items.map((company) => {
                      const isSelected = selected?.id === company.id;
                      const ServiceIcon = getServiceIcon(company.serviceType);
                      const jobCount = workCountByCompany.get(company.id) ?? 0;
                      const invoiceCount = company.invoices?.length ?? 0;
                      const location = [company.city, company.state].filter(Boolean).join(', ');
                      const subtitleParts = [
                        company.contactName,
                        location,
                        jobCount > 0 ? `${jobCount} ${jobCount === 1 ? 'job' : 'jobs'}` : undefined,
                        invoiceCount > 0 ? `${invoiceCount} ${invoiceCount === 1 ? 'invoice' : 'invoices'}` : undefined,
                      ].filter(Boolean);
                      const rowPhoneKey = `row-phone-${company.id}`;

                      return (
                        <div
                          key={company.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedId(company.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedId(company.id);
                            }
                          }}
                          className={cn(
                            'px-6 py-3 flex items-center gap-3 cursor-pointer transition-colors hover:bg-muted/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring border-l-2 border-l-transparent',
                            isSelected && 'bg-primary/10 hover:bg-primary/10 border-l-primary',
                          )}
                        >
                          <div className="h-8 w-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                            <ServiceIcon className="h-4 w-4 text-primary" />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium text-foreground truncate">{company.name}</p>
                              {company.rating && (
                                <span className="inline-flex items-center gap-0.5 shrink-0" aria-label={`${company.rating} out of 5 stars`}>
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <Star
                                      key={star}
                                      className={cn(
                                        'h-3 w-3',
                                        star <= company.rating!
                                          ? 'fill-amber-400 text-amber-400'
                                          : 'text-muted-foreground/30',
                                      )}
                                    />
                                  ))}
                                </span>
                              )}
                              {company.acceptsBitcoin && (
                                <span
                                  className="inline-flex items-center gap-0.5 rounded px-1 py-0 bg-orange-500/10 text-orange-600 dark:text-orange-400 text-[10px] font-medium shrink-0"
                                  title="Accepts Bitcoin"
                                >
                                  <Bitcoin className="h-2.5 w-2.5" />
                                  BTC
                                </span>
                              )}
                            </div>
                            {subtitleParts.length > 0 && (
                              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                {subtitleParts.join(' · ')}
                              </p>
                            )}
                          </div>

                          {company.phone && (
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="font-mono text-xs text-muted-foreground">{company.phone}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleCopy(company.phone!, rowPhoneKey, 'Phone');
                                }}
                                aria-label={`Copy phone for ${company.name}`}
                                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted"
                              >
                                {copiedState === rowPhoneKey ? (
                                  <Check className="h-3 w-3 text-green-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          )}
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
              <Users className="h-8 w-8 text-muted-foreground/30" />
              <p className="text-sm">Select a company to inspect contact details, work history, and linked records.</p>
            </div>
          ) : (
            <>
              {/* Inspector Header */}
              <div className="px-6 py-4 border-b border-border space-y-3 shrink-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {selected.serviceType && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                          {selected.serviceType}
                        </Badge>
                      )}
                      {selected.rating && (
                        <span className="inline-flex items-center gap-0.5" aria-label={`${selected.rating} out of 5 stars`}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={cn(
                                'h-3 w-3',
                                star <= selected.rating!
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-muted-foreground/30',
                              )}
                            />
                          ))}
                        </span>
                      )}
                      {selected.acceptsBitcoin && (
                        <Badge
                          variant="secondary"
                          className="text-[10px] px-1.5 py-0 gap-0.5 bg-orange-500/10 text-orange-600 dark:text-orange-400"
                        >
                          <Bitcoin className="h-2.5 w-2.5" />
                          Accepts BTC
                        </Badge>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-foreground leading-snug break-words">
                      {selected.name}
                    </h2>
                    {selected.contactName && (
                      <p className="text-xs text-muted-foreground">{selected.contactName}</p>
                    )}
                  </div>
                  <Link
                    to={`/asset/company/${encodeURIComponent(selected.id)}`}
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
                      setEditingWorkLog(null);
                      setWorkLogDialogOpen(true);
                    }}
                    className="h-7 text-xs gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    Log Work
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingCompany(selected);
                      setVcfImportData(undefined);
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
                {/* Contact & Credentials */}
                <section className="px-6 py-4 space-y-3 text-xs">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Contact &amp; Credentials
                  </h3>
                  <dl className="space-y-2.5">
                    {selected.contactName && (
                      <div className="flex items-start gap-2">
                        <Users className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">Contact Person</dt>
                          <dd className="text-foreground font-medium">{selected.contactName}</dd>
                        </div>
                      </div>
                    )}
                    {selected.phone && (
                      <div className="flex items-start gap-2">
                        <Phone className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <dt className="text-muted-foreground">Phone</dt>
                          <dd className="flex items-center gap-1.5">
                            <a href={`tel:${selected.phone}`} className="font-mono text-primary hover:underline">
                              {selected.phone}
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleCopy(selected.phone!, 'inspector-phone', 'Phone')}
                              aria-label="Copy phone"
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                            >
                              {copiedState === 'inspector-phone' ? (
                                <Check className="h-3 w-3 text-green-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </dd>
                        </div>
                      </div>
                    )}
                    {selected.email && (
                      <div className="flex items-start gap-2">
                        <Mail className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <dt className="text-muted-foreground">Email</dt>
                          <dd className="flex items-center gap-1.5 min-w-0">
                            <a href={`mailto:${selected.email}`} className="text-primary hover:underline truncate">
                              {selected.email}
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleCopy(selected.email!, 'inspector-email', 'Email')}
                              aria-label="Copy email"
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                            >
                              {copiedState === 'inspector-email' ? (
                                <Check className="h-3 w-3 text-green-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </dd>
                        </div>
                      </div>
                    )}
                    {selected.website && (
                      <div className="flex items-start gap-2">
                        <Globe className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">Website</dt>
                          <dd>
                            <a
                              href={selected.website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-1 break-all"
                            >
                              <span>{selected.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          </dd>
                        </div>
                      </div>
                    )}
                    {(selected.address || selected.city || selected.state || selected.zipCode) && (
                      <div className="flex items-start gap-2">
                        <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">Address</dt>
                          <dd className="text-foreground">
                            {[selected.address, selected.city, selected.state, selected.zipCode]
                              .filter(Boolean)
                              .join(', ')}
                          </dd>
                        </div>
                      </div>
                    )}
                    {selected.licenseNumber && (
                      <div className="flex items-start gap-2">
                        <Shield className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">License #</dt>
                          <dd className="flex items-center gap-1.5">
                            <span className="font-mono text-foreground font-medium break-all">
                              {selected.licenseNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(selected.licenseNumber!, 'inspector-license', 'License #')}
                              aria-label="Copy license number"
                              className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                            >
                              {copiedState === 'inspector-license' ? (
                                <Check className="h-3 w-3 text-green-600" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                          </dd>
                        </div>
                      </div>
                    )}
                    {selected.insuranceInfo && (
                      <div className="flex items-start gap-2">
                        <Shield className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <dt className="text-muted-foreground">Insurance</dt>
                          <dd className="text-foreground">{selected.insuranceInfo}</dd>
                        </div>
                      </div>
                    )}
                  </dl>

                  {selected.acceptsBitcoin && (
                    <div className="pt-2 border-t border-border/60 flex items-center gap-2 text-orange-600 dark:text-orange-400">
                      <Bitcoin className="h-4 w-4 shrink-0" />
                      <span>
                        Accepts Bitcoin ·{' '}
                        <a
                          href={`https://btcmap.org/map?search=${encodeURIComponent(
                            [selected.name, selected.city, selected.state].filter(Boolean).join(' '),
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-0.5"
                        >
                          View on BTCMap
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </span>
                    </div>
                  )}

                  {selected.notes && (
                    <div className="pt-2 border-t border-border/60">
                      <p className="text-muted-foreground mb-0.5">Notes</p>
                      <p className="text-foreground whitespace-pre-wrap leading-relaxed">{selected.notes}</p>
                    </div>
                  )}
                </section>

                {/* Work History */}
                <section className="px-6 py-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <ClipboardList className="h-3.5 w-3.5 text-primary" />
                      Work History
                      {selectedWorkHistory.length > 0 && (
                        <span className="font-mono text-[11px]">({selectedWorkHistory.length})</span>
                      )}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWorkLog(null);
                        setWorkLogDialogOpen(true);
                      }}
                      className="text-[11px] font-medium text-primary hover:underline inline-flex items-center gap-0.5"
                    >
                      <Plus className="h-3 w-3" />
                      Log Work
                    </button>
                  </div>

                  {selectedWorkHistory.length === 0 ? (
                    <p className="text-muted-foreground py-2">
                      No work logged yet. Tagged vet visits also appear here.
                    </p>
                  ) : (
                    <ul className="divide-y divide-border/60">
                      {selectedWorkHistory.map((item) =>
                        item.type === 'work_log' ? (
                          <li key={item.log.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="font-medium text-foreground">{item.log.description}</p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted-foreground font-mono text-[11px]">
                                  {formatWorkLogDate(item.log) && (
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="h-3 w-3" />
                                      {formatWorkLogDate(item.log)}
                                    </span>
                                  )}
                                  {item.log.totalPrice && (
                                    <span>{formatForDisplay(item.log.totalPrice)}</span>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6"
                                  onClick={() => {
                                    setEditingWorkLog(item.log);
                                    setWorkLogDialogOpen(true);
                                  }}
                                  aria-label="Edit work log"
                                >
                                  <Edit className="h-3 w-3" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/10"
                                  onClick={() => setDeletingWorkLogId(item.log.id)}
                                  aria-label="Delete work log"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                            {item.log.notes && (
                              <p className="text-muted-foreground whitespace-pre-wrap">{item.log.notes}</p>
                            )}
                            {item.log.invoiceUrl && (
                              <BlossomDocumentLink
                                href={item.log.invoiceUrl}
                                icon={<FileText className="h-3.5 w-3.5 text-primary shrink-0" />}
                                className="text-xs"
                              >
                                View invoice
                              </BlossomDocumentLink>
                            )}
                          </li>
                        ) : (
                          <li key={item.visit.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] text-muted-foreground inline-flex items-center gap-1 shrink-0">
                              <Calendar className="h-3 w-3" />
                              {item.visit.visitDate}
                            </span>
                            <Link
                              to={`/pet/${encodeURIComponent(item.visit.petId)}`}
                              className="font-medium text-primary hover:underline truncate"
                            >
                              {item.petName}
                            </Link>
                            <span className="text-muted-foreground">— vet visit</span>
                          </li>
                        ),
                      )}
                    </ul>
                  )}
                </section>

                <PaymentsCard type="company" id={selected.id} flat />

                {/* Invoices on File */}
                {selected.invoices && selected.invoices.length > 0 && (
                  <section className="px-6 py-4 space-y-2.5 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <ScrollText className="h-3.5 w-3.5 text-primary" />
                      Invoices on File
                      <span className="font-mono text-[11px]">({selected.invoices.length})</span>
                    </h3>
                    <div className="divide-y divide-border/60">
                      {selected.invoices.map((invoice, index) => (
                        <div key={index} className="py-2 first:pt-0 last:pb-0">
                          <BlossomDocumentLink
                            href={invoice.url}
                            icon={<FileText className="h-3.5 w-3.5 text-primary shrink-0" />}
                            className="text-foreground hover:text-primary"
                          >
                            {invoice.description || `Invoice ${index + 1}`}
                          </BlossomDocumentLink>
                          <p className="font-mono text-[11px] text-muted-foreground pl-5">
                            {invoice.date}
                            {invoice.amount != null && invoice.amount !== '' && ` · ${formatForDisplay(invoice.amount)}`}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Linked Records */}
                {selectedLinks.hasAny && (
                  <section className="px-6 py-4 space-y-3 text-xs">
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Linked Records
                    </h3>
                    <div className="space-y-3">
                      {selectedLinks.maintenance.length > 0 && (
                        <div>
                          <p className="text-muted-foreground flex items-center gap-1 mb-1">
                            <Wrench className="h-3 w-3 text-primary" />
                            Maintenance Schedules ({selectedLinks.maintenance.length})
                          </p>
                          <ul className="divide-y divide-border/60">
                            {selectedLinks.maintenance.map((m) => (
                              <li key={m.id} className="py-1.5 flex items-center justify-between gap-2">
                                <span className="text-foreground truncate">{m.description}</span>
                                <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                                  {m.isLogOnly || !m.frequency || !m.frequencyUnit
                                    ? 'Log only'
                                    : `Every ${m.frequency} ${m.frequencyUnit}`}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {selectedLinks.warranties.length > 0 && (
                        <div>
                          <p className="text-muted-foreground flex items-center gap-1 mb-1">
                            <Shield className="h-3 w-3 text-primary" />
                            Warranties ({selectedLinks.warranties.length})
                          </p>
                          <ul className="divide-y divide-border/60">
                            {selectedLinks.warranties.map((w) => {
                              const expired = isWarrantyExpired(w);
                              const expiring = isWarrantyExpiringSoon(w);
                              return (
                                <li key={w.id} className="py-1.5 flex items-center justify-between gap-2">
                                  <Link
                                    to={`/asset/warranty/${encodeURIComponent(w.id)}`}
                                    className="text-primary hover:underline truncate"
                                  >
                                    {w.name}
                                  </Link>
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
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}

                      {selectedLinks.appliances.length > 0 && (
                        <div>
                          <p className="text-muted-foreground flex items-center gap-1 mb-1">
                            <Package className="h-3 w-3 text-primary" />
                            My Stuff ({selectedLinks.appliances.length})
                          </p>
                          <ul className="divide-y divide-border/60">
                            {selectedLinks.appliances.map((a) => (
                              <li key={a.id} className="py-1.5 flex items-center justify-between gap-2">
                                <Link
                                  to={`/asset/appliance/${encodeURIComponent(a.id)}`}
                                  className="text-primary hover:underline truncate"
                                >
                                  {a.model}
                                </Link>
                                {a.room && <span className="text-muted-foreground shrink-0">{a.room}</span>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {selectedLinks.vehicles.length > 0 && (
                        <div>
                          <p className="text-muted-foreground flex items-center gap-1 mb-1">
                            <Car className="h-3 w-3 text-primary" />
                            Vehicles ({selectedLinks.vehicles.length})
                          </p>
                          <ul className="divide-y divide-border/60">
                            {selectedLinks.vehicles.map((v) => (
                              <li key={v.id} className="py-1.5 flex items-center justify-between gap-2">
                                <Link
                                  to={`/asset/vehicle/${encodeURIComponent(v.id)}`}
                                  className="text-primary hover:underline truncate"
                                >
                                  {v.name}
                                </Link>
                                {v.vehicleType && (
                                  <span className="text-muted-foreground shrink-0">{v.vehicleType}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {selectedLinks.homeFeatures.length > 0 && (
                        <div>
                          <p className="text-muted-foreground flex items-center gap-1 mb-1">
                            <TreePine className="h-3 w-3 text-primary" />
                            Home Features ({selectedLinks.homeFeatures.length})
                          </p>
                          <ul className="divide-y divide-border/60">
                            {selectedLinks.homeFeatures.map((feature) => (
                              <li key={feature} className="py-1.5">
                                <Link
                                  to={`/asset/home-feature/${encodeURIComponent(feature)}`}
                                  className="text-primary hover:underline"
                                >
                                  {feature}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {selectedLinks.pets.length > 0 && (
                        <div>
                          <p className="text-muted-foreground flex items-center gap-1 mb-1">
                            <PawPrint className="h-3 w-3 text-primary" />
                            Pets ({selectedLinks.pets.length})
                          </p>
                          <ul className="divide-y divide-border/60">
                            {selectedLinks.pets.map((p) => (
                              <li key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                                <Link
                                  to={`/pet/${encodeURIComponent(p.id)}`}
                                  className="text-primary hover:underline truncate"
                                >
                                  {p.name}
                                </Link>
                                {p.petType && <span className="text-muted-foreground shrink-0">{p.petType}</span>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {selectedLinks.projects.length > 0 && (
                        <div>
                          <p className="text-muted-foreground flex items-center gap-1 mb-1">
                            <FolderKanban className="h-3 w-3 text-primary" />
                            Projects ({selectedLinks.projects.length})
                          </p>
                          <ul className="divide-y divide-border/60">
                            {selectedLinks.projects.map((p) => (
                              <li key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                                <Link
                                  to={`/project/${encodeURIComponent(p.id)}`}
                                  className="text-primary hover:underline truncate"
                                >
                                  {p.name}
                                </Link>
                                {p.status && (
                                  <span className="text-muted-foreground capitalize shrink-0">
                                    {p.status.replace('_', ' ')}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </section>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <CompanyDialog
        isOpen={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditingCompany(undefined);
          setVcfImportData(undefined);
        }}
        company={editingCompany}
        initialData={vcfImportData}
      />

      {selected && (
        <CompanyWorkLogDialog
          isOpen={workLogDialogOpen}
          onClose={() => {
            setWorkLogDialogOpen(false);
            setEditingWorkLog(null);
          }}
          companyId={selected.id}
          companyName={selected.name}
          workLog={editingWorkLog}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Company?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete &quot;{deleteTarget?.name}&quot;. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCompany}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deletingWorkLogId} onOpenChange={(open) => !open && setDeletingWorkLogId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete work log?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this work log. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (deletingWorkLogId) {
                  try {
                    await deleteWorkLog(deletingWorkLogId);
                    toast({ title: 'Work log deleted', description: 'The work log has been removed.' });
                  } catch {
                    toast({
                      title: 'Error',
                      description: 'Failed to delete work log. Please try again.',
                      variant: 'destructive',
                    });
                  } finally {
                    setDeletingWorkLogId(null);
                  }
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
