package com.tasking.app.widget

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.GlanceTheme
import androidx.glance.action.actionParametersOf
import androidx.glance.action.actionStartActivity
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.appwidget.cornerRadius
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.glance.appwidget.provideContent
import androidx.glance.appwidget.updateAll
import androidx.glance.background
import androidx.glance.color.ColorProvider
import androidx.glance.unit.ColorProvider as GlanceColorProvider
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import com.tasking.app.MainActivity
import com.tasking.app.TasKingApplication
import com.tasking.app.domain.logic.groupWidgetTasks
import com.tasking.app.domain.logic.isTaskOverdue
import com.tasking.app.domain.logic.resolveWidgetTasks
import com.tasking.app.domain.model.Category
import com.tasking.app.domain.model.CompletionMode
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskType

/**
 * Native Jetpack Glance Home-Screen Multi-Widget displaying organized, customizable TasKing lists.
 */
class TasKingGlanceWidget : GlanceAppWidget() {

    companion object {
        /**
         * Input: context - Android Context.
         * Output: Unit.
         * Goal: Force all placed TasKing home-screen widgets to refresh immediately after any task or config edit.
         */
        suspend fun refreshAll(context: Context) {
            TasKingGlanceWidget().updateAll(context)
        }
    }

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val app = context.applicationContext as TasKingApplication
        val appWidgetId = GlanceAppWidgetManager(context).getAppWidgetId(id)
        val config = app.store.getWidgetConfigForAppWidgetId(appWidgetId)
        val allTasks = app.store.tasks.value
        val categories = app.store.categories.value
        val resolvedTasks = resolveWidgetTasks(allTasks, config)
        val groups = groupWidgetTasks(resolvedTasks, categories, config)
        val categoryMap = categories.associateBy { it.id }

        provideContent {
            GlanceTheme {
                WidgetBody(
                    widgetTitle = config.name,
                    totalCount = resolvedTasks.size,
                    groups = groups,
                    categoryMap = categoryMap
                )
            }
        }
    }

    @Composable
    private fun WidgetBody(
        widgetTitle: String,
        totalCount: Int,
        groups: List<com.tasking.app.domain.model.WidgetTaskGroup>,
        categoryMap: Map<String, Category>
    ) {
        val cardBg = ColorProvider(day = Color(0xFFFFFFFF), night = Color(0xFF111827))
        val headerBg = ColorProvider(day = Color(0xFF4F46E5), night = Color(0xFF3730A3))
        val rowBg = ColorProvider(day = Color(0xFFF8FAFC), night = Color(0xFF1E293B))
        val primaryText = ColorProvider(day = Color(0xFF0F172A), night = Color(0xFFF8FAFC))
        val secondaryText = ColorProvider(day = Color(0xFF475569), night = Color(0xFF94A3B8))

        Column(
            modifier = GlanceModifier
                .fillMaxSize()
                .background(cardBg)
                .cornerRadius(20.dp)
        ) {
            // Royal Indigo Header
            Row(
                modifier = GlanceModifier
                    .fillMaxWidth()
                    .background(headerBg)
                    .padding(horizontal = 14.dp, vertical = 10.dp)
                    .clickable(actionStartActivity<MainActivity>()),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "♛ $widgetTitle",
                    style = TextStyle(
                        color = ColorProvider(day = Color.White, night = Color.White),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold
                    ),
                    modifier = GlanceModifier.defaultWeight(),
                    maxLines = 1
                )
                Text(
                    text = "$totalCount",
                    style = TextStyle(
                        color = ColorProvider(day = Color(0xFFFDE68A), night = Color(0xFFFDE68A)),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                )
            }

            if (groups.isEmpty()) {
                Box(
                    modifier = GlanceModifier
                        .fillMaxSize()
                        .padding(16.dp)
                        .clickable(actionStartActivity<MainActivity>()),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Tout est à jour ! Touchez pour ajouter une tâche.",
                        style = TextStyle(color = secondaryText, fontSize = 12.sp)
                    )
                }
            } else {
                LazyColumn(
                    modifier = GlanceModifier
                        .fillMaxSize()
                        .padding(horizontal = 10.dp, vertical = 8.dp)
                ) {
                    groups.forEach { group ->
                        item {
                            Text(
                                text = group.groupLabel.uppercase(),
                                style = TextStyle(
                                    color = secondaryText,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold
                                ),
                                modifier = GlanceModifier.padding(top = 6.dp, bottom = 4.dp, start = 4.dp)
                            )
                        }
                        items(group.tasks, itemId = { it.id.hashCode().toLong() }) { task ->
                            WidgetTaskRow(
                                task = task,
                                category = task.categoryId?.let { categoryMap[it] },
                                rowBg = rowBg,
                                primaryText = primaryText,
                                secondaryText = secondaryText
                            )
                        }
                    }
                }
            }
        }
    }

    @Composable
    private fun WidgetTaskRow(
        task: Task,
        category: Category?,
        rowBg: GlanceColorProvider,
        primaryText: GlanceColorProvider,
        secondaryText: GlanceColorProvider
    ) {
        val accentInt = runCatching {
            android.graphics.Color.parseColor(category?.color ?: "#4F46E5")
        }.getOrDefault(0xFF4F46E5.toInt())
        val accentColor = ColorProvider(day = Color(accentInt), night = Color(accentInt))
        val overdue = isTaskOverdue(task)

        val typeGlyph = when (task.type) {
            TaskType.deadline -> "⏳"
            TaskType.scheduled -> "📅"
            TaskType.flexible -> if (task.isRecurring) "🔁" else "📌"
        }

        val subtitle = buildString {
            append(typeGlyph)
            append(" ")
            if (category != null) {
                append(category.name)
                append(" · ")
            }
            if (overdue) {
                append("En retard")
            } else if (task.completionMode == CompletionMode.percentage) {
                append("${task.completionPercentage}%")
            } else if (task.isRecurring && task.streakCount > 0) {
                append("🔥 ${task.streakCount}")
            } else {
                append(task.priority.name.uppercase())
            }
        }

        Row(
            modifier = GlanceModifier
                .fillMaxWidth()
                .padding(vertical = 3.dp)
                .background(rowBg)
                .cornerRadius(12.dp)
                .padding(horizontal = 8.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Left category accent bar
            Box(
                modifier = GlanceModifier
                    .width(4.dp)
                    .height(28.dp)
                    .background(accentColor)
                    .cornerRadius(2.dp)
            ) {}

            Spacer(modifier = GlanceModifier.width(8.dp))

            // Quick complete tap button
            Box(
                modifier = GlanceModifier
                    .padding(end = 8.dp)
                    .clickable(
                        actionRunCallback<ToggleTaskActionCallback>(
                            actionParametersOf(ToggleTaskActionCallback.TASK_ID_KEY to task.id)
                        )
                    )
            ) {
                Text(
                    text = if (task.isCompleted) "☑" else "☐",
                    style = TextStyle(color = accentColor, fontSize = 18.sp)
                )
            }

            Column(
                modifier = GlanceModifier
                    .defaultWeight()
                    .clickable(actionStartActivity<MainActivity>())
            ) {
                Text(
                    text = task.title,
                    style = TextStyle(
                        color = primaryText,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium
                    ),
                    maxLines = 1
                )
                Text(
                    text = subtitle,
                    style = TextStyle(
                        color = if (overdue) ColorProvider(Color(0xFFEF4444), Color(0xFFF87171)) else secondaryText,
                        fontSize = 10.sp
                    ),
                    maxLines = 1
                )
            }
        }
    }
}
