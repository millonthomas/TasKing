import { describe, expect, it } from 'vitest';
import type { Task } from '../types/task.types.js';
import { applyTaskCompletion, computeNextOccurrenceDate } from './recurrenceEngine.js';

function createRecurringTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'rec-1',
    title: 'Sport 30 min',
    description: '',
    type: 'flexible',
    categoryId: 'cat-health',
    priority: 'medium',
    status: 'todo',
    subtasks: [{ id: 's1', title: 'Échauffement', isCompleted: true, order: 0 }],
    autoCompletionFromSubtasks: true,
    deadlineAt: null,
    hasDeadlineTime: false,
    estimatedDurationMinutes: 30,
    startAt: null,
    endAt: null,
    isAllDay: false,
    completionMode: 'binary',
    completionPercentage: 0,
    isCompleted: false,
    isRecurring: true,
    recurrenceRule: { frequency: 'weekly', interval: 1, daysOfWeek: [1, 3, 5] },
    personalGoalDate: '2026-12-14T09:00:00.000Z', // Monday
    streakCount: 3,
    bestStreak: 3,
    reminderConfig: null,
    calendarEventId: null,
    calendarId: null,
    calendarSyncStatus: 'pending',
    calendarEtag: null,
    lastSyncSource: 'app',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-14T08:00:00.000Z',
    completedAt: null,
    lastCompletedAt: null,
    ...overrides
  };
}

describe('recurrenceEngine', () => {
  it('computes next daily, weekly with daysOfWeek, and month-end clamped monthly dates', () => {
    const daily = computeNextOccurrenceDate(new Date('2026-12-14T10:00:00.000Z'), {
      frequency: 'daily',
      interval: 2
    });
    expect(daily.toISOString()).toBe('2026-12-16T10:00:00.000Z');

    // 2026-12-14 is Monday (1) -> next selected weekday is Wednesday (3)
    const weekly = computeNextOccurrenceDate(new Date('2026-12-14T10:00:00.000Z'), {
      frequency: 'weekly',
      interval: 1,
      daysOfWeek: [1, 3, 5]
    });
    expect(weekly.toISOString()).toBe('2026-12-16T10:00:00.000Z');

    // Jan 31 -> Feb 28 (clamped)
    const monthly = computeNextOccurrenceDate(new Date('2027-01-31T10:00:00.000Z'), {
      frequency: 'monthly',
      interval: 1
    });
    expect(monthly.toISOString()).toBe('2027-02-28T10:00:00.000Z');
  });

  it('resets recurring task, increments streak, and advances personalGoalDate on completion', () => {
    const task = createRecurringTask();
    const { updatedTask, historyEntry } = applyTaskCompletion(
      task,
      '2026-12-14T18:00:00.000Z',
      'hist-1'
    );

    expect(updatedTask.isCompleted).toBe(false);
    expect(updatedTask.status).toBe('todo');
    expect(updatedTask.streakCount).toBe(4);
    expect(updatedTask.bestStreak).toBe(4);
    expect(updatedTask.subtasks[0].isCompleted).toBe(false);
    expect(updatedTask.personalGoalDate).toBe('2026-12-16T09:00:00.000Z');
    expect(historyEntry.streakAfter).toBe(4);
  });

  it('marks non-recurring task as permanently completed', () => {
    const task = createRecurringTask({ isRecurring: false, recurrenceRule: null });
    const { updatedTask } = applyTaskCompletion(task, '2026-12-14T18:00:00.000Z', 'hist-2');
    expect(updatedTask.isCompleted).toBe(true);
    expect(updatedTask.status).toBe('completed');
    expect(updatedTask.completionPercentage).toBe(100);
  });
});
