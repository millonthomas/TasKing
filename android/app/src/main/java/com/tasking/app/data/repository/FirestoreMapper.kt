package com.tasking.app.data.repository

import com.tasking.app.domain.model.Category
import com.tasking.app.domain.model.CompletionMode
import com.tasking.app.domain.model.RecurrenceFrequency
import com.tasking.app.domain.model.RecurrenceRule
import com.tasking.app.domain.model.ReminderConfig
import com.tasking.app.domain.model.Subtask
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskHistoryEntry
import com.tasking.app.domain.model.TaskPriority
import com.tasking.app.domain.model.TaskStatus
import com.tasking.app.domain.model.TaskType
import com.tasking.app.domain.model.WidgetConfig
import com.tasking.app.domain.model.WidgetGroupBy
import java.time.Instant

/**
 * Strict bidirectional Firestore Map <-> Kotlin Domain mapper conforming 100% to firestore.rules and Web schema.
 */
object FirestoreMapper {

    /**
     * Input: task - Domain Task object.
     * Output: Firestore-compatible Map<String, Any?> containing strictly allowed schema keys and exact types.
     * Goal: Serialize tasks cleanly so Firestore Rules validate both creates and updates without error.
     */
    fun taskToMap(task: Task): Map<String, Any?> = mapOf(
        "id" to task.id,
        "title" to task.title,
        "description" to task.description,
        "type" to task.type.name,
        "categoryId" to task.categoryId,
        "priority" to task.priority.name,
        "status" to task.status.name,
        "subtasks" to task.subtasks.map { step ->
            mapOf(
                "id" to step.id,
                "title" to step.title,
                "isCompleted" to step.isCompleted,
                "order" to step.order
            )
        },
        "autoCompletionFromSubtasks" to task.autoCompletionFromSubtasks,
        "deadlineAt" to task.deadlineAt,
        "hasDeadlineTime" to task.hasDeadlineTime,
        "estimatedDurationMinutes" to task.estimatedDurationMinutes,
        "startAt" to task.startAt,
        "endAt" to task.endAt,
        "isAllDay" to task.isAllDay,
        "completionMode" to task.completionMode.name,
        "completionPercentage" to task.completionPercentage,
        "isCompleted" to task.isCompleted,
        "isRecurring" to task.isRecurring,
        "recurrenceRule" to task.recurrenceRule?.let { rule ->
            buildMap<String, Any> {
                put("frequency", rule.frequency.name)
                put("interval", rule.interval)
                if (rule.daysOfWeek.isNotEmpty()) {
                    put("daysOfWeek", rule.daysOfWeek)
                }
            }
        },
        "personalGoalDate" to task.personalGoalDate,
        "streakCount" to task.streakCount,
        "bestStreak" to task.bestStreak,
        "reminderConfig" to task.reminderConfig?.let { reminder ->
            mapOf(
                "enabled" to reminder.enabled,
                "offsetMinutesBefore" to reminder.offsetMinutesBefore,
                "snoozedUntil" to reminder.snoozedUntil
            )
        },
        "calendarEventId" to task.calendarEventId,
        "calendarId" to null,
        "calendarSyncStatus" to task.calendarSyncStatus,
        "calendarEtag" to null,
        "lastSyncSource" to "app",
        "createdAt" to task.createdAt,
        "updatedAt" to task.updatedAt,
        "completedAt" to task.completedAt,
        "lastCompletedAt" to task.lastCompletedAt
    )

