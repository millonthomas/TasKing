package com.tasking.app.domain.logic

import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskPriority
import com.tasking.app.domain.model.TaskStatus
import com.tasking.app.domain.model.TaskType
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

private fun priorityWeight(priority: TaskPriority): Int = when (priority) {
    TaskPriority.urgent -> 0
    TaskPriority.high -> 1
    TaskPriority.medium -> 2
    TaskPriority.low -> 3
}

/**
 * Input: isoString - Nullable ISO-8601 string.
 * Output: Epoch milliseconds or null if parsing fails.
 * Goal: Parse ISO timestamps defensively across local and Firestore payloads.
 */
fun parseIsoEpochMs(isoString: String?): Long? {
    if (isoString.isNullOrBlank()) return null
    return runCatching { Instant.parse(isoString).toEpochMilli() }.getOrNull()
}

/**
 * Input: task - Task to inspect.
 * Output: Primary scheduling date in epoch milliseconds, or null if undated.
 * Goal: Extract unified chronological anchor across all 3 task types.
 */
fun getTaskPrimaryDateMs(task: Task): Long? = when (task.type) {
    TaskType.deadline -> parseIsoEpochMs(task.deadlineAt)
    TaskType.scheduled -> parseIsoEpochMs(task.startAt)
    TaskType.flexible -> parseIsoEpochMs(task.personalGoalDate)
}

/**
 * Input: task - Task to inspect, nowMs - Reference epoch ms.
 * Output: True when an incomplete deadline or scheduled task is past due.
 * Goal: Highlight overdue tasks prominently on Android screens and home widgets.
 */
fun isTaskOverdue(task: Task, nowMs: Long = System.currentTimeMillis()): Boolean {
    if (task.isCompleted || task.status == TaskStatus.completed || task.status == TaskStatus.archived) {
        return false
    }
    return when (task.type) {
        TaskType.deadline -> parseIsoEpochMs(task.deadlineAt)?.let { it < nowMs } ?: false
        TaskType.scheduled -> parseIsoEpochMs(task.endAt)?.let { it < nowMs } ?: false
        TaskType.flexible -> false
    }
}

/**
 * Input: task - Task to classify, nowMs - Reference epoch ms.
 * Output: Urgency tier (0=overdue, 1=today, 2=week, 3=upcoming, 4=flexible, 5=completed, 6=archived).
 * Goal: Match Web smart urgency ordering identically on Android.
 */
fun computeTaskUrgencyTier(task: Task, nowMs: Long = System.currentTimeMillis()): Int {
    if (task.isCompleted || task.status == TaskStatus.completed) return 5
    if (task.status == TaskStatus.archived) return 6
    if (isTaskOverdue(task, nowMs)) return 0

    val primaryMs = getTaskPrimaryDateMs(task) ?: return 4
    val zone = ZoneId.systemDefault()
    val todayEndMs = LocalDate.now(zone).plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli() - 1
    if (primaryMs <= todayEndMs) return 1

    val weekEndMs = todayEndMs + 7L * 24L * 60L * 60L * 1000L
    if (primaryMs <= weekEndMs) return 2
    return 3
}

/**
 * Input: tasks - Unsorted task list, nowMs - Reference epoch ms.
 * Output: Ergonomically sorted list by urgency tier, date, priority, and title.
 * Goal: Keep Android task lists and Glance widgets ordered identically to Web.
 */
fun sortTasksSmart(tasks: List<Task>, nowMs: Long = System.currentTimeMillis()): List<Task> {
    return tasks.sortedWith(
        compareBy<Task> { computeTaskUrgencyTier(it, nowMs) }
            .thenBy { getTaskPrimaryDateMs(it) ?: Long.MAX_VALUE }
            .thenBy { priorityWeight(it.priority) }
            .thenBy { it.title.lowercase() }
    )
}
