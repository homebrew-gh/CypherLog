import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { TabId } from '@/hooks/useTabPreferences';
import type { WidgetId } from './widgetConfig';

const EDGE_ZONE_FRACTION = 0.125;
const AUTO_SCROLL_PX_PER_FRAME = 2;
const DROP_INDEX_DEBOUNCE_MS = 100;
const LONG_PRESS_DURATION = 300;
const LONG_PRESS_MOVE_THRESHOLD = 10;

export function useDashboardWidgetDrag(activeTabs: TabId[]) {
  const [isEditMode, setIsEditMode] = useState(false);
  const [draggedWidget, setDraggedWidget] = useState<WidgetId | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [dragPosition, setDragPosition] = useState<{ x: number; y: number } | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [draggedWidgetSize, setDraggedWidgetSize] = useState<{ width: number; height: number } | null>(null);
  const widgetRefs = useRef<Map<WidgetId, HTMLDivElement>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);

  const lastDropIndexRef = useRef<number | null>(null);
  const lastDropTimeRef = useRef<number>(0);

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const pendingDragWidgetRef = useRef<WidgetId | null>(null);
  const [isLongPressing, setIsLongPressing] = useState(false);

  const [widgetOrder, setWidgetOrder] = useLocalStorage<WidgetId[]>('cypherlog-widget-order', []);
  const [hiddenWidgets, setHiddenWidgets] = useLocalStorage<WidgetId[]>('cypherlog-hidden-widgets', []);

  // Generate stable random wiggle offsets so cards animate out of phase (iOS-style)
  const [animationParams] = useState<Map<WidgetId, { delay: number; duration: number }>>(() => {
    const params = new Map<WidgetId, { delay: number; duration: number }>();
    const allWidgets: WidgetId[] = [
      'appliances',
      'vehicles',
      'companies',
      'home-maintenance',
      'vehicle-maintenance',
      'warranties',
      'projects',
      'pets',
    ];
    allWidgets.forEach((widget) => {
      params.set(widget, {
        delay: -(Math.random() * 0.88 + 0.06),
        duration: Math.random() * 0.135 + 0.275,
      });
    });
    return params;
  });

  const activeWidgets = useMemo((): WidgetId[] => {
    const widgetsFromTabs: WidgetId[] = [];
    activeTabs.forEach((tabId) => {
      if (tabId === 'maintenance') {
        widgetsFromTabs.push('home-maintenance', 'vehicle-maintenance');
      } else {
        widgetsFromTabs.push(tabId as WidgetId);
      }
    });

    let orderedWidgets: WidgetId[];
    if (widgetOrder.length > 0) {
      orderedWidgets = widgetOrder.filter((w) => widgetsFromTabs.includes(w));
      const missingWidgets = widgetsFromTabs.filter((w) => !widgetOrder.includes(w));
      orderedWidgets = [...orderedWidgets, ...missingWidgets];
    } else {
      orderedWidgets = widgetsFromTabs;
    }

    return orderedWidgets.filter((w) => !hiddenWidgets.includes(w));
  }, [activeTabs, widgetOrder, hiddenWidgets]);

  const hiddenActiveWidgets = useMemo((): WidgetId[] => {
    const widgetsFromTabs: WidgetId[] = [];
    activeTabs.forEach((tabId) => {
      if (tabId === 'maintenance') {
        widgetsFromTabs.push('home-maintenance', 'vehicle-maintenance');
      } else {
        widgetsFromTabs.push(tabId as WidgetId);
      }
    });
    return hiddenWidgets.filter((w) => widgetsFromTabs.includes(w));
  }, [activeTabs, hiddenWidgets]);

  const autoScrollRef = useRef<number | null>(null);
  const currentPointerY = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const scrollLockRef = useRef<string | null>(null);

  useEffect(() => {
    isDraggingRef.current = !!draggedWidget;
  }, [draggedWidget]);

  const performAutoScroll = useCallback(() => {
    if (!isDraggingRef.current) {
      autoScrollRef.current = null;
      return;
    }

    const viewportHeight = window.innerHeight;
    const y = currentPointerY.current;
    const topBound = viewportHeight * EDGE_ZONE_FRACTION;
    const bottomBound = viewportHeight * (1 - EDGE_ZONE_FRACTION);

    let scrollAmount = 0;
    if (y < topBound) {
      scrollAmount = -AUTO_SCROLL_PX_PER_FRAME;
    } else if (y > bottomBound) {
      scrollAmount = AUTO_SCROLL_PX_PER_FRAME;
    }

    if (scrollAmount !== 0) {
      window.scrollBy(0, scrollAmount);
    }

    if (isDraggingRef.current) {
      autoScrollRef.current = requestAnimationFrame(performAutoScroll);
    }
  }, []);

  useEffect(() => {
    if (draggedWidget) {
      scrollLockRef.current = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      if (!autoScrollRef.current) {
        autoScrollRef.current = requestAnimationFrame(performAutoScroll);
      }
    } else {
      if (scrollLockRef.current !== null) {
        document.body.style.overflow = scrollLockRef.current;
        scrollLockRef.current = null;
      }
      if (autoScrollRef.current) {
        cancelAnimationFrame(autoScrollRef.current);
        autoScrollRef.current = null;
      }
    }

    return () => {
      if (scrollLockRef.current !== null) {
        document.body.style.overflow = scrollLockRef.current;
        scrollLockRef.current = null;
      }
      if (autoScrollRef.current) {
        cancelAnimationFrame(autoScrollRef.current);
        autoScrollRef.current = null;
      }
    };
  }, [draggedWidget, performAutoScroll]);

  const startDrag = useCallback((clientX: number, clientY: number, widgetId: WidgetId) => {
    const widgetElement = widgetRefs.current.get(widgetId);
    if (!widgetElement) return;

    const rect = widgetElement.getBoundingClientRect();
    setDragOffset({ x: clientX - rect.left, y: clientY - rect.top });
    setDraggedWidgetSize({ width: rect.width, height: rect.height });
    setDraggedWidget(widgetId);
    setDragPosition({ x: clientX, y: clientY });
    currentPointerY.current = clientY;
  }, []);

  const moveDrag = useCallback((clientX: number, clientY: number) => {
    if (!draggedWidget) return;

    setDragPosition({ x: clientX, y: clientY });
    currentPointerY.current = clientY;

    const draggedIndex = activeWidgets.indexOf(draggedWidget);
    let hoveredWidgetIndex: number | null = null;
    let hoveredRect: DOMRect | null = null;

    activeWidgets.forEach((widgetId, index) => {
      if (widgetId === draggedWidget) return;
      const element = widgetRefs.current.get(widgetId);
      if (!element) return;
      const rect = element.getBoundingClientRect();

      if (clientX >= rect.left && clientX <= rect.right) {
        if (clientY >= rect.top - 20 && clientY <= rect.bottom + 20) {
          hoveredWidgetIndex = index;
          hoveredRect = rect;
        }
      }
    });

    let bestDropIndex: number | null = null;
    if (hoveredWidgetIndex !== null && hoveredRect !== null) {
      const rect: DOMRect = hoveredRect;
      const midY = rect.top + rect.height / 2;
      bestDropIndex = clientY < midY ? hoveredWidgetIndex : hoveredWidgetIndex + 1;
    } else {
      let bestDistance = Infinity;
      activeWidgets.forEach((widgetId, index) => {
        if (widgetId === draggedWidget) return;
        const element = widgetRefs.current.get(widgetId);
        if (!element) return;
        const rect = element.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const distance = Math.abs(clientY - centerY) + Math.abs(clientX - centerX) * 0.3;

        if (distance < bestDistance) {
          bestDistance = distance;
          const midY = rect.top + rect.height / 2;
          bestDropIndex = clientY < midY ? index : index + 1;
        }
      });
    }

    if (bestDropIndex !== null && draggedIndex < bestDropIndex) {
      bestDropIndex = bestDropIndex - 1;
    }
    if (bestDropIndex === draggedIndex) {
      bestDropIndex = null;
    }

    const now = Date.now();
    const timeSinceLastChange = now - lastDropTimeRef.current;
    const previousIndex = lastDropIndexRef.current;

    const shouldUpdate =
      previousIndex === null ||
      bestDropIndex === null ||
      (previousIndex !== bestDropIndex && timeSinceLastChange > DROP_INDEX_DEBOUNCE_MS);

    if (shouldUpdate && bestDropIndex !== previousIndex) {
      lastDropIndexRef.current = bestDropIndex;
      lastDropTimeRef.current = now;
      setDropIndex(bestDropIndex);
    }
  }, [draggedWidget, activeWidgets]);

  const endDrag = useCallback(() => {
    if (!draggedWidget) return;

    if (autoScrollRef.current) {
      cancelAnimationFrame(autoScrollRef.current);
      autoScrollRef.current = null;
    }

    if (dropIndex !== null) {
      const currentOrder = [...activeWidgets];
      const draggedIndex = currentOrder.indexOf(draggedWidget);

      if (draggedIndex !== -1 && dropIndex !== draggedIndex) {
        currentOrder.splice(draggedIndex, 1);
        currentOrder.splice(dropIndex, 0, draggedWidget);
        setWidgetOrder(currentOrder);
      }
    }

    setDraggedWidget(null);
    setDropIndex(null);
    setDragPosition(null);
    setDraggedWidgetSize(null);
    lastDropIndexRef.current = null;
    lastDropTimeRef.current = 0;
  }, [draggedWidget, dropIndex, activeWidgets, setWidgetOrder]);

  const handleMouseDown = useCallback((e: React.MouseEvent, widgetId: WidgetId) => {
    if (!isEditMode) return;
    startDrag(e.clientX, e.clientY, widgetId);
    e.preventDefault();
  }, [isEditMode, startDrag]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    moveDrag(e.clientX, e.clientY);
  }, [moveDrag]);

  const handleMouseUp = useCallback(() => {
    endDrag();
  }, [endDrag]);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartPosRef.current = null;
    pendingDragWidgetRef.current = null;
    setIsLongPressing(false);
  }, []);

  const handleTouchStart = useCallback((e: React.TouchEvent, widgetId: WidgetId) => {
    if (!isEditMode) return;
    const touch = e.touches[0];
    if (!touch) return;

    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    pendingDragWidgetRef.current = widgetId;

    longPressTimerRef.current = setTimeout(() => {
      if (touchStartPosRef.current && pendingDragWidgetRef.current) {
        setIsLongPressing(false);
        startDrag(touchStartPosRef.current.x, touchStartPosRef.current.y, pendingDragWidgetRef.current);
        if (navigator.vibrate) {
          navigator.vibrate(50);
        }
      }
      longPressTimerRef.current = null;
    }, LONG_PRESS_DURATION);

    setIsLongPressing(true);
  }, [isEditMode, startDrag]);

  const handleContextMenu = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    if (isEditMode) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, [isEditMode]);

  const handleTouchMove = useCallback((e: TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;

    if (draggedWidget) {
      moveDrag(touch.clientX, touch.clientY);
      e.preventDefault();
      return;
    }

    if (touchStartPosRef.current && longPressTimerRef.current) {
      const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
      const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
      if (dx > LONG_PRESS_MOVE_THRESHOLD || dy > LONG_PRESS_MOVE_THRESHOLD) {
        cancelLongPress();
      }
    }
  }, [draggedWidget, moveDrag, cancelLongPress]);

  const handleTouchEnd = useCallback(() => {
    cancelLongPress();
    endDrag();
  }, [cancelLongPress, endDrag]);

  useEffect(() => {
    if (draggedWidget) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'grabbing';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [draggedWidget, handleMouseMove, handleMouseUp]);

  useEffect(() => {
    const shouldListen = draggedWidget || isLongPressing;
    if (shouldListen) {
      document.addEventListener('touchmove', handleTouchMove, { passive: false });
      document.addEventListener('touchend', handleTouchEnd);
      document.addEventListener('touchcancel', handleTouchEnd);
    }

    return () => {
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [draggedWidget, isLongPressing, handleTouchMove, handleTouchEnd]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isEditMode) return;
    const preventContextMenu = (e: Event) => {
      if (containerRef.current?.contains(e.target as Node)) {
        e.preventDefault();
      }
    };
    document.addEventListener('contextmenu', preventContextMenu);
    return () => {
      document.removeEventListener('contextmenu', preventContextMenu);
    };
  }, [isEditMode]);

  const hideWidget = useCallback((widgetId: WidgetId) => {
    if (!hiddenWidgets.includes(widgetId)) {
      setHiddenWidgets([...hiddenWidgets, widgetId]);
    }
  }, [hiddenWidgets, setHiddenWidgets]);

  const unhideWidget = useCallback((widgetId: WidgetId) => {
    setHiddenWidgets(hiddenWidgets.filter((w) => w !== widgetId));
  }, [hiddenWidgets, setHiddenWidgets]);

  const getAnimationStyle = useCallback((widgetId: WidgetId): React.CSSProperties => {
    const params = animationParams.get(widgetId) ?? { delay: -0.3, duration: 0.25 };
    return {
      animationDelay: `${params.delay}s`,
      animationDuration: `${params.duration}s`,
    };
  }, [animationParams]);

  const getWiggleClass = (index: number): string => {
    return index % 2 === 0 ? 'animate-wiggle-card-even' : 'animate-wiggle-card-odd';
  };

  return {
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
  };
}
