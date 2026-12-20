"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, Repeat, Search, X } from "lucide-react";
import type {
  AdaptiveTheme,
  HolidayEntry,
  RecurringFrequency,
  TaskPriority,
} from "@/types";
import { formatHumanDate } from "@/lib/dates";
import type { AnchorPoint } from "@/stores/calendar-store";
import { usePreferenceStore } from "@/stores/preference-store";
import { useTaskStore } from "@/stores/task-store";
import { TaskItem } from "./TaskItem";

interface TaskEditorProps {
  dateStr: string | null;
  anchor: AnchorPoint | null;
  locale: string;
  theme: AdaptiveTheme;
  holidays: HolidayEntry[];
  onClose: () => void;
  onJumpToDate: (dateStr: string) => void;
}

export function TaskEditor({
  dateStr,
  anchor,
  locale,
  theme,
  holidays,
  onClose,
  onJumpToDate,
}: TaskEditorProps) {
  const [title, setTitle] = useState("");
  const [showAdvancedNew, setShowAdvancedNew] = useState(false);
  const [newNotes, setNewNotes] = useState("");
  const [newTime, setNewTime] = useState("");
  const [newRepeat, setNewRepeat] = useState<RecurringFrequency>("none");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const inputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const defaultPriority = usePreferenceStore((s) => s.prefs.defaultTaskPriority);
  const [newPriority, setNewPriority] = useState<TaskPriority>(defaultPriority);

  const tasks = useTaskStore((s) => s.tasks);
  const addTask = useTaskStore((s) => s.addTask);
  const updateTask = useTaskStore((s) => s.updateTask);
  const toggleTaskComplete = useTaskStore((s) => s.toggleTaskComplete);
  const deleteTask = useTaskStore((s) => s.deleteTask);
  const duplicateTask = useTaskStore((s) => s.duplicateTask);
  const moveTaskToDate = useTaskStore((s) => s.moveTaskToDate);
  const reorderDateTasks = useTaskStore((s) => s.reorderDateTasks);
  const addSubtask = useTaskStore((s) => s.addSubtask);
  const toggleSubtask = useTaskStore((s) => s.toggleSubtask);
  const deleteSubtask = useTaskStore((s) => s.deleteSubtask);
  const searchTasks = useTaskStore((s) => s.searchTasks);

  useEffect(() => {
    if (!dateStr) return;
    setNewPriority(defaultPriority);
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [dateStr, defaultPriority]);

  useEffect(() => {
    if (!dateStr) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dateStr, onClose]);

  const dateTasks = useMemo(() => {
    if (!dateStr) return [];
    return tasks
      .filter((t) => t.date === dateStr)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [tasks, dateStr]);

  const openTasks = dateTasks.filter((t) => !t.completed);
  const completedTasks = dateTasks.filter((t) => t.completed);

  const searchResults = useMemo(
    () => (searchOpen && searchQuery.trim() ? searchTasks(searchQuery) : []),
    [searchOpen, searchQuery, searchTasks]
  );

  if (!dateStr) return null;

  const humanDate = formatHumanDate(dateStr, locale, true);

  // Position contextual floating card gracefully within viewport bounds
  const desktopStyle: React.CSSProperties = {};
  if (typeof window !== "undefined" && window.innerWidth >= 768 && anchor) {
    const panelW = 390;
    const panelH = 460;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const preferredLeft =
      anchor.x + 28 + panelW < vw - 20
        ? anchor.x + 28
        : Math.max(20, anchor.x - panelW - 28);
    const preferredTop = Math.max(
      68,
      Math.min(vh - panelH - 20, anchor.y - 110)
    );
    desktopStyle.left = `${preferredLeft}px`;
    desktopStyle.top = `${preferredTop}px`;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    await addTask({
      date: dateStr,
      title: trimmed,
      description: newNotes || undefined,
      priority: newPriority,
      dueTime: newTime || undefined,
      recurringRule:
        newRepeat !== "none" ? { frequency: newRepeat, interval: 1 } : undefined,
    });
    setTitle("");
    setNewNotes("");
    setNewTime("");
    setNewRepeat("none");
  };

  const handleMoveOrder = async (taskId: string, dir: -1 | 1) => {
    const idx = dateTasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return;
    const target = idx + dir;
    if (target < 0 || target >= dateTasks.length) return;
    const ids = dateTasks.map((t) => t.id);
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    await reorderDateTasks(dateStr, ids);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 backdrop-blur-[2px] md:block md:bg-transparent md:backdrop-blur-0"
      onMouseDown={(e) => {
        if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
          onClose();
        }
      }}
    >
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Tasks for ${humanDate}`}
        style={{
          ...desktopStyle,
          backgroundColor: theme.isDarkBackground
            ? "rgba(17, 20, 26, 0.90)"
            : "rgba(250, 248, 244, 0.94)",
          borderColor: theme.isDarkBackground
            ? "rgba(255, 255, 255, 0.14)"
            : "rgba(20, 24, 30, 0.14)",
          color: theme.isDarkBackground ? "#f6f3ec" : "#181a1f",
        }}
        className="w-full max-w-lg rounded-t-3xl border p-5 shadow-2xl backdrop-blur-2xl md:fixed md:w-[390px] md:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.18em] opacity-60">
              Quiet Notes &amp; Tasks
            </div>
            <h2 className="mt-0.5 text-lg font-medium leading-snug">{humanDate}</h2>
            {holidays.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1.5">
                {holidays.map((h) => (
                  <span
                    key={`${h.region}-${h.name}`}
                    className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: `${theme.accentColor}26`,
                      color: theme.accentColor,
                    }}
                  >
                    {h.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              title="Search all tasks"
              aria-label="Search all tasks"
              className="rounded-full p-1.5 opacity-70 transition hover:bg-white/10 hover:opacity-100"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close task editor"
              className="rounded-full p-1.5 opacity-70 transition hover:bg-white/10 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {searchOpen && (
          <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-2.5">
            <input
              type="text"
              placeholder="Search tasks across any date..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent text-xs placeholder:opacity-50 focus:outline-none"
            />
            {searchResults.length > 0 && (
              <div className="mt-2 max-h-36 space-y-1 overflow-y-auto border-t border-white/10 pt-2">
                {searchResults.map((res) => (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() => {
                      onJumpToDate(res.date);
                      setSearchOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-xs hover:bg-white/10"
                  >
                    <span className="truncate">{res.title}</span>
                    <span className="ml-2 shrink-0 text-[10px] opacity-60">{res.date}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Effortless task input: type -> Enter -> saved */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-2">
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/15 px-3 py-2 focus-within:border-[var(--sd-accent)]">
            <input
              ref={inputRef}
              type="text"
              placeholder="Add a task and press Enter..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-transparent text-sm placeholder:opacity-45 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowAdvancedNew((v) => !v)}
              title="Task options"
              aria-label="Toggle advanced task options"
              className="rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wider opacity-60 hover:bg-white/10 hover:opacity-100"
            >
              Options
            </button>
            <button
              type="submit"
              aria-label="Add task"
              className="rounded-lg p-1.5 transition hover:opacity-90"
              style={{
                backgroundColor: theme.accentColor,
                color: "#101216",
              }}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {showAdvancedNew && (
            <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-black/15 p-2.5 text-xs">
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                aria-label="New task priority"
                className="rounded-lg border border-white/10 bg-black/30 px-2 py-1 focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
              <input
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                aria-label="New task due time"
                className="rounded-lg border border-white/10 bg-black/30 px-2 py-1 focus:outline-none"
              />
              <div className="flex items-center gap-1">
                <Repeat className="h-3 w-3 shrink-0 opacity-60" />
                <select
                  value={newRepeat}
                  onChange={(e) => setNewRepeat(e.target.value as RecurringFrequency)}
                  aria-label="New task recurrence"
                  className="w-full rounded-lg border border-white/10 bg-black/30 px-1.5 py-1 focus:outline-none"
                >
                  <option value="none">Once</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <input
                type="text"
                placeholder="Optional note..."
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                className="col-span-3 rounded-lg border border-white/10 bg-black/25 px-2.5 py-1 text-xs placeholder:opacity-45 focus:outline-none"
              />
            </div>
          )}
        </form>

        {/* Task list */}
        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
          {dateTasks.length === 0 ? (
            <p className="py-6 text-center text-xs opacity-55">
              A quiet day. Double-click any date to jot down tasks or intentions.
            </p>
          ) : (
            <>
              {openTasks.map((task, idx) => (
                <TaskItem
                  key={task.id}
                  task={task}
                  accentColor={theme.accentColor}
                  isFirst={idx === 0}
                  isLast={idx === openTasks.length - 1}
                  onToggle={toggleTaskComplete}
                  onUpdate={updateTask}
                  onDelete={deleteTask}
                  onDuplicate={(id) => duplicateTask(id)}
                  onMoveDate={moveTaskToDate}
                  onMoveOrder={handleMoveOrder}
                  onAddSubtask={addSubtask}
                  onToggleSubtask={toggleSubtask}
                  onDeleteSubtask={deleteSubtask}
                />
              ))}

              {completedTasks.length > 0 && (
                <div className="pt-2">
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] opacity-50">
                    Completed ({completedTasks.length})
                  </div>
                  <div className="space-y-1.5">
                    {completedTasks.map((task, idx) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        accentColor={theme.accentColor}
                        isFirst={idx === 0}
                        isLast={idx === completedTasks.length - 1}
                        onToggle={toggleTaskComplete}
                        onUpdate={updateTask}
                        onDelete={deleteTask}
                        onDuplicate={(id) => duplicateTask(id)}
                        onMoveDate={moveTaskToDate}
                        onMoveOrder={handleMoveOrder}
                        onAddSubtask={addSubtask}
                        onToggleSubtask={toggleSubtask}
                        onDeleteSubtask={deleteSubtask}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
