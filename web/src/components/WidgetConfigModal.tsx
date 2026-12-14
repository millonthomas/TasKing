import type { Category, Task, WidgetConfig, WidgetGroupBy } from '@tasking/shared';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface WidgetConfigModalProps {
  initialWidget: WidgetConfig | null;
  categories: Category[];
  tasks: Task[];
  onClose: () => void;
  onSave: (widget: WidgetConfig) => Promise<void>;
}

/**
 * Input: WidgetConfigModalProps with existing config, available categories, and tasks.
 * Output: Modal allowing combination of full categories, individual pinned tasks, exclusions, and grouping mode.
 * Goal: Give full ergonomic control over what each TasKing widget displays (synced to Android home-screen widgets).
 */
export function WidgetConfigModal({
  initialWidget,
  categories,
  tasks,
  onClose,
  onSave
}: WidgetConfigModalProps) {
  const [name, setName] = useState(initialWidget?.name ?? 'Mes tâches prioritaires');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(
    initialWidget?.selectedCategoryIds ?? []
  );
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>(
    initialWidget?.selectedTaskIds ?? []
  );
  const [excludedTaskIds, setExcludedTaskIds] = useState<string[]>(
    initialWidget?.excludedTaskIds ?? []
  );
  const [includeCompleted, setIncludeCompleted] = useState(
    initialWidget?.includeCompleted ?? false
  );
  const [groupBy, setGroupBy] = useState<WidgetGroupBy>(initialWidget?.groupBy ?? 'urgency');

  function toggleItem(list: string[], id: string, setter: (next: string[]) => void) {
    setter(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nowIso = new Date().toISOString();
    await onSave({
      id: initialWidget?.id ?? crypto.randomUUID(),
      name: name.trim() || 'Mon Widget',
      selectedCategoryIds,
      selectedTaskIds,
      excludedTaskIds,
      includeCompleted,
      groupBy,
      androidAppWidgetId: initialWidget?.androidAppWidgetId ?? null,
      createdAt: initialWidget?.createdAt ?? nowIso,
      updatedAt: nowIso
    });
    onClose();
  }

  const activeTasks = tasks.filter((task) => task.status !== 'archived');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {initialWidget ? 'Configurer le widget' : 'Nouveau widget organisé'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Nom du widget</span>
              <input
                type="text"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Organisation / Groupement</span>
              <select
                value={groupBy}
                onChange={(event) => setGroupBy(event.target.value as WidgetGroupBy)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="urgency">Par urgence (Retard, Aujourd&apos;hui...)</option>
                <option value="category">Par catégorie</option>
                <option value="type">Par type de tâche</option>
                <option value="none">Liste plate triée</option>
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
              Catégories complètes incluses
            </span>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const selected = selectedCategoryIds.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleItem(selectedCategoryIds, cat.id, setSelectedCategoryIds)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                    {cat.name}
                  </button>
                );
              })}
              {categories.length === 0 && (
                <span className="text-xs text-slate-400">Aucune catégorie créée.</span>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 block">
              Tâches individuelles épinglées (combinables avec les catégories)
            </span>
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
              {activeTasks.map((task) => {
                const isPinned = selectedTaskIds.includes(task.id);
                const isExcluded = excludedTaskIds.includes(task.id);
                return (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {task.title}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleItem(selectedTaskIds, task.id, setSelectedTaskIds)}
                        className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                          isPinned
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {isPinned ? 'Épinglée' : 'Épingler'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleItem(excludedTaskIds, task.id, setExcludedTaskIds)}
                        className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                          isExcluded
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {isExcluded ? 'Masquée' : 'Masquer'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={includeCompleted}
              onChange={(event) => setIncludeCompleted(event.target.checked)}
              className="rounded accent-indigo-600"
            />
            <span>Afficher aussi les tâches terminées</span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
            >
              Enregistrer le widget
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
