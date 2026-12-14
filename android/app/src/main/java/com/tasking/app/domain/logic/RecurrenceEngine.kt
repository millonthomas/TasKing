package com.tasking.app.domain.logic

import com.tasking.app.domain.model.RecurrenceFrequency
import com.tasking.app.domain.model.RecurrenceRule
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskHistoryEntry
import com.tasking.app.domain.model.TaskStatus
import com.tasking.app.domain.model.TaskType
import java.time.Instant
import java.time.ZoneOffset
import java.time.ZonedDateTime
import kotlin.math.max

data class CompleteTaskOutcome(
    val updatedTask: Task,
    val historyEntry: TaskHistoryEntry
)

/**
 * Input: baseInstant - Current anchor Instant, rule - Recurrence rule.
 * Output: Next Instant advanced according to frequency and interval.
 * Goal: Advance recurring tasks cleanly with month-end clamping matching the shared TypeScript engine.
 */
fun computeNextOccurrenceInstant(baseInstant: Instant, rule: RecurrenceRule): Instant {
    val safeInterval = max(1, rule.interval).toLong()
    val zoned = baseInstant.atZone(ZoneOffset.UTC)

    return when (rule.frequency) {
        RecurrenceFrequency.daily, RecurrenceFrequency.custom_days -> zoned.plusDays(safeInterval).toInstant()
        RecurrenceFrequency.weekly -> zoned.plusWeeks(safeInterval).toInstant()
        RecurrenceFrequency.monthly -> zoned.plusMonths(safeInterval).toInstant()
    }
}

/**
 * Input: task - Task being completed, nowIso - ISO completion timestamp, historyId - Unique log ID.
 * Output: CompleteTaskOutcome with updated task (reset + streak++ if recurring) and history log entry.
 * Goal: Execute uniform completion behavior on Android app and Glance widgets.
 */
fun applyTaskCompletion(task: Task, nowIso: String, historyId: String): CompleteTaskOutcome {
    val isRecurringFlexible = task.type == TaskType.flexible && task.isRecurring && task.recurrenceRule != null

    if (isRecurringFlexible && task.recurrenceRule != null) {
        val nextStreak = task.streakCount + 1
        val nextBest = max(task.bestStreak, nextStreak)
        val nextGoalIso = task.personalGoalDate?.let { goalIso ->
            runCatching {
                computeNextOccurrenceInstant(Instant.parse(goalIso), task.recurrenceRule).toString()
            }.getOrNull()
        }

        val updatedTask = task.copy(
            subtasks = task.subtasks.map { it.copy(isCompleted = false) },
            completionPercentage = 0,
            isCompleted = false,
            status = TaskStatus.todo,
            personalGoalDate = nextGoalIso,
            streakCount = nextStreak,
            bestStreak = nextBest,
            lastCompletedAt = nowIso,
            completedAt = null,
            updatedAt = nowIso
        )

        val history = TaskHistoryEntry(
            id = historyId,
            taskId = task.id,
            taskTitle = task.title,
            type = task.type,
            completedAt = nowIso,
            streakAfter = nextStreak
        )
        return CompleteTaskOutcome(updatedTask, history)
    }

    val completedTask = task.copy(
        subtasks = task.subtasks.map { it.copy(isCompleted = true) },
        completionPercentage = 100,
        isCompleted = true,
        status = TaskStatus.completed,
        completedAt = nowIso,
        lastCompletedAt = nowIso,
        updatedAt = nowIso
    )
    val history = TaskHistoryEntry(
        id = historyId,
        taskId = task.id,
        taskTitle = task.title,
        type = task.type,
        completedAt = nowIso,
        streakAfter = task.streakCount
    )
    return CompleteTaskOutcome(completedTask, history)
}
