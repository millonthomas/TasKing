import { isTaskOverdue, type Task } from '@tasking/shared';

/**
 * Input: isoString - ISO-8601 date-time string.
 * Output: Local HTML datetime-local input value (YYYY-MM-DDTHH:mm).
 * Goal: Populate native date-time form fields cleanly in local timezone.
 */
export function isoToDateTimeLocal(isoString: string | null): string {
  if (!isoString) {
    return '';
  }
  const date = new Date(isoString);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Input: localValue - Value from HTML datetime-local or date input.
 * Output: ISO-8601 UTC string or null if empty.
 * Goal: Normalize user form date input into strict ISO-8601 timestamps for Firestore and API.
 */
export function dateTimeLocalToIso(localValue: string): string | null {
  if (!localValue.trim()) {
    return null;
  }
  const parsed = new Date(localValue);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}

/**
 * Input: task - Task to describe, nowMs - Reference current time in epoch ms.
 * Output: Concise French relative temporal label for ergonomic task cards and widgets.
 * Goal: Give immediate visual clarity on deadlines, scheduled spans, and personal goals.
 */
export function formatTaskScheduleBadge(task: Task, nowMs: number = Date.now()): string {
  const shortFormatter = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short'
  });
  const timeFormatter = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit'
  });

  if (task.type === 'deadline' && task.deadlineAt) {
    const deadlineDate = new Date(task.deadlineAt);
    const diffDays = Math.ceil((deadlineDate.getTime() - nowMs) / (1000 * 60 * 60 * 24));
    if (isTaskOverdue(task, nowMs)) {
      const lateDays = Math.max(1, Math.floor((nowMs - deadlineDate.getTime()) / (1000 * 60 * 60 * 24)));
      return `En retard (${lateDays}j)`;
    }
    if (diffDays === 0) {
      return task.hasDeadlineTime ? `Aujourd'hui ${timeFormatter.format(deadlineDate)}` : "Échéance aujourd'hui";
    }
    if (diffDays === 1) {
      return 'Demain';
    }
    return `Avant le ${shortFormatter.format(deadlineDate)}`;
  }

  if (task.type === 'scheduled' && task.startAt && task.endAt) {
    const startDate = new Date(task.startAt);
    const endDate = new Date(task.endAt);
    if (task.isAllDay) {
      const sameDay = startDate.toDateString() === endDate.toDateString();
      return sameDay
        ? shortFormatter.format(startDate)
        : `${shortFormatter.format(startDate)} → ${shortFormatter.format(endDate)}`;
    }
    return `${shortFormatter.format(startDate)} · ${timeFormatter.format(startDate)}–${timeFormatter.format(endDate)}`;
  }

  if (task.type === 'flexible') {
    if (task.personalGoalDate) {
      return `Objectif : ${shortFormatter.format(new Date(task.personalGoalDate))}`;
    }
    return task.isRecurring ? 'Récurrente' : 'Sans date';
  }

  return '';
}