    /**
     * Input: docId - Firestore document ID, data - Raw Firestore document field map.
     * Output: Parsed Task domain object, or null if required title is absent.
     * Goal: Deserialize any Firestore task written by Web, REST API, or Android safely.
     */
    @Suppress("UNCHECKED_CAST")
    fun taskFromMap(docId: String, data: Map<String, Any?>): Task? {
        val title = data["title"] as? String ?: return null
        val nowIso = Instant.now().toString()

        val rawSubtasks = (data["subtasks"] as? List<*>)?.mapNotNull { item ->
            val map = item as? Map<*, *> ?: return@mapNotNull null
            val id = map["id"] as? String ?: return@mapNotNull null
            val stepTitle = map["title"] as? String ?: return@mapNotNull null
            Subtask(
                id = id,
                title = stepTitle,
                isCompleted = map["isCompleted"] as? Boolean ?: false,
                order = (map["order"] as? Number)?.toInt() ?: 0
            )
        } ?: emptyList()

        val rawRule = (data["recurrenceRule"] as? Map<*, *>)?.let { map ->
            val freqStr = map["frequency"] as? String ?: return@let null
            val freq = runCatching { RecurrenceFrequency.valueOf(freqStr) }.getOrNull() ?: return@let null
            val interval = (map["interval"] as? Number)?.toInt() ?: 1
            val days = (map["daysOfWeek"] as? List<*>)?.mapNotNull { (it as? Number)?.toInt() } ?: emptyList()
            RecurrenceRule(frequency = freq, interval = interval, daysOfWeek = days)
        }

        val rawReminder = (data["reminderConfig"] as? Map<*, *>)?.let { map ->
            ReminderConfig(
                enabled = map["enabled"] as? Boolean ?: true,
                offsetMinutesBefore = (map["offsetMinutesBefore"] as? Number)?.toInt() ?: 30,
                snoozedUntil = map["snoozedUntil"] as? String
            )
        }

        return Task(
            id = docId,
            title = title,
            description = data["description"] as? String ?: "",
            type = parseEnum(data["type"] as? String, TaskType.deadline),
            categoryId = data["categoryId"] as? String,
            priority = parseEnum(data["priority"] as? String, TaskPriority.medium),
            status = parseEnum(data["status"] as? String, TaskStatus.todo),
            subtasks = rawSubtasks,
            autoCompletionFromSubtasks = data["autoCompletionFromSubtasks"] as? Boolean ?: true,
            deadlineAt = data["deadlineAt"] as? String,
            hasDeadlineTime = data["hasDeadlineTime"] as? Boolean ?: true,
            estimatedDurationMinutes = (data["estimatedDurationMinutes"] as? Number)?.toInt(),
            startAt = data["startAt"] as? String,
            endAt = data["endAt"] as? String,
            isAllDay = data["isAllDay"] as? Boolean ?: false,
            completionMode = parseEnum(data["completionMode"] as? String, CompletionMode.percentage),
            completionPercentage = (data["completionPercentage"] as? Number)?.toInt() ?: 0,
            isCompleted = data["isCompleted"] as? Boolean ?: false,
            isRecurring = data["isRecurring"] as? Boolean ?: false,
            recurrenceRule = rawRule,
            personalGoalDate = data["personalGoalDate"] as? String,
            streakCount = (data["streakCount"] as? Number)?.toInt() ?: 0,
            bestStreak = (data["bestStreak"] as? Number)?.toInt() ?: 0,
            reminderConfig = rawReminder,
            calendarEventId = data["calendarEventId"] as? String,
            calendarSyncStatus = data["calendarSyncStatus"] as? String ?: "pending",
            createdAt = data["createdAt"] as? String ?: nowIso,
            updatedAt = data["updatedAt"] as? String ?: nowIso,
            completedAt = data["completedAt"] as? String,
            lastCompletedAt = data["lastCompletedAt"] as? String
        )
    }

    /**
     * Input: category - Domain Category.
     * Output: Firestore Map conforming to isValidCategory in firestore.rules.
     * Goal: Persist categories seamlessly across Web and Android.
     */
    fun categoryToMap(category: Category): Map<String, Any?> = mapOf(
        "id" to category.id,
        "name" to category.name,
        "color" to category.color,
        "icon" to category.icon,
        "order" to category.order,
        "createdAt" to category.createdAt,
        "updatedAt" to category.updatedAt
    )

