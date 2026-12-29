import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  Bot,
  Car,
  Check,
  CreditCard,
  FolderKanban,
  HelpCircle,
  Home,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PawPrint,
  Pencil,
  Plus,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Logo } from '@/components/Logo';
import type { SettingsSection } from '@/components/settings/SettingsDialog';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { useTabPreferences, type TabId } from '@/hooks/useTabPreferences';
import { useAllTabsData, type TabDataInfo } from '@/hooks/useTabData';
import { useAttentionItems } from '@/hooks/useAttentionItems';
import { useProperty } from '@/hooks/useProperty';
import { isNativeApp } from '@/lib/api/server';
import { APP_VERSION } from '@/lib/appVersion';
import { cn } from '@/lib/utils';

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

interface DesktopSidebarProps {
  onAddTabClick: () => void;
  onOpenSettings: (section: SettingsSection) => void;
}

export function DesktopSidebar({ onAddTabClick, onOpenSettings }: DesktopSidebarProps) {
  const { preferences, setActiveTab, removeTab, reorderTabs, getTabDefinition } = useTabPreferences();
  const tabsData = useAllTabsData(preferences.activeTabs);
  const { overdueCount, dueSoonCount } = useAttentionItems();
  const property = useProperty();

  const [collapsed, setCollapsed] = useLocalStorage('cypherlog:desktop-sidebar-collapsed', false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [warningDialog, setWarningDialog] = useState<{
    open: boolean;
    tabId: TabId | null;
    dataInfo: TabDataInfo | null;
  }>({
    open: false,
    tabId: null,
    dataInfo: null,
  });

  const handleToggleCollapse = () => {
    setCollapsed((prev) => {
      if (!prev) setIsEditMode(false);
      return !prev;
    });
  };

  const handleRemoveTab = (tabId: TabId) => {
    const dataInfo = tabsData[tabId];
    if (dataInfo?.hasData) {
      setWarningDialog({ open: true, tabId, dataInfo });
    } else {
      removeTab(tabId);
    }
  };

  const moveTab = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= preferences.activeTabs.length) return;
    const next = [...preferences.activeTabs];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    reorderTabs(next);
  };

  const isHomeActive = preferences.activeTab === 'home';
  const attentionBadgeCount = overdueCount > 0 ? overdueCount : dueSoonCount;

  return (
    <>
      <aside
        className={cn(
          'sticky top-0 h-screen shrink-0 flex flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground select-none z-30 transition-[width] duration-200',
          collapsed ? 'w-16' : 'w-60',
        )}
        style={{ paddingTop: 'var(--safe-area-top)', paddingBottom: 'var(--safe-area-bottom)' }}
      >
        {/* Brand header */}
        <div
          className={cn(
            'h-14 border-b border-sidebar-border flex items-center shrink-0',
            collapsed ? 'justify-center px-2' : 'justify-between px-3 gap-2',
          )}
        >
          {!collapsed ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="flex items-center gap-2 min-w-0 hover:opacity-80 transition-opacity"
              >
                <Logo className="h-8 w-8 shrink-0" />
                <span className="font-bold text-base text-theme-heading truncate whitespace-nowrap">
                  Cypher Log
                </span>
              </button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleToggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="h-8 w-8 shrink-0 text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent"
              >
                <PanelLeftClose className="h-4 w-4" />
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="h-9 w-9 text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Scrollable navigation */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
          {/* Primary Home */}
          <div className="space-y-0.5">
            {collapsed && (
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                title="Cypher Log"
                className="w-full flex items-center justify-center py-1.5 mb-1.5 hover:opacity-80 transition-opacity"
              >
                <Logo className="h-7 w-7" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              title={collapsed ? 'Home' : undefined}
              className={cn(
                'relative w-full flex items-center rounded-md text-sm transition-colors',
                collapsed ? 'justify-center px-0 py-2' : 'justify-between gap-2 px-2.5 py-2',
                isHomeActive
                  ? 'bg-sidebar-primary/15 text-sidebar-primary font-semibold'
                  : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              )}
            >
              <span className={cn('flex items-center min-w-0', !collapsed && 'gap-2.5')}>
                <Home className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">Home</span>}
              </span>
              {!collapsed && attentionBadgeCount > 0 && (
                <span
                  className={cn(
                    'text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full leading-none',
                    overdueCount > 0
                      ? 'bg-destructive text-destructive-foreground'
                      : 'bg-amber-500/20 text-amber-700 dark:text-amber-300',
                  )}
                >
                  {attentionBadgeCount}
                </span>
              )}
              {collapsed && attentionBadgeCount > 0 && (
                <span
                  className={cn(
                    'absolute top-1.5 right-2 h-2 w-2 rounded-full',
                    overdueCount > 0 ? 'bg-destructive' : 'bg-amber-500',
                  )}
                />
              )}
            </button>
          </div>

          {/* Active sections */}
          <div className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">
                  Sections
                </span>
                {preferences.activeTabs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsEditMode((v) => !v)}
                    className={cn(
                      'inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded transition-colors',
                      isEditMode
                        ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                        : 'text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent',
                    )}
                  >
                    {isEditMode ? (
                      <>
                        <Check className="h-3 w-3" />
                        Done
                      </>
                    ) : (
                      <>
                        <Pencil className="h-3 w-3" />
                        Edit
                      </>
                    )}
                  </button>
                )}
              </div>
            )}

            <div className="space-y-0.5">
              {preferences.activeTabs.map((tabId, index) => {
                const tab = getTabDefinition(tabId);
                if (!tab) return null;
                const IconComponent = ICON_MAP[tab.icon] || Home;
                const isActive = preferences.activeTab === tabId;
                const dataInfo = tabsData[tabId];
                const count = dataInfo?.count ?? 0;
                const hasData = !!dataInfo?.hasData;

                if (isEditMode && !collapsed) {
                  return (
                    <div
                      key={tabId}
                      className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-md bg-sidebar-accent/50 text-xs"
                    >
                      <span className="flex items-center gap-2 min-w-0 flex-1 text-sidebar-foreground">
                        <IconComponent className="h-3.5 w-3.5 shrink-0 text-sidebar-primary" />
                        <span className="truncate font-medium">{tab.label}</span>
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveTab(index, -1)}
                          disabled={index === 0}
                          aria-label={`Move ${tab.label} up`}
                          className="p-1 rounded text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveTab(index, 1)}
                          disabled={index === preferences.activeTabs.length - 1}
                          aria-label={`Move ${tab.label} down`}
                          className="p-1 rounded text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveTab(tabId)}
                          aria-label={hasData ? `Cannot remove ${tab.label}` : `Remove ${tab.label}`}
                          title={hasData ? 'Cannot remove — section contains data' : 'Remove section'}
                          className={cn(
                            'p-1 rounded transition-colors',
                            hasData
                              ? 'text-amber-600 hover:bg-amber-500/15 dark:text-amber-400'
                              : 'text-destructive hover:bg-destructive/15',
                          )}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveTab(tabId)}
                    title={collapsed ? tab.label : undefined}
                    className={cn(
                      'w-full flex items-center rounded-md text-sm transition-colors',
                      collapsed ? 'justify-center px-0 py-2' : 'justify-between gap-2 px-2.5 py-2',
                      isActive
                        ? 'bg-sidebar-primary/15 text-sidebar-primary font-semibold'
                        : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                    )}
                  >
                    <span className={cn('flex items-center min-w-0', !collapsed && 'gap-2.5')}>
                      <IconComponent className="h-4 w-4 shrink-0" />
                      {!collapsed && <span className="truncate">{tab.label}</span>}
                    </span>
                    {!collapsed && (
                      <span
                        className={cn(
                          'font-mono text-[11px] tabular-nums',
                          isActive ? 'text-sidebar-primary/90' : 'text-sidebar-foreground/50',
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={onAddTabClick}
                title={collapsed ? 'Add Section' : undefined}
                className={cn(
                  'w-full flex items-center rounded-md text-xs font-medium transition-colors mt-1',
                  collapsed ? 'justify-center px-0 py-2' : 'gap-2 px-2.5 py-1.5',
                  'border border-dashed border-sidebar-border text-sidebar-foreground/70 hover:text-sidebar-primary hover:border-sidebar-primary/50 hover:bg-sidebar-accent/60',
                )}
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                {!collapsed && <span>Add Section</span>}
              </button>
            </div>
          </div>

          {/* Secondary tools & household links */}
          <div className="pt-3 border-t border-sidebar-border space-y-0.5">
            {!collapsed && (
              <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">
                Household &amp; Tools
              </p>
            )}
            <Link
              to="/quick-reference"
              title={collapsed ? 'Sitter Sheet' : undefined}
              className={cn(
                'w-full flex items-center rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors',
                collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-1.5',
              )}
            >
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Sitter Sheet</span>}
            </Link>
            <Link
              to="/household?tab=members"
              title={collapsed ? 'Household & Members' : undefined}
              className={cn(
                'w-full flex items-center rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors',
                collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-1.5',
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Household</span>}
            </Link>
            <Link
              to="/household?tab=tokens"
              title={collapsed ? 'AI & API Tokens' : undefined}
              className={cn(
                'w-full flex items-center rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors',
                collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-1.5',
              )}
            >
              <Bot className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">AI &amp; API Tokens</span>}
            </Link>
            <Link
              to="/household?tab=account"
              title={collapsed ? 'Account & Security' : undefined}
              className={cn(
                'w-full flex items-center rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors',
                collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-1.5',
              )}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Security</span>}
            </Link>
            {isNativeApp() && (
              <button
                type="button"
                onClick={() => onOpenSettings('reminders')}
                title={collapsed ? 'Daily Reminders' : undefined}
                className={cn(
                  'w-full flex items-center rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors',
                  collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-1.5',
                )}
              >
                <Bell className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">Daily Reminders</span>}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenSettings('appearance')}
              title={collapsed ? 'Settings' : undefined}
              className={cn(
                'w-full flex items-center rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors',
                collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-1.5',
              )}
            >
              <Settings className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">Settings</span>}
            </button>
            <Link
              to="/faq"
              title={collapsed ? 'FAQ' : undefined}
              className={cn(
                'w-full flex items-center rounded-md text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors',
                collapsed ? 'justify-center px-0 py-2' : 'gap-2.5 px-2.5 py-1.5',
              )}
            >
              <HelpCircle className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">FAQ</span>}
            </Link>
          </div>
        </nav>

        {/* Bottom footer */}
        <div className="border-t border-sidebar-border px-3 py-2.5 shrink-0">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="text-xs font-medium text-sidebar-foreground/75 truncate">
                {property?.name || 'No property set'}
              </span>
              <span className="text-[11px] font-mono text-sidebar-foreground/50 shrink-0">
                v{APP_VERSION}
              </span>
            </div>
          ) : (
            <p className="text-[10px] font-mono text-center text-sidebar-foreground/50 truncate">
              v{APP_VERSION}
            </p>
          )}
        </div>
      </aside>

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
            <AlertDialogAction className="bg-primary hover:bg-primary/90 text-primary-foreground">
              Got it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
