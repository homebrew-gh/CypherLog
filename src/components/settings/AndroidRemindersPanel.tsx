import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Clock,
  ExternalLink,
  Info,
  Loader2,
  RefreshCw,
  Send,
} from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/hooks/useToast';
import {
  DEFAULT_REMINDER_CATEGORIES,
  DailyReminders,
  type DailyReminderCategory,
  type DailyRemindersConfig,
  type DailyRemindersState,
} from '@/lib/capacitor/dailyRemindersPlugin';

const WINDOW_OPTIONS = [
  { value: '0', label: 'Due today only' },
  { value: '3', label: 'Next 3 days' },
  { value: '7', label: 'Next 7 days' },
  { value: '14', label: 'Next 14 days' },
  { value: '30', label: 'Next 30 days' },
];

const CATEGORY_OPTIONS: { id: DailyReminderCategory; label: string }[] = [
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'warranties', label: 'Warranties' },
  { id: 'vehicles', label: 'Vehicle expiries' },
  { id: 'pets', label: 'Pet follow-ups' },
  { id: 'projects', label: 'Project tasks & deadlines' },
];

function formatTimeValue(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function formatNextTrigger(timestampMs: number): string {
  if (!timestampMs) return 'Not scheduled';
  const target = new Date(timestampMs);
  const now = new Date();
  const sameDay =
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate();

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow =
    target.getFullYear() === tomorrow.getFullYear() &&
    target.getMonth() === tomorrow.getMonth() &&
    target.getDate() === tomorrow.getDate();

  const time = target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Today at ${time}`;
  if (isTomorrow) return `Tomorrow at ${time}`;
  return `${target.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} at ${time}`;
}

function formatLastRun(timestampMs: number, source: string, itemCount: number): string {
  if (!timestampMs) return 'No checks recorded yet';
  const when = new Date(timestampMs).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const sourceLabel =
    source === 'server'
      ? 'Live from server'
      : source === 'cache'
        ? 'Offline cache'
        : 'Not synced yet';
  return `${when} · ${sourceLabel} · ${itemCount} item${itemCount === 1 ? '' : 's'}`;
}

export function AndroidRemindersPanel() {
  const [state, setState] = useState<DailyRemindersState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const next = await DailyReminders.getState();
      setState(next);
    } catch {
      toast({
        title: 'Could not load reminders',
        description: 'Unable to read Android daily reminder settings.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadState();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [loadState]);

  const applyConfigPatch = async (patch: Partial<DailyRemindersConfig>) => {
    if (!state) return;
    setSaving(true);
    try {
      const updated = await DailyReminders.saveConfig({
        ...state.config,
        ...patch,
      });
      setState(updated);
      if (updated.config.enabled) {
        window.dispatchEvent(new Event('cypherlog:reminders-config-changed'));
      }
    } catch {
      toast({
        title: 'Could not save setting',
        description: 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (checked: boolean) => {
    if (!state) return;
    if (!checked) {
      await applyConfigPatch({ enabled: false });
      return;
    }

    let permission = state.permission;
    let notificationsEnabled = state.notificationsEnabled;
    if (permission !== 'granted' || !notificationsEnabled) {
      const res = await DailyReminders.requestNotificationPermission();
      permission = res.permission;
      notificationsEnabled = res.notificationsEnabled;
      setState((prev) => (prev ? { ...prev, permission, notificationsEnabled } : prev));
    }

    if (permission !== 'granted' || !notificationsEnabled) {
      toast({
        title: 'Notifications disabled',
        description: 'Allow notifications in Android settings to enable daily reminders.',
        variant: 'destructive',
      });
      return;
    }

    await applyConfigPatch({ enabled: true });
  };

  const handleTimeChange = (value: string) => {
    const match = /^(\d{2}):(\d{2})$/.exec(value);
    if (!match) return;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return;
    void applyConfigPatch({ hour, minute });
  };

  const handleToggleCategory = (category: DailyReminderCategory, checked: boolean) => {
    if (!state) return;
    const current = state.config.categories ?? DEFAULT_REMINDER_CATEGORIES;
    const next = checked
      ? Array.from(new Set([...current, category]))
      : current.filter((c) => c !== category);
    void applyConfigPatch({ categories: next });
  };

  const handleSendTest = async () => {
    setTesting(true);
    try {
      const result = await DailyReminders.sendTestNotification();
      if (!result.posted) {
        toast({
          title: 'Notification blocked',
          description: 'Allow notifications in Android settings and try again.',
          variant: 'destructive',
        });
      } else {
        const sourceText =
          result.source === 'server'
            ? 'live from server'
            : result.source === 'cache'
              ? 'from offline cache'
              : 'with no synced items yet';
        toast({
          title: 'Test notification sent',
          description: `${result.itemCount} item${result.itemCount === 1 ? '' : 's'} matched (${sourceText}).`,
        });
      }
      await loadState();
    } catch {
      toast({
        title: 'Test failed',
        description: 'Could not send a test notification.',
        variant: 'destructive',
      });
    } finally {
      setTesting(false);
    }
  };

  if (loading || !state) {
    return (
      <div className="flex items-center justify-center py-10 text-muted-foreground gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm">Loading reminder settings...</span>
      </div>
    );
  }

  const notificationsBlocked = state.permission !== 'granted' || !state.notificationsEnabled;
  const activeCategories = state.config.categories ?? [];

  return (
    <div className="space-y-5">
      {/* Enable toggle */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <Label htmlFor="daily-reminders-enabled" className="text-base font-medium">
              Daily Reminder Digest
            </Label>
          </div>
          <p className="text-sm text-muted-foreground">
            Receive one expandable Android notification each day with upcoming and overdue items. Quiet when nothing is due.
          </p>
        </div>
        <Switch
          id="daily-reminders-enabled"
          checked={state.config.enabled}
          disabled={saving}
          onCheckedChange={(checked) => void handleToggleEnabled(checked)}
        />
      </div>

      {notificationsBlocked && (
        <Alert className="border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <AlertTitle className="text-sm">Android notifications are blocked</AlertTitle>
          <AlertDescription className="text-xs space-y-2 mt-1">
            <p>Allow notifications for Cypher Log in Android system settings so daily digests can appear.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => void DailyReminders.openNotificationSettings()}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Android Settings
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Separator />

      {/* Schedule & window */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="daily-reminder-time" className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
            Time of day
          </Label>
          <Input
            id="daily-reminder-time"
            type="time"
            value={formatTimeValue(state.config.hour, state.config.minute)}
            disabled={saving}
            onChange={(e) => handleTimeChange(e.target.value)}
          />
          {state.config.enabled && (
            <p className="text-xs text-muted-foreground">
              Next check: {formatNextTrigger(state.nextTriggerAt)}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="daily-reminder-window">Lookahead window</Label>
          <Select
            value={String(state.config.windowDays)}
            disabled={saving}
            onValueChange={(value) => void applyConfigPatch({ windowDays: Number(value) })}
          >
            <SelectTrigger id="daily-reminder-window">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WINDOW_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Include overdue */}
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <Label htmlFor="daily-reminder-overdue" className="text-sm font-medium">
            Include overdue items
          </Label>
          <p className="text-xs text-muted-foreground">
            Keep past-due maintenance, renewals, follow-ups, and deadlines in your digest.
          </p>
        </div>
        <Switch
          id="daily-reminder-overdue"
          checked={state.config.includeOverdue}
          disabled={saving}
          onCheckedChange={(checked) => void applyConfigPatch({ includeOverdue: checked })}
        />
      </div>

      <Separator />

      {/* Categories */}
      <div className="space-y-3">
        <Label className="text-sm font-medium">Categories</Label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {CATEGORY_OPTIONS.map((opt) => {
            const checked = activeCategories.includes(opt.id);
            const id = `daily-reminder-cat-${opt.id}`;
            return (
              <div key={opt.id} className="flex items-center gap-2.5">
                <Checkbox
                  id={id}
                  checked={checked}
                  disabled={saving}
                  onCheckedChange={(value) => handleToggleCategory(opt.id, value === true)}
                />
                <Label htmlFor={id} className="text-sm font-normal cursor-pointer">
                  {opt.label}
                </Label>
              </div>
            );
          })}
        </div>
      </div>

      <Separator />

      {/* Server refresh */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-0.5">
          <Label htmlFor="daily-reminder-refresh" className="text-sm font-medium flex items-center gap-1.5">
            <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
            Refresh from server when reachable
          </Label>
          <p className="text-xs text-muted-foreground">
            Tries your server for up to 5 seconds (great on home Wi-Fi or VPN). If unreachable, falls back automatically to the on-device cache.
          </p>
        </div>
        <Switch
          id="daily-reminder-refresh"
          checked={state.config.refreshFromServer}
          disabled={saving}
          onCheckedChange={(checked) => void applyConfigPatch({ refreshFromServer: checked })}
        />
      </div>

      {/* Test & Status */}
      <Card className="bg-muted/30">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Test &amp; Status</CardTitle>
          <CardDescription className="text-xs">
            Trigger a digest now to verify notifications and server reachability.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={testing || notificationsBlocked}
            onClick={() => void handleSendTest()}
          >
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Send test notification
          </Button>

          <div className="space-y-1 text-xs text-muted-foreground">
            <p>Cached upcoming items on device: {state.cachedItemCount}</p>
            <p>Last check: {formatLastRun(state.lastRunAt, state.lastRunSource, state.lastRunItemCount)}</p>
            {state.lastRunError && (
              <p className="text-amber-700 dark:text-amber-300">{state.lastRunError}</p>
            )}
          </div>
        </CardContent>
      </Card>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertDescription className="text-xs">
          Looking for server-side Nostr DM, Email, Shoutrrr, or Webhook alerts? Configure them in{' '}
          <Link to="/household?tab=notifications" className="underline hover:text-primary font-medium">
            Household &amp; Server → Alerts
          </Link>
          .
        </AlertDescription>
      </Alert>
    </div>
  );
}
