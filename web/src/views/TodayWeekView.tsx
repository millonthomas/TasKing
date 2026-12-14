import { computeTaskUrgencyTier, type Category, type Task } from '@tasking/shared';
import { AlertTriangle, CalendarCheck, Sparkles } from 'lucide-react';
import { TaskCard } from '../components/TaskCard';

interface TodayWeekViewProps {
  tasks: Task[];
  categories: Category[];
  onComplete: (task: Task) => void;
  onProgressChange: (task: Task, percentage: number) => void;
  onEdit: (task: Task) => void;
  onArchiveToggle: (task: Task) => void;
  onDelete: (task: Task) => void;
}

/**
 * Input: TodayWeekViewProps with tasks, categories, and task interaction callbacks.
 * Output: Focused execution dashboard grouping Overdue, Today, This Week, and Flexible reminders.
 * Goal: Provide immediate situational awareness for daily planning.
 */
export function TodayWeekView({
  tasks,
  categories,
  onComplete,
  onProgressChange,
  onEdit,
  onArchiveToggle,
  onDelete
}: TodayWeekViewProps) {
  const categoryMap = new Map(categories.map((cat) => [cat.id, cat]));
  const active = tasks.filter((task) => !task.isCompleted && task.status !== 'archived');

  const overdue = active.filter((task) => computeTaskUrgencyTier(task) === 0);
  const today = active.filter((task) => computeTaskUrgencyTier(task) === 1);
  const thisWeek = active.filter((task) => computeTaskUrgencyTier(task) === 2);
  const flexible = active.filter((task) => computeTaskUrgencyTier(task) === 4);

  const sections = [
    {
      key: 'overdue',
      title: 'En retard',
      icon: AlertTriangle,
      accent: 'text-red-600 dark:text-red-400',
      items: overdue
    },
    {
      key: 'today',
      title: "Aujourd'hui",
      icon: CalendarCheck,
      accent: 'text-indigo-600 dark:text-indigo-400',
      items: today
    },
    {
      key: 'week',
      title: 'Cette semaine',
      icon: CalendarCheck,
      accent: 'text-blue-600 dark:text-blue-400',
      items: thisWeek
    },
    {
      key: 'flexible',
      title: 'À faire (sans date fixe)',
      icon: Sparkles,
      accent: 'text-amber-600 dark:text-amber-400',
      items: flexible
    }
  ];

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Aujourd&apos;hui & Semaine</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Vue priorisée de vos échéances, événements et rappels en cours.
        </p>
      </div>

      {sections.map((section) => {
        const Icon = section.icon;
        if (section.items.length === 0 && section.key === 'overdue') {
          return null;
        }
        return (
          <section key={section.key} className="space-y-3">
            <div className="flex items-center gap-2">
              <Icon className={`w-4 h-4 ${section.accent}`} />
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {section.title} ({section.items.length})
              </h2>
            </div>

            {section.items.length === 0 ? (
              <p className="text-xs text-slate-400 pl-6">Rien de prévu dans cette section.</p>
            ) : (
              <div className="space-y-2.5">
                {section.items.map((task) => (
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
          </section>
        );
      })}
    </div>
  );
}
