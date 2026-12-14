import type { Category, Task, WidgetConfig } from '@tasking/shared';
import { Plus } from 'lucide-react';
import { WidgetCard } from '../components/WidgetCard';

interface WidgetsViewProps {
  widgets: WidgetConfig[];
  tasks: Task[];
  categories: Category[];
  onCreateWidget: () => void;
  onConfigureWidget: (widget: WidgetConfig) => void;
  onDeleteWidget: (widgetId: string) => void;
  onComplete: (task: Task) => void;
  onProgressChange: (task: Task, percentage: number) => void;
  onEditTask: (task: Task) => void;
  onArchiveTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
}

/**
 * Input: WidgetsViewProps with saved widget configs, tasks, categories, and callbacks.
 * Output: Multi-widget dashboard synchronized with Android Glance home-screen widgets.
 * Goal: Let users preview, use, and customize multiple ergonomic task list widgets.
 */
export function WidgetsView({
  widgets,
  tasks,
  categories,
  onCreateWidget,
  onConfigureWidget,
  onDeleteWidget,
  onComplete,
  onProgressChange,
  onEditTask,
  onArchiveTask,
  onDeleteTask
}: WidgetsViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Mes Widgets organisés</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configurez plusieurs listes personnalisées (catégories + tâches individuelles) synchronisées avec vos widgets Android.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateWidget}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Créer un widget</span>
        </button>
      </div>

      {widgets.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center space-y-2">
          <p className="text-base font-semibold text-slate-700 dark:text-slate-200">
            Aucun widget configuré
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Créez un widget pour regrouper exactement les catégories et tâches que vous souhaitez garder sous les yeux.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {widgets.map((widget) => (
            <WidgetCard
              key={widget.id}
              widget={widget}
              tasks={tasks}
              categories={categories}
              onComplete={onComplete}
              onProgressChange={onProgressChange}
              onEditTask={onEditTask}
              onArchiveTask={onArchiveTask}
              onDeleteTask={onDeleteTask}
              onConfigure={onConfigureWidget}
              onDeleteWidget={onDeleteWidget}
            />
          ))}
        </div>
      )}
    </div>
  );
}
