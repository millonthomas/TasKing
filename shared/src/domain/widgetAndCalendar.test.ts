import { describe, expect, it } from 'vitest';
import type { Category } from '../types/category.types.js';
import type { Task } from '../types/task.types.js';
import type { WidgetConfig } from '../types/widget.types.js';
import { mapTaskToGoogleCalendarEvent, stripCalendarSummaryPrefixes } from './calendarMapper.js';
import { groupWidgetTasks, resolveWidgetTasks } from './widgetFilterEngine.js';
import { createTaskSchema } from '../validation/taskSchemas.js';

const NOW_MS = Date.parse('2026-12-14T12:00:00.000Z');

const CATEGORIES: Category[] = [
  { id: 'work', name: 'Travail', color: '#4F46E5', icon: 'work', order: 0, createdAt: '', updatedAt: '' },
  { id: 'home', name: 'Maison', color: '#10B981', icon: 'home', order: 1, createdAt: '', updatedAt: '' }
];

function makeTask(id: string, overrides: Partial<Task>): Task {
  return {
    id,
    title: `Task ${id}`,
    description: '',
    type: 'flexible',
    categoryId: null,
    priority: 'medium',
    status: 'todo',
    subtasks: [],
    autoCompletionFromSubtasks: true,
    deadlineAt: null,
    hasDeadlineTime: false,
    estimatedDurationMinutes: null,
    startAt: null,
    endAt: null,
    isAllDay: false,
    completionMode: 'binary',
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
    calendarSyncStatus: 'not_applicable',
    calendarEtag: null,
    lastSyncSource: 'app',
    createdAt: '2026-12-10T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
    completedAt: null,
    lastCompletedAt: null,
    ...overrides
  };
}

describe('widgetFilterEngine & calendarMapper & validation', () => {
  it('combines selected categories and individual pinned tasks while honoring exclusions and smart sorting', () => {
    const tasks: Task[] = [
      makeTask('overdue', {
        type: 'deadline',
        categoryId: 'work',
        deadlineAt: '2026-12-13T18:00:00.000Z',
        completionMode: 'percentage',
        completionPercentage: 30
      }),
      makeTask('excluded', {
        type: 'flexible',
        categoryId: 'work'
      }),
      makeTask('pinned', {
        type: 'scheduled',
        categoryId: 'home',
        startAt: '2026-12-14T15:00:00.000Z',
        endAt: '2026-12-14T17:00:00.000Z'
      }),
      makeTask('ignored', {
        type: 'flexible',
        categoryId: 'home'
      })
    ];

    const config: WidgetConfig = {
      id: 'w1',
      name: 'Focus',
      selectedCategoryIds: ['work'],
      selectedTaskIds: ['pinned'],
      excludedTaskIds: ['excluded'],
      includeCompleted: false,
      groupBy: 'urgency',
      androidAppWidgetId: 42,
      createdAt: '',
      updatedAt: ''
    };

    const resolved = resolveWidgetTasks(tasks, config, NOW_MS);
    expect(resolved.map((t) => t.id)).toEqual(['overdue', 'pinned']);

    const groups = groupWidgetTasks(resolved, CATEGORIES, config, NOW_MS);
    expect(groups.map((g) => g.groupLabel)).toEqual(['En retard', "Aujourd'hui"]);
  });

  it('maps deadline, scheduled, and flexible tasks to Google Calendar payloads cleanly', () => {
    const deadlineTask = makeTask('d1', {
      title: 'Rendre rapport',
      type: 'deadline',
      deadlineAt: '2026-12-18T17:00:00.000Z',
      hasDeadlineTime: true,
      estimatedDurationMinutes: 90,
      completionMode: 'percentage',
      completionPercentage: 50
    });
    const deadlineEvent = mapTaskToGoogleCalendarEvent(deadlineTask);
    expect(deadlineEvent?.summary).toBe('[50%] [Deadline] Rendre rapport');
    expect(deadlineEvent?.start.dateTime).toBe('2026-12-18T15:30:00.000Z');
    expect(deadlineEvent?.end.dateTime).toBe('2026-12-18T17:00:00.000Z');

    const undatedFlexible = makeTask('f1', { type: 'flexible', personalGoalDate: null });
    expect(mapTaskToGoogleCalendarEvent(undatedFlexible)).toBeNull();

    expect(stripCalendarSummaryPrefixes('[50%] [Deadline] Rendre rapport')).toBe('Rendre rapport');
    expect(stripCalendarSummaryPrefixes('[✓] [Objectif] Lire un livre')).toBe('Lire un livre');
  });

  it('validates task payloads strictly with Zod', () => {
    const invalidScheduled = createTaskSchema.safeParse({
      title: 'Invalid meeting',
      type: 'scheduled',
      startAt: '2026-12-15T14:00:00.000Z',
      endAt: '2026-12-15T13:00:00.000Z'
    });
    expect(invalidScheduled.success).toBe(false);

    const validDeadline = createTaskSchema.safeParse({
      title: 'Déclarer impôts',
      type: 'deadline',
      deadlineAt: '2026-12-31T23:59:00.000Z',
      priority: 'urgent'
    });
    expect(validDeadline.success).toBe(true);
  });
});
