import type { CompletionMode, Subtask, Task, TaskStatus } from '../types/task.types.js';

/**
 * Input: completionPercentage - Raw numeric percentage value.
 * Output: Clamped integer between 0 and 100 inclusive.
 * Goal: Ensure any task completion percentage strictly stays within valid bounds.
 */
export function clampCompletionPercentage(completionPercentage: number): number {
  if (!Number.isFinite(completionPercentage)) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round(completionPercentage)));
}

/**
 * Input: subtasks - Ordered list of subtasks belonging to a task.
 * Output: Integer completion percentage (0..100), or null if there are no subtasks.
 * Goal: Compute automatic progress percentage from subtask completion ratio.
 */
export function computeSubtaskCompletionPercentage(subtasks: readonly Subtask[]): number | null {
  if (subtasks.length === 0) {
    return null;
  }
  const completedCount = subtasks.filter((subtask) => subtask.isCompleted).length;
  return clampCompletionPercentage((completedCount / subtasks.length) * 100);
}

/**
 * Input: completionPercentage - Task progress (0..100), isCompleted - Explicit binary flag, completionMode - Tracking mode, currentStatus - Existing task status.
 * Output: Derived TaskStatus ('todo' | 'in_progress' | 'completed' | 'archived').
 * Goal: Derive a consistent task lifecycle status from progress metrics without overwriting archived state.
 */
export function deriveTaskStatus(
  completionPercentage: number,
  isCompleted: boolean,
  completionMode: CompletionMode,
  currentStatus: TaskStatus = 'todo'
): TaskStatus {
  if (currentStatus === 'archived') {
    return 'archived';
  }
  if (completionMode === 'binary') {
    return isCompleted ? 'completed' : 'todo';
  }
  const normalizedPercentage = clampCompletionPercentage(completionPercentage);
  if (normalizedPercentage >= 100 || isCompleted) {
    return 'completed';
  }
  if (normalizedPercentage > 0) {
    return 'in_progress';
  }
  return 'todo';
}

/**
 * Input: task - Existing task object, nowIso - ISO-8601 timestamp representing current time.
 * Output: Normalized copy of the task with synchronized completionPercentage, isCompleted, status, and completedAt.
 * Goal: Apply subtask-driven or manual completion rules consistently across Web, API, and background sync.
 */
export function normalizeTaskCompletion(task: Task, nowIso: string): Task {
  let effectivePercentage = clampCompletionPercentage(task.completionPercentage);

  if (task.completionMode === 'percentage' && task.autoCompletionFromSubtasks && task.subtasks.length > 0) {
    const computedFromSubtasks = computeSubtaskCompletionPercentage(task.subtasks);
    if (computedFromSubtasks !== null) {
      effectivePercentage = computedFromSubtasks;
    }
  }

  const effectiveIsCompleted =
    task.completionMode === 'binary' ? Boolean(task.isCompleted) : effectivePercentage >= 100;

  if (task.completionMode === 'binary') {
    effectivePercentage = effectiveIsCompleted ? 100 : 0;
  }

  const derivedStatus = deriveTaskStatus(
    effectivePercentage,
    effectiveIsCompleted,
    task.completionMode,
    task.status
  );

  const completedAt = effectiveIsCompleted ? (task.completedAt ?? nowIso) : null;

  return {
    ...task,
    completionPercentage: effectivePercentage,
    isCompleted: effectiveIsCompleted,
    status: derivedStatus,
    completedAt,
    updatedAt: nowIso
  };
}
