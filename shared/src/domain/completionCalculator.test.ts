import { describe, expect, it } from 'vitest';
import type { Task } from '../types/task.types.js';
import {
  clampCompletionPercentage,
  computeSubtaskCompletionPercentage,
  deriveTaskStatus,
  normalizeTaskCompletion
} from './completionCalculator.js';

function createBaseTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Sample Task',
    description: '',
    type: 'deadline',
    categoryId: null,
    priority: 'medium',
    status: 'todo',
    subtasks: [],
    autoCompletionFromSubtasks: true,
    deadlineAt: '2026-12-20T18:00:00.000Z',
    hasDeadlineTime: true,
    estimatedDurationMinutes: 60,
    startAt: null,
    endAt: null,
    isAllDay: false,
    completionMode: 'percentage',
    completionPercentage: 0,
    isCompleted: false,
    isRecurring: false,
    recurrenceRule: null,
    personalGoalDate: null,
    streakCount: 0,
    bestStreak: 0,
    reminderConfig: null,
    calendarEventId: null,
    calendarId: null,
    calendarSyncStatus: 'pending',
    calendarEtag: null,
    lastSyncSource: 'app',
    createdAt: '2026-12-14T10:00:00.000Z',
    updatedAt: '2026-12-14T10:00:00.000Z',
    completedAt: null,
    lastCompletedAt: null,
    ...overrides
  };
}

describe('completionCalculator', () => {
  it('clamps completion percentages strictly between 0 and 100', () => {
    expect(clampCompletionPercentage(-20)).toBe(0);
    expect(clampCompletionPercentage(142.4)).toBe(100);
    expect(clampCompletionPercentage(33.6)).toBe(34);
    expect(clampCompletionPercentage(Number.NaN)).toBe(0);
  });

  it('computes automatic subtask completion percentage accurately', () => {
    expect(computeSubtaskCompletionPercentage([])).toBeNull();
    expect(
      computeSubtaskCompletionPercentage([
        { id: '1', title: 'Step A', isCompleted: true, order: 0 },
        { id: '2', title: 'Step B', isCompleted: false, order: 1 },
        { id: '3', title: 'Step C', isCompleted: true, order: 2 }
      ])
    ).toBe(67);
  });

  it('derives task status properly across binary, percentage, and archived modes', () => {
    expect(deriveTaskStatus(0, false, 'percentage')).toBe('todo');
    expect(deriveTaskStatus(45, false, 'percentage')).toBe('in_progress');
    expect(deriveTaskStatus(100, false, 'percentage')).toBe('completed');
    expect(deriveTaskStatus(0, true, 'binary')).toBe('completed');
    expect(deriveTaskStatus(50, false, 'percentage', 'archived')).toBe('archived');
  });

  it('synchronizes percentage from subtasks when autoCompletionFromSubtasks is enabled', () => {
    const task = createBaseTask({
      subtasks: [
        { id: '1', title: 'Step 1', isCompleted: true, order: 0 },
        { id: '2', title: 'Step 2', isCompleted: true, order: 1 }
      ],
      completionPercentage: 10
    });
    const normalized = normalizeTaskCompletion(task, '2026-12-15T12:00:00.000Z');
    expect(normalized.completionPercentage).toBe(100);
    expect(normalized.isCompleted).toBe(true);
    expect(normalized.status).toBe('completed');
    expect(normalized.completedAt).toBe('2026-12-15T12:00:00.000Z');
  });

  it('normalizes binary scheduled task completion without partial percentages', () => {
    const task = createBaseTask({
      type: 'scheduled',
      completionMode: 'binary',
      completionPercentage: 40,
      isCompleted: false
    });
    const normalized = normalizeTaskCompletion(task, '2026-12-15T12:00:00.000Z');
    expect(normalized.completionPercentage).toBe(0);
    expect(normalized.status).toBe('todo');
  });
});
