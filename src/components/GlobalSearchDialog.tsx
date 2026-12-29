import { useState, useEffect, useCallback, useMemo, Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  Bot,
  Building2,
  Car,
  CheckCircle2,
  ClipboardList,
  Hammer,
  Home,
  Inbox,
  ListTodo,
  Loader2,
  Package,
  PawPrint,
  Plus,
  Receipt,
  Shield,
  ShieldAlert,
  Stethoscope,
  TreePine,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { Badge } from '@/components/ui/badge';
import {
  matchesQuery,
  useGlobalSearch,
  type GroupedSearchResults,
  type SearchResult,
  type SearchResultType,
} from '@/hooks/useGlobalSearch';
import type { MaintenanceSchedule } from '@/lib/types';
import { cn } from '@/lib/utils';

export type QuickAddAction =
  | 'appliance'
  | 'vehicle'
  | 'maintenance'
  | 'log-home-maintenance'
  | 'company'
  | 'warranty'
  | 'pet'
  | 'project'
  | 'utility';

const RESULT_PREVIEW_LIMIT = 5;

const typeIcons: Record<SearchResultType, React.ReactNode> = {
  property: <Home className="h-4 w-4" />,
  appliance: <Package className="h-4 w-4" />,
  vehicle: <Car className="h-4 w-4" />,
  home_feature: <TreePine className="h-4 w-4" />,
  company: <Building2 className="h-4 w-4" />,
  work_log: <Receipt className="h-4 w-4" />,
  warranty: <Shield className="h-4 w-4" />,
  maintenance: <Wrench className="h-4 w-4" />,
  maintenance_completion: <CheckCircle2 className="h-4 w-4" />,
  pet: <PawPrint className="h-4 w-4" />,
  vet_visit: <Stethoscope className="h-4 w-4" />,
  project: <Hammer className="h-4 w-4" />,
  project_item: <ListTodo className="h-4 w-4" />,
  utility_reading: <Zap className="h-4 w-4" />,
};

interface ResultGroupConfig {
  key: keyof GroupedSearchResults;
  label: string;
}

const RESULT_GROUPS: ResultGroupConfig[] = [
  { key: 'property', label: 'Property & Essentials' },
  { key: 'appliances', label: 'My Stuff' },
  { key: 'vehicles', label: 'Vehicles' },
  { key: 'homeFeatures', label: 'Home Features' },
  { key: 'companies', label: 'Companies & Services' },
  { key: 'workLogs', label: 'Company Work Logs' },
  { key: 'warranties', label: 'Warranties' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'maintenanceCompletions', label: 'Maintenance History' },
  { key: 'pets', label: 'Pets' },
  { key: 'vetVisits', label: 'Vet Visits' },
  { key: 'projects', label: 'Projects' },
  { key: 'projectItems', label: 'Project Tasks, Materials & Notes' },
  { key: 'utilityReadings', label: 'Utilities' },
];

interface QuickAddConfig {
  action: QuickAddAction;
  label: string;
  keywords: string;
  icon: React.ReactNode;
}

const QUICK_ADD_ITEMS: QuickAddConfig[] = [
  { action: 'appliance', label: 'Add Item (My Stuff)', keywords: 'new add create appliance equipment tool electronics furniture item stuff', icon: <Package className="h-4 w-4" /> },
  { action: 'vehicle', label: 'Add Vehicle', keywords: 'new add create car truck boat plane tractor vehicle', icon: <Car className="h-4 w-4" /> },
  { action: 'maintenance', label: 'Add Maintenance Schedule', keywords: 'new add create recurring schedule task maintenance filter oil', icon: <Wrench className="h-4 w-4" /> },
  { action: 'log-home-maintenance', label: 'Log Home Maintenance', keywords: 'log record home feature maintenance done completed one-time', icon: <ClipboardList className="h-4 w-4" /> },
  { action: 'utility', label: 'Log Utility Bill', keywords: 'utility bill electric gas water sewer propane oil solar kwh meter usage reading', icon: <Zap className="h-4 w-4" /> },
  { action: 'company', label: 'Add Company / Service', keywords: 'new add create contractor plumber vet electrician company service contact', icon: <Building2 className="h-4 w-4" /> },
  { action: 'warranty', label: 'Add Warranty', keywords: 'new add create warranty coverage protection receipt', icon: <Shield className="h-4 w-4" /> },
  { action: 'pet', label: 'Add Pet', keywords: 'new add create pet dog cat animal vet', icon: <PawPrint className="h-4 w-4" /> },
  { action: 'project', label: 'Add Project', keywords: 'new add create project remodel renovation home improvement', icon: <Hammer className="h-4 w-4" /> },
];

interface QuickNavConfig {
  to: string;
  label: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
}

const QUICK_NAV_ITEMS: QuickNavConfig[] = [
  {
    to: '/quick-reference',
    label: 'House & Pet Sitter Sheet',
    subtitle: 'Printable shutoffs, pet care, and emergency contacts',
    keywords: 'sitter emergency print pdf shutoff breaker wifi contacts quick reference',
    icon: <ShieldAlert className="h-4 w-4" />,
  },
  {
    to: '/household',
    label: 'Household & Drafts',
    subtitle: 'Members, notifications, and pending agent drafts',
    keywords: 'household members invite notifications drafts approvals settings',
    icon: <Inbox className="h-4 w-4" />,
  },
  {
    to: '/household?tab=tokens',
    label: 'API & AI Tokens (MCP)',
    subtitle: 'Connect AI assistants and scripts with scoped tokens',
    keywords: 'ai assistant mcp claude api token automation agent drafts',
    icon: <Bot className="h-4 w-4" />,
  },
];

interface GlobalSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectMaintenance?: (maintenance: MaintenanceSchedule) => void;
  onQuickAdd?: (action: QuickAddAction) => void;
}

