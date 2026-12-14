import type { Subtask } from '@tasking/shared';
import { Check, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

interface SubtaskChecklistProps {
  subtasks: Subtask[];
  onChange: (nextSubtasks: Subtask[]) => void;
}

/**
 * Input: subtasks - Current ordered checklist items, onChange - Callback with updated subtasks array.
 * Output: Interactive subtask checklist editor that feeds automatic completion percentage calculation.
 * Goal: Allow decomposing tasks into checkable steps without duplicating checklist UI logic.
 */
export function SubtaskChecklist({ subtasks, onChange }: SubtaskChecklistProps) {
  const [newStepTitle, setNewStepTitle] = useState('');

  function handleAddSubtask() {
    const trimmed = newStepTitle.trim();
    if (!trimmed) {
      return;
    }
    const nextItem: Subtask = {
      id: crypto.randomUUID(),
      title: trimmed,
      isCompleted: false,
      order: subtasks.length
    };
    onChange([...subtasks, nextItem]);
    setNewStepTitle('');
  }

  function handleToggle(subtaskId: string) {
    onChange(
      subtasks.map((item) =>
        item.id === subtaskId ? { ...item, isCompleted: !item.isCompleted } : item
      )
    );
  }

  function handleRemove(subtaskId: string) {
    onChange(
      subtasks
        .filter((item) => item.id !== subtaskId)
        .map((item, idx) => ({ ...item, order: idx }))
    );
  }

  return (
    <div className="space-y-2">
      <div className="space-y-1.5">
        {subtasks.map((subtask) => (
          <div
            key={subtask.id}
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              onClick={() => handleToggle(subtask.id)}
              className="flex items-center gap-2.5 text-sm text-left flex-1 cursor-pointer"
            >
              <span
                className={`w-5 h-5 rounded-md border flex items-center justify-center transition ${
                  subtask.isCompleted
                    ? 'bg-emerald-500 border-emerald-500 text-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {subtask.isCompleted && <Check className="w-3.5 h-3.5" />}
              </span>
              <span
                className={
                  subtask.isCompleted
                    ? 'line-through text-slate-400'
                    : 'text-slate-800 dark:text-slate-100'
                }
              >
                {subtask.title}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleRemove(subtask.id)}
              aria-label={`Supprimer sous-tâche ${subtask.title}`}
              className="text-slate-400 hover:text-red-500 p-1 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={newStepTitle}
          onChange={(event) => setNewStepTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              handleAddSubtask();
            }
          }}
          placeholder="Ajouter une sous-tâche..."
          className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
        />
        <button
          type="button"
          onClick={handleAddSubtask}
          className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-sm font-medium inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter</span>
        </button>
      </div>
    </div>
  );
}
