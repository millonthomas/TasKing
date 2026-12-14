package com.tasking.app.domain.model

import kotlinx.serialization.Serializable

@Serializable
enum class WidgetGroupBy {
    urgency,
    category,
    type,
    none
}

@Serializable
data class WidgetConfig(
    val id: String,
    val name: String,
    val selectedCategoryIds: List<String> = emptyList(),
    val selectedTaskIds: List<String> = emptyList(),
    val excludedTaskIds: List<String> = emptyList(),
    val includeCompleted: Boolean = false,
    val groupBy: WidgetGroupBy = WidgetGroupBy.urgency,
    val androidAppWidgetId: Int? = null,
    val createdAt: String,
    val updatedAt: String
)

data class WidgetTaskGroup(
    val groupKey: String,
    val groupLabel: String,
    val accentHex: String?,
    val tasks: List<Task>
)
