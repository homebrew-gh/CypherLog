import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Car,
  CreditCard,
  FolderKanban,
  Home,
  Package,
  PawPrint,
  Plus,
  Shield,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTabPreferences, type TabId } from '@/hooks/useTabPreferences';
import { useAllTabsData, type TabDataInfo } from '@/hooks/useTabData';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Home,
  Package,
  Wrench,
  Car,
  CreditCard,
  Shield,
  Users,
  FolderKanban,
  PawPrint,
  Zap,
  Plus,
};

interface ManageSectionsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTabClick: () => void;
}

export function ManageSectionsDialog({
  isOpen,
  onClose,
  onAddTabClick,
}: ManageSectionsDialogProps) {
  const { preferences, reorderTabs, removeTab, getTabDefinition, getAvailableTabs } =
    useTabPreferences();
  const tabsData = useAllTabsData(preferences.activeTabs);
  const availableTabs = getAvailableTabs();

  const [warningDialog, setWarningDialog] = useState<{
    open: boolean;
    tabId: TabId | null;
    dataInfo: TabDataInfo | null;
  }>({
    open: false,
    tabId: null,
    dataInfo: null,
  });

  const moveTab = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= preferences.activeTabs.length) return;
    const next = [...preferences.activeTabs];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    reorderTabs(next);
  };

  const handleRemoveTab = (tabId: TabId) => {
    const dataInfo = tabsData[tabId];
    if (dataInfo?.hasData) {
      setWarningDialog({ open: true, tabId, dataInfo });
    } else {
      removeTab(tabId);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Manage &amp; Reorder Sections</DialogTitle>
            <DialogDescription>
              Use the arrows to change tab order in the bottom bar or remove empty sections.
            </DialogDescription>
          </DialogHeader>

          <div className="divide-y divide-border overflow-y-auto -mx-2 px-2">
            {/* Pinned Home row */}
            <div className="py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Home className="h-4 w-4" />
                </div>
                <span className="text-sm font-medium text-foreground">Home</span>
              </div>
              <Badge variant="secondary" className="text-[11px]">
                Pinned
              </Badge>
            </div>

            {preferences.activeTabs.map((tabId, index) => {
              const tab = getTabDefinition(tabId);
              if (!tab) return null;
              const Icon = ICON_MAP[tab.icon] ?? Package;
              const isFirst = index === 0;
              const isLast = index === preferences.activeTabs.length - 1;
              const hasData = Boolean(tabsData[tabId]?.hasData);

              return (
                <div key={tabId} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{tab.label}</p>
                      {hasData && (
                        <p className="text-[11px] text-muted-foreground">
                          {tabsData[tabId].count}{' '}
                          {tabsData[tabId].count === 1
                            ? tabsData[tabId].itemName
                            : tabsData[tabId].itemNamePlural}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={isFirst}
                      onClick={() => moveTab(index, -1)}
                      aria-label={`Move ${tab.label} up`}
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={isLast}
                      onClick={() => moveTab(index, 1)}
                      aria-label={`Move ${tab.label} down`}
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={() => handleRemoveTab(tabId)}
                      aria-label={hasData ? `Cannot remove ${tab.label}` : `Remove ${tab.label}`}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter className="gap-2 sm:gap-2 pt-2">
            {availableTabs.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onClose();
                  onAddTabClick();
                }}
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Add Sections
              </Button>
            )}
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={warningDialog.open}
        onOpenChange={(open) => setWarningDialog({ open, tabId: null, dataInfo: null })}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
              Cannot Remove Section
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              {warningDialog.dataInfo && (
                <>
                  This section contains{' '}
                  <span className="font-semibold text-foreground">
                    {warningDialog.dataInfo.count}{' '}
                    {warningDialog.dataInfo.count === 1
                      ? warningDialog.dataInfo.itemName
                      : warningDialog.dataInfo.itemNamePlural}
                  </span>
                  . To remove this section, you must first delete all{' '}
                  {warningDialog.dataInfo.itemNamePlural} within it.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>Got it</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
