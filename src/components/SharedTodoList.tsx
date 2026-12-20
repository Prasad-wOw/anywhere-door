import React, { useRef, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { TodoTask } from '../types/anywhere';
import { uid } from '../utils/fileUrl';

interface SharedTodoListProps {
  tasks: TodoTask[];
  onChange: (next: TodoTask[]) => void;
  placeholder?: string;
  compact?: boolean;
}

export const SharedTodoList: React.FC<SharedTodoListProps> = ({
  tasks,
  onChange,
  placeholder = 'Add a task... (Tab to indent)',
  compact = false,
}) => {
  const [draft, setDraft] = useState('');
  const [draftIndent, setDraftIndent] = useState(0);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const addTask = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...tasks, { id: uid('todo'), text, completed: false, indent: draftIndent }]);
    setDraft('');
  };

  const toggleTask = (id: string) => {
    onChange(tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)));
  };

  const updateText = (id: string, text: string) => {
    onChange(tasks.map((t) => (t.id === id ? { ...t, text } : t)));
  };

  const removeTask = (id: string) => {
    onChange(tasks.filter((t) => t.id !== id));
  };

  const adjustIndent = (id: string, delta: number) => {
    onChange(
      tasks.map((t) =>
        t.id === id ? { ...t, indent: Math.max(0, Math.min(4, (t.indent || 0) + delta)) } : t
      )
    );
  };

  return (
    <div className={`ad-todo-list ${compact ? 'is-compact' : ''}`}>
      <div className="ad-todo-rows">
        {tasks.map((task, idx) => (
          <div
            key={task.id}
            className={`ad-todo-row ${task.completed ? 'is-completed' : ''}`}
            style={{ paddingLeft: `${(task.indent || 0) * 18 + 4}px` }}
          >
            <button
              type="button"
              className={`ad-todo-check ${task.completed ? 'checked' : ''}`}
              onClick={() => toggleTask(task.id)}
              aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
            >
              {task.completed && <Check size={11} strokeWidth={3} />}
            </button>
            <input
              ref={(el) => {
                inputRefs.current[task.id] = el;
              }}
              type="text"
              className="ad-todo-input"
              value={task.text}
              onChange={(e) => updateText(task.id, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Tab') {
                  e.preventDefault();
                  adjustIndent(task.id, e.shiftKey ? -1 : 1);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const nextTask: TodoTask = {
                    id: uid('todo'),
                    text: '',
                    completed: false,
                    indent: task.indent || 0,
                  };
                  const copy = [...tasks];
                  copy.splice(idx + 1, 0, nextTask);
                  onChange(copy);
                  window.setTimeout(() => inputRefs.current[nextTask.id]?.focus(), 20);
                } else if (e.key === 'Backspace' && task.text === '' && tasks.length > 0) {
                  e.preventDefault();
                  const prev = tasks[idx - 1];
                  removeTask(task.id);
                  if (prev) window.setTimeout(() => inputRefs.current[prev.id]?.focus(), 20);
                }
              }}
            />
            <button
              type="button"
              className="ad-todo-del"
              onClick={() => removeTask(task.id)}
              title="Delete task"
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>

      <div
        className="ad-todo-add-row"
        style={{ paddingLeft: `${draftIndent * 18 + 4}px` }}
      >
        <Plus size={14} className="ad-todo-plus" />
        <input
          type="text"
          className="ad-todo-draft"
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              setDraftIndent((v) => Math.max(0, Math.min(4, v + (e.shiftKey ? -1 : 1))));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              addTask();
            }
          }}
        />
      </div>
    </div>
  );
};
