import { isTaskOverdue, type Category, type Task } from '@tasking/shared';
import {
  Archive,
  Calendar,
  Check,
  Clock,
  Edit3,
  Flame,
  Hourglass,
  Repeat,
  RotateCcw,
  Trash2
} from 'lucide-react';
import { PRIORITY_META } from '../config/designTokens';
import { formatTaskScheduleBadge } from '../utils/dateFormatters';

interface TaskCardProps {
  task: Task;
  category: Category | undefined;
  compact?: boolean;
  onComplete: (task: Task) => void;
  onProgressChange: (task: Task, percentage: number) => void;
  onEdit: (task: Task) => void;
  onArchiveToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
}

/**
 * Input: TaskCardProps with task, category styling, and interaction handlers.
 * Output: High-readability task card matching both Web and Android Jetpack Compose visual anatomy.
 * Goal: Present task urgency, category color, type, progress/checkbox, and quick actions ergonomically.
 */
export function TaskCard({
  task,
  category,
  compact = false,
  onComplete,
  onProgressChange,
  onEdit,
  onArchiveToggle,
  onDelete
}: TaskCardProps) {
  const overdue = isTaskOverdue(task);
  const priorityInfo = PRIORITY_META[task.priority];
  const scheduleLabel = formatTaskScheduleBadge(task);
  const accentColor = category?.color ?? '#64748B';

  const TypeIcon =
    task.type === 'deadline' ? Hourglass : task.type === 'scheduled' ? Calendar : Repeat;

  return (
    <article
      className={`group relative rounded-2xl bg-white dark:bg-[#111827] border transition shadow-xs hover:shadow-md overflow-hidden ${
        overdue
          ? 'border-red-300 dark:border-red-900/80'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div
        className="absolute left-0 top-0 bottom-0 w-1.5"
        style={{ backgroundColor: accentColor }}
      />

      <div className={`${compact ? 'p-3 pl-4' : 'p-4 pl-5'} space-y-2.5`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onComplete(task)}
              aria-label={`Compléter ${task.title}`}
              className={`mt-0.5 w-5 h-5 rounded-lg border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                task.isCompleted
                  ? 'bg-emerald-500 border-emerald-500 text-white'
                  : 'border-slate-300 dark:border-slate-600 hover:border-indigo-500'
              }`}
            >
              {task.isCompleted && <Check className="w-3.5 h-3.5" />}
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  className={`font-semibold text-sm sm:text-base truncate ${
                    task.isCompleted
                      ? 'line-through text-slate-400 dark:text-slate-500'
                      : 'text-slate-900 dark:text-slate-50'
                  }`}
                >
                  {task.title}
                </h3>

                <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${priorityInfo.badgeClass}`}>
                  {priorityInfo.label}
                </span>

                {task.isRecurring && task.streakCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    <Flame className="w-3 h-3" />
                    {task.streakCount}
                  </span>
                )}
              </div>

              {!compact && task.description && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  {task.description}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-medium ${
                    overdue
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                      : task.type === 'flexible' && task.personalGoalDate
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <TypeIcon className="w-3.5 h-3.5" />
                  <span>{scheduleLabel}</span>
                </span>

                {category && (
                  <span
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: category.color }}
                    />
                    {category.name}
                  </span>
                )}

                {task.estimatedDurationMinutes && (
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Clock className="w-3 h-3" />
                    {task.estimatedDurationMinutes} min
                  </span>
                )}

                {task.subtasks.length > 0 && (
                  <span className="text-slate-500 dark:text-slate-400">
                    {task.subtasks.filter((s) => s.isCompleted).length}/{task.subtasks.length} étapes
                  </span>
                )}
              </div>
            </div>
          </div>

          {!compact && (
            <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition">
              <button
                type="button"
                onClick={() => onEdit(task)}
                aria-label={`Modifier ${task.title}`}
                className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onArchiveToggle(task)}
                aria-label={task.status === 'archived' ? `Restaurer ${task.title}` : `Archiver ${task.title}`}
                className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50 cursor-pointer"
              >
                {task.status === 'archived' || task.isCompleted ? (
                  <RotateCcw className="w-4 h-4" />
                ) : (
                  <Archive className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onDelete(task)}
                aria-label={`Supprimer ${task.title}`}
                className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {task.completionMode === 'percentage' && (
          <div className="flex items-center gap-3 pt-1">
            <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${task.completionPercentage}%`,
                  backgroundColor: task.completionPercentage >= 100 ? '#10B981' : accentColor
                }}
              />
            </div>
            {!compact ? (
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                aria-label={`Progression de ${task.title}`}
                value={task.completionPercentage}
                onChange={(event) => onProgressChange(task, Number(event.target.value))}
                className="w-24 accent-indigo-600 cursor-pointer"
              />
            ) : null}
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 w-9 text-right">
              {task.completionPercentage}%
            </span>
          </div>
        )}
      </div>
    </article>
  );
}
