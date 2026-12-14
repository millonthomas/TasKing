export type TaskType = 'deadline' | 'scheduled' | 'flexible';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type TaskStatus = 'todo' | 'in_progress' | 'completed' | 'archived';

export type CompletionMode = 'percentage' | 'binary';

export type CalendarSyncStatus = 'synced' | 'pending' | 'error' | 'not_applicable';

export type SyncSource = 'app' | 'calendar' | 'api';

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'custom_days';

export interface Subtask {
  id: string;
  title: string;
  isCompleted: boolean;
  order: number;
}

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number;
  daysOfWeek?: number[];
}

export interface ReminderConfig {
  enabled: boolean;
  offsetMinutesBefore: number;
  preferredTimeOfDay?: string | null;
  snoozedUntil?: string | null;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  type: TaskType;
  categoryId: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  subtasks: Subtask[];
  autoCompletionFromSubtasks: boolean;
  deadlineAt: string | null;
  hasDeadlineTime: boolean;
  estimatedDurationMinutes: number | null;
  startAt: string | null;
  endAt: string | null;
  isAllDay: boolean;
  completionMode: CompletionMode;
  completionPercentage: number;
  isCompleted: boolean;
  isRecurring: boolean;
  recurrenceRule: RecurrenceRule | null;
  personalGoalDate: string | null;
  streakCount: number;
  bestStreak: number;
  reminderConfig: ReminderConfig | null;
  calendarEventId: string | null;
  calendarId: string | null;
  calendarSyncStatus: CalendarSyncStatus;
  calendarEtag: string | null;
  lastSyncSource: SyncSource | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  lastCompletedAt: string | null;
}

export interface TaskHistoryEntry {
  id: string;
  taskId: string;
  taskTitle: string;
  type: TaskType;
  completedAt: string;
  streakAfter: number;
}
