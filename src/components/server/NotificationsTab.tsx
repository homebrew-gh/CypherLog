import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Info,
  KeyRound,
  Loader2,
  Mail,
  Plus,
  Send,
  Trash2,
  Webhook,
} from 'lucide-react';
import { nip19 } from 'nostr-tools';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  useNostrNotificationSender,
  useNotificationChannelActions,
  useNotificationChannels,
} from '@/hooks/server/useNotificationChannels';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { toast } from '@/hooks/useToast';
import { ApiError } from '@/lib/api/client';
import { isNativeApp } from '@/lib/api/server';
import type { NotificationChannel, NotificationChannelKind } from '@/lib/api/notifications';

const KIND_LABELS: Record<NotificationChannelKind, string> = {
  nostr_dm: 'Nostr DM',
  email: 'Email',
  shoutrrr: 'Shoutrrr',
  webhook: 'Webhook',
};

const EVENT_LABELS: Record<string, string> = {
  maintenance_due: 'Maintenance due',
  warranty_expiring: 'Warranty expiring',
  backup_failure: 'Backup failure',
};

const FALLBACK_EVENTS = ['maintenance_due', 'warranty_expiring', 'backup_failure'];

function formatEventLabel(eventKey: string): string {
  return EVENT_LABELS[eventKey] ?? eventKey.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

function getKindIcon(kind: NotificationChannelKind) {
  switch (kind) {
    case 'nostr_dm':
      return KeyRound;
    case 'email':
      return Mail;
    case 'shoutrrr':
      return Bell;
    case 'webhook':
      return Webhook;
  }
}

export function NotificationsTab() {
  const { data, isLoading } = useNotificationChannels();
  const { data: sender } = useNostrNotificationSender();
  const { addChannel, updateChannel, removeChannel, sendTest, verifyChannel } = useNotificationChannelActions();
  const { user } = useCurrentUser();

  const channels = data?.channels ?? [];
  const availableEvents = data?.events?.length ? data.events : FALLBACK_EVENTS;

  const [copiedSender, setCopiedSender] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [deletingChannel, setDeletingChannel] = useState<NotificationChannel | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [verifyCodes, setVerifyCodes] = useState<Record<string, string>>({});
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());

  // Add Channel dialog state
  const [kind, setKind] = useState<NotificationChannelKind>('nostr_dm');
  const [label, setLabel] = useState('');
  const [npubInput, setNpubInput] = useState('');
  const [relaysInput, setRelaysInput] = useState('wss://relay.damus.io\nwss://nos.lol');
  const [emailInput, setEmailInput] = useState('');
  const [shoutrrrInput, setShoutrrrInput] = useState('');
  const [webhookInput, setWebhookInput] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(availableEvents);
  const [submitting, setSubmitting] = useState(false);

  const setBusy = (id: string, active: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const handleOpenAdd = () => {
    setKind('nostr_dm');
    setLabel('');
    let defaultNpub = '';
    if (user?.pubkey) {
      try {
        defaultNpub = nip19.npubEncode(user.pubkey);
      } catch {
        defaultNpub = '';
      }
    }
    setNpubInput(defaultNpub);
    setRelaysInput('wss://relay.damus.io\nwss://nos.lol');
    setEmailInput('');
    setShoutrrrInput('');
    setWebhookInput('');
    setSelectedEvents([...availableEvents]);
    setAddOpen(true);
  };

  const handleCopySender = async () => {
    if (!sender?.npub) return;
    try {
      await navigator.clipboard.writeText(sender.npub);
      setCopiedSender(true);
      toast({ title: 'Copied', description: 'Server notification npub copied to clipboard.' });
      setTimeout(() => setCopiedSender(false), 2000);
    } catch {
      toast({ title: 'Copy failed', description: 'Copy the npub manually.', variant: 'destructive' });
    }
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      toast({ title: 'Label required', description: 'Give this notification channel a name.', variant: 'destructive' });
      return;
    }

    let config: Record<string, unknown>;
    if (kind === 'nostr_dm') {
      const npub = npubInput.trim();
      const relays = relaysInput
        .split(/[\n,]+/)
        .map((r) => r.trim())
        .filter(Boolean);
      if (!npub) {
        toast({ title: 'npub required', description: 'Enter the recipient Nostr public key.', variant: 'destructive' });
        return;
      }
      if (relays.length === 0 || relays.length > 5 || relays.some((r) => !(r.startsWith('wss://') || r.startsWith('ws://')))) {
        toast({
          title: 'Invalid relays',
          description: 'Enter 1 to 5 relay URLs starting with wss:// or ws://.',
          variant: 'destructive',
        });
        return;
      }
      config = { npub, relays };
    } else if (kind === 'email') {
      if (!emailInput.trim()) {
        toast({ title: 'Email required', description: 'Enter an email address.', variant: 'destructive' });
        return;
      }
      config = { address: emailInput.trim() };
    } else if (kind === 'shoutrrr') {
      if (!shoutrrrInput.trim()) {
        toast({ title: 'URL required', description: 'Enter a valid Shoutrrr URL.', variant: 'destructive' });
        return;
      }
      config = { url: shoutrrrInput.trim() };
    } else {
      const url = webhookInput.trim();
      if (!(url.startsWith('https://') || url.startsWith('http://'))) {
        toast({ title: 'Invalid URL', description: 'Enter an https:// or http:// webhook URL.', variant: 'destructive' });
        return;
      }
      config = { url };
    }

    setSubmitting(true);
    try {
      const created = await addChannel({
        kind,
        label: cleanLabel,
        config,
        events: selectedEvents,
      });
      setAddOpen(false);
      toast({
        title: 'Channel added',
        description: created.test_sent
          ? 'A 6-digit verification code was sent. Enter it below to verify this channel.'
          : 'Channel saved, but the test code could not be sent yet. Try "Send Test" after checking your settings.',
      });
    } catch (err) {
      toast({
        title: 'Could not add channel',
        description: err instanceof ApiError && err.code ? err.code : 'Check your channel details and try again.',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleEnabled = async (channel: NotificationChannel, enabled: boolean) => {
    setBusy(channel.id, true);
    try {
      await updateChannel(channel.id, { enabled });
    } catch {
      toast({ title: 'Error', description: 'Could not update channel.', variant: 'destructive' });
    } finally {
      setBusy(channel.id, false);
    }
  };

  const handleToggleEvent = async (channel: NotificationChannel, eventKey: string, checked: boolean) => {
    const nextEvents = checked
      ? Array.from(new Set([...channel.events, eventKey]))
      : channel.events.filter((e) => e !== eventKey);
    setBusy(channel.id, true);
    try {
      await updateChannel(channel.id, { events: nextEvents });
    } catch {
      toast({ title: 'Error', description: 'Could not update event subscriptions.', variant: 'destructive' });
    } finally {
      setBusy(channel.id, false);
    }
  };

  const handleSendTest = async (channel: NotificationChannel) => {
    setBusy(channel.id, true);
    try {
      await sendTest(channel.id);
      toast({
        title: 'Test sent',
        description: channel.verified
          ? `Sent a test message to "${channel.label}".`
          : `Sent a 6-digit verification code to "${channel.label}".`,
      });
    } catch {
      toast({
        title: 'Test failed',
        description: 'The server could not deliver a test message to this channel.',
        variant: 'destructive',
      });
    } finally {
      setBusy(channel.id, false);
    }
  };

  const handleVerify = async (channel: NotificationChannel) => {
    const code = (verifyCodes[channel.id] ?? '').trim();
    if (!code) return;
    setBusy(channel.id, true);
    try {
      await verifyChannel(channel.id, code);
      setVerifyCodes((prev) => ({ ...prev, [channel.id]: '' }));
      toast({ title: 'Channel verified', description: `"${channel.label}" is ready to receive alerts.` });
    } catch {
      toast({
        title: 'Invalid code',
        description: 'That verification code did not match or has expired.',
        variant: 'destructive',
      });
    } finally {
      setBusy(channel.id, false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingChannel) return;
    setDeleting(true);
    try {
      await removeChannel(deletingChannel.id);
      toast({ title: 'Channel deleted', description: `Removed "${deletingChannel.label}".` });
      setDeletingChannel(null);
    } catch {
      toast({ title: 'Error', description: 'Could not delete notification channel.', variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {isNativeApp() && (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertDescription className="text-xs">
            These channels are server-side alerts (Nostr DM, Email, Shoutrrr, Webhook). To configure native on-device Android reminders, open{' '}
            <span className="font-medium">Menu → Daily Reminders</span>.
          </AlertDescription>
        </Alert>
      )}
      {/* Server Nostr Sender Card */}
      {sender?.npub && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-5 w-5 text-primary" />
              Server Nostr Sender
            </CardTitle>
            <CardDescription>
              Add or allow this npub in your Nostr client to receive NIP-17 DM alerts.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-2">
            <Input readOnly value={sender.npub} className="font-mono text-xs" />
            <Button variant="outline" size="sm" onClick={() => void handleCopySender()}>
              {copiedSender ? <Check className="h-4 w-4 mr-1.5 text-green-600" /> : <Copy className="h-4 w-4 mr-1.5" />}
              {copiedSender ? 'Copied' : 'Copy'}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Channels Card */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              Notification Channels
            </CardTitle>
            <CardDescription>
              Alerts carry no private record details — only a reminder to open CypherLog.
            </CardDescription>
          </div>
          <Button size="sm" onClick={handleOpenAdd}>
            <Plus className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Add Channel</span>
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-28 w-full rounded-lg" />
              <Skeleton className="h-28 w-full rounded-lg" />
            </div>
          ) : channels.length === 0 ? (
            <div className="text-center py-8 border border-dashed rounded-lg space-y-2">
              <Bell className="h-9 w-9 mx-auto text-muted-foreground/40" />
              <p className="text-sm font-medium">No notification channels configured</p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Add a Nostr DM, email, Shoutrrr, or webhook channel to get notified when maintenance is due or warranties expire.
              </p>
            </div>
          ) : (
            channels.map((channel) => {
              const Icon = getKindIcon(channel.kind);
              const isBusy = busyIds.has(channel.id);

              return (
                <div key={channel.id} className="rounded-lg border p-4 space-y-4 bg-card">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-primary/10 shrink-0">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-semibold text-sm">{channel.label}</h4>
                          <Badge variant="outline" className="text-xs">{KIND_LABELS[channel.kind]}</Badge>
                          {channel.verified ? (
                            <Badge className="text-xs bg-green-100 text-green-800 hover:bg-green-100 dark:bg-green-900/50 dark:text-green-200">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              Verified
                            </Badge>
                          ) : (
                            <Badge className="text-xs bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/50 dark:text-amber-200">
                              Unverified
                            </Badge>
                          )}
                          {channel.needs_reentry && (
                            <Badge variant="destructive" className="text-xs">
                              <AlertTriangle className="h-3 w-3 mr-1" />
                              Needs re-entry
                            </Badge>
                          )}
                        </div>
                        {(channel.last_success_utc || channel.last_error) && (
                          <p className="text-xs text-muted-foreground">
                            {channel.last_error ? (
                              <span className="text-destructive">Last error: {channel.last_error}</span>
                            ) : (
                              <>Last delivered: {formatTimestamp(channel.last_success_utc)}</>
                            )}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={channel.enabled}
                        disabled={isBusy}
                        aria-label={`Toggle ${channel.label}`}
                        onCheckedChange={(checked) => void handleToggleEnabled(channel, checked)}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8"
                        disabled={isBusy}
                        onClick={() => void handleSendTest(channel)}
                      >
                        {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5 sm:mr-1.5" />}
                        <span className="hidden sm:inline">Send Test</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        disabled={isBusy}
                        aria-label={`Delete ${channel.label}`}
                        onClick={() => setDeletingChannel(channel)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Event subscriptions */}
                  <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 border-t">
                    {availableEvents.map((eventKey) => {
                      const checked = channel.events.includes(eventKey);
                      const checkboxId = `ch-${channel.id}-${eventKey}`;
                      return (
                        <label
                          key={eventKey}
                          htmlFor={checkboxId}
                          className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer"
                        >
                          <Checkbox
                            id={checkboxId}
                            checked={checked}
                            disabled={isBusy}
                            onCheckedChange={(val) => void handleToggleEvent(channel, eventKey, val === true)}
                          />
                          <span>{formatEventLabel(eventKey)}</span>
                        </label>
                      );
                    })}
                  </div>

                  {/* Inline verification bar */}
                  {!channel.verified && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                      <Input
                        value={verifyCodes[channel.id] ?? ''}
                        onChange={(e) => setVerifyCodes((prev) => ({ ...prev, [channel.id]: e.target.value }))}
                        placeholder="6-digit code"
                        inputMode="numeric"
                        maxLength={6}
                        className="sm:w-36 bg-background font-mono"
                        disabled={isBusy}
                      />
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          disabled={isBusy || !(verifyCodes[channel.id] ?? '').trim()}
                          onClick={() => void handleVerify(channel)}
                        >
                          Verify
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleSendTest(channel)}
                        >
                          Resend Code
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Add Channel Dialog */}
      <Dialog open={addOpen} onOpenChange={(next) => !submitting && setAddOpen(next)}>
        <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Notification Channel</DialogTitle>
            <DialogDescription>
              The server will send a 6-digit code to verify the channel before sending alerts.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleAddSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="channel-label">Label</Label>
                <Input
                  id="channel-label"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g., My Phone"
                  disabled={submitting}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="channel-kind">Channel Type</Label>
                <Select value={kind} onValueChange={(v) => setKind(v as NotificationChannelKind)}>
                  <SelectTrigger id="channel-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nostr_dm">Nostr DM</SelectItem>
                    <SelectItem value="email">Email</SelectItem>
                    <SelectItem value="shoutrrr">Shoutrrr</SelectItem>
                    <SelectItem value="webhook">Webhook</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {kind === 'nostr_dm' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="channel-npub">Recipient npub</Label>
                  <Input
                    id="channel-npub"
                    value={npubInput}
                    onChange={(e) => setNpubInput(e.target.value)}
                    placeholder="npub1..."
                    autoCapitalize="none"
                    className="font-mono text-xs"
                    disabled={submitting}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="channel-relays">Relays (1–5, one per line)</Label>
                  <Textarea
                    id="channel-relays"
                    value={relaysInput}
                    onChange={(e) => setRelaysInput(e.target.value)}
                    rows={3}
                    placeholder="wss://relay.damus.io"
                    className="font-mono text-xs"
                    disabled={submitting}
                  />
                </div>
              </>
            )}

            {kind === 'email' && (
              <div className="space-y-2">
                <Label htmlFor="channel-email">Email address</Label>
                <Input
                  id="channel-email"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  disabled={submitting}
                />
              </div>
            )}

            {kind === 'shoutrrr' && (
              <div className="space-y-2">
                <Label htmlFor="channel-shoutrrr">Shoutrrr URL</Label>
                <Input
                  id="channel-shoutrrr"
                  value={shoutrrrInput}
                  onChange={(e) => setShoutrrrInput(e.target.value)}
                  placeholder="telegram://..., discord://..., pushover://..., or slack://..."
                  className="font-mono text-xs"
                  disabled={submitting}
                />
                <p className="text-xs text-muted-foreground">
                  Supports Telegram, Discord, Pushover, and Slack Shoutrrr URLs.
                </p>
              </div>
            )}

            {kind === 'webhook' && (
              <div className="space-y-2">
                <Label htmlFor="channel-webhook">Webhook URL</Label>
                <Input
                  id="channel-webhook"
                  type="url"
                  value={webhookInput}
                  onChange={(e) => setWebhookInput(e.target.value)}
                  placeholder="https://example.com/webhook"
                  disabled={submitting}
                />
              </div>
            )}

            <div className="space-y-2 pt-2 border-t">
              <Label>Events</Label>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {availableEvents.map((eventKey) => {
                  const checked = selectedEvents.includes(eventKey);
                  const id = `new-ch-${eventKey}`;
                  return (
                    <label key={eventKey} htmlFor={id} className="flex items-center gap-2 text-sm cursor-pointer">
                      <Checkbox
                        id={id}
                        checked={checked}
                        disabled={submitting}
                        onCheckedChange={(val) => {
                          setSelectedEvents((prev) =>
                            val === true
                              ? Array.from(new Set([...prev, eventKey]))
                              : prev.filter((k) => k !== eventKey),
                          );
                        }}
                      />
                      <span>{formatEventLabel(eventKey)}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Add &amp; Send Test Code
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Channel Confirmation */}
      <AlertDialog open={!!deletingChannel} onOpenChange={(open) => !open && setDeletingChannel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Notification Channel?</AlertDialogTitle>
            <AlertDialogDescription>
              This will stop sending alerts to &ldquo;{deletingChannel?.label}&rdquo;.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDeleteConfirm()}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
