package com.tasking.app

import com.tasking.app.data.repository.FirestoreMapper
import com.tasking.app.domain.logic.applyTaskCompletion
import com.tasking.app.domain.logic.computeSubtaskCompletionPercentage
import com.tasking.app.domain.logic.groupWidgetTasks
import com.tasking.app.domain.logic.normalizeTaskCompletion
import com.tasking.app.domain.logic.resolveWidgetTasks
import com.tasking.app.domain.model.Category
import com.tasking.app.domain.model.CompletionMode
import com.tasking.app.domain.model.RecurrenceFrequency
import com.tasking.app.domain.model.RecurrenceRule
import com.tasking.app.domain.model.Subtask
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskPriority
import com.tasking.app.domain.model.TaskStatus
import com.tasking.app.domain.model.TaskType
import com.tasking.app.domain.model.WidgetConfig
import com.tasking.app.domain.model.WidgetGroupBy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DomainLogicUnitTest {

    @Test
    fun `auto completion percentage computes cleanly from subtasks`() {
        val subtasks = listOf(
            Subtask("1", "Step 1", isCompleted = true, order = 0),
            Subtask("2", "Step 2", isCompleted = false, order = 1),
            Subtask("3", "Step 3", isCompleted = true, order = 2)
        )
        assertEquals(67, computeSubtaskCompletionPercentage(subtasks))

        val task = Task(
            id = "t1",
            title = "Deadline with checklist",
            type = TaskType.deadline,
            completionMode = CompletionMode.percentage,
            subtasks = subtasks,
            autoCompletionFromSubtasks = true,
            createdAt = "2026-12-14T10:00:00Z",
            updatedAt = "2026-12-14T10:00:00Z"
        )
        val normalized = normalizeTaskCompletion(task, "2026-12-14T11:00:00Z")
        assertEquals(67, normalized.completionPercentage)
        assertEquals(TaskStatus.in_progress, normalized.status)
    }

    @Test
    fun `recurring task completion increments streak and resets task for next cycle`() {
        val task = Task(
            id = "rec-1",
            title = "Lecture 20 min",
            type = TaskType.flexible,
            completionMode = CompletionMode.binary,
            isRecurring = true,
            recurrenceRule = RecurrenceRule(RecurrenceFrequency.daily, 1),
            personalGoalDate = "2026-12-14T20:00:00Z",
            streakCount = 2,
            bestStreak = 2,
            createdAt = "2026-12-01T10:00:00Z",
            updatedAt = "2026-12-14T10:00:00Z"
        )
        val outcome = applyTaskCompletion(task, "2026-12-14T21:00:00Z", "hist-1")
        assertFalse(outcome.updatedTask.isCompleted)
        assertEquals(3, outcome.updatedTask.streakCount)
        assertEquals(3, outcome.updatedTask.bestStreak)
        assertEquals("2026-12-15T20:00:00Z", outcome.updatedTask.personalGoalDate)
        assertEquals(3, outcome.historyEntry.streakAfter)
    }

    @Test
    fun `widget filter combines selected categories and individual tasks while applying exclusions`() {
        val categories = listOf(
            Category("work", "Travail", "#4F46E5", order = 0, createdAt = "", updatedAt = ""),
            Category("home", "Maison", "#10B981", order = 1, createdAt = "", updatedAt = "")
        )
        val tasks = listOf(
            Task(
                id = "t-overdue",
                title = "Urgent",
                type = TaskType.deadline,
                categoryId = "work",
                priority = TaskPriority.urgent,
                deadlineAt = "2026-12-10T10:00:00Z",
                createdAt = "",
                updatedAt = ""
            ),
            Task(
                id = "t-excluded",
                title = "Masquée",
                type = TaskType.flexible,
                categoryId = "work",
                createdAt = "",
                updatedAt = ""
            ),
            Task(
                id = "t-pinned",
                title = "Courses",
                type = TaskType.flexible,
                categoryId = "home",
                createdAt = "",
                updatedAt = ""
            )
        )
        val config = WidgetConfig(
            id = "w1",
            name = "Focus",
            selectedCategoryIds = listOf("work"),
            selectedTaskIds = listOf("t-pinned"),
            excludedTaskIds = listOf("t-excluded"),
            groupBy = WidgetGroupBy.category,
            createdAt = "",
            updatedAt = ""
        )

        val resolved = resolveWidgetTasks(tasks, config, nowMs = 1797249600000L)
        assertEquals(listOf("t-overdue", "t-pinned"), resolved.map { it.id })

        val groups = groupWidgetTasks(resolved, categories, config, nowMs = 1797249600000L)
        assertEquals(listOf("Travail", "Maison"), groups.map { it.groupLabel })
        assertTrue(groups.all { it.tasks.size == 1 })
    }

    @Test
    fun `firestore mapper round-trips task cleanly matching firestore rules schema`() {
        val original = Task(
            id = "task-sync-1",
            title = "Synchroniser Web et Android",
            description = "Test FirestoreMapper",
            type = TaskType.deadline,
            categoryId = "cat-work",
            priority = TaskPriority.high,
            status = TaskStatus.in_progress,
            subtasks = listOf(Subtask("s1", "Google Sign-In", true, 0)),
            deadlineAt = "2026-12-20T18:00:00Z",
            completionMode = CompletionMode.percentage,
            completionPercentage = 50,
            createdAt = "2026-12-14T20:00:00Z",
            updatedAt = "2026-12-14T21:00:00Z"
        )
        val firestoreMap = FirestoreMapper.taskToMap(original)
        val restored = FirestoreMapper.taskFromMap(original.id, firestoreMap)

        assertEquals(original.title, restored?.title)
        assertEquals(original.categoryId, restored?.categoryId)
        assertEquals(original.completionPercentage, restored?.completionPercentage)
        assertEquals(1, restored?.subtasks?.size)
        assertEquals("Google Sign-In", restored?.subtasks?.first()?.title)
    }
}
