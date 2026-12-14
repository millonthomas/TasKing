package com.tasking.app.domain.model

import kotlinx.serialization.Serializable

@Serializable
enum class TaskType {
    deadline,
    scheduled,
    flexible
}

@Serializable
enum class TaskPriority {
    low,
    medium,
    high,
    urgent
}

@Serializable
enum class TaskStatus {
    todo,
    in_progress,
    completed,
    archived
}

@Serializable
enum class CompletionMode {
    percentage,
    binary
}

@Serializable
enum class RecurrenceFrequency {
    daily,
    weekly,
    monthly,
    custom_days
}

@Serializable
data class Subtask(
    val id: String,
    val title: String,
    val isCompleted: Boolean = false,
    val order: Int = 0
)

@Serializable
data class RecurrenceRule(
    val frequency: RecurrenceFrequency,
    val interval: Int = 1,
    val daysOfWeek: List<Int> = emptyList()
)

@Serializable
data class ReminderConfig(
    val enabled: Boolean = true,
    val offsetMinutesBefore: Int = 30,
    val snoozedUntil: String? = null
)

@Serializable
data class Task(
    val id: String,
    val title: String,
    val description: String = "",
    val type: TaskType = TaskType.deadline,
    val categoryId: String? = null,
    val priority: TaskPriority = TaskPriority.medium,
    val status: TaskStatus = TaskStatus.todo,
    val subtasks: List<Subtask> = emptyList(),
    val autoCompletionFromSubtasks: Boolean = true,
    val deadlineAt: String? = null,
    val hasDeadlineTime: Boolean = true,
    val estimatedDurationMinutes: Int? = null,
    val startAt: String? = null,
    val endAt: String? = null,
    val isAllDay: Boolean = false,
    val completionMode: CompletionMode = CompletionMode.percentage,
    val completionPercentage: Int = 0,
    val isCompleted: Boolean = false,
    val isRecurring: Boolean = false,
    val recurrenceRule: RecurrenceRule? = null,
    val personalGoalDate: String? = null,
    val streakCount: Int = 0,
    val bestStreak: Int = 0,
    val reminderConfig: ReminderConfig? = null,
    val calendarEventId: String? = null,
    val calendarSyncStatus: String = "pending",
    val createdAt: String,
    val updatedAt: String,
    val completedAt: String? = null,
    val lastCompletedAt: String? = null
)

@Serializable
data class TaskHistoryEntry(
    val id: String,
    val taskId: String,
    val taskTitle: String,
    val type: TaskType,
    val completedAt: String,
    val streakAfter: Int
)
