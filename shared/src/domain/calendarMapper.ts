import type { GoogleCalendarEventPayload } from '../types/calendar.types.js';
import type { RecurrenceRule, Task } from '../types/task.types.js';

const RRULE_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

/**
 * Input: dateIso - ISO-8601 date-time string.
 * Output: YYYY-MM-DD formatted UTC date string for Google Calendar all-day events.
 * Goal: Format dates cleanly for all-day Google Calendar event boundaries.
 */
export function formatDateOnlyUtc(dateIso: string): string {
  const date = new Date(dateIso);
  return date.toISOString().slice(0, 10);
}

/**
 * Input: dateOnly - YYYY-MM-DD string, daysToAdd - Number of days to shift.
 * Output: Shifted YYYY-MM-DD string (used for exclusive all-day end date in Google Calendar).
 * Goal: Compute exclusive end dates required by the Google Calendar API for all-day events.
 */
export function addDaysToDateOnly(dateOnly: string, daysToAdd: number): string {
  const date = new Date(`${dateOnly}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + daysToAdd);
  return date.toISOString().slice(0, 10);
}

/**
 * Input: rule - RecurrenceRule from a recurring flexible task.
 * Output: RFC-5545 RRULE string compatible with Google Calendar API.
 * Goal: Translate TasKing recurrence rules into standard iCalendar RRULE expressions.
 */
export function buildGoogleCalendarRRule(rule: RecurrenceRule): string {
  const interval = Math.max(1, Math.floor(rule.interval));
  if (rule.frequency === 'daily' || rule.frequency === 'custom_days') {
    return `RRULE:FREQ=DAILY;INTERVAL=${interval}`;
  }
  if (rule.frequency === 'weekly') {
    const byDay =
      rule.daysOfWeek && rule.daysOfWeek.length > 0
        ? `;BYDAY=${rule.daysOfWeek.map((day) => RRULE_DAYS[day]).join(',')}`
        : '';
    return `RRULE:FREQ=WEEKLY;INTERVAL=${interval}${byDay}`;
  }
  return `RRULE:FREQ=MONTHLY;INTERVAL=${interval}`;
}

/**
 * Input: task - TasKing Task object.
 * Output: GoogleCalendarEventPayload ready for Google Calendar API v3, or null if the task has no date to place on the calendar.
 * Goal: Convert any dated TasKing task (scheduled, deadline, or flexible with personal goal) into a Google Calendar event payload.
 */
export function mapTaskToGoogleCalendarEvent(task: Task): GoogleCalendarEventPayload | null {
  const completionPrefix = task.isCompleted
    ? '[✓] '
    : task.completionMode === 'percentage' && task.completionPercentage > 0
      ? `[${task.completionPercentage}%] `
      : '';

  const descriptionLines = [
    task.description ? task.description.trim() : '',
    `Type: ${task.type} | Priorité: ${task.priority}`,
    task.completionMode === 'percentage' ? `Progression: ${task.completionPercentage}%` : ''
  ].filter((line) => line.length > 0);

  const extendedProperties = {
    private: {
      taskingTaskId: task.id,
      taskingTaskType: task.type
    }
  };

  if (task.type === 'scheduled' && task.startAt && task.endAt) {
    if (task.isAllDay) {
      const startDate = formatDateOnlyUtc(task.startAt);
      const rawEndDate = formatDateOnlyUtc(task.endAt);
      const exclusiveEndDate =
        rawEndDate <= startDate ? addDaysToDateOnly(startDate, 1) : addDaysToDateOnly(rawEndDate, 1);

      return {
        summary: `${completionPrefix}${task.title}`,
        description: descriptionLines.join('\n'),
        start: { date: startDate },
        end: { date: exclusiveEndDate },
        extendedProperties
      };
    }

    return {
      summary: `${completionPrefix}${task.title}`,
      description: descriptionLines.join('\n'),
      start: { dateTime: new Date(task.startAt).toISOString() },
      end: { dateTime: new Date(task.endAt).toISOString() },
      extendedProperties
    };
  }

  if (task.type === 'deadline' && task.deadlineAt) {
    if (task.hasDeadlineTime && task.estimatedDurationMinutes && task.estimatedDurationMinutes > 0) {
      const endMs = Date.parse(task.deadlineAt);
      const startMs = endMs - task.estimatedDurationMinutes * 60 * 1000;
      return {
        summary: `${completionPrefix}[Deadline] ${task.title}`,
        description: descriptionLines.join('\n'),
        start: { dateTime: new Date(startMs).toISOString() },
        end: { dateTime: new Date(endMs).toISOString() },
        extendedProperties
      };
    }

    const deadlineDay = formatDateOnlyUtc(task.deadlineAt);
    return {
      summary: `${completionPrefix}[Deadline] ${task.title}`,
      description: descriptionLines.join('\n'),
      start: { date: deadlineDay },
      end: { date: addDaysToDateOnly(deadlineDay, 1) },
      extendedProperties
    };
  }

  if (task.type === 'flexible' && task.personalGoalDate) {
    const goalDay = formatDateOnlyUtc(task.personalGoalDate);
    return {
      summary: `${completionPrefix}[Objectif] ${task.title}`,
      description: descriptionLines.join('\n'),
      start: { date: goalDay },
      end: { date: addDaysToDateOnly(goalDay, 1) },
      recurrence:
        task.isRecurring && task.recurrenceRule ? [buildGoogleCalendarRRule(task.recurrenceRule)] : undefined,
      extendedProperties
    };
  }

  return null;
}

/**
 * Input: summary - Raw event summary received from Google Calendar.
 * Output: Clean task title stripped of TasKing prefixes ([✓], [50%], [Deadline], [Objectif]).
 * Goal: Prevent prefix duplication when synchronizing event title edits from Google Calendar back into TasKing.
 */
export function stripCalendarSummaryPrefixes(summary: string): string {
  return summary
    .replace(/^\[✓\]\s*/u, '')
    .replace(/^\[\d{1,3}%\]\s*/u, '')
    .replace(/^\[(Deadline|Objectif)\]\s*/iu, '')
    .trim();
}
