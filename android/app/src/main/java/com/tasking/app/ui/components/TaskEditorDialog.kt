package com.tasking.app.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.tasking.app.domain.model.Category
import com.tasking.app.domain.model.CompletionMode
import com.tasking.app.domain.model.RecurrenceFrequency
import com.tasking.app.domain.model.RecurrenceRule
import com.tasking.app.domain.model.ReminderConfig
import com.tasking.app.domain.model.Subtask
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskPriority
import com.tasking.app.domain.model.TaskType
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

/**
 * Input: initialTask, categories, onDismiss, onSave.
 * Output: Native Compose dialog creating or editing any of the 3 TasKing task types with subtasks and reminders.
 * Goal: Provide full feature parity with Web TaskEditorModal in an ergonomic mobile dialog.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TaskEditorDialog(
    initialTask: Task?,
    categories: List<Category>,
    onDismiss: () -> Unit,
    onSave: (Task) -> Unit
) {
    var title by remember { mutableStateOf(initialTask?.title ?: "") }
    var description by remember { mutableStateOf(initialTask?.description ?: "") }
    var type by remember { mutableStateOf(initialTask?.type ?: TaskType.deadline) }
    var categoryId by remember { mutableStateOf(initialTask?.categoryId) }
    var priority by remember { mutableStateOf(initialTask?.priority ?: TaskPriority.medium) }
    var completionMode by remember {
        mutableStateOf(
            initialTask?.completionMode ?: if (type == TaskType.deadline) CompletionMode.percentage else CompletionMode.binary
        )
    }
    var completionPct by remember { mutableIntStateOf(initialTask?.completionPercentage ?: 0) }
    var deadlineDaysFromNow by remember { mutableStateOf("2") }
    var durationHours by remember { mutableStateOf("2") }
    var isRecurring by remember { mutableStateOf(initialTask?.isRecurring ?: false) }
    var recurrenceFrequency by remember {
        mutableStateOf(initialTask?.recurrenceRule?.frequency ?: RecurrenceFrequency.weekly)
    }
    var hasPersonalGoal by remember { mutableStateOf(initialTask?.personalGoalDate != null) }
    var subtasks by remember { mutableStateOf(initialTask?.subtasks ?: emptyList()) }
    var newSubtaskTitle by remember { mutableStateOf("") }
    var reminderEnabled by remember { mutableStateOf(initialTask?.reminderConfig?.enabled ?: true) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                text = if (initialTask == null) "Nouvelle tâche" else "Modifier la tâche",
                fontWeight = FontWeight.Bold
            )
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(
                        TaskType.deadline to "Deadline",
                        TaskType.scheduled to "À date",
                        TaskType.flexible to "Unique/Récur."
                    ).forEach { (candidate, label) ->
                        FilterChip(
                            selected = type == candidate,
                            onClick = {
                                type = candidate
                                completionMode = if (candidate == TaskType.deadline) {
                                    CompletionMode.percentage
                                } else if (candidate == TaskType.flexible) {
                                    CompletionMode.binary
                                } else {
                                    completionMode
                                }
                            },
                            label = { Text(label) }
                        )
                    }
                }

                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Titre *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Description") },
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Priorité", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(
                        TaskPriority.low to "Basse",
                        TaskPriority.medium to "Moyenne",
                        TaskPriority.high to "Haute",
                        TaskPriority.urgent to "Urgente"
                    ).forEach { (p, label) ->
                        FilterChip(selected = priority == p, onClick = { priority = p }, label = { Text(label) })
                    }
                }

                if (categories.isNotEmpty()) {
                    Text("Catégorie", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        FilterChip(
                            selected = categoryId == null,
                            onClick = { categoryId = null },
                            label = { Text("Aucune") }
                        )
                        categories.forEach { cat ->
                            FilterChip(
                                selected = categoryId == cat.id,
                                onClick = { categoryId = cat.id },
                                label = { Text(cat.name) }
                            )
                        }
                    }
                }

                when (type) {
                    TaskType.deadline -> {
                        OutlinedTextField(
                            value = deadlineDaysFromNow,
                            onValueChange = { deadlineDaysFromNow = it.filter(Char::isDigit) },
                            label = { Text("Échéance dans (jours)") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Text("Complétion : $completionPct%", style = MaterialTheme.typography.labelMedium)
                        Slider(
                            value = completionPct.toFloat(),
                            onValueChange = { completionPct = it.toInt() },
                            valueRange = 0f..100f
                        )
                    }
                    TaskType.scheduled -> {
                        OutlinedTextField(
                            value = deadlineDaysFromNow,
                            onValueChange = { deadlineDaysFromNow = it.filter(Char::isDigit) },
                            label = { Text("Début dans (jours)") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        OutlinedTextField(
                            value = durationHours,
                            onValueChange = { durationHours = it.filter(Char::isDigit) },
                            label = { Text("Durée (heures)") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            FilterChip(
                                selected = completionMode == CompletionMode.binary,
                                onClick = { completionMode = CompletionMode.binary },
                                label = { Text("Binaire (Fait/Non)") }
                            )
                            FilterChip(
                                selected = completionMode == CompletionMode.percentage,
                                onClick = { completionMode = CompletionMode.percentage },
                                label = { Text("Progression 0–100%") }
                            )
                        }
                    }
                    TaskType.flexible -> {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = isRecurring, onCheckedChange = { isRecurring = it })
                            Text("Tâche récurrente")
                        }
                        if (isRecurring) {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                listOf(
                                    RecurrenceFrequency.daily to "Quotidienne",
                                    RecurrenceFrequency.weekly to "Hebdo",
                                    RecurrenceFrequency.monthly to "Mensuelle"
                                ).forEach { (freq, label) ->
                                    FilterChip(
                                        selected = recurrenceFrequency == freq,
                                        onClick = { recurrenceFrequency = freq },
                                        label = { Text(label) }
                                    )
                                }
                            }
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = hasPersonalGoal, onCheckedChange = { hasPersonalGoal = it })
                            Text("Définir un objectif personnel (+3 jours)")
                        }
                    }
                }

                // Subtasks
                Text("Sous-tâches", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                subtasks.forEach { step ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(
                            checked = step.isCompleted,
                            onCheckedChange = { checked ->
                                subtasks = subtasks.map {
                                    if (it.id == step.id) it.copy(isCompleted = checked) else it
                                }
                            }
                        )
                        Text(step.title, style = MaterialTheme.typography.bodySmall)
                    }
                }
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = newSubtaskTitle,
                        onValueChange = { newSubtaskTitle = it },
                        label = { Text("Ajouter une étape") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedButton(onClick = {
                        if (newSubtaskTitle.isNotBlank()) {
                            subtasks = subtasks + Subtask(
                                id = UUID.randomUUID().toString(),
                                title = newSubtaskTitle.trim(),
                                isCompleted = false,
                                order = subtasks.size
                            )
                            newSubtaskTitle = ""
                        }
                    }) {
                        Text("+")
                    }
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(checked = reminderEnabled, onCheckedChange = { reminderEnabled = it })
                    Text("Activer le rappel notification")
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                if (title.isBlank()) return@Button
                val now = Instant.now()
                val daysOffset = deadlineDaysFromNow.toLongOrNull() ?: 1L
                val hoursSpan = (durationHours.toLongOrNull() ?: 2L).coerceAtLeast(1L)

                val deadlineIso = if (type == TaskType.deadline) {
                    initialTask?.deadlineAt ?: now.plus(daysOffset, ChronoUnit.DAYS).toString()
                } else null

                val startIso = if (type == TaskType.scheduled) {
                    initialTask?.startAt ?: now.plus(daysOffset, ChronoUnit.DAYS).toString()
                } else null

                val endIso = if (type == TaskType.scheduled && startIso != null) {
                    initialTask?.endAt ?: Instant.parse(startIso).plus(hoursSpan, ChronoUnit.HOURS).toString()
                } else null

                val goalIso = if (type == TaskType.flexible && hasPersonalGoal) {
                    initialTask?.personalGoalDate ?: now.plus(3, ChronoUnit.DAYS).toString()
                } else null

                val saved = Task(
                    id = initialTask?.id ?: UUID.randomUUID().toString(),
                    title = title.trim(),
                    description = description.trim(),
                    type = type,
                    categoryId = categoryId,
                    priority = priority,
                    subtasks = subtasks,
                    autoCompletionFromSubtasks = subtasks.isNotEmpty(),
                    deadlineAt = deadlineIso,
                    startAt = startIso,
                    endAt = endIso,
                    completionMode = if (type == TaskType.deadline) CompletionMode.percentage else if (type == TaskType.flexible) CompletionMode.binary else completionMode,
                    completionPercentage = completionPct,
                    isCompleted = initialTask?.isCompleted ?: false,
                    isRecurring = type == TaskType.flexible && isRecurring,
                    recurrenceRule = if (type == TaskType.flexible && isRecurring) RecurrenceRule(recurrenceFrequency, 1) else null,
                    personalGoalDate = goalIso,
                    streakCount = initialTask?.streakCount ?: 0,
                    bestStreak = initialTask?.bestStreak ?: 0,
                    reminderConfig = if (reminderEnabled) ReminderConfig(enabled = true, offsetMinutesBefore = 30) else null,
                    createdAt = initialTask?.createdAt ?: now.toString(),
                    updatedAt = now.toString()
                )
                onSave(saved)
            }) {
                Text("Enregistrer")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Annuler")
            }
        }
    )
}
