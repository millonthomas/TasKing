import type { Category } from '../types/category.types.js';
import type { Task } from '../types/task.types.js';
import type { WidgetConfig } from '../types/widget.types.js';
import { computeTaskUrgencyTier, sortTasksSmart } from './taskSorter.js';

export interface WidgetTaskGroup {
  groupKey: string;
  groupLabel: string;
  accentColor: string | null;
  tasks: Task[];
}

/**
 * Input: allTasks - Complete list of user tasks, widgetConfig - Filtering selection (categories + individual tasks - exclusions), nowMs - Current epoch time.
 * Output: Deduplicated and smart-sorted list of tasks matching the widget configuration.
 * Goal: Resolve the exact tasks displayed in a customizable widget combining categories and individual tasks.
 */
export function resolveWidgetTasks(
  allTasks: readonly Task[],
  widgetConfig: WidgetConfig,
  nowMs: number = Date.now()
): Task[] {
  const selectedCategorySet = new Set(widgetConfig.selectedCategoryIds);
  const selectedTaskSet = new Set(widgetConfig.selectedTaskIds);
  const excludedTaskSet = new Set(widgetConfig.excludedTaskIds);

  const hasExplicitSelection = selectedCategorySet.size > 0 || selectedTaskSet.size > 0;

  const filteredTasks = allTasks.filter((task) => {
    if (task.status === 'archived') {
      return false;
    }
    if (!widgetConfig.includeCompleted && (task.isCompleted || task.status === 'completed')) {
      return false;
    }
    if (excludedTaskSet.has(task.id)) {
      return false;
    }
    if (!hasExplicitSelection) {
      return true;
    }
    const matchesCategory = task.categoryId !== null && selectedCategorySet.has(task.categoryId);
    const matchesTask = selectedTaskSet.has(task.id);
    return matchesCategory || matchesTask;
  });

  return sortTasksSmart(filteredTasks, nowMs);
}

/**
 * Input: resolvedTasks - Already filtered and sorted widget tasks, categories - User categories lookup, widgetConfig - Widget grouping preference, nowMs - Current epoch time.
 * Output: Ordered array of visual sections (WidgetTaskGroup) ready to render in Web or Android Glance widgets.
 * Goal: Group widget tasks ergonomically by urgency, category, type, or as a flat list.
 */
export function groupWidgetTasks(
  resolvedTasks: readonly Task[],
  categories: readonly Category[],
  widgetConfig: WidgetConfig,
  nowMs: number = Date.now()
): WidgetTaskGroup[] {
  if (widgetConfig.groupBy === 'none') {
    return resolvedTasks.length > 0
      ? [{ groupKey: 'all', groupLabel: widgetConfig.name, accentColor: null, tasks: [...resolvedTasks] }]
      : [];
  }

  const categoryMap = new Map(categories.map((category) => [category.id, category]));
  const groups = new Map<string, WidgetTaskGroup>();

  for (const task of resolvedTasks) {
    let key = 'other';
    let label = 'Autres';
    let accentColor: string | null = null;

    if (widgetConfig.groupBy === 'urgency') {
      const tier = computeTaskUrgencyTier(task, nowMs);
      if (tier === 0) {
        key = '0_overdue';
        label = 'En retard';
        accentColor = '#EF4444';
      } else if (tier === 1) {
        key = '1_today';
        label = "Aujourd'hui";
        accentColor = '#4F46E5';
      } else if (tier === 2) {
        key = '2_week';
        label = 'Cette semaine';
        accentColor = '#3B82F6';
      } else if (tier === 3) {
        key = '3_upcoming';
        label = 'À venir';
        accentColor = '#64748B';
      } else if (tier === 4) {
        key = '4_flexible';
        label = 'À faire (sans date)';
        accentColor = '#D97706';
      } else {
        key = '5_completed';
        label = 'Terminées';
        accentColor = '#10B981';
      }
    } else if (widgetConfig.groupBy === 'category') {
      const category = task.categoryId ? categoryMap.get(task.categoryId) : undefined;
      key = category ? `cat_${category.order}_${category.id}` : 'cat_zzz_none';
      label = category ? category.name : 'Sans catégorie';
      accentColor = category ? category.color : '#64748B';
    } else if (widgetConfig.groupBy === 'type') {
      if (task.type === 'deadline') {
        key = 'type_1_deadline';
        label = 'Échéances (Deadlines)';
        accentColor = '#F97316';
      } else if (task.type === 'scheduled') {
        key = 'type_2_scheduled';
        label = 'Planifiées à date';
        accentColor = '#4F46E5';
      } else {
        key = 'type_3_flexible';
        label = 'Uniques & Récurrentes';
        accentColor = '#D97706';
      }
    }

    const existing = groups.get(key);
    if (existing) {
      existing.tasks.push(task);
    } else {
      groups.set(key, { groupKey: key, groupLabel: label, accentColor, tasks: [task] });
    }
  }

  return [...groups.values()].sort((a, b) => a.groupKey.localeCompare(b.groupKey));
}
