/**
 * MobileCompaniesWorkspace - Full-page-scroll hairline directory for Companies & Services (< 1024px)
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bitcoin,
  Bug,
  Building,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Droplets,
  FileUp,
  Hammer,
  Leaf,
  Mail,
  PaintBucket,
  Phone,
  Plus,
  Search,
  Sparkles,
  Star,
  TreeDeciduous,
  UserPlus,
  Users,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { CompanyDialog, parseVcf, type VcfData } from '@/components/CompanyDialog';
import { CopyValueButton } from '@/components/detail/DetailPageShell';
import { useCompanies } from '@/hooks/useCompanies';
import { useCompanyWorkLogs } from '@/hooks/useCompanyWorkLogs';
import { useVetVisits } from '@/hooks/useVetVisits';
import { toast } from '@/hooks/useToast';
import { logger } from '@/lib/logger';
import { cn } from '@/lib/utils';
import type { Company } from '@/lib/types';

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

interface MobileCompaniesWorkspaceProps {
  scrollTarget?: string;
}

export function MobileCompaniesWorkspace({ scrollTarget }: MobileCompaniesWorkspaceProps) {
  const { data: companies = [], isLoading } = useCompanies();
  const { data: allWorkLogs = [] } = useCompanyWorkLogs();
  const { data: allVetVisits = [] } = useVetVisits();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [bitcoinOnly, setBitcoinOnly] = useState(false);
  const [collapsedTypes, setCollapsedTypes] = useState<Set<string>>(new Set());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [vcfImportData, setVcfImportData] = useState<VcfData | undefined>();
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

  const toggleType = (type: string) => {
    setCollapsedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const handleAddManually = () => {
    setVcfImportData(undefined);
    setDialogOpen(true);
  };

  const handleVcfImport = async (e: ChangeEvent<HTMLInputElement>) => {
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

  const hasActiveFilters =
    searchQuery.trim().length > 0 || effectiveType !== 'all' || effectiveBitcoinOnly;

  const clearFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
    setBitcoinOnly(false);
  };

  const showFilterRow = !isLoading && (availableTypes.length >= 2 || hasAnyBitcoin);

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
              placeholder="Search companies, phone, service..."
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

          {/* Hidden file input for VCF import */}
          <input
            type="file"
            accept=".vcf,.vcard"
            className="hidden"
            ref={vcfInputRef}
            onChange={(e) => void handleVcfImport(e)}
          />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                className="h-8 px-2.5 text-xs gap-1 shrink-0 bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
                <ChevronDown className="h-3 w-3 opacity-80" />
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

        {/* Filter chips */}
        {showFilterRow && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
            {hasAnyBitcoin && (
              <button
                type="button"
                onClick={() => setBitcoinOnly((prev) => !prev)}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors shrink-0 whitespace-nowrap',
                  effectiveBitcoinOnly
                    ? 'bg-orange-500 text-white border-orange-500'
                    : 'bg-background/60 text-orange-600 dark:text-orange-400 border-border/60',
                )}
              >
                <Bitcoin className="h-3 w-3" />
                <span>Bitcoin</span>
              </button>
            )}
            {availableTypes.length >= 2 && (
              <>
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
                  <span className="font-mono text-[10px] opacity-80">{companies.length}</span>
                </button>
                {availableTypes.map(([type, count]) => {
                  const TypeIcon = getServiceIcon(type);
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
              </>
            )}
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
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-8 w-8 rounded-md shrink-0" />
              </div>
            ))}
          </div>
        ) : filteredCompanies.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            {hasActiveFilters ? (
              <>
                <Search className="h-10 w-10 text-muted-foreground/35 mx-auto" />
                <p className="text-sm text-muted-foreground">No companies match your current filter.</p>
                <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              </>
            ) : (
              <>
                <Users className="h-10 w-10 text-primary/35 mx-auto" />
                <p className="text-sm text-muted-foreground">
                  Keep contact information, service history, and invoices for all your trusted companies and service providers.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddManually}
                  className="border-primary/30 hover:bg-primary/10"
                >
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  Add Your First Service
                </Button>
              </>
            )}
          </div>
        ) : (
          <div>
            {companiesByType.sortedTypes.map((type, groupIdx) => {
              const items = companiesByType.grouped[type];
              const TypeIcon = getServiceIcon(type);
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
                      {items.map((company) => {
                        const ServiceIcon = getServiceIcon(company.serviceType);
                        const jobCount = workCountByCompany.get(company.id) ?? 0;
                        const invoiceCount = company.invoices?.length ?? 0;
                        const contactLine = [company.contactName, company.phone || company.email]
                          .filter(Boolean)
                          .join(' · ');
                        const metaParts: string[] = [];
                        if (jobCount > 0) metaParts.push(`${jobCount} job${jobCount === 1 ? '' : 's'}`);
                        if (invoiceCount > 0) {
                          metaParts.push(`${invoiceCount} invoice${invoiceCount === 1 ? '' : 's'}`);
                        }

                        return (
                          <div
                            key={company.id}
                            className="flex items-center gap-2 px-3 py-3 hover:bg-primary/5 transition-colors min-w-0"
                          >
                            <Link
                              to={`/asset/company/${encodeURIComponent(company.id)}`}
                              className="flex items-center gap-3 flex-1 min-w-0"
                            >
                              <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                                <ServiceIcon className="h-4 w-4 text-primary" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-sm font-medium text-foreground truncate">
                                    {company.name}
                                  </span>
                                  {company.acceptsBitcoin && (
                                    <Bitcoin
                                      className="h-3.5 w-3.5 text-orange-500 shrink-0"
                                      aria-label="Accepts Bitcoin"
                                    />
                                  )}
                                  {company.rating ? (
                                    <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400 shrink-0">
                                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                      {company.rating}
                                    </span>
                                  ) : null}
                                </div>
                                {contactLine && (
                                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                                    {contactLine}
                                  </p>
                                )}
                                {metaParts.length > 0 && (
                                  <p className="text-[11px] text-muted-foreground/80 truncate mt-0.5">
                                    {metaParts.join(' · ')}
                                  </p>
                                )}
                              </div>
                            </Link>

                            {/* 1-tap quick actions outside Link */}
                            {company.phone ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <CopyValueButton
                                  value={company.phone}
                                  label={`${company.name} phone`}
                                  variant="outline"
                                  className="h-8 w-8"
                                />
                                <Button
                                  asChild
                                  size="icon"
                                  className="h-8 w-8 bg-primary text-primary-foreground hover:bg-primary/90"
                                >
                                  <a href={`tel:${company.phone}`} aria-label={`Call ${company.name}`}>
                                    <Phone className="h-3.5 w-3.5" />
                                  </a>
                                </Button>
                              </div>
                            ) : company.email ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <CopyValueButton
                                  value={company.email}
                                  label={`${company.name} email`}
                                  variant="outline"
                                  className="h-8 w-8"
                                />
                                <Button asChild size="icon" variant="outline" className="h-8 w-8">
                                  <a href={`mailto:${company.email}`} aria-label={`Email ${company.name}`}>
                                    <Mail className="h-3.5 w-3.5" />
                                  </a>
                                </Button>
                              </div>
                            ) : (
                              <ChevronRight className="h-4 w-4 text-muted-foreground/60 shrink-0" />
                            )}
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

      <CompanyDialog
        isOpen={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setVcfImportData(undefined);
        }}
        initialData={vcfImportData}
      />
    </section>
  );
}
