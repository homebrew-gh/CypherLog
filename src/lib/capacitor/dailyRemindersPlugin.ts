import { registerPlugin, WebPlugin } from '@capacitor/core';

export type DailyReminderCategory =
  | 'maintenance'
  | 'warranties'
  | 'vehicles'
  | 'pets'
  | 'projects';

export const DEFAULT_REMINDER_CATEGORIES: DailyReminderCategory[] = [
  'maintenance',
  'warranties',
  'vehicles',
  'pets',
  'projects',
];

export interface DailyRemindersConfig {
  enabled: boolean;
  hour: number;
  minute: number;
  windowDays: number;
  includeOverdue: boolean;
  refreshFromServer: boolean;
  categories: DailyReminderCategory[];
}

export interface DailyReminderItem {
  id: string;
  category: DailyReminderCategory;
  title: string;
  subtitle: string;
  /** Local YYYY-MM-DD date, or null for usage-only maintenance items. */
  dueDate: string | null;
  verb: 'Due' | 'Expires' | 'Follow-up';
  usageLabel: string | null;
  usageSeverity: 'overdue' | 'due-soon' | null;
}

export interface DailyRemindersState {
  config: DailyRemindersConfig;
  permission: string;
  notificationsEnabled: boolean;
  nextTriggerAt: number;
  lastRunAt: number;
  lastRunSource: string;
  lastRunItemCount: number;
  lastRunError: string;
  cachedItemCount: number;
}

export interface DailyReminderTestResult {
  itemCount: number;
  source: string;
  error: string;
  posted: boolean;
  permission: string;
  notificationsEnabled: boolean;
}

export interface DailyRemindersPlugin {
  getState(): Promise<DailyRemindersState>;
  requestNotificationPermission(): Promise<{ permission: string; notificationsEnabled: boolean }>;
  saveConfig(config: Partial<DailyRemindersConfig>): Promise<DailyRemindersState>;
  syncState(input: {
    serverUrl: string;
    sessionToken: string;
    householdSlug: string;
    items: DailyReminderItem[];
  }): Promise<{ cachedItemCount: number; nextTriggerAt: number }>;
  clearSession(): Promise<{ ok: boolean }>;
  sendTestNotification(): Promise<DailyReminderTestResult>;
  openNotificationSettings(): Promise<{ ok: boolean }>;
}

const DEFAULT_STATE: DailyRemindersState = {
  config: {
    enabled: false,
    hour: 8,
    minute: 0,
    windowDays: 7,
    includeOverdue: true,
    refreshFromServer: true,
    categories: DEFAULT_REMINDER_CATEGORIES,
  },
  permission: 'prompt',
  notificationsEnabled: false,
  nextTriggerAt: 0,
  lastRunAt: 0,
  lastRunSource: '',
  lastRunItemCount: 0,
  lastRunError: '',
  cachedItemCount: 0,
};

class DailyRemindersWeb extends WebPlugin implements DailyRemindersPlugin {
  async getState(): Promise<DailyRemindersState> {
    return DEFAULT_STATE;
  }

  async requestNotificationPermission(): Promise<{ permission: string; notificationsEnabled: boolean }> {
    return { permission: 'denied', notificationsEnabled: false };
  }

  async saveConfig(): Promise<DailyRemindersState> {
    return DEFAULT_STATE;
  }

  async syncState(): Promise<{ cachedItemCount: number; nextTriggerAt: number }> {
    return { cachedItemCount: 0, nextTriggerAt: 0 };
  }

  async clearSession(): Promise<{ ok: boolean }> {
    return { ok: true };
  }

  async sendTestNotification(): Promise<DailyReminderTestResult> {
    return {
      itemCount: 0,
      source: 'none',
      error: 'Native daily reminders are only available in the Cypher Log Android app.',
      posted: false,
      permission: 'denied',
      notificationsEnabled: false,
    };
  }

  async openNotificationSettings(): Promise<{ ok: boolean }> {
    return { ok: false };
  }
}

export const DailyReminders = registerPlugin<DailyRemindersPlugin>('DailyReminders', {
  web: () => new DailyRemindersWeb(),
});
