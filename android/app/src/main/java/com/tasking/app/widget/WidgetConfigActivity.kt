package com.tasking.app.widget

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.tasking.app.TasKingApplication
import com.tasking.app.domain.model.WidgetConfig
import com.tasking.app.domain.model.WidgetGroupBy
import com.tasking.app.ui.theme.TasKingTheme
import kotlinx.coroutines.launch
import java.time.Instant

/**
 * Native configuration Activity opened when the user adds or reconfigures a TasKing widget on their Android home screen.
 * Allows selecting full categories, individual tasks, or a combination of both, plus grouping mode.
 */
class WidgetConfigActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(Activity.RESULT_CANCELED)

        val appWidgetId = intent?.extras?.getInt(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish()
            return
        }

        val app = application as TasKingApplication

        setContent {
            val themeMode by app.store.themeMode.collectAsState()
            TasKingTheme(themeMode = themeMode) {
                WidgetConfigScreen(
                    appWidgetId = appWidgetId,
                    app = app,
                    onSaved = {
                        val resultValue = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                        setResult(Activity.RESULT_OK, resultValue)
                        finish()
                    }
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WidgetConfigScreen(
    appWidgetId: Int,
    app: TasKingApplication,
    onSaved: () -> Unit
) {
    val existing = remember { app.store.getWidgetConfigForAppWidgetId(appWidgetId) }
    val categories by app.store.categories.collectAsState()
    val tasks by app.store.tasks.collectAsState()
    val scope = rememberCoroutineScope()

    var name by remember { mutableStateOf(existing.name) }
    var selectedCategories by remember { mutableStateOf(existing.selectedCategoryIds.toSet()) }
    var selectedTasks by remember { mutableStateOf(existing.selectedTaskIds.toSet()) }
    var groupBy by remember { mutableStateOf(existing.groupBy) }
    var includeCompleted by remember { mutableStateOf(existing.includeCompleted) }

    Scaffold { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(20.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = "Configurer le widget TasKing",
                style = MaterialTheme.typography.headlineSmall,
                fontWeight = FontWeight.Bold
            )

            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Nom du widget") },
                modifier = Modifier.fillMaxWidth()
            )

            Text("Groupement", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(
                    WidgetGroupBy.urgency to "Urgence",
                    WidgetGroupBy.category to "Catégorie",
                    WidgetGroupBy.type to "Type",
                    WidgetGroupBy.none to "Liste plate"
                ).forEach { (mode, label) ->
                    FilterChip(
                        selected = groupBy == mode,
                        onClick = { groupBy = mode },
                        label = { Text(label) }
                    )
                }
            }

            Text("Catégories complètes", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                categories.forEach { cat ->
                    val active = cat.id in selectedCategories
                    FilterChip(
                        selected = active,
                        onClick = {
                            selectedCategories = if (active) selectedCategories - cat.id else selectedCategories + cat.id
                        },
                        label = { Text(cat.name) }
                    )
                }
            }

            Text("Tâches individuelles épinglées", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
            tasks.filterNot { it.isCompleted }.forEach { task ->
                val checked = task.id in selectedTasks
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Checkbox(
                        checked = checked,
                        onCheckedChange = {
                            selectedTasks = if (checked) selectedTasks - task.id else selectedTasks + task.id
                        }
                    )
                    Text(task.title, style = MaterialTheme.typography.bodyMedium)
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = includeCompleted, onCheckedChange = { includeCompleted = it })
                Text("Afficher aussi les tâches terminées")
            }

            Button(
                onClick = {
                    val nowIso = Instant.now().toString()
                    app.store.saveWidgetConfig(
                        WidgetConfig(
                            id = existing.id,
                            name = name.trim().ifEmpty { "TasKing" },
                            selectedCategoryIds = selectedCategories.toList(),
                            selectedTaskIds = selectedTasks.toList(),
                            excludedTaskIds = existing.excludedTaskIds,
                            includeCompleted = includeCompleted,
                            groupBy = groupBy,
                            androidAppWidgetId = appWidgetId,
                            createdAt = existing.createdAt,
                            updatedAt = nowIso
                        )
                    )
                    scope.launch {
                        TasKingGlanceWidget.refreshAll(app)
                        onSaved()
                    }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Valider ce widget")
            }
        }
    }
}
