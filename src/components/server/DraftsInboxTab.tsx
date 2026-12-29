import { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Inbox,
  Loader2,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Skeleton } from '@/components/ui/skeleton';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useDraftActions, useDrafts } from '@/hooks/server/useDrafts';
import { toast } from '@/hooks/useToast';
import { ApiError } from '@/lib/api/client';
import type { ServerDraft } from '@/lib/api/drafts';
import { cn } from '@/lib/utils';

type DraftFilter = 'all' | 'agent' | 'personal';

const RECORD_TYPE_LABELS: Record<string, string> = {
  property: 'Property',
  room: 'Room',
  feature: 'Home Feature',
  item: 'Item',
  vehicle: 'Vehicle',
  company: 'Company',
  work_log: 'Work Log',
  maintenance: 'Maintenance',
  completion: 'Completion',
  warranty: 'Warranty',
  pet: 'Pet',
  vet_visit: 'Vet Visit',
  project: 'Project',
  project_entry: 'Project Entry',
  task: 'Task',
  material: 'Material',
  research_note: 'Research Note',
  utility_reading: 'Utility Bill',
  link: 'Link Change',
};

function formatDraftAction(draft: ServerDraft): string {
  const typeLabel = RECORD_TYPE_LABELS[draft.record_type] ?? draft.record_type.replace(/_/g, ' ');
  if (draft.record_type === 'link') return 'Link Change';
  return draft.target_id ? `Edit ${typeLabel}` : `New ${typeLabel}`;
}

function formatProvenance(draftedBy: string | null): { label: string; isAgent: boolean } {
  if (!draftedBy) return { label: 'Personal', isAgent: false };
  if (draftedBy.startsWith('agent:')) return { label: 'Agent', isAgent: true };
  if (draftedBy.startsWith('importer:')) return { label: 'Importer', isAgent: false };
  return { label: draftedBy, isAgent: false };
}

