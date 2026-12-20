"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ListPlus } from "lucide-react";
import type { LayoutPosition } from "@/types";
import { useViewport } from "@/hooks/useViewport";
import { useCalendarStore } from "@/stores/calendar-store";
import { usePackStore } from "@/stores/pack-store";
import { usePreferenceStore } from "@/stores/preference-store";
import { useTaskStore } from "@/stores/task-store";
import { useWallpaperStore } from "@/stores/wallpaper-store";
import { formatHumanDate } from "@/lib/dates";
import { getHolidaysForMonth } from "@/lib/holidays";
import { AmbientEffects } from "@/components/wallpaper/AmbientEffects";
import { WallpaperCanvas } from "@/components/wallpaper/WallpaperCanvas";
import { WallpaperDiffusion } from "@/components/wallpaper/WallpaperDiffusion";
import { TaskEditor } from "@/components/tasks/TaskEditor";
import { CalendarGrid } from "./CalendarGrid";
import { CalendarNavigation } from "./CalendarNavigation";
import { CustomizeDrawer } from "./CustomizeDrawer";
import { MonthHeading } from "./MonthHeading";
import { WallpaperExportModal } from "./WallpaperExportModal";

function getPlacementClasses(layout: LayoutPosition): string {
  switch (layout) {
    case "right":
      return "items-center justify-end pr-[6vw] pl-6";
    case "upper-left":
      return "items-start justify-start pt-20 pl-[6vw] pr-6";
    case "upper-right":
      return "items-start justify-end pt-20 pr-[6vw] pl-6";
    case "bottom-left":
      return "items-end justify-start pb-14 pl-[6vw] pr-6";
    case "bottom-right":
      return "items-end justify-end pb-14 pr-[6vw] pl-6";
    case "center":
      return "items-center justify-center px-6";
    case "bottom-horizontal":
      return "items-end justify-center pb-12 px-6";
    case "split":
      return "items-center justify-between px-[6vw]";
    case "compact-portrait":
      return "items-end justify-center pb-14 px-5";
    case "left":
    default:
      return "items-center justify-start pl-[6vw] pr-6";
  }
}