    /**
     * Input: docId, data - Raw Firestore map.
     * Output: Category or null.
     * Goal: Deserialize categories synced from Firestore.
     */
    fun categoryFromMap(docId: String, data: Map<String, Any?>): Category? {
        val name = data["name"] as? String ?: return null
        val nowIso = Instant.now().toString()
        return Category(
            id = docId,
            name = name,
            color = data["color"] as? String ?: "#4F46E5",
            icon = data["icon"] as? String ?: "folder",
            order = (data["order"] as? Number)?.toInt() ?: 0,
            createdAt = data["createdAt"] as? String ?: nowIso,
            updatedAt = data["updatedAt"] as? String ?: nowIso
        )
    }

    /**
     * Input: config - Domain WidgetConfig.
     * Output: Firestore Map conforming to isValidWidgetConfig in firestore.rules.
     * Goal: Sync widget configurations bidirectionally between Web and Android.
     */
    fun widgetToMap(config: WidgetConfig): Map<String, Any?> = mapOf(
        "id" to config.id,
        "name" to config.name,
        "selectedCategoryIds" to config.selectedCategoryIds,
        "selectedTaskIds" to config.selectedTaskIds,
        "excludedTaskIds" to config.excludedTaskIds,
        "includeCompleted" to config.includeCompleted,
        "groupBy" to config.groupBy.name,
        "androidAppWidgetId" to config.androidAppWidgetId,
        "createdAt" to config.createdAt,
        "updatedAt" to config.updatedAt
    )

    /**
     * Input: docId, data - Raw Firestore map.
     * Output: WidgetConfig or null.
     * Goal: Deserialize widget configurations synced from Firestore.
     */
    fun widgetFromMap(docId: String, data: Map<String, Any?>): WidgetConfig? {
        val name = data["name"] as? String ?: return null
        val nowIso = Instant.now().toString()
        return WidgetConfig(
            id = docId,
            name = name,
            selectedCategoryIds = (data["selectedCategoryIds"] as? List<*>)?.filterIsInstance<String>() ?: emptyList(),
            selectedTaskIds = (data["selectedTaskIds"] as? List<*>)?.filterIsInstance<String>() ?: emptyList(),
            excludedTaskIds = (data["excludedTaskIds"] as? List<*>)?.filterIsInstance<String>() ?: emptyList(),
            includeCompleted = data["includeCompleted"] as? Boolean ?: false,
            groupBy = parseEnum(data["groupBy"] as? String, WidgetGroupBy.urgency),
            androidAppWidgetId = (data["androidAppWidgetId"] as? Number)?.toInt(),
            createdAt = data["createdAt"] as? String ?: nowIso,
            updatedAt = data["updatedAt"] as? String ?: nowIso
        )
    }

    /**
     * Input: entry - TaskHistoryEntry.
     * Output: Firestore Map conforming to isValidTaskHistory in firestore.rules.
     * Goal: Log completion history records to Firestore.
     */
    fun historyToMap(entry: TaskHistoryEntry): Map<String, Any?> = mapOf(
        "id" to entry.id,
        "taskId" to entry.taskId,
        "taskTitle" to entry.taskTitle,
        "type" to entry.type.name,
        "completedAt" to entry.completedAt,
        "streakAfter" to entry.streakAfter
    )

    /**
     * Input: docId, data - Raw Firestore map.
     * Output: TaskHistoryEntry or null.
     * Goal: Deserialize task completion history entries from Firestore.
     */
    fun historyFromMap(docId: String, data: Map<String, Any?>): TaskHistoryEntry? {
        val taskId = data["taskId"] as? String ?: return null
        val taskTitle = data["taskTitle"] as? String ?: return null
        return TaskHistoryEntry(
            id = docId,
            taskId = taskId,
            taskTitle = taskTitle,
            type = parseEnum(data["type"] as? String, TaskType.flexible),
            completedAt = data["completedAt"] as? String ?: Instant.now().toString(),
            streakAfter = (data["streakAfter"] as? Number)?.toInt() ?: 0
        )
    }

    private inline fun <reified T : Enum<T>> parseEnum(raw: String?, fallback: T): T {
        if (raw.isNullOrBlank()) return fallback
        return runCatching { enumValueOf<T>(raw) }.getOrDefault(fallback)
    }
}