function formatKey(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatValue(val: unknown): string {
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'object' && val !== null) return JSON.stringify(val);
  return String(val);
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

export function DraftsInboxTab() {
  const { household } = useServerSession();
  const { data: drafts = [], isLoading } = useDrafts();
  const { approve, discard } = useDraftActions();
  const isReader = household?.role === 'reader';

  const [filter, setFilter] = useState<DraftFilter>('all');
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [openRawIds, setOpenRawIds] = useState<Set<string>>(() => new Set());

  const agentCount = useMemo(
    () => drafts.filter((d) => d.drafted_by?.startsWith('agent:')).length,
    [drafts],
  );
  const personalCount = useMemo(
    () => drafts.filter((d) => !d.drafted_by).length,
    [drafts],
  );
  const showFilters = agentCount > 0 && personalCount > 0;

  const activeFilter: DraftFilter = showFilters ? filter : 'all';
  const filteredDrafts = useMemo(() => {
    if (activeFilter === 'agent') return drafts.filter((d) => d.drafted_by?.startsWith('agent:'));
    if (activeFilter === 'personal') return drafts.filter((d) => !d.drafted_by);
    return drafts;
  }, [drafts, activeFilter]);

  const setBusy = (id: string, busy: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleRaw = (id: string) => {
    setOpenRawIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApprove = async (draft: ServerDraft) => {
    setBusy(draft.id, true);
    try {
      await approve(draft.id);
      toast({
        title: 'Draft approved',
        description: `${formatDraftAction(draft)} applied to your household records.`,
      });
    } catch (err) {
      let message = 'Failed to apply draft. Please try again.';
      if (err instanceof ApiError) {
        if (err.isConflict) message = 'The target record changed since this draft was created (409 conflict).';
        else if (err.status === 400 && err.code) message = err.code;
        else if (err.code) message = err.code;
      }
      toast({ title: 'Could not approve draft', description: message, variant: 'destructive' });
    } finally {
      setBusy(draft.id, false);
    }
  };

  const handleDiscard = async (draft: ServerDraft) => {
    setBusy(draft.id, true);
    try {
      await discard(draft.id);
      toast({ title: 'Draft discarded', description: `${formatDraftAction(draft)} was removed.` });
    } catch {
      toast({ title: 'Error', description: 'Could not discard draft.', variant: 'destructive' });
    } finally {
      setBusy(draft.id, false);
    }
  };

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Inbox className="h-5 w-5 text-primary" />
              Drafts &amp; Proposals
              {drafts.length > 0 && (
                <Badge variant="secondary" className="text-xs">{drafts.length}</Badge>
              )}
            </CardTitle>
            <CardDescription>
              Review and approve proposed creates, edits, and links before they update your household records.
            </CardDescription>
          </div>
        </div>

        {showFilters && (
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'all', label: 'All', count: drafts.length },
              { id: 'agent', label: 'Agent Proposals', count: agentCount },
              { id: 'personal', label: 'My Drafts', count: personalCount },
            ] as const).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors',
                  activeFilter === chip.id
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span>{chip.label}</span>
                <span className="text-[10px] opacity-80">{chip.count}</span>
              </button>
            ))}
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full rounded-lg" />
            <Skeleton className="h-28 w-full rounded-lg" />
          </div>
        ) : filteredDrafts.length === 0 ? (
          <div className="text-center py-10 border border-dashed rounded-lg space-y-2">
            <Bot className="h-10 w-10 mx-auto text-muted-foreground/40" />
            <p className="text-sm font-medium">No pending drafts</p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              When AI or MCP assistants call <code className="px-1 py-0.5 rounded bg-muted">create_draft</code>, their proposals appear here for you to review and approve before changing any record.
            </p>
          </div>
        ) : (
          filteredDrafts.map((draft) => {
            const provenance = formatProvenance(draft.drafted_by);
            const isBusy = busyIds.has(draft.id);
            const isRawOpen = openRawIds.has(draft.id);
            const entries = Object.entries(draft.content ?? {}).filter(
              ([, v]) => v !== null && v !== undefined && v !== '',
            );

            return (
              <div key={draft.id} className="rounded-lg border p-4 space-y-3 bg-card">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className="text-xs font-medium">
                      {formatDraftAction(draft)}
                    </Badge>
                    <Badge
                      variant={provenance.isAgent ? 'default' : 'secondary'}
                      className="text-xs"
                    >
                      {provenance.isAgent && <Bot className="h-3 w-3 mr-1" />}
                      {provenance.label}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      {formatTimestamp(draft.updated_utc)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      disabled={isBusy || isReader}
                      title={isReader ? 'Readers cannot approve drafts' : 'Apply this draft to household records'}
                      onClick={() => void handleApprove(draft)}
                      className="bg-green-600 hover:bg-green-700 text-white"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5 mr-1.5" />
                      )}
                      Approve &amp; Apply
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      className="text-destructive hover:text-destructive"
                      onClick={() => void handleDiscard(draft)}
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                      Discard
                    </Button>
                  </div>
                </div>

                {draft.note && (
                  <p className="text-sm text-muted-foreground italic border-l-2 border-primary/30 pl-3">
                    {draft.note}
                  </p>
                )}

                {entries.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-lg bg-muted/40 text-sm">
                    {entries.map(([k, v]) => (
                      <div key={k} className="min-w-0">
                        <p className="text-xs text-muted-foreground">{formatKey(k)}</p>
                        <p className="font-medium break-words">{formatValue(v)}</p>
                      </div>
                    ))}
                  </div>
                )}

                <Collapsible open={isRawOpen} onOpenChange={() => toggleRaw(draft.id)}>
                  <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                    {isRawOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    Raw JSON
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-2">
                    <pre className="p-3 rounded-lg bg-muted text-xs overflow-x-auto font-mono">
                      {JSON.stringify(draft.content, null, 2)}
                    </pre>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            );
          })
        )}

        {isReader && drafts.length > 0 && (
          <p className="text-xs text-muted-foreground">
            You have read-only access in this household and cannot approve drafts.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
