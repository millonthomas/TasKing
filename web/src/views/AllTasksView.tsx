import type { Category, Task, TaskPriority, TaskType } from '@tasking/shared';
import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TaskCard } from '../components/TaskCard';

interface AllTasksViewProps {
  tasks: Task[];
  categories: Category[];
  selectedCategoryId: string | null;
  onOpenNewTask: () => void;
  onComplete: (task: Task) => void;
  onProgressChange: (task: Task, percentage: number) => void;
  onEdit: (task: Task) => void;
  onArchiveToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
}

/**
 * Input: AllTasksViewProps with active tasks, categories, and task interaction callbacks.
 * Output: Searchable, multi-filterable master task list view.
 * Goal: Let users search and filter active tasks by category, type, and priority.
 */
export function AllTasksView({
  tasks,
  categories,
  selectedCategoryId,
  onOpenNewTask,
  onComplete,
  onProgressChange,
  onEdit,
  onArchiveToggle,
  onDelete
}: AllTasksViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TaskType | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');

  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat])),
    [categories]
  );

  const visibleTasks = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (task.status === 'archived' || task.isCompleted) {
        return false;
      }
      if (selectedCategoryId && task.categoryId !== selectedCategoryId) {
        return false;
      }
      if (typeFilter !== 'all' && task.type !== typeFilter) {
        return false;
      }
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
        return false;
      }
      if (
        queryLower &&
        !task.title.toLowerCase().includes(queryLower) &&
        !task.description.toLowerCase().includes(queryLower)
      ) {
        return false;
      }
      return true;
    });
  }, [tasks, selectedCategoryId, typeFilter, priorityFilter, searchQuery]);

  const activeCategoryName = selectedCategoryId
    ? categoryMap.get(selectedCategoryId)?.name ?? 'Catégorie'
    : 'Toutes les tâches actives';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{activeCategoryName}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {visibleTasks.length} tâche{visibleTasks.length > 1 ? 's' : ''} à accomplir
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewTask}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nouvelle tâche</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Rechercher une tâche..."
            aria-label="Rechercher une tâche"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-sm"
          />
        </div>

        <select
          aria-label="Filtrer par type"
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value as TaskType | 'all')}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-sm"
        >
          <option value="all">Tous les types</option>
          <option value="deadline">À deadline</option>
          <option value="scheduled">À date</option>
          <option value="flexible">Uniques & Récurrentes</option>
        </select>

        <select
          aria-label="Filtrer par priorité"
          value={priorityFilter}
          onChange={(event) => setPriorityFilter(event.target.value as TaskPriority | 'all')}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-sm"
        >
          <option value="all">Toutes priorités</option>
          <option value="urgent">Urgente</option>
          <option value="high">Haute</option>
          <option value="medium">Moyenne</option>
          <option value="low">Basse</option>
        </select>
      </div>

      {visibleTasks.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center space-y-2">
          <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
            Aucune tâche trouvée
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Ajoutez une tâche à deadline, à date ou récurrente pour commencer.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              category={task.categoryId ? categoryMap.get(task.categoryId) : undefined}
              onComplete={onComplete}
              onProgressChange={onProgressChange}
              onEdit={onEdit}
              onArchiveToggle={onArchiveToggle}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
