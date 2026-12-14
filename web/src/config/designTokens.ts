import type { TaskPriority, TaskType } from '@tasking/shared';

export const CATEGORY_COLOR_PALETTE = [
  '#4F46E5',
  '#D97706',
  '#10B981',
  '#EF4444',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6'
] as const;

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badgeClass: string; dotColor: string }
> = {
  urgent: {
    label: 'Urgente',
    badgeClass: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    dotColor: '#EF4444'
  },
  high: {
    label: 'Haute',
    badgeClass: 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
    dotColor: '#F97316'
  },
  medium: {
    label: 'Moyenne',
    badgeClass: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    dotColor: '#3B82F6'
  },
  low: {
    label: 'Basse',
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    dotColor: '#64748B'
  }
};

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  deadline: 'À deadline',
  scheduled: 'À date',
  flexible: 'Unique / Récurrente'
};
