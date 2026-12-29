import { useCallback, useEffect, useRef, useState } from 'react';
import {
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
  Zap,
} from 'lucide-react';
import { useTabPreferences, type TabId } from '@/hooks/useTabPreferences';
import { useAttentionItems } from '@/hooks/useAttentionItems';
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

interface MobileBottomTabBarProps {
  onAddTabClick: () => void;
}

export function MobileBottomTabBar({ onAddTabClick }: MobileBottomTabBarProps) {
  const { preferences, setActiveTab, getTabDefinition, getAvailableTabs } = useTabPreferences();
  const { overdueCount, dueSoonCount } = useAttentionItems();

  const scrollRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const availableTabs = getAvailableTabs();
  const allTabs: TabId[] = ['home', ...preferences.activeTabs];
  const attentionBadgeCount = overdueCount > 0 ? overdueCount : dueSoonCount;

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollEdges();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateScrollEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [updateScrollEdges, allTabs.length, availableTabs.length]);

  useEffect(() => {
    const btn = tabRefs.current[preferences.activeTab];
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [preferences.activeTab]);

  return (
    <nav
      aria-label="Primary sections"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-md"
      style={{
        paddingBottom: 'var(--safe-area-bottom)',
        paddingLeft: 'var(--safe-area-left)',
        paddingRight: 'var(--safe-area-right)',
      }}
    >
      <div className="relative">
        <div
          ref={scrollRef}
          onScroll={updateScrollEdges}
          className="flex items-center gap-1 overflow-x-auto scrollbar-hide px-2 py-1.5"
        >
          {allTabs.map((tabId) => {
            const tab = getTabDefinition(tabId);
            if (!tab) return null;
            const Icon = ICON_MAP[tab.icon] ?? Home;
            const isActive = preferences.activeTab === tabId;
            const isHome = tabId === 'home';

            return (
              <button
                key={tabId}
                ref={(el) => {
                  tabRefs.current[tabId] = el;
                }}
                type="button"
                onClick={() => setActiveTab(tabId)}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-0.5 min-w-[64px] px-3 py-1.5 rounded-lg shrink-0 whitespace-nowrap transition-colors',
                  isActive
                    ? 'bg-primary/15 text-primary font-semibold'
                    : 'text-muted-foreground hover:text-foreground active:bg-muted/60',
                )}
              >
                <span className="relative inline-flex">
                  <Icon className="h-[18px] w-[18px]" />
                  {isHome && attentionBadgeCount > 0 && (
                    <span
                      className={cn(
                        'absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full font-mono text-[10px] font-semibold leading-none flex items-center justify-center',
                        overdueCount > 0
                          ? 'bg-destructive text-destructive-foreground'
                          : 'bg-amber-500 text-white',
                      )}
                    >
                      {attentionBadgeCount > 99 ? '99+' : attentionBadgeCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] leading-tight">{tab.label}</span>
              </button>
            );
          })}

          {availableTabs.length > 0 && (
            <button
              type="button"
              onClick={onAddTabClick}
              aria-label="Add section"
              className="flex flex-col items-center justify-center gap-0.5 min-w-[60px] px-2.5 py-1.5 rounded-lg shrink-0 whitespace-nowrap border border-dashed border-primary/40 text-primary hover:bg-primary/10 transition-colors ml-0.5"
            >
              <Plus className="h-[18px] w-[18px]" />
              <span className="text-[11px] leading-tight font-medium">Add</span>
            </button>
          )}
        </div>

        {canScrollLeft && (
          <div className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-card/95 to-transparent" />
        )}
        {canScrollRight && (
          <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-card/95 to-transparent" />
        )}
      </div>
    </nav>
  );
}
