import { create } from "zustand";
import type {
  CustomHoliday,
  RecurringRule,
  Subtask,
  Task,
  TaskPriority,
} from "@/types";
import {
  clearAllTasks,
  deleteCustomHoliday,
  deleteTask as dbDeleteTask,
  getAllCustomHolidays,
  getAllTasks,
  upsertCustomHoliday,
  upsertTask,
  upsertTasksBulk,
} from "@/database/repositories/tasks-repo";
import { parseDateISO, formatDateISO } from "@/lib/dates";
import type { MonthIndex } from "@/types";

interface CreateTaskInput {
  date: string;
  title: string;
  description?: string;
  priority?: TaskPriority;
  dueTime?: string;
  recurringRule?: RecurringRule;
}

interface TaskStoreState {
  tasks: Task[];
  customHolidays: CustomHoliday[];
  loaded: boolean;
  loadTasks: () => Promise<void>;
  getTasksForDate: (date: string) => Task[];
  getTasksMap: () => Map<string, Task[]>;
  addTask: (input: CreateTaskInput) => Promise<Task>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  toggleTaskComplete: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  duplicateTask: (id: string, targetDate?: string) => Promise<Task | null>;
  moveTaskToDate: (id: string, newDate: string) => Promise<void>;
  reorderDateTasks: (date: string, orderedIds: string[]) => Promise<void>;
  addSubtask: (taskId: string, title: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  deleteSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  searchTasks: (query: string) => Task[];
  addCustomHoliday: (holiday: Omit<CustomHoliday, "id">) => Promise<CustomHoliday>;
  removeCustomHoliday: (id: string) => Promise<void>;
  clearAllUserTasks: () => Promise<void>;
}

/**
 * Generates recurring task instances in local YYYY-MM-DD coordinates
 * without UTC drift across DST boundaries.
 */
function buildRecurringInstances(base: Task, rule: RecurringRule): Task[] {
  if (rule.frequency === "none") return [base];
  const instances: Task[] = [base];
  const { year, month, day } = parseDateISO(base.date);
  const interval = Math.max(1, rule.interval || 1);
  const seriesId = base.recurringSeriesId ?? crypto.randomUUID();
  base.recurringSeriesId = seriesId;

  const maxOccurrences = rule.frequency === "daily" ? 14 : rule.frequency === "weekly" ? 12 : 6;
  const endStr = rule.endDate;

  for (let i = 1; i < maxOccurrences; i++) {
    let nextDateObj: Date;
    if (rule.frequency === "daily") {
      nextDateObj = new Date(year, month, day + i * interval, 12, 0, 0);
    } else if (rule.frequency === "weekly") {
      nextDateObj = new Date(year, month, day + i * 7 * interval, 12, 0, 0);
    } else if (rule.frequency === "monthly") {
      nextDateObj = new Date(year, month + i * interval, day, 12, 0, 0);
    } else {
      nextDateObj = new Date(year + i * interval, month, day, 12, 0, 0);
    }

    const nextISO = formatDateISO(
      nextDateObj.getFullYear(),
      nextDateObj.getMonth() as MonthIndex,
      nextDateObj.getDate()
    );

    if (endStr && nextISO > endStr) break;

    instances.push({
      ...base,
      id: `task-${crypto.randomUUID()}`,
      date: nextISO,
      recurringSeriesId: seriesId,
      subtasks: base.subtasks.map((s) => ({ ...s, id: crypto.randomUUID(), completed: false })),
    });
  }

  return instances;
}

export const useTaskStore = create<TaskStoreState>((set, get) => ({
  tasks: [],
  customHolidays: [],
  loaded: false,

  loadTasks: async () => {
    try {
      const [tasks, customHolidays] = await Promise.all([
        getAllTasks(),
        getAllCustomHolidays(),
      ]);
      set({ tasks, customHolidays, loaded: true });
    } catch {
      set({ tasks: [], customHolidays: [], loaded: true });
    }
  },

  getTasksForDate: (date) =>
    get()
      .tasks.filter((t) => t.date === date)
      .sort((a, b) => a.sortOrder - b.sortOrder),

  getTasksMap: () => {
    const map = new Map<string, Task[]>();
    for (const task of get().tasks) {
      const list = map.get(task.date) ?? [];
      list.push(task);
      map.set(task.date, list);
    }
    return map;
  },

  addTask: async (input) => {
    const now = new Date().toISOString();
    const existingForDate = get().getTasksForDate(input.date);
    const maxSort = existingForDate.reduce((m, t) => Math.max(m, t.sortOrder), -1);

    const tz =
      typeof Intl !== "undefined"
        ? Intl.DateTimeFormat().resolvedOptions().timeZone
        : undefined;

    const baseTask: Task = {
      id: `task-${crypto.randomUUID()}`,
      date: input.date,
      title: input.title.trim(),
      description: input.description?.trim() || undefined,
      completed: false,
      priority: input.priority ?? "medium",
      dueTime: input.dueTime || undefined,
      timezone: input.dueTime ? tz : undefined,
      subtasks: [],
      recurringRule: input.recurringRule,
      sortOrder: maxSort + 1,
      createdAt: now,
      updatedAt: now,
    };

    const created =
      input.recurringRule && input.recurringRule.frequency !== "none"
        ? buildRecurringInstances(baseTask, input.recurringRule)
        : [baseTask];

    await upsertTasksBulk(created);
    set((state) => ({ tasks: [...state.tasks, ...created] }));
    return baseTask;
  },

  updateTask: async (id, patch) => {
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) return;
    const updated: Task = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await upsertTask(updated);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? updated : t)),
    }));
  },

  toggleTaskComplete: async (id) => {
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) return;
    const now = new Date().toISOString();
    const nextCompleted = !existing.completed;
    const updated: Task = {
      ...existing,
      completed: nextCompleted,
      completedAt: nextCompleted ? now : undefined,
      updatedAt: now,
    };
    await upsertTask(updated);
    set((state) => ({
      tasks: state.tasks.map((t) => (t.id === id ? updated : t)),
    }));
  },

  deleteTask: async (id) => {
    await dbDeleteTask(id);
    set((state) => ({
      tasks: state.tasks.filter((t) => t.id !== id),
    }));
  },

  duplicateTask: async (id, targetDate) => {
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const destDate = targetDate ?? existing.date;
    const copy: Task = {
      ...existing,
      id: `task-${crypto.randomUUID()}`,
      date: destDate,
      completed: false,
      completedAt: undefined,
      subtasks: existing.subtasks.map((s) => ({
        ...s,
        id: crypto.randomUUID(),
        completed: false,
      })),
      sortOrder: get().getTasksForDate(destDate).length,
      createdAt: now,
      updatedAt: now,
    };
    await upsertTask(copy);
    set((state) => ({ tasks: [...state.tasks, copy] }));
    return copy;
  },

  moveTaskToDate: async (id, newDate) => {
    await get().updateTask(id, {
      date: newDate,
      sortOrder: get().getTasksForDate(newDate).length,
    });
  },

  reorderDateTasks: async (date, orderedIds) => {
    const now = new Date().toISOString();
    const updatedList: Task[] = [];
    set((state) => ({
      tasks: state.tasks.map((t) => {
        if (t.date !== date) return t;
        const idx = orderedIds.indexOf(t.id);
        if (idx === -1) return t;
        const next = { ...t, sortOrder: idx, updatedAt: now };
        updatedList.push(next);
        return next;
      }),
    }));
    if (updatedList.length > 0) {
      await upsertTasksBulk(updatedList);
    }
  },

  addSubtask: async (taskId, title) => {
    const existing = get().tasks.find((t) => t.id === taskId);
    if (!existing || !title.trim()) return;
    const sub: Subtask = {
      id: crypto.randomUUID(),
      title: title.trim(),
      completed: false,
    };
    await get().updateTask(taskId, { subtasks: [...existing.subtasks, sub] });
  },

  toggleSubtask: async (taskId, subtaskId) => {
    const existing = get().tasks.find((t) => t.id === taskId);
    if (!existing) return;
    const nextSubs = existing.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, completed: !s.completed } : s
    );
    await get().updateTask(taskId, { subtasks: nextSubs });
  },

  deleteSubtask: async (taskId, subtaskId) => {
    const existing = get().tasks.find((t) => t.id === taskId);
    if (!existing) return;
    await get().updateTask(taskId, {
      subtasks: existing.subtasks.filter((s) => s.id !== subtaskId),
    });
  },

  searchTasks: (query) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return get().tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.description?.toLowerCase().includes(q) ?? false) ||
        t.date.includes(q)
    );
  },

  addCustomHoliday: async (holiday) => {
    const entry: CustomHoliday = {
      ...holiday,
      id: `hol-${crypto.randomUUID()}`,
    };
    await upsertCustomHoliday(entry);
    set((state) => ({ customHolidays: [...state.customHolidays, entry] }));
    return entry;
  },

  removeCustomHoliday: async (id) => {
    await deleteCustomHoliday(id);
    set((state) => ({
      customHolidays: state.customHolidays.filter((h) => h.id !== id),
    }));
  },

  clearAllUserTasks: async () => {
    await clearAllTasks();
    set({ tasks: [] });
  },
}));
