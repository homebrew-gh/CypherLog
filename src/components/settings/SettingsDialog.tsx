import { useEffect, useState } from 'react';
import { ListChecks, Palette } from 'lucide-react';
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

export type SettingsSection = 'appearance' | 'lists';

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
  const [section, setSection] = useState<SettingsSection>(initialSection);

  useEffect(() => {
    if (open) {
      setSection(initialSection);
    }
  }, [open, initialSection]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>
            Customize appearance, units, and the categories used across your home records.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <Tabs
            value={section}
            onValueChange={(v) => setSection(v as SettingsSection)}
            className="space-y-4 pt-2"
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="appearance" className="gap-1.5">
                <Palette className="h-4 w-4 shrink-0" />
                <span>Appearance &amp; Units</span>
              </TabsTrigger>
              <TabsTrigger value="lists" className="gap-1.5">
                <ListChecks className="h-4 w-4 shrink-0" />
                <span>Categories &amp; Lists</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="appearance" className="mt-0">
              <AppearanceSettingsPanel />
            </TabsContent>
            <TabsContent value="lists" className="mt-0">
              <ListsSettingsPanel />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
