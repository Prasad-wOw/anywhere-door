"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import type { RecurringFrequency, Task, TaskPriority } from "@/types";

interface TaskItemProps {
  task: Task;
  accentColor: string;
  isFirst: boolean;
  isLast: boolean;
  onToggle: (id: string) => void;
  onUpdate: (id: string, patch: Partial<Task>) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  onMoveDate: (id: string, date: string) => void;
  onMoveOrder: (id: string, dir: -1 | 1) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onToggleSubtask: (taskId: string, subId: string) => void;
  onDeleteSubtask: (taskId: string, subId: string) => void;
}

const PRIORITY_COLORS: Record<TaskPriority, string> = {
  high: "#ef6c6c",
  medium: "#e5b869",
  low: "#7ec8a0",
};

export function TaskItem({
  task,
  accentColor,
  isFirst,
  isLast,
  onToggle,
  onUpdate,
  onDelete,
  onDuplicate,
  onMoveDate,
  onMoveOrder,
  onAddSubtask,
  onToggleSubtask,
  onDeleteSubtask,
}: TaskItemProps) {
  const [expanded, setExpanded] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(task.title);
  const [subtaskDraft, setSubtaskDraft] = useState("");

  const commitTitle = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== task.title) {
      onUpdate(task.id, { title: trimmed });
    } else {
      setTitleDraft(task.title);
    }
    setEditingTitle(false);
  };

  return (
    <div className="group rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 transition hover:border-white/20">
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => onToggle(task.id)}
          aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
          className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sd-accent)]"
          style={{
            borderColor: task.completed ? accentColor : "rgba(255,255,255,0.35)",
            backgroundColor: task.completed ? accentColor : "transparent",
            width: "18px",
            height: "18px",
          }}
        >
          {task.completed && <Check className="h-3 w-3 text-[#101216]" strokeWidth={3} />}
        </button>

        <div className="min-w-0 flex-1">
          {editingTitle ? (
            <input
              type="text"
              value={titleDraft}
              autoFocus
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitTitle();
                if (e.key === "Escape") {
                  setTitleDraft(task.title);
                  setEditingTitle(false);
                }
              }}
              className="w-full rounded bg-white/10 px-1.5 py-0.5 text-sm focus:outline-none focus:ring-1 focus:ring-[var(--sd-accent)]"
            />
          ) : (
            <div
              onDoubleClick={() => setEditingTitle(true)}
              className={`cursor-text text-sm leading-snug transition ${
                task.completed ? "line-through opacity-50" : ""
              }`}
            >
              {task.title}
            </div>
          )}

          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] opacity-65">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: PRIORITY_COLORS[task.priority] }}
              title={`Priority: ${task.priority}`}
            />
            {task.dueTime && <span>{task.dueTime}</span>}
            {task.recurringRule && task.recurringRule.frequency !== "none" && (
              <span className="inline-flex items-center gap-0.5">
                <Repeat className="h-2.5 w-2.5" />
                {task.recurringRule.frequency}
              </span>
            )}
            {task.subtasks.length > 0 && (
              <span>
                {task.subtasks.filter((s) => s.completed).length}/{task.subtasks.length} steps
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 opacity-75 transition group-hover:opacity-100">
          {!isFirst && (
            <button
              type="button"
              onClick={() => onMoveOrder(task.id, -1)}
              aria-label="Move task up"
              className="rounded p-1 hover:bg-white/10"
            >
              <ArrowUp className="h-3 w-3" />
            </button>
          )}
          {!isLast && (
            <button
              type="button"
              onClick={() => onMoveOrder(task.id, 1)}
              aria-label="Move task down"
              className="rounded p-1 hover:bg-white/10"
            >
              <ArrowDown className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-expanded={expanded}
            aria-label="Expand task details"
            className="rounded p-1 hover:bg-white/10"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onDelete(task.id)}
            aria-label={`Delete "${task.title}"`}
            className="rounded p-1 text-red-300/80 hover:bg-red-500/20 hover:text-red-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 space-y-2.5 border-t border-white/10 pt-2.5 text-xs">
          <textarea
            rows={2}
            placeholder="Notes or description..."
            value={task.description ?? ""}
            onChange={(e) => onUpdate(task.id, { description: e.target.value })}
            className="w-full rounded-lg border border-white/10 bg-black/20 px-2.5 py-1.5 text-xs placeholder:opacity-45 focus:outline-none focus:ring-1 focus:ring-[var(--sd-accent)]"
          />

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider opacity-60">Priority</span>
              <select
                value={task.priority}
                onChange={(e) =>
                  onUpdate(task.id, { priority: e.target.value as TaskPriority })
                }
                className="rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-xs focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider opacity-60">Due time</span>
              <input
                type="time"
                value={task.dueTime ?? ""}
                onChange={(e) =>
                  onUpdate(task.id, { dueTime: e.target.value || undefined })
                }
                className="rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-xs focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider opacity-60">Move to date</span>
              <div className="flex items-center gap-1">
                <CalendarClock className="h-3 w-3 opacity-60" />
                <input
                  type="date"
                  value={task.date}
                  onChange={(e) => {
                    if (e.target.value) onMoveDate(task.id, e.target.value);
                  }}
                  className="w-full rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-xs focus:outline-none"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider opacity-60">Repeat</span>
              <select
                value={task.recurringRule?.frequency ?? "none"}
                onChange={(e) =>
                  onUpdate(task.id, {
                    recurringRule: {
                      frequency: e.target.value as RecurringFrequency,
                      interval: 1,
                    },
                  })
                }
                className="rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-xs focus:outline-none"
              >
                <option value="none">Does not repeat</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </label>
          </div>

          {/* Subtasks */}
          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider opacity-60">Subtasks</div>
            {task.subtasks.map((sub) => (
              <div key={sub.id} className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onToggleSubtask(task.id, sub.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                      sub.completed ? "border-transparent bg-[var(--sd-accent)] text-[#101216]" : "border-white/30"
                    }`}
                  >
                    {sub.completed && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                  </span>
                  <span className={`truncate ${sub.completed ? "line-through opacity-50" : ""}`}>
                    {sub.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSubtask(task.id, sub.id)}
                  aria-label="Delete subtask"
                  className="opacity-50 hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!subtaskDraft.trim()) return;
                onAddSubtask(task.id, subtaskDraft);
                setSubtaskDraft("");
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                placeholder="Add subtask..."
                value={subtaskDraft}
                onChange={(e) => setSubtaskDraft(e.target.value)}
                className="flex-1 rounded-lg border border-white/10 bg-black/20 px-2 py-1 text-xs placeholder:opacity-45 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add subtask"
                className="rounded-lg border border-white/10 bg-white/10 p-1 hover:bg-white/20"
              >
                <Plus className="h-3 w-3" />
              </button>
            </form>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => onDuplicate(task.id)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] opacity-75 hover:bg-white/10 hover:opacity-100"
            >
              <Copy className="h-3 w-3" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              className="rounded-lg px-2 py-1 text-[11px] opacity-75 hover:bg-white/10 hover:opacity-100"
            >
              Rename
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
