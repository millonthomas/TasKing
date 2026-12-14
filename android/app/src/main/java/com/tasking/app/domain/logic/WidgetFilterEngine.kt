package com.tasking.app.domain.logic

import com.tasking.app.domain.model.Category
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskStatus
import com.tasking.app.domain.model.TaskType
import com.tasking.app.domain.model.WidgetConfig
import com.tasking.app.domain.model.WidgetGroupBy
import com.tasking.app.domain.model.WidgetTaskGroup

/**
 * Input: allTasks - User tasks, config - Widget filter selection, nowMs - Current epoch time.
 * Output: Filtered and smart-sorted tasks combining selected categories and individual pinned tasks minus exclusions.
 * Goal: Resolve exact task membership for every Android Glance multi-widget instance.
 */
fun resolveWidgetTasks(
    allTasks: List<Task>,
    config: WidgetConfig,
    nowMs: Long = System.currentTimeMillis()
): List<Task> {
    val selectedCats = config.selectedCategoryIds.toSet()
    val selectedTasks = config.selectedTaskIds.toSet()
    val excludedTasks = config.excludedTaskIds.toSet()
    val hasExplicitSelection = selectedCats.isNotEmpty() || selectedTasks.isNotEmpty()

    val filtered = allTasks.filter { task ->
        if (task.status == TaskStatus.archived) return@filter false
        if (!config.includeCompleted && (task.isCompleted || task.status == TaskStatus.completed)) {
            return@filter false
        }
        if (task.id in excludedTasks) return@filter false
        if (!hasExplicitSelection) return@filter true

        val matchesCategory = task.categoryId != null && task.categoryId in selectedCats
        val matchesTask = task.id in selectedTasks
        matchesCategory || matchesTask
    }

    return sortTasksSmart(filtered, nowMs)
}

/**
 * Input: resolvedTasks - Filtered widget tasks, categories - User categories, config - Grouping mode, nowMs - Current epoch time.
 * Output: Ordered list of WidgetTaskGroup sections ready for Glance or Compose rendering.
 * Goal: Group tasks clearly inside home-screen widgets by urgency, category, type, or flat list.
 */
fun groupWidgetTasks(
    resolvedTasks: List<Task>,
    categories: List<Category>,
    config: WidgetConfig,
    nowMs: Long = System.currentTimeMillis()
): List<WidgetTaskGroup> {
    if (config.groupBy == WidgetGroupBy.none) {
        return if (resolvedTasks.isEmpty()) emptyList()
        else listOf(WidgetTaskGroup("all", config.name, null, resolvedTasks))
    }

    val categoryMap = categories.associateBy { it.id }
    val groups = linkedMapOf<String, MutableList<Task>>()
    val labels = mutableMapOf<String, Pair<String, String?>>()

    for (task in resolvedTasks) {
        val (key, label, accent) = when (config.groupBy) {
            WidgetGroupBy.urgency -> when (computeTaskUrgencyTier(task, nowMs)) {
                0 -> Triple("0_overdue", "En retard", "#EF4444")
                1 -> Triple("1_today", "Aujourd'hui", "#4F46E5")
                2 -> Triple("2_week", "Cette semaine", "#3B82F6")
                3 -> Triple("3_upcoming", "À venir", "#64748B")
                4 -> Triple("4_flexible", "À faire (sans date)", "#D97706")
                else -> Triple("5_completed", "Terminées", "#10B981")
            }
            WidgetGroupBy.category -> {
                val cat = task.categoryId?.let { categoryMap[it] }
                if (cat != null) Triple("cat_${cat.order}_${cat.id}", cat.name, cat.color)
                else Triple("cat_zzz_none", "Sans catégorie", "#64748B")
            }
            WidgetGroupBy.type -> when (task.type) {
                TaskType.deadline -> Triple("type_1_deadline", "Échéances (Deadlines)", "#F97316")
                TaskType.scheduled -> Triple("type_2_scheduled", "Planifiées à date", "#4F46E5")
                TaskType.flexible -> Triple("type_3_flexible", "Uniques & Récurrentes", "#D97706")
            }
            WidgetGroupBy.none -> Triple("all", config.name, null)
        }
        groups.getOrPut(key) { mutableListOf() }.add(task)
        labels[key] = label to accent
    }

    return groups.keys.sorted().map { key ->
        val (label, accent) = labels[key]!!
        WidgetTaskGroup(key, label, accent, groups[key]!!)
    }
}
