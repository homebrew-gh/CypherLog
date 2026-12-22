/**
 * HomeTab - Dashboard/Home Tab
 *
 * NOTE: The "My Stuff" widget (previously "Appliances") uses "appliance"
 * terminology in the code/data model for backwards compatibility.
 *
 * UI Label: "My Stuff"
 * Code/Data: "appliance" / "appliances"
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Eye,
  EyeOff,
  GripVertical,
  Home,
  Inbox,
  Pencil,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useDrafts } from '@/hooks/server/useDrafts';
import { useTabPreferences, type TabId } from '@/hooks/useTabPreferences';
import { PropertyProfileCard } from '@/components/PropertyProfileCard';
import { MaintenanceDetailDialog } from '@/components/MaintenanceDetailDialog';
import { MaintenanceDialog } from '@/components/MaintenanceDialog';
import { NeedsAttentionCard } from '@/components/home/NeedsAttentionCard';
import { DesktopHomeWorkspace } from '@/components/home/DesktopHomeWorkspace';
import { DashboardWidgetContent } from '@/components/home/DashboardWidgets';
import { getWidgetConfig } from '@/components/home/widgetConfig';
import { useDashboardWidgetDrag } from '@/components/home/useDashboardWidgetDrag';
import { useIsDesktop } from '@/hooks/useIsDesktop';
import type { MaintenanceSchedule } from '@/lib/types';

interface HomeTabProps {
  onNavigateToTab: (tabId: TabId, scrollTarget?: string) => void;
  onAddTab: () => void;
}

export function HomeTab(props: HomeTabProps) {
  const isDesktop = useIsDesktop();
  if (isDesktop) {
    return <DesktopHomeWorkspace {...props} />;
  }
  return <MobileHomeTab {...props} />;
}

function MobileHomeTab({ onNavigateToTab, onAddTab }: HomeTabProps) {
  const { preferences } = useTabPreferences();
  const { data: drafts = [] } = useDrafts();
  const hasActiveTabs = preferences.activeTabs.length > 0;

  const [viewingMaintenance, setViewingMaintenance] = useState<MaintenanceSchedule | undefined>();
  const [editingMaintenance, setEditingMaintenance] = useState<MaintenanceSchedule | undefined>();

  const {
    isEditMode,
    setIsEditMode,
    draggedWidget,
    dropIndex,
    dragPosition,
    dragOffset,
    draggedWidgetSize,
    widgetRefs,
    containerRef,
    pendingDragWidgetRef,
    isLongPressing,
    activeWidgets,
    hiddenActiveWidgets,
    handleMouseDown,
    handleTouchStart,
    handleContextMenu,
    hideWidget,
    unhideWidget,
    getAnimationStyle,
    getWiggleClass,
  } = useDashboardWidgetDrag(preferences.activeTabs);

  return (
    <section className="space-y-6 relative">
      {/* Floating Reorder/Done Button */}
      {hasActiveTabs && (activeWidgets.length > 1 || hiddenActiveWidgets.length > 0) && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsEditMode(!isEditMode)}
          className={cn(
            'fixed right-4 top-40 z-40 gap-1.5 px-3 py-2 h-auto rounded-lg shadow-lg',
            isEditMode
              ? 'bg-rose-600 text-white hover:bg-rose-700 border border-rose-700'
              : 'bg-card text-muted-foreground hover:bg-primary/10 hover:text-primary border border-border',
          )}
        >
          {isEditMode ? (
            <>
              <Check className="h-4 w-4" />
              <span className="text-sm font-medium">Done</span>
            </>
          ) : (
            <Pencil className="h-4 w-4" />
          )}
        </Button>
      )}

      {/* Dashboard Header */}
      <div className="flex items-center justify-center py-4">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-foreground flex items-center justify-center gap-2">
            <Home className="h-6 w-6 text-primary" />
            Dashboard
          </h2>
          <p className="text-muted-foreground mt-1">
            Overview of your Home
          </p>
        </div>
      </div>

      {/* Property Profile */}
      <PropertyProfileCard />

      {/* Pending drafts banner */}
      {drafts.length > 0 && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-primary/30 bg-primary/5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Inbox className="h-4 w-4 text-primary shrink-0" />
            <p className="text-sm font-medium text-foreground truncate">
              {drafts.length} pending draft{drafts.length !== 1 ? 's' : ''} waiting for your approval
            </p>
          </div>
          <Button variant="outline" size="sm" asChild className="shrink-0">
            <Link to="/household?tab=drafts">Review</Link>
          </Button>
        </div>
      )}

      {/* Unified Needs Attention queue */}
      {hasActiveTabs && (
        <NeedsAttentionCard onViewMaintenance={setViewingMaintenance} />
      )}

      {/* No tabs added yet */}
      {!hasActiveTabs && (
        <Card className="bg-theme-gradient-card border-border">
          <CardContent className="py-12 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/20 mb-4">
              <Sparkles className="h-8 w-8 text-primary" />
            </div>
            <h3 className="text-xl font-semibold text-foreground mb-2">
              Get Started
            </h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Add sections to start tracking your home appliances, vehicles, maintenance schedules, and more.
            </p>
            <Button
              onClick={onAddTab}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              Add Your First Section
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Dashboard widgets - masonry layout */}
      {hasActiveTabs && (
        <div ref={containerRef} className="columns-1 md:columns-2 gap-4 space-y-4">
          {activeWidgets.map((widgetId, index) => {
            const draggedIndex = draggedWidget ? activeWidgets.indexOf(draggedWidget) : -1;
            const showDropBefore = dropIndex !== null && draggedWidget && (
              draggedIndex < index
                ? dropIndex === index - 1
                : dropIndex === index
            );
            const config = getWidgetConfig(widgetId);
            if (!config) return null;

            const isDragging = draggedWidget === widgetId;

            return (
              <div key={widgetId} className="break-inside-avoid">
                {showDropBefore && (
                  <div className="h-1 bg-primary rounded-full mb-4 mx-2 animate-pulse" />
                )}
                <div
                  ref={(el) => {
                    if (el) {
                      widgetRefs.current.set(widgetId, el);
                    } else {
                      widgetRefs.current.delete(widgetId);
                    }
                  }}
                  className={cn(
                    'relative transition-transform',
                    isDragging && 'dashboard-card-placeholder',
                    isEditMode && !isDragging && getWiggleClass(index),
                    isEditMode && !isDragging && 'cursor-grab',
                    draggedWidget && 'touch-none',
                    isEditMode && 'select-none',
                    isLongPressing && pendingDragWidgetRef.current === widgetId && 'scale-[1.02] shadow-lg',
                  )}
                  style={{
                    ...(isEditMode && !isDragging ? getAnimationStyle(widgetId) : {}),
                    ...(isEditMode ? { WebkitTouchCallout: 'none', WebkitUserSelect: 'none' } : {}),
                  }}
                  onMouseDown={(e) => handleMouseDown(e, widgetId)}
                  onTouchStart={(e) => handleTouchStart(e, widgetId)}
                  onContextMenu={handleContextMenu}
                >
                  {isEditMode && (
                    <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          hideWidget(widgetId);
                        }}
                        className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 active:bg-rose-500/30 transition-colors"
                        title="Hide widget"
                      >
                        <EyeOff className="h-4 w-4" />
                      </button>
                      <div className="p-1.5 rounded-lg bg-primary/10">
                        <GripVertical className="h-4 w-4 text-primary" />
                      </div>
                    </div>
                  )}
                  <DashboardWidgetContent
                    widgetId={widgetId}
                    isEditMode={isEditMode}
                    onNavigateToTab={onNavigateToTab}
                    onViewMaintenance={setViewingMaintenance}
                  />
                </div>
              </div>
            );
          })}
          {dropIndex !== null && draggedWidget && dropIndex === activeWidgets.length - 1 && activeWidgets.indexOf(draggedWidget) < activeWidgets.length - 1 && (
            <div className="break-inside-avoid">
              <div className="h-1 bg-primary rounded-full mx-2 animate-pulse" />
            </div>
          )}
        </div>
      )}

      {/* Hidden widgets section */}
      {isEditMode && hiddenActiveWidgets.length > 0 && (
        <Card className="bg-card/50 border-dashed border-2 border-muted-foreground/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <EyeOff className="h-4 w-4" />
              Hidden Widgets
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-wrap gap-2">
              {hiddenActiveWidgets.map((widgetId) => {
                const config = getWidgetConfig(widgetId);
                if (!config) return null;
                const IconComponent = config.icon;
                return (
                  <button
                    key={widgetId}
                    type="button"
                    onClick={() => unhideWidget(widgetId)}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/50 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <IconComponent className="h-4 w-4" />
                    <span className="text-sm">{config.label}</span>
                    <Eye className="h-3.5 w-3.5 ml-1 text-primary" />
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Click a widget to show it again
            </p>
          </CardContent>
        </Card>
      )}

      {/* Floating dragged widget preview */}
      {draggedWidget && dragPosition && draggedWidgetSize && (
        <div
          className="dashboard-card-dragging rounded-xl bg-card border border-border overflow-hidden"
          style={{
            left: dragPosition.x - dragOffset.x,
            top: dragPosition.y - dragOffset.y,
            width: draggedWidgetSize.width,
            height: draggedWidgetSize.height,
          }}
        >
          <div className="p-4 h-full flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              {(() => {
                const config = getWidgetConfig(draggedWidget);
                if (!config) return null;
                const IconComponent = config.icon;
                return (
                  <>
                    <IconComponent className="h-5 w-5 text-primary" />
                    <span className="font-semibold text-foreground">{config.label}</span>
                  </>
                );
              })()}
            </div>
            <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
              <GripVertical className="h-6 w-6 opacity-50" />
            </div>
          </div>
        </div>
      )}

      {viewingMaintenance && (
        <MaintenanceDetailDialog
          isOpen={!!viewingMaintenance}
          onClose={() => setViewingMaintenance(undefined)}
          maintenance={viewingMaintenance}
          onEdit={() => {
            setEditingMaintenance(viewingMaintenance);
            setViewingMaintenance(undefined);
          }}
        />
      )}

      {editingMaintenance && (
        <MaintenanceDialog
          isOpen={!!editingMaintenance}
          onClose={() => setEditingMaintenance(undefined)}
          maintenance={editingMaintenance}
          mode={editingMaintenance.vehicleId ? 'vehicle' : 'appliance'}
        />
      )}
    </section>
  );
}
