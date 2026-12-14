package com.tasking.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.tasking.app.domain.logic.isTaskOverdue
import com.tasking.app.domain.model.Category
import com.tasking.app.domain.model.CompletionMode
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskPriority
import com.tasking.app.domain.model.TaskType
import com.tasking.app.ui.theme.SemanticDanger
import com.tasking.app.ui.theme.SemanticSuccess
import com.tasking.app.ui.theme.SemanticWarning
import com.tasking.app.ui.theme.parseHexColor

/**
 * Input: task, category, and action callbacks (complete, progress update, edit, delete).
 * Output: Native Material 3 task card sharing identical visual structure with the Web TaskCard.
 * Goal: Display category accent bar, type icon, priority, streak, progress bar/slider, and quick actions cleanly.
 */
@Composable
fun TaskCardItem(
    task: Task,
    category: Category?,
    onComplete: (Task) -> Unit,
    onProgressChange: (Task, Int) -> Unit,
    onEdit: (Task) -> Unit,
    onDelete: (Task) -> Unit
) {
    val accentColor = parseHexColor(category?.color)
    val overdue = isTaskOverdue(task)
    val typeLabel = when (task.type) {
        TaskType.deadline -> "⏳ Deadline"
        TaskType.scheduled -> "📅 À date"
        TaskType.flexible -> if (task.isRecurring) "🔁 Récurrente" else "📌 Sans date"
    }
    val priorityLabel = when (task.priority) {
        TaskPriority.urgent -> "Urgente"
        TaskPriority.high -> "Haute"
        TaskPriority.medium -> "Moyenne"
        TaskPriority.low -> "Basse"
    }

    Card(
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onEdit(task) }
    ) {
        Row(modifier = Modifier.height(IntrinsicSize.Min)) {
            Box(
                modifier = Modifier
                    .width(5.dp)
                    .fillMaxHeight()
                    .background(if (overdue) SemanticDanger else accentColor)
            )

            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Checkbox(
                        checked = task.isCompleted,
                        onCheckedChange = { onComplete(task) }
                    )

                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = task.title,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.SemiBold,
                            textDecoration = if (task.isCompleted) TextDecoration.LineThrough else TextDecoration.None,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                text = typeLabel,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (overdue) SemanticDanger else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Text(
                                text = "• $priorityLabel",
                                style = MaterialTheme.typography.labelSmall,
                                color = when (task.priority) {
                                    TaskPriority.urgent -> SemanticDanger
                                    TaskPriority.high -> SemanticWarning
                                    else -> MaterialTheme.colorScheme.onSurfaceVariant
                                }
                            )
                            if (category != null) {
                                Text(
                                    text = "• ${category.name}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = accentColor,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                            if (task.isRecurring && task.streakCount > 0) {
                                Text(
                                    text = "🔥 ${task.streakCount}",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }

                    IconButton(onClick = { onEdit(task) }) {
                        Icon(Icons.Default.Edit, contentDescription = "Modifier")
                    }
                    IconButton(onClick = { onDelete(task) }) {
                        Icon(Icons.Default.Delete, contentDescription = "Supprimer")
                    }
                }

                if (task.subtasks.isNotEmpty()) {
                    val doneCount = task.subtasks.count { it.isCompleted }
                    Text(
                        text = "$doneCount / ${task.subtasks.size} sous-tâches terminées",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(start = 12.dp)
                    )
                }

                if (task.completionMode == CompletionMode.percentage) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 8.dp)
                    ) {
                        LinearProgressIndicator(
                            progress = { task.completionPercentage / 100f },
                            color = if (task.completionPercentage >= 100) SemanticSuccess else accentColor,
                            modifier = Modifier
                                .weight(1f)
                                .height(6.dp)
                                .clip(RoundedCornerShape(4.dp))
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Text(
                            text = "${task.completionPercentage}%",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold
                        )
                    }

                    Slider(
                        value = task.completionPercentage.toFloat(),
                        onValueChange = { onProgressChange(task, it.toInt()) },
                        valueRange = 0f..100f,
                        steps = 19,
                        modifier = Modifier.padding(horizontal = 8.dp)
                    )
                }
            }
        }
    }
}
