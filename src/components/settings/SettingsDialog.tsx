import { useEffect, useState } from 'react';
import { Bell, Link2, ListChecks, Palette, Shield } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AppearanceSettingsPanel } from '@/components/settings/AppearanceSettingsPanel';
import { ListsSettingsPanel } from '@/components/settings/ListsSettingsPanel';
import { AndroidRemindersPanel } from '@/components/settings/AndroidRemindersPanel';
import { AndroidSecurityPanel } from '@/components/settings/AndroidSecurityPanel';
import { ConnectedAppsPanel } from '@/components/settings/ConnectedAppsPanel';
import { isNativeApp } from '@/lib/api/server';

export type SettingsSection = 'appearance' | 'lists' | 'apps' | 'reminders' | 'security';

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSection?: SettingsSection;
}

export function SettingsDialog({
  open,
  onOpenChange,
  initialSection = 'appearance',
}: SettingsDialogProps) {
  const showAndroidTabs = isNativeApp();
  const sanitizeSection = (target: SettingsSection): SettingsSection =>
    (target === 'reminders' || target === 'security') && !showAndroidTabs ? 'appearance' : target;
  const [section, setSection] = useState<SettingsSection>(() => sanitizeSection(initialSection));

  useEffect(() => {
    if (open) {
      setSection((initialSection === 'reminders' || initialSection === 'security') && !showAndroidTabs ? 'appearance' : initialSection);
    }
  }, [open, initialSection, showAndroidTabs]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            {showAndroidTabs
              ? 'Customize appearance, units, categories, connected apps, daily reminders, and app security.'
              : 'Customize appearance, units, the categories used across your home records, and connected apps.'}
          </DialogDescription>
        </DialogHeader>

        {open && (
          <Tabs
            value={section}
            onValueChange={(v) => setSection(v as SettingsSection)}
            className="space-y-4 pt-2"
          >
            <TabsList className={`grid w-full h-auto ${showAndroidTabs ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-3'}`}>
              <TabsTrigger value="appearance" className="gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 text-xs sm:text-sm min-w-0">
                <Palette className="h-4 w-4 shrink-0" />
                <span className="sm:hidden truncate">Appearance</span>
                <span className="hidden sm:inline truncate">Appearance &amp; Units</span>
              </TabsTrigger>
              <TabsTrigger value="lists" className="gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 text-xs sm:text-sm min-w-0">
                <ListChecks className="h-4 w-4 shrink-0" />
                <span className="sm:hidden truncate">Lists</span>
                <span className="hidden sm:inline truncate">Categories &amp; Lists</span>
              </TabsTrigger>
              <TabsTrigger value="apps" className="gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 text-xs sm:text-sm min-w-0">
                <Link2 className="h-4 w-4 shrink-0" />
                <span className="sm:hidden truncate">Apps</span>
                <span className="hidden sm:inline truncate">Connected apps</span>
              </TabsTrigger>
              {showAndroidTabs && (
                <TabsTrigger value="reminders" className="gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 text-xs sm:text-sm min-w-0">
                  <Bell className="h-4 w-4 shrink-0" />
                  <span className="truncate">Reminders</span>
                </TabsTrigger>
              )}
              {showAndroidTabs && (
                <TabsTrigger value="security" className="gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 text-xs sm:text-sm min-w-0">
                  <Shield className="h-4 w-4 shrink-0" />
                  <span className="truncate">Security</span>
                </TabsTrigger>
              )}
            </TabsList>

            <TabsContent value="appearance" className="mt-0">
              <AppearanceSettingsPanel />
            </TabsContent>
            <TabsContent value="lists" className="mt-0">
              <ListsSettingsPanel />
            </TabsContent>
            <TabsContent value="apps" className="mt-0">
              <ConnectedAppsPanel />
            </TabsContent>
            {showAndroidTabs && (
              <TabsContent value="reminders" className="mt-0">
                <AndroidRemindersPanel />
              </TabsContent>
            )}
            {showAndroidTabs && (
              <TabsContent value="security" className="mt-0">
                <AndroidSecurityPanel />
              </TabsContent>
            )}
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