export function CalendarCanvas() {
  const { width, height, isMobile } = useViewport();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [immersiveControlsVisible, setImmersiveControlsVisible] = useState(true);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const prefs = usePreferenceStore((s) => s.prefs);
  const setActivePack = usePreferenceStore((s) => s.setActivePack);
  const toggleImmersiveMode = usePreferenceStore((s) => s.toggleImmersiveMode);
  const togglePureWallpaperMode = usePreferenceStore(
    (s) => s.togglePureWallpaperMode
  );

  const selectedDate = useCalendarStore((s) => s.selectedDate);
  const editingDate = useCalendarStore((s) => s.editingDate);
  const editorAnchor = useCalendarStore((s) => s.editorAnchor);
  const customizeDrawerOpen = useCalendarStore((s) => s.customizeDrawerOpen);
  const selectDate = useCalendarStore((s) => s.selectDate);
  const openTaskEditor = useCalendarStore((s) => s.openTaskEditor);
  const closeTaskEditor = useCalendarStore((s) => s.closeTaskEditor);
  const setCustomizeDrawerOpen = useCalendarStore(
    (s) => s.setCustomizeDrawerOpen
  );
  const navigateMonth = useCalendarStore((s) => s.navigateMonth);
  const goToMonthYear = useCalendarStore((s) => s.goToMonthYear);
  const goToToday = useCalendarStore((s) => s.goToToday);

  const defaultPacks = usePackStore((s) => s.defaultPacks);
  const customPacks = usePackStore((s) => s.customPacks);
  const saveThemeOverride = usePackStore((s) => s.saveThemeOverride);
  const resetThemeOverride = usePackStore((s) => s.resetThemeOverride);

  const tasks = useTaskStore((s) => s.tasks);
  const customHolidays = useTaskStore((s) => s.customHolidays);

  const activeImageUrl = useWallpaperStore((s) => s.activeImageUrl);
  const activeWallpaper = useWallpaperStore((s) => s.activeWallpaper);
  const activeTheme = useWallpaperStore((s) => s.activeTheme);
  const refreshActiveWallpaper = useWallpaperStore(
    (s) => s.refreshActiveWallpaper
  );

  const allPacks = useMemo(
    () => [...defaultPacks, ...customPacks],
    [defaultPacks, customPacks]
  );

  const activePack = useMemo(
    () =>
      allPacks.find((p) => p.id === prefs.activePackId) ?? defaultPacks[0],
    [allPacks, prefs.activePackId, defaultPacks]
  );

  // Re-run adaptive analysis when pack, month, overrides, or viewport category changes
  useEffect(() => {
    void refreshActiveWallpaper(width, height);
  }, [
    refreshActiveWallpaper,
    prefs.activePackId,
    prefs.selectedMonth,
    prefs.adaptiveThemeEnabled,
    prefs.calendarScale,
    prefs.themeOverrides,
    activePack,
    width,
    height,
  ]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, typeof tasks>();
    for (const t of tasks) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return map;
  }, [tasks]);

  const holidaysMap = useMemo(
    () =>
      getHolidaysForMonth(
        prefs.selectedYear,
        prefs.selectedMonth,
        prefs.holidayRegions,
        customHolidays
      ),
    [prefs.selectedYear, prefs.selectedMonth, prefs.holidayRegions, customHolidays]
  );

  const mergedOverrides = useMemo(
    () => ({
      ...prefs.themeOverrides,
      ...activePack.themeOverrides,
      ...activeWallpaper?.manualOverrides,
    }),
    [prefs.themeOverrides, activePack.themeOverrides, activeWallpaper?.manualOverrides]
  );

  const showWeekdays = mergedOverrides.showWeekdays ?? true;
  const showHolidays = mergedOverrides.showHolidays ?? prefs.showHolidays;
  const showTaskIndicators = mergedOverrides.showTaskIndicators ?? true;
  const wallpaperZoom = mergedOverrides.wallpaperZoom ?? 1;
  const dateSpacing = mergedOverrides.dateSpacing ?? 1;

  // Immersive pointer reveal timer & Fullscreen API integration
  const revealImmersiveControls = useCallback(() => {
    if (!prefs.immersiveMode) return;
    setImmersiveControlsVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setImmersiveControlsVisible(false);
    }, 2600);
  }, [prefs.immersiveMode]);

  useEffect(() => {
    if (!prefs.immersiveMode) {
      setImmersiveControlsVisible(true);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      return;
    }
    revealImmersiveControls();
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [prefs.immersiveMode, revealImmersiveControls]);

  const handleToggleImmersive = async () => {
    const next = !prefs.immersiveMode;
    toggleImmersiveMode(next);
    if (typeof document === "undefined") return;
    try {
      if (next && !document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
      } else if (!next && document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Graceful fallback when fullscreen API is blocked
    }
  };

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && prefs.immersiveMode) {
        toggleImmersiveMode(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && prefs.immersiveMode) {
        toggleImmersiveMode(false);
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [prefs.immersiveMode, toggleImmersiveMode]);

  // Month holiday footnote items (discreet editorial line at bottom, like reference poster)
  const monthHolidayList = useMemo(() => {
    if (!showHolidays) return [];
    const items: Array<{ day: number; name: string }> = [];
    for (const [dateStr, entries] of holidaysMap.entries()) {
      const dayNum = Number(dateStr.slice(8, 10));
      for (const entry of entries) {
        items.push({ day: dayNum, name: entry.name });
      }
    }
    return items.sort((a, b) => a.day - b.day).slice(0, 4);
  }, [holidaysMap, showHolidays]);

  const selectedDateHolidays = selectedDate
    ? holidaysMap.get(selectedDate) ?? []
    : [];
  const editingDateHolidays = editingDate
    ? holidaysMap.get(editingDate) ?? []
    : [];

  const placementClass = getPlacementClasses(
    isMobile ? "compact-portrait" : activeTheme.layoutPosition
  );

  return (
    <main
      ref={rootRef}
      onMouseMove={revealImmersiveControls}
      onTouchStart={(e) => {
        revealImmersiveControls();
        if (e.touches.length === 1) {
          swipeStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
          };
        }
      }}
      onTouchEnd={(e) => {
        const start = swipeStartRef.current;
        swipeStartRef.current = null;
        if (!start || e.changedTouches.length !== 1 || editingDate) return;
        const dx = e.changedTouches[0].clientX - start.x;
        const dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          navigateMonth(dx < 0 ? 1 : -1);
        }
      }}
      className="relative h-screen w-full overflow-hidden select-none"
    >
      {/* Layer 1: Wallpaper artwork */}
      <WallpaperCanvas
        imageUrl={activeImageUrl}
        theme={activeTheme}
        zoom={wallpaperZoom}
        reducedMotion={prefs.reducedMotion || !prefs.animationEnabled}
        animationSpeed={prefs.animationSpeed}
      />

      {/* Layer 2: Seamless feathered adaptive diffusion */}
      <WallpaperDiffusion
        theme={activeTheme}
        pureWallpaperMode={prefs.pureWallpaperMode}
      />

      {/* Layer 3: Optional atmospheric particles */}
      <AmbientEffects
        effect={activeWallpaper?.ambientEffect ?? "none"}
        enabled={prefs.ambientEffectsEnabled}
        reducedMotion={prefs.reducedMotion || !prefs.animationEnabled}
      />

      {/* Layer 4: Discreet floating utility controls */}
      <CalendarNavigation
        visible={!prefs.immersiveMode || immersiveControlsVisible}
        immersiveMode={prefs.immersiveMode}
        pureWallpaperMode={prefs.pureWallpaperMode}
        activePack={activePack}
        packs={allPacks}
        theme={activeTheme}
        onSelectPack={setActivePack}
        onToday={goToToday}
        onToggleImmersive={() => void handleToggleImmersive()}
        onTogglePureWallpaper={() => togglePureWallpaperMode()}
        onOpenCustomize={() => setCustomizeDrawerOpen(!customizeDrawerOpen)}
        onOpenExport={() => setExportOpen(true)}
      />

      {/* Layer 5: Calendar Composition integrated directly onto the artwork */}
      {!prefs.pureWallpaperMode && (
        <section
          aria-label="Monthly Calendar"
          className={`relative z-20 flex h-full w-full transition-all duration-700 ${placementClass}`}
        >
          <div className="flex max-w-full flex-col items-center">
            <MonthHeading
              month={prefs.selectedMonth}
              year={prefs.selectedYear}
              locale={prefs.locale}
              theme={activeTheme}
              onSelectMonthYear={goToMonthYear}
              onPrevMonth={() => navigateMonth(-1)}
              onNextMonth={() => navigateMonth(1)}
              hideNavigation={prefs.immersiveMode && !immersiveControlsVisible}
            />

            <CalendarGrid
              year={prefs.selectedYear}
              month={prefs.selectedMonth}
              locale={prefs.locale}
              firstDayOfWeek={prefs.firstDayOfWeek}
              theme={activeTheme}
              selectedDate={selectedDate}
              tasksByDate={tasksByDate}
              holidaysMap={holidaysMap}
              showWeekdays={showWeekdays}
              showWeekNumbers={prefs.showWeekNumbers}
              showHolidays={showHolidays}
              showTaskIndicators={showTaskIndicators}
              taskIndicatorStyle={prefs.taskIndicatorStyle}
              showCompletedTasks={prefs.showCompletedTasks}
              dateSpacing={dateSpacing}
              onSelectDate={selectDate}
              onOpenTasks={openTaskEditor}
            />

            {/* Accessible single-tap/click prompt for opening tasks on selected date */}
            {selectedDate && !editingDate && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openTaskEditor(selectedDate)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1 text-xs backdrop-blur-md transition hover:bg-black/45"
                  style={{ color: activeTheme.foregroundColor }}
                >
                  <ListPlus className="h-3.5 w-3.5" style={{ color: activeTheme.accentColor }} />
                  <span>
                    {formatHumanDate(selectedDate, prefs.locale, false)} · Tasks
                  </span>
                </button>
                {selectedDateHolidays.map((h) => (
                  <span
                    key={`${h.region}-${h.name}`}
                    className="rounded-full bg-black/25 px-2.5 py-1 text-[11px] backdrop-blur-md"
                    style={{ color: activeTheme.accentColor }}
                  >
                    {h.name}
                  </span>
                ))}
              </div>
            )}

            {/* Discreet poster holiday footnote */}
            {monthHolidayList.length > 0 && !selectedDate && (
              <div
                className="mt-5 flex max-w-[360px] flex-wrap justify-center gap-x-3 gap-y-1 text-center text-[10px] tracking-wide opacity-75"
                style={{
                  color: activeTheme.mutedTextColor,
                  textShadow: activeTheme.shadowCSS,
                }}
              >
                {monthHolidayList.map((item) => (
                  <span key={`${item.day}-${item.name}`}>
                    <strong className="font-semibold">{item.day}</strong> {item.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Subtle bottom artwork caption on non-immersive desktop */}
      {!prefs.immersiveMode && activeWallpaper?.title && (
        <div
          className="pointer-events-none fixed bottom-4 left-5 z-20 hidden max-w-xs text-[11px] opacity-65 sm:block"
          style={{
            color: activeTheme.mutedTextColor,
            textShadow: activeTheme.shadowCSS,
          }}
        >
          <span className="font-medium">{activeWallpaper.title}</span>
          {activePack.isEditorialPlaceholder && (
            <span className="ml-1.5 opacity-75">· {activePack.name}</span>
          )}
        </div>
      )}

      {/* Hidden Contextual Date Task Editor */}
      <TaskEditor
        dateStr={editingDate}
        anchor={editorAnchor}
        locale={prefs.locale}
        theme={activeTheme}
        holidays={editingDateHolidays}
        onClose={closeTaskEditor}
        onJumpToDate={(dateStr) => openTaskEditor(dateStr)}
      />

      {/* Optional Adaptive Canvas Customization Controls */}
      <CustomizeDrawer
        open={customizeDrawerOpen}
        pack={activePack}
        month={prefs.selectedMonth}
        theme={activeTheme}
        onClose={() => setCustomizeDrawerOpen(false)}
        onSaveOverride={(scope, overrides) =>
          saveThemeOverride({
            scope,
            packId: activePack.id,
            month: prefs.selectedMonth,
            overrides,
          })
        }
        onResetOverride={(scope) =>
          resetThemeOverride({
            scope,
            packId: activePack.id,
            month: prefs.selectedMonth,
          })
        }
      />

      {/* Wallpaper Studio Export Modal */}
      <WallpaperExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        imageSrc={activeImageUrl}
        year={prefs.selectedYear}
        month={prefs.selectedMonth}
        theme={activeTheme}
        prefs={prefs}
        holidaysMap={holidaysMap}
        tasksByDate={tasksByDate}
      />
    </main>
  );
}
