import type { RecurrenceRule, Task, TaskHistoryEntry } from '../types/task.types.js';

export interface CompleteTaskOutcome {
  updatedTask: Task;
  historyEntry: TaskHistoryEntry;
}

/**
 * Input: baseDate - Reference Date object, rule - Recurrence rule defining frequency and interval.
 * Output: Next scheduled Date computed according to the recurrence rule.
 * Goal: Advance a recurring task date cleanly for daily, weekly, monthly, or custom day intervals.
 */
export function computeNextOccurrenceDate(baseDate: Date, rule: RecurrenceRule): Date {
  const nextDate = new Date(baseDate.getTime());
  const safeInterval = Math.max(1, Math.floor(rule.interval));

  if (rule.frequency === 'daily' || rule.frequency === 'custom_days') {
    nextDate.setUTCDate(nextDate.getUTCDate() + safeInterval);
    return nextDate;
  }

  if (rule.frequency === 'weekly') {
    if (rule.daysOfWeek && rule.daysOfWeek.length > 0) {
      const sortedDays = [...new Set(rule.daysOfWeek)].sort((a, b) => a - b);
      const currentDay = nextDate.getUTCDay();
      const nextSameWeekDay = sortedDays.find((day) => day > currentDay);
      if (nextSameWeekDay !== undefined) {
        nextDate.setUTCDate(nextDate.getUTCDate() + (nextSameWeekDay - currentDay));
        return nextDate;
      }
      const daysUntilNextCycleFirstDay = 7 * safeInterval - currentDay + sortedDays[0];
      nextDate.setUTCDate(nextDate.getUTCDate() + daysUntilNextCycleFirstDay);
      return nextDate;
    }
    nextDate.setUTCDate(nextDate.getUTCDate() + 7 * safeInterval);
    return nextDate;
  }

  // Monthly recurrence preserving day clamping to month end.
  const targetDay = nextDate.getUTCDate();
  nextDate.setUTCDate(1);
  nextDate.setUTCMonth(nextDate.getUTCMonth() + safeInterval);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(nextDate.getUTCFullYear(), nextDate.getUTCMonth() + 1, 0)
  ).getUTCDate();
  nextDate.setUTCDate(Math.min(targetDay, lastDayOfTargetMonth));
  return nextDate;
}

/**
 * Input: task - Task being marked complete, nowIso - ISO-8601 completion timestamp, historyId - Unique ID for the history record.
 * Output: CompleteTaskOutcome containing the updated task (reset if recurring, completed otherwise) and an immutable history log entry.
 * Goal: Handle single and recurring task completions uniformly while updating streak counters.
 */
export function applyTaskCompletion(
  task: Task,
  nowIso: string,
  historyId: string
): CompleteTaskOutcome {
  const isRecurringFlexible = task.type === 'flexible' && task.isRecurring && task.recurrenceRule !== null;

  if (isRecurringFlexible && task.recurrenceRule) {
    const incrementedStreak = task.streakCount + 1;
    const updatedBestStreak = Math.max(task.bestStreak, incrementedStreak);
    const referenceDate = task.personalGoalDate ? new Date(task.personalGoalDate) : new Date(nowIso);
    const nextGoalDate = task.personalGoalDate
      ? computeNextOccurrenceDate(referenceDate, task.recurrenceRule).toISOString()
      : null;

    const resetSubtasks = task.subtasks.map((subtask) => ({
      ...subtask,
      isCompleted: false
    }));

    const updatedTask: Task = {
      ...task,
      subtasks: resetSubtasks,
      completionPercentage: 0,
      isCompleted: false,
      status: 'todo',
      personalGoalDate: nextGoalDate,
      streakCount: incrementedStreak,
      bestStreak: updatedBestStreak,
      lastCompletedAt: nowIso,
      completedAt: null,
      updatedAt: nowIso
    };

    const historyEntry: TaskHistoryEntry = {
      id: historyId,
      taskId: task.id,
      taskTitle: task.title,
      type: task.type,
      completedAt: nowIso,
      streakAfter: incrementedStreak
    };

    return { updatedTask, historyEntry };
  }

  const completedSubtasks = task.subtasks.map((subtask) => ({
    ...subtask,
    isCompleted: true
  }));

  const updatedTask: Task = {
    ...task,
    subtasks: completedSubtasks,
    completionPercentage: 100,
    isCompleted: true,
    status: 'completed',
    completedAt: nowIso,
    lastCompletedAt: nowIso,
    updatedAt: nowIso
  };

  const historyEntry: TaskHistoryEntry = {
    id: historyId,
    taskId: task.id,
    taskTitle: task.title,
    type: task.type,
    completedAt: nowIso,
    streakAfter: task.streakCount
  };

  return { updatedTask, historyEntry };
}
