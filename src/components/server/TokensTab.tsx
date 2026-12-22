import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useServerSession } from '@/contexts/ServerSessionContext';
import { useAuthTokenActions, useAuthTokens } from '@/hooks/server/useAuthTokens';
import { toast } from '@/hooks/useToast';
import {
  ALLOWED_SCOPES_BY_KIND,
  buildMcpConfigSnippet,
  mcpEndpointUrl,
  type AuthToken,
  type MintableTokenKind,
  type MintedToken,
  type TokenKind,
  type TokenScope,
  type TokenVisibility,
} from '@/lib/api/tokens';

const KIND_LABELS: Record<TokenKind, string> = {
  mcp: 'AI Assistant (MCP)',
  api: 'Personal API',
  peer_app: 'Peer App',
  device: 'Paired Device',
};

const SCOPE_LABELS: Record<TokenScope, string> = {
  read: 'Read records',
  draft: 'Propose drafts',
  write: 'Direct write (bypasses Drafts)',
  backlink: 'Cross-app backlinks',
  peer: 'Connected app: list businesses and projects',
};

const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never expires' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: '365d', label: '1 year' },
] as const;

type ExpiryOption = (typeof EXPIRY_OPTIONS)[number]['value'];

function defaultScopesFor(kind: MintableTokenKind): TokenScope[] {
  if (kind === 'mcp') return ['read', 'draft'];
  if (kind === 'peer_app') return ['read', 'backlink'];
  return ['read'];
}

function expiresUtcFor(option: ExpiryOption): string | null {
  if (option === 'never') return null;
  const days = option === '30d' ? 30 : option === '90d' ? 90 : 365;
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function isExpired(iso: string | null): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() <= Date.now();
}

async function copyText(text: string, label: string, onCopied?: () => void) {
  try {
    await navigator.clipboard.writeText(text);
    onCopied?.();
    toast({ title: 'Copied', description: `${label} copied to clipboard.` });
  } catch {
    toast({ title: 'Copy failed', description: 'Could not copy to clipboard.', variant: 'destructive' });
  }
}

