package com.tasking.app.domain.logic

import com.tasking.app.domain.model.CompletionMode
import com.tasking.app.domain.model.Subtask
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskStatus
import kotlin.math.roundToInt

/**
 * Input: percentage - Raw integer percentage.
 * Output: Percentage clamped to [0, 100].
 * Goal: Ensure task completion progress never leaves valid bounds.
 */
fun clampCompletionPercentage(percentage: Int): Int = percentage.coerceIn(0, 100)

/**
 * Input: subtasks - Ordered subtask list.
 * Output: Computed percentage (0..100) or null if subtasks is empty.
 * Goal: Compute automatic completion percentage from subtask checklist progress.
 */
fun computeSubtaskCompletionPercentage(subtasks: List<Subtask>): Int? {
    if (subtasks.isEmpty()) return null
    val completedCount = subtasks.count { it.isCompleted }
    return clampCompletionPercentage(((completedCount.toDouble() / subtasks.size) * 100.0).roundToInt())
}

/**
 * Input: completionPercentage, isCompleted, completionMode, currentStatus.
 * Output: Consistent derived TaskStatus.
 * Goal: Mirror Web/API task status derivation across Android.
 */
fun deriveTaskStatus(
    completionPercentage: Int,
    isCompleted: Boolean,
    completionMode: CompletionMode,
    currentStatus: TaskStatus = TaskStatus.todo
): TaskStatus {
    if (currentStatus == TaskStatus.archived) return TaskStatus.archived
    if (completionMode == CompletionMode.binary) {
        return if (isCompleted) TaskStatus.completed else TaskStatus.todo
    }
    val clamped = clampCompletionPercentage(completionPercentage)
    return when {
        clamped >= 100 || isCompleted -> TaskStatus.completed
        clamped > 0 -> TaskStatus.in_progress
        else -> TaskStatus.todo
    }
}

/**
 * Input: task - Existing or modified task, nowIso - Current ISO-8601 timestamp.
 * Output: Normalized Task with synchronized completionPercentage, isCompleted, status, and completedAt.
 * Goal: Keep task progress and lifecycle fields consistent across UI, widgets, and offline sync.
 */
fun normalizeTaskCompletion(task: Task, nowIso: String): Task {
    var effectivePct = clampCompletionPercentage(task.completionPercentage)

    if (task.completionMode == CompletionMode.percentage && task.autoCompletionFromSubtasks && task.subtasks.isNotEmpty()) {
        computeSubtaskCompletionPercentage(task.subtasks)?.let { effectivePct = it }
    }

    val effectiveCompleted = if (task.completionMode == CompletionMode.binary) {
        task.isCompleted
    } else {
        effectivePct >= 100
    }

    if (task.completionMode == CompletionMode.binary) {
        effectivePct = if (effectiveCompleted) 100 else 0
    }

    val derivedStatus = deriveTaskStatus(effectivePct, effectiveCompleted, task.completionMode, task.status)
    return task.copy(
        completionPercentage = effectivePct,
        isCompleted = effectiveCompleted,
        status = derivedStatus,
        completedAt = if (effectiveCompleted) (task.completedAt ?: nowIso) else null,
        updatedAt = nowIso
    )
}
