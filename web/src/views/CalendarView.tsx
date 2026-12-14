import { getTaskPrimaryDateMs, type Category, type Task } from '@tasking/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';

interface CalendarViewProps {
  tasks: Task[];
  categories: Category[];
  onEditTask: (task: Task) => void;
}

const WEEKDAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

/**
 * Input: CalendarViewProps with tasks, categories, and edit callback.
 * Output: Interactive monthly calendar grid displaying scheduled tasks, deadlines, and personal goals.
 * Goal: Visualize task workload across the month consistently with Google Calendar.
 */
export function CalendarView({ tasks, categories, onEditTask }: CalendarViewProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const categoryMap = new Map(categories.map((cat) => [cat.id, cat]));
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const tasksByDayKey = new Map<string, Task[]>();
  for (const task of tasks) {
    if (task.status === 'archived') continue;
    const dateMs = getTaskPrimaryDateMs(task);
    if (dateMs === null) continue;
    const date = new Date(dateMs);
    const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const list = tasksByDayKey.get(key) ?? [];
    list.push(task);
    tasksByDayKey.set(key, list);
  }

  const cells: Array<number | null> = [
    ...Array.from({ length: firstDayOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, idx) => idx + 1)
  ];

  const monthLabel = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(cursor);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold capitalize text-slate-900 dark:text-white">{monthLabel}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Deadlines, événements à date et objectifs personnels
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            aria-label="Mois précédent"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:bg-slate-50 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            aria-label="Mois suivant"
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:bg-slate-50 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70">
          {WEEKDAYS_FR.map((day) => (
            <div key={day} className="py-2.5 text-center text-xs font-bold text-slate-500 uppercase">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((day, idx) => {
            const key = day ? `${year}-${month}-${day}` : `empty-${idx}`;
            const dayTasks = day ? (tasksByDayKey.get(key) ?? []) : [];
            const isToday =
              day !== null &&
              new Date().getFullYear() === year &&
              new Date().getMonth() === month &&
              new Date().getDate() === day;

            return (
              <div
                key={key}
                className="min-h-28 p-2 border-r border-b border-slate-100 dark:border-slate-800/80 space-y-1"
              >
                {day && (
                  <span
                    className={`inline-flex w-6 h-6 items-center justify-center rounded-full text-xs font-semibold ${
                      isToday
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {day}
                  </span>
                )}
                <div className="space-y-1">
                  {dayTasks.slice(0, 3).map((task) => {
                    const color =
                      (task.categoryId && categoryMap.get(task.categoryId)?.color) || '#4F46E5';
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => onEditTask(task)}
                        className="w-full text-left px-1.5 py-0.5 rounded-md text-[11px] font-medium text-white truncate cursor-pointer hover:opacity-90"
                        style={{ backgroundColor: color }}
                      >
                        {task.title}
                      </button>
                    );
                  })}
                  {dayTasks.length > 3 && (
                    <span className="text-[10px] text-slate-400 pl-1">
                      +{dayTasks.length - 3} autres
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
