import type { Task } from '@tasking/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { runBidirectionalBrowserCalendarSync } from './googleCalendarBrowserSync';
import { readLocalCollection } from './localStoreAdapter';

function makeDeadlineTask(id: string): Task {
  return {
    id,
    title: 'Livrer TasKing',
    description: 'Démo complète',
    type: 'deadline',
    categoryId: null,
    priority: 'high',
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
    completionPercentage: 20,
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
    lastCompletedAt: null
  };
}

describe('googleCalendarBrowserSync', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('creates dedicated TasKing calendar, pushes pending task, and pulls edits bidirectionally', async () => {
    const task = makeDeadlineTask('t-1');
    const fakeFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.endsWith('/users/me/calendarList') && method === 'GET') {
        return new Response(JSON.stringify({ items: [] }), { status: 200 });
      }
      if (url.endsWith('/calendars') && method === 'POST') {
        return new Response(JSON.stringify({ id: 'cal_tasking_123' }), { status: 200 });
      }
      if (url.includes('/calendars/cal_tasking_123/events') && method === 'POST') {
        return new Response(JSON.stringify({ id: 'evt_1', etag: '"etag_v1"' }), { status: 200 });
      }
      if (url.includes('/calendars/cal_tasking_123/events?showDeleted=true') && method === 'GET') {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'evt_1',
                etag: '"etag_v2_edited_in_gcal"',
                summary: '[Deadline] Livrer TasKing v2',
                start: { dateTime: '2026-12-21T16:00:00.000Z' },
                end: { dateTime: '2026-12-21T17:00:00.000Z' },
                extendedProperties: { private: { taskingTaskId: 't-1' } }
              }
            ]
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    };

    const result = await runBidirectionalBrowserCalendarSync('uid-test', [task], 'fake-oauth-token', {
      useDedicatedCalendar: true,
      dedicatedCalendarName: 'TasKing',
      bidirectionalSyncEnabled: true,
      fetchImpl: fakeFetch
    });

    expect(result.calendarId).toBe('cal_tasking_123');
    expect(result.summary.pushedToCalendar).toBe(1);
    expect(result.summary.pulledFromCalendar).toBe(1);

    const savedTasks = readLocalCollection<Task>('uid-test', 'tasks');
    expect(savedTasks[0].title).toBe('Livrer TasKing v2');
    expect(savedTasks[0].calendarEventId).toBe('evt_1');
    expect(savedTasks[0].calendarSyncStatus).toBe('synced');
  });
});
