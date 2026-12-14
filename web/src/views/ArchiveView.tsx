import type { Category, Task, TaskHistoryEntry } from '@tasking/shared';
import { Flame, Trophy } from 'lucide-react';
import { TaskCard } from '../components/TaskCard';

interface ArchiveViewProps {
  tasks: Task[];
  categories: Category[];
  history: TaskHistoryEntry[];
  onComplete: (task: Task) => void;
  onProgressChange: (task: Task, percentage: number) => void;
  onEdit: (task: Task) => void;
  onRestore: (task: Task) => void;
  onDelete: (task: Task) => void;
}

/**
 * Input: ArchiveViewProps with tasks, categories, completion history, and restore/delete handlers.
 * Output: Archive list paired with recurring task streak cards and completion history log.
 * Goal: Provide visibility into completed work, allow instant restoration, and motivate recurring habits via streaks.
 */
export function ArchiveView({
  tasks,
  categories,
  history,
  onComplete,
  onProgressChange,
  onEdit,
  onRestore,
  onDelete
}: ArchiveViewProps) {
  const categoryMap = new Map(categories.map((cat) => [cat.id, cat]));
  const recurringTasks = tasks.filter((task) => task.isRecurring);
  const completedOrArchived = tasks.filter(
    (task) => task.isCompleted || task.status === 'archived'
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Archives & Régularité (Streaks)</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Retrouvez vos tâches terminées et suivez vos séries sur les tâches récurrentes.
        </p>
      </div>

      {recurringTasks.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-500" />
            <span>Séries récurrentes</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {recurringTasks.map((task) => (
              <div
                key={task.id}
                className="p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                  {task.title}
                </p>
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                    <Flame className="w-4 h-4" />
                    Série actuelle : {task.streakCount}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Trophy className="w-3.5 h-3.5" />
                    Record : {task.bestStreak}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
          Tâches terminées & archivées ({completedOrArchived.length})
        </h2>
        {completedOrArchived.length === 0 ? (
          <p className="text-sm text-slate-400">Aucune tâche terminée ou archivée pour le moment.</p>
        ) : (
          <div className="space-y-2.5">
            {completedOrArchived.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                category={task.categoryId ? categoryMap.get(task.categoryId) : undefined}
                onComplete={onComplete}
                onProgressChange={onProgressChange}
                onEdit={onEdit}
                onArchiveToggle={onRestore}
                onDelete={onDelete}
              />
            ))}
          </div>
        )}
      </section>

      {history.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
            Historique récent ({history.length})
          </h2>
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {history.slice(0, 15).map((entry) => (
              <div key={entry.id} className="px-4 py-3 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {entry.taskTitle}
                </span>
                <span className="text-slate-500">
                  {new Date(entry.completedAt).toLocaleString('fr-FR')}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
