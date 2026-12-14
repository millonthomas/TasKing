import type { Task, TaskPriority } from '../types/task.types.js';

const PRIORITY_WEIGHTS: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3
};

/**
 * Input: task - Task to evaluate.
 * Output: Effective timestamp in milliseconds used for chronological ordering, or null if undated.
 * Goal: Extract the primary date anchor for each task type (deadline, start date, or personal goal).
 */
export function getTaskPrimaryDateMs(task: Task): number | null {
  if (task.type === 'deadline' && task.deadlineAt) {
    return Date.parse(task.deadlineAt);
  }
  if (task.type === 'scheduled' && task.startAt) {
    return Date.parse(task.startAt);
  }
  if (task.type === 'flexible' && task.personalGoalDate) {
    return Date.parse(task.personalGoalDate);
  }
  return null;
}

/**
 * Input: task - Task to evaluate, nowMs - Reference current time in epoch milliseconds.
 * Output: True when an incomplete deadline or scheduled task is past its due timestamp.
 * Goal: Identify overdue tasks so they always surface first with clear visual warning.
 */
export function isTaskOverdue(task: Task, nowMs: number = Date.now()): boolean {
  if (task.isCompleted || task.status === 'completed' || task.status === 'archived') {
    return false;
  }
  if (task.type === 'deadline' && task.deadlineAt) {
    return Date.parse(task.deadlineAt) < nowMs;
  }
  if (task.type === 'scheduled' && task.endAt) {
    return Date.parse(task.endAt) < nowMs;
  }
  return false;
}

/**
 * Input: task - Task to score, nowMs - Reference current time in epoch milliseconds.
 * Output: Numeric urgency tier (lower values appear first).
 * Goal: Assign deterministic ergonomic ordering tiers (overdue -> today -> upcoming -> undated -> completed).
 */
export function computeTaskUrgencyTier(task: Task, nowMs: number = Date.now()): number {
  if (task.isCompleted || task.status === 'completed') {
    return 5;
  }
  if (task.status === 'archived') {
    return 6;
  }
  if (isTaskOverdue(task, nowMs)) {
    return 0;
  }

  const primaryDateMs = getTaskPrimaryDateMs(task);
  if (primaryDateMs === null) {
    return 4;
  }

  const endOfTodayMs = new Date(nowMs);
  endOfTodayMs.setHours(23, 59, 59, 999);
  if (primaryDateMs <= endOfTodayMs.getTime()) {
    return 1;
  }

  const sevenDaysAheadMs = endOfTodayMs.getTime() + 7 * 24 * 60 * 60 * 1000;
  if (primaryDateMs <= sevenDaysAheadMs) {
    return 2;
  }

  return 3;
}

/**
 * Input: tasks - Array of tasks to sort, nowMs - Reference current time in epoch milliseconds.
 * Output: New array of tasks sorted by urgency tier, date, priority, and title.
 * Goal: Present tasks in an ergonomic, predictable order across lists and home-screen widgets.
 */
export function sortTasksSmart(tasks: readonly Task[], nowMs: number = Date.now()): Task[] {
  return [...tasks].sort((taskA, taskB) => {
    const tierDiff = computeTaskUrgencyTier(taskA, nowMs) - computeTaskUrgencyTier(taskB, nowMs);
    if (tierDiff !== 0) {
      return tierDiff;
    }

    const dateA = getTaskPrimaryDateMs(taskA);
    const dateB = getTaskPrimaryDateMs(taskB);
    if (dateA !== null && dateB !== null && dateA !== dateB) {
      return dateA - dateB;
    }
    if (dateA !== null && dateB === null) {
      return -1;
    }
    if (dateA === null && dateB !== null) {
      return 1;
    }

    const priorityDiff = PRIORITY_WEIGHTS[taskA.priority] - PRIORITY_WEIGHTS[taskB.priority];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }

    return taskA.title.localeCompare(taskB.title, 'fr', { sensitivity: 'base' });
  });
}