interface GlobalSearchDialogBodyProps {
  onClose: () => void;
  onSelectMaintenance?: (maintenance: MaintenanceSchedule) => void;
  onQuickAdd?: (action: QuickAddAction) => void;
}

function GlobalSearchDialogBody({
  onClose,
  onSelectMaintenance,
  onQuickAdd,
}: GlobalSearchDialogBodyProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());

  const { results, totalCount, archivedMatchCount, isLoading, hasQuery } = useGlobalSearch(query, {
    includeArchived,
  });

  useEffect(() => {
    setExpandedGroups(new Set());
  }, [query]);

  const matchingQuickAdds = useMemo(() => {
    if (!onQuickAdd) return [];
    if (!hasQuery) return QUICK_ADD_ITEMS;
    return QUICK_ADD_ITEMS.filter((item) => matchesQuery(query, item.label, item.keywords));
  }, [onQuickAdd, hasQuery, query]);

  const matchingQuickNavs = useMemo(() => {
    if (!hasQuery) return QUICK_NAV_ITEMS;
    return QUICK_NAV_ITEMS.filter((item) => matchesQuery(query, item.label, item.subtitle, item.keywords));
  }, [hasQuery, query]);

  const handleSelect = useCallback(
    (result: SearchResult) => {
      switch (result.type) {
        case 'property':
          navigate('/quick-reference');
          break;
        case 'appliance':
          navigate(`/asset/appliance/${encodeURIComponent(result.id)}`);
          break;
        case 'vehicle':
          navigate(`/asset/vehicle/${encodeURIComponent(result.id)}`);
          break;
        case 'home_feature':
          navigate(`/asset/home-feature/${encodeURIComponent(result.title)}`);
          break;
        case 'company':
          navigate(`/asset/company/${encodeURIComponent(result.id)}`);
          break;
        case 'work_log':
          navigate(`/asset/company/${encodeURIComponent(result.parentId ?? result.id)}`);
          break;
        case 'warranty':
          navigate(`/asset/warranty/${encodeURIComponent(result.id)}`);
          break;
        case 'maintenance':
          onSelectMaintenance?.(result.item as MaintenanceSchedule);
          break;
        case 'maintenance_completion':
          if (result.parentMaintenance) {
            onSelectMaintenance?.(result.parentMaintenance);
          }
          break;
        case 'pet':
          navigate(`/pet/${encodeURIComponent(result.id)}`);
          break;
        case 'vet_visit':
          navigate(`/pet/${encodeURIComponent(result.parentId ?? result.id)}`);
          break;
        case 'project':
          navigate(`/project/${encodeURIComponent(result.id)}`);
          break;
        case 'project_item':
          navigate(`/project/${encodeURIComponent(result.parentId ?? result.id)}`);
          break;
        case 'utility_reading':
          navigate('/?tab=utilities');
          break;
      }
      onClose();
    },
    [navigate, onClose, onSelectMaintenance],
  );

  const handleQuickAdd = useCallback(
    (action: QuickAddAction) => {
      onClose();
      onQuickAdd?.(action);
    },
    [onClose, onQuickAdd],
  );

  const handleQuickNav = useCallback(
    (to: string) => {
      onClose();
      navigate(to);
    },
    [navigate, onClose],
  );

  const toggleExpandGroup = useCallback((groupKey: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      next.add(groupKey);
      return next;
    });
  }, []);

  const renderResultItem = (result: SearchResult) => (
    <CommandItem
      key={`${result.type}-${result.id}`}
      value={`${result.type}-${result.id}-${result.title}`}
      onSelect={() => handleSelect(result)}
      className="flex items-center gap-3 py-2.5"
    >
      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted shrink-0">
        {typeIcons[result.type]}
      </div>
      <div className="flex flex-col flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium truncate">{result.title}</span>
          {result.isArchived && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0 text-muted-foreground">
              Archived
            </Badge>
          )}
        </div>
        {(result.subtitle || result.meta) && (
          <span className="text-xs text-muted-foreground truncate">
            {[result.subtitle, result.meta].filter(Boolean).join(' • ')}
          </span>
        )}
      </div>
    </CommandItem>
  );

  const nonEmptyGroups = RESULT_GROUPS.filter((g) => results[g.key].length > 0);
  const hasRecordResults = totalCount > 0;
  const hasActionResults = matchingQuickAdds.length > 0 || matchingQuickNavs.length > 0;

  return (
    <>
      <CommandInput
        placeholder="Search records, notes, serial numbers, or actions..."
        value={query}
        onValueChange={setQuery}
      />
      <CommandList className="max-h-[420px]">
        {isLoading && hasQuery && (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {!isLoading && hasQuery && !hasRecordResults && !hasActionResults && (
          <CommandEmpty>
            <div className="space-y-1">
              <p>No results found for &ldquo;{query}&rdquo;</p>
              {!includeArchived && archivedMatchCount > 0 && (
                <button
                  type="button"
                  onClick={() => setIncludeArchived(true)}
                  className="text-xs text-primary hover:underline"
                >
                  Search {archivedMatchCount} archived match{archivedMatchCount !== 1 ? 'es' : ''}
                </button>
              )}
            </div>
          </CommandEmpty>
        )}

        {/* Record results when querying */}
        {hasQuery &&
          nonEmptyGroups.map((group, idx) => {
            const items = results[group.key];
            const isExpanded = expandedGroups.has(group.key);
            const visible = isExpanded ? items : items.slice(0, RESULT_PREVIEW_LIMIT);
            const hiddenCount = items.length - visible.length;

            return (
              <Fragment key={group.key}>
                {idx > 0 && <CommandSeparator />}
                <CommandGroup heading={group.label}>
                  {visible.map(renderResultItem)}
                  {hiddenCount > 0 && (
                    <CommandItem
                      value={`__expand-${group.key}`}
                      onSelect={() => toggleExpandGroup(group.key)}
                      className="justify-center py-2 text-xs text-primary font-medium"
                    >
                      Show all {items.length} {group.label.toLowerCase()}
                    </CommandItem>
                  )}
                </CommandGroup>
              </Fragment>
            );
          })}

        {/* Quick Actions & Quick Navigation */}
        {hasActionResults && (
          <>
            {hasQuery && hasRecordResults && <CommandSeparator />}
            {matchingQuickAdds.length > 0 && (
              <CommandGroup heading="Quick Actions">
                {matchingQuickAdds.map((item) => (
                  <CommandItem
                    key={`action-${item.action}`}
                    value={`action-${item.action}-${item.label}`}
                    onSelect={() => handleQuickAdd(item.action)}
                    className="flex items-center gap-3 py-2"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
                      {item.icon}
                    </div>
                    <span className="font-medium flex-1 truncate">{item.label}</span>
                    <Plus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {matchingQuickNavs.length > 0 && (
              <>
                {matchingQuickAdds.length > 0 && <CommandSeparator />}
                <CommandGroup heading="Quick Reference & Household">
                  {matchingQuickNavs.map((item) => (
                    <CommandItem
                      key={`nav-${item.to}`}
                      value={`nav-${item.to}-${item.label}`}
                      onSelect={() => handleQuickNav(item.to)}
                      className="flex items-center gap-3 py-2"
                    >
                      <div className="flex h-7 w-7 items-center justify-center rounded-md bg-muted shrink-0">
                        {item.icon}
                      </div>
                      <div className="flex flex-col flex-1 min-w-0">
                        <span className="font-medium truncate">{item.label}</span>
                        <span className="text-xs text-muted-foreground truncate">{item.subtitle}</span>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </>
        )}
      </CommandList>

      {/* Footer with result count, archived toggle, and keyboard shortcut hint */}
      <div className="border-t px-3 py-2 text-xs text-muted-foreground flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {hasQuery && hasRecordResults && (
            <span className="shrink-0">
              {totalCount} result{totalCount !== 1 ? 's' : ''}
            </span>
          )}
          <button
            type="button"
            onClick={() => setIncludeArchived((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-md border transition-colors truncate',
              includeArchived
                ? 'border-primary/40 bg-primary/10 text-primary font-medium'
                : 'border-border bg-background/60 hover:bg-muted text-muted-foreground',
            )}
          >
            <Archive className="h-3 w-3 shrink-0" />
            <span>
              {includeArchived
                ? 'Showing archived'
                : `Include archived${hasQuery && archivedMatchCount > 0 ? ` (${archivedMatchCount})` : ''}`}
            </span>
          </button>
        </div>
        <span className="flex items-center gap-1 shrink-0">
          <kbd className="pointer-events-none inline-flex h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
            <span className="text-xs">⌘</span>K
          </kbd>
          <span className="hidden sm:inline">to toggle</span>
        </span>
      </div>
    </>
  );
}

export function GlobalSearchDialog({
  open,
  onOpenChange,
  onSelectMaintenance,
  onQuickAdd,
}: GlobalSearchDialogProps) {
  // Handle keyboard shortcut (Cmd+K / Ctrl+K)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
    };

    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, [open, onOpenChange]);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} shouldFilter={false}>
      {open && (
        <GlobalSearchDialogBody
          onClose={() => onOpenChange(false)}
          onSelectMaintenance={onSelectMaintenance}
          onQuickAdd={onQuickAdd}
        />
      )}
    </CommandDialog>
  );
}
