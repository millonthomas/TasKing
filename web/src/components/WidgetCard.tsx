import {
  groupWidgetTasks,
  resolveWidgetTasks,
  type Category,
  type Task,
  type WidgetConfig
} from '@tasking/shared';
import { Crown, Settings2, Trash2 } from 'lucide-react';
import { TaskCard } from './TaskCard';

interface WidgetCardProps {
  widget: WidgetConfig;
  tasks: Task[];
  categories: Category[];
  onComplete: (task: Task) => void;
  onProgressChange: (task: Task, percentage: number) => void;
  onEditTask: (task: Task) => void;
  onArchiveTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onConfigure: (widget: WidgetConfig) => void;
  onDeleteWidget: (widgetId: string) => void;
}

/**
 * Input: WidgetCardProps with widget configuration, tasks, categories, and action callbacks.
 * Output: Ergonomic organized widget card mirroring the Android Glance home-screen widget layout.
 * Goal: Display a crisp, scannable, grouped list of chosen tasks & categories directly on Web.
 */
export function WidgetCard({
  widget,
  tasks,
  categories,
  onComplete,
  onProgressChange,
  onEditTask,
  onArchiveTask,
  onDeleteTask,
  onConfigure,
  onDeleteWidget
}: WidgetCardProps) {
  const categoryMap = new Map(categories.map((cat) => [cat.id, cat]));
  const resolved = resolveWidgetTasks(tasks, widget);
  const groups = groupWidgetTasks(resolved, categories, widget);

  return (
    <section className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
      <header className="px-5 py-4 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Crown className="w-4 h-4 text-amber-300 shrink-0" />
          <h3 className="font-bold text-sm truncate">{widget.name}</h3>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/20">
            {resolved.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onConfigure(widget)}
            aria-label={`Configurer ${widget.name}`}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteWidget(widget.id)}
            aria-label={`Supprimer widget ${widget.name}`}
            className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="p-4 space-y-4 max-h-[28rem] overflow-y-auto">
        {groups.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">
            Aucune tâche active ne correspond à la sélection de ce widget.
          </p>
        ) : (
          groups.map((group) => (
            <div key={group.groupKey} className="space-y-2">
              <div className="flex items-center gap-2 px-1">
                {group.accentColor && (
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: group.accentColor }}
                  />
                )}
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {group.groupLabel}
                </span>
              </div>
              <div className="space-y-2">
                {group.tasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    category={task.categoryId ? categoryMap.get(task.categoryId) : undefined}
                    compact
                    onComplete={onComplete}
                    onProgressChange={onProgressChange}
                    onEdit={onEditTask}
                    onArchiveToggle={onArchiveTask}
                    onDelete={onDeleteTask}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