export function TokensTab() {
  const { households, household } = useServerSession();
  const { data: tokens = [], isLoading } = useAuthTokens();
  const { mint, update, revoke } = useAuthTokenActions();

  const endpoint = mcpEndpointUrl();

  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [newlyMinted, setNewlyMinted] = useState<MintedToken | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Create dialog state
  const [createOpen, setCreateOpen] = useState(false);
  const [kind, setKind] = useState<MintableTokenKind>('mcp');
  const [label, setLabel] = useState('');
  const [scopes, setScopes] = useState<TokenScope[]>(['read', 'draft']);
  const [allHouseholds, setAllHouseholds] = useState(true);
  const [selectedHouseholds, setSelectedHouseholds] = useState<string[]>([]);
  const [visibilities, setVisibilities] = useState<TokenVisibility[]>(['household']);
  const [expiry, setExpiry] = useState<ExpiryOption>('90d');

  // Edit dialog state
  const [editing, setEditing] = useState<AuthToken | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editScopes, setEditScopes] = useState<TokenScope[]>([]);
  const [editAllHouseholds, setEditAllHouseholds] = useState(true);
  const [editHouseholds, setEditHouseholds] = useState<string[]>([]);
  const [editVisibilities, setEditVisibilities] = useState<TokenVisibility[]>(['household']);

  // Revoke confirmation
  const [revoking, setRevoking] = useState<AuthToken | null>(null);

  const openCreate = () => {
    setKind('mcp');
    setLabel('');
    setScopes(defaultScopesFor('mcp'));
    setAllHouseholds(true);
    setSelectedHouseholds(household ? [household.slug] : []);
    setVisibilities(['household']);
    setExpiry('90d');
    setCreateOpen(true);
  };

  const handleKindChange = (next: MintableTokenKind) => {
    setKind(next);
    setScopes(defaultScopesFor(next));
  };

  const toggleScope = (list: TokenScope[], setList: (v: TokenScope[]) => void, scope: TokenScope) => {
    setList(list.includes(scope) ? list.filter((s) => s !== scope) : [...list, scope]);
  };

  const toggleVisibility = (
    list: TokenVisibility[],
    setList: (v: TokenVisibility[]) => void,
    vis: TokenVisibility,
  ) => {
    setList(list.includes(vis) ? list.filter((v) => v !== vis) : [...list, vis]);
  };

  const toggleHousehold = (list: string[], setList: (v: string[]) => void, slug: string) => {
    setList(list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug]);
  };

  const handleCreate = async () => {
    const trimmed = label.trim();
    if (!trimmed) {
      toast({ title: 'Label required', description: 'Give this token a descriptive name.', variant: 'destructive' });
      return;
    }
    if (scopes.length === 0) {
      toast({ title: 'Select a scope', description: 'Choose at least one permission.', variant: 'destructive' });
      return;
    }
    if (visibilities.length === 0) {
      toast({ title: 'Select visibility', description: 'Choose at least one record visibility.', variant: 'destructive' });
      return;
    }
    const targetHouseholds = allHouseholds ? ['*'] : selectedHouseholds;
    if (targetHouseholds.length === 0) {
      toast({ title: 'Select a household', description: 'Pick at least one household or allow all.', variant: 'destructive' });
      return;
    }

    try {
      const created = await mint.mutateAsync({
        kind,
        label: trimmed,
        scopes,
        households: targetHouseholds,
        allowed_visibilities: visibilities,
        expires_utc: expiresUtcFor(expiry),
      });
      setNewlyMinted(created);
      setCopiedSecret(false);
      setCopiedSnippet(false);
      setCreateOpen(false);
      toast({ title: 'Token created', description: 'Copy it now — it will not be shown again.' });
    } catch (e) {
      toast({
        title: 'Could not create token',
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const openEdit = (token: AuthToken) => {
    setEditing(token);
    setEditLabel(token.label);
    setEditScopes([...token.scopes]);
    const isAll = token.households.includes('*');
    setEditAllHouseholds(isAll);
    setEditHouseholds(isAll ? (household ? [household.slug] : []) : [...token.households]);
    setEditVisibilities([...token.allowed_visibilities]);
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    const trimmed = editLabel.trim();
    if (!trimmed || editScopes.length === 0 || editVisibilities.length === 0) {
      toast({ title: 'Missing fields', description: 'Label, scope, and visibility are required.', variant: 'destructive' });
      return;
    }
    const targetHouseholds = editAllHouseholds ? ['*'] : editHouseholds;
    if (targetHouseholds.length === 0) {
      toast({ title: 'Select a household', description: 'Pick at least one household or allow all.', variant: 'destructive' });
      return;
    }

    try {
      await update.mutateAsync({
        id: editing.id,
        input: {
          label: trimmed,
          scopes: editScopes,
          households: targetHouseholds,
          allowed_visibilities: editVisibilities,
        },
      });
      setEditing(null);
      toast({ title: 'Token updated' });
    } catch (e) {
      toast({
        title: 'Could not update token',
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const handleRevoke = async () => {
    if (!revoking) return;
    try {
      await revoke.mutateAsync(revoking.id);
      setRevoking(null);
      toast({ title: 'Token revoked', description: `"${revoking.label}" can no longer access your server.` });
    } catch (e) {
      toast({
        title: 'Could not revoke token',
        description: e instanceof Error ? e.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  const snippet =
    newlyMinted?.kind === 'mcp' ? buildMcpConfigSnippet(endpoint, newlyMinted.token) : '';

  return (
    <div className="space-y-6">
      {/* Intro & MCP Endpoint */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0 flex-wrap">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-primary" />
              AI Assistants (MCP) &amp; API Tokens
            </CardTitle>
            <CardDescription className="max-w-2xl">
              Connect MCP-compatible AI assistants (like Claude or Cursor) or scripts to your
              CypherLog server. MCP tokens can read records and propose changes as{' '}
              <Link to="/household?tab=drafts" className="text-primary hover:underline">
                Drafts
              </Link>{' '}
              for your approval — they never overwrite or hard-delete data directly.
            </CardDescription>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4 mr-1.5" />
            Create Token
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label className="text-xs uppercase tracking-wide text-muted-foreground">
            MCP Endpoint URL
          </Label>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate rounded-md border bg-muted/50 px-3 py-2 text-xs font-mono">
              {endpoint}
            </code>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void copyText(endpoint, 'MCP endpoint URL', () => {
                  setCopiedEndpoint(true);
                  setTimeout(() => setCopiedEndpoint(false), 1800);
                })
              }
            >
              {copiedEndpoint ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
              <span className="ml-1.5 hidden sm:inline">Copy</span>
            </Button>
          </div>
          {household && (
            <p className="text-xs text-muted-foreground">
              Active household slug: <code className="font-mono text-foreground">{household.slug}</code>
            </p>
          )}
        </CardContent>
      </Card>

      {/* One-time newly minted secret banner */}
      {newlyMinted && (
        <Alert className="border-primary/50 bg-primary/5">
          <KeyRound className="h-4 w-4 text-primary" />
          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <AlertTitle>Save your new token &ldquo;{newlyMinted.label}&rdquo;</AlertTitle>
                <AlertDescription>
                  Copy this token now. For security, it is only shown once and cannot be retrieved
                  later.
                </AlertDescription>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0"
                onClick={() => setNewlyMinted(null)}
                aria-label="Dismiss token banner"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <code className="flex-1 min-w-0 break-all rounded-md border bg-background px-3 py-2 text-xs font-mono">
                {newlyMinted.token}
              </code>
              <Button
                size="sm"
                onClick={() =>
                  void copyText(newlyMinted.token, 'Token', () => {
                    setCopiedSecret(true);
                    setTimeout(() => setCopiedSecret(false), 1800);
                  })
                }
              >
                {copiedSecret ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span className="ml-1.5">Copy</span>
              </Button>
            </div>

            {snippet && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs text-muted-foreground">
                    Example MCP Client Configuration
                  </Label>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void copyText(snippet, 'MCP JSON config', () => {
                        setCopiedSnippet(true);
                        setTimeout(() => setCopiedSnippet(false), 1800);
                      })
                    }
                  >
                    {copiedSnippet ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span className="ml-1.5">Copy JSON</span>
                  </Button>
                </div>
                <pre className="rounded-md border bg-background p-3 text-xs font-mono overflow-x-auto">
                  {snippet}
                </pre>
              </div>
            )}
          </div>
        </Alert>
      )}

      {/* Active tokens list */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Active Tokens</CardTitle>
          <CardDescription>
            Review, tighten permissions on, or revoke any existing token.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : tokens.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground space-y-2">
              <KeyRound className="h-8 w-8 mx-auto opacity-30" />
              <p className="text-sm">No API or MCP tokens created yet.</p>
              <Button variant="link" onClick={openCreate}>
                Create your first token
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {tokens.map((t) => {
                const expired = isExpired(t.expires_utc);
                return (
                  <div
                    key={t.id}
                    className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 rounded-lg border bg-card p-4"
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-foreground">{t.label}</span>
                        <Badge variant={t.kind === 'mcp' ? 'default' : 'secondary'}>
                          {KIND_LABELS[t.kind]}
                        </Badge>
                        {expired && <Badge variant="destructive">Expired</Badge>}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {t.scopes.map((s) => (
                          <Badge key={s} variant="outline" className="text-xs font-normal">
                            {s}
                          </Badge>
                        ))}
                        {t.households.map((h) => (
                          <Badge key={h} variant="outline" className="text-xs font-normal">
                            {h === '*' ? 'All households' : h}
                          </Badge>
                        ))}
                        {t.allowed_visibilities.map((v) => (
                          <Badge key={v} variant="outline" className="text-xs font-normal">
                            {v}
                          </Badge>
                        ))}
                      </div>

                      <p className="text-xs text-muted-foreground">
                        Created {formatDate(t.created_utc)} · Last used {formatDate(t.last_used_utc)} ·{' '}
                        {t.expires_utc ? `Expires ${formatDate(t.expires_utc)}` : 'No expiration'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button variant="outline" size="sm" onClick={() => openEdit(t)}>
                        <Pencil className="h-3.5 w-3.5 mr-1" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setRevoking(t)}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        Revoke
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Token Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Access Token</DialogTitle>
            <DialogDescription>
              Grant scoped access to an AI assistant (MCP), personal script, or peer app.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="tok-kind">Token type</Label>
              <Select value={kind} onValueChange={(v) => handleKindChange(v as MintableTokenKind)}>
                <SelectTrigger id="tok-kind">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mcp">AI Assistant (MCP) — read &amp; propose drafts</SelectItem>
                  <SelectItem value="api">Personal API — REST scripts &amp; automations</SelectItem>
                  <SelectItem value="peer_app">Peer App — cross-app links</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tok-label">Label *</Label>
              <Input
                id="tok-label"
                maxLength={100}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={kind === 'mcp' ? 'e.g. Claude Desktop' : 'e.g. Home Backup Script'}
              />
            </div>

            <div className="space-y-2">
              <Label>Permissions</Label>
              <div className="space-y-2 rounded-md border p-3">
                {ALLOWED_SCOPES_BY_KIND[kind].map((scope) => (
                  <label key={scope} className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={scopes.includes(scope)}
                      onCheckedChange={() => toggleScope(scopes, setScopes, scope)}
                    />
                    <span>{SCOPE_LABELS[scope]}</span>
                  </label>
                ))}
              </div>
              {kind === 'api' && scopes.includes('write') && (
                <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Direct write lets this token create, edit, and soft-delete records without Draft approval.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Households</Label>
              <div className="space-y-2 rounded-md border p-3">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={allHouseholds}
                    onCheckedChange={(checked) => setAllHouseholds(Boolean(checked))}
                  />
                  <span>All my households</span>
                </label>
                {!allHouseholds && households.length > 0 && (
                  <div className="pl-6 space-y-1.5 pt-1">
                    {households.map((h) => (
                      <label key={h.slug} className="flex items-center gap-2 text-sm cursor-pointer">
                        <Checkbox
                          checked={selectedHouseholds.includes(h.slug)}
                          onCheckedChange={() =>
                            toggleHousehold(selectedHouseholds, setSelectedHouseholds, h.slug)
                          }
                        />
                        <span>
                          {h.title} <span className="text-xs text-muted-foreground">({h.slug})</span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Record visibility</Label>
              <div className="space-y-2 rounded-md border p-3">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={visibilities.includes('household')}
                    onCheckedChange={() =>
                      toggleVisibility(visibilities, setVisibilities, 'household')
                    }
                  />
                  <span>Shared household records</span>
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Checkbox
                    checked={visibilities.includes('private')}
                    onCheckedChange={() =>
                      toggleVisibility(visibilities, setVisibilities, 'private')
                    }
                  />
                  <span>Include my private records</span>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tok-expiry">Expiration</Label>
              <Select value={expiry} onValueChange={(v) => setExpiry(v as ExpiryOption)}>
                <SelectTrigger id="tok-expiry">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPIRY_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={mint.isPending}>
              Cancel
            </Button>
            <Button onClick={() => void handleCreate()} disabled={mint.isPending}>
              {mint.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Create Token
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Token Dialog */}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Token</DialogTitle>
            <DialogDescription>
              {editing ? `Update permissions for "${editing.label}" (${KIND_LABELS[editing.kind]}).` : ''}
            </DialogDescription>
          </DialogHeader>

          {editing && (
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="edit-tok-label">Label *</Label>
                <Input
                  id="edit-tok-label"
                  maxLength={100}
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Permissions</Label>
                <div className="space-y-2 rounded-md border p-3">
                  {ALLOWED_SCOPES_BY_KIND[editing.kind].map((scope) => (
                    <label key={scope} className="flex items-center gap-2 text-sm cursor-pointer">
                      <Checkbox
                        checked={editScopes.includes(scope)}
                        onCheckedChange={() => toggleScope(editScopes, setEditScopes, scope)}
                      />
                      <span>{SCOPE_LABELS[scope]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Households</Label>
                <div className="space-y-2 rounded-md border p-3">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={editAllHouseholds}
                      onCheckedChange={(checked) => setEditAllHouseholds(Boolean(checked))}
                    />
                    <span>All my households</span>
                  </label>
                  {!editAllHouseholds && households.length > 0 && (
                    <div className="pl-6 space-y-1.5 pt-1">
                      {households.map((h) => (
                        <label key={h.slug} className="flex items-center gap-2 text-sm cursor-pointer">
                          <Checkbox
                            checked={editHouseholds.includes(h.slug)}
                            onCheckedChange={() =>
                              toggleHousehold(editHouseholds, setEditHouseholds, h.slug)
                            }
                          />
                          <span>
                            {h.title} <span className="text-xs text-muted-foreground">({h.slug})</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Record visibility</Label>
                <div className="space-y-2 rounded-md border p-3">
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={editVisibilities.includes('household')}
                      onCheckedChange={() =>
                        toggleVisibility(editVisibilities, setEditVisibilities, 'household')
                      }
                    />
                    <span>Shared household records</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={editVisibilities.includes('private')}
                      onCheckedChange={() =>
                        toggleVisibility(editVisibilities, setEditVisibilities, 'private')
                      }
                    />
                    <span>Include my private records</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={update.isPending}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveEdit()} disabled={update.isPending}>
              {update.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Token Confirmation */}
      <AlertDialog open={!!revoking} onOpenChange={(open) => !open && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke token &ldquo;{revoking?.label}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              Any AI assistant, script, or app using this token will lose access immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revoke.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void handleRevoke()}
              disabled={revoke.isPending}
            >
              Revoke Token
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
