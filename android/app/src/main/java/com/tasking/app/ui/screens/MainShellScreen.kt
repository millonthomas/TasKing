package com.tasking.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Archive
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Checklist
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Widgets
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.tasking.app.TasKingApplication
import com.tasking.app.data.repository.AccountSession
import com.tasking.app.domain.logic.computeTaskUrgencyTier
import com.tasking.app.domain.logic.groupWidgetTasks
import com.tasking.app.domain.logic.resolveWidgetTasks
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskStatus
import com.tasking.app.domain.model.WidgetConfig
import com.tasking.app.domain.model.WidgetGroupBy
import com.tasking.app.notifications.ReminderScheduler
import com.tasking.app.ui.components.CategoryManagerDialog
import com.tasking.app.ui.components.TaskCardItem
import com.tasking.app.ui.components.TaskEditorDialog
import com.tasking.app.ui.theme.ThemeMode
import com.tasking.app.widget.TasKingGlanceWidget
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.UUID

private enum class MobileTab(val label: String) {
    TASKS("Tâches"),
    TODAY("Semaine"),
    WIDGETS("Widgets"),
    ARCHIVE("Archives"),
    SETTINGS("Réglages")
}

/**
 * Input: app - TasKingApplication singleton, session - Authenticated Google account session.
 * Output: Full native Android shell with bottom navigation, FAB, categories, widgets preview, archives, and settings.
 * Goal: Deliver a smooth Pixel 9a native experience visually aligned with the Web app and synced with Glance widgets.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun MainShellScreen(
    app: TasKingApplication,
    session: AccountSession,
    onSignOut: () -> Unit
) {
    val tasks by app.store.tasks.collectAsState()
    val categories by app.store.categories.collectAsState()
    val widgets by app.store.widgets.collectAsState()
    val themeMode by app.store.themeMode.collectAsState()
    val syncError by app.store.syncError.collectAsState()
    val scope = rememberCoroutineScope()

    var activeTab by remember { mutableStateOf(MobileTab.TASKS) }
    var searchQuery by remember { mutableStateOf("") }
    var selectedCategoryFilter by remember { mutableStateOf<String?>(null) }
    var showTaskDialog by remember { mutableStateOf(false) }
    var editingTask by remember { mutableStateOf<Task?>(null) }
    var showCategoriesDialog by remember { mutableStateOf(false) }

    val categoryMap = remember(categories) { categories.associateBy { it.id } }

    fun triggerWidgetRefresh() {
        scope.launch { TasKingGlanceWidget.refreshAll(app) }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("♛ TasKing", fontWeight = FontWeight.Bold)
                        Text(
                            text = session.email,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { showCategoriesDialog = true }) {
                        Icon(Icons.Default.Folder, contentDescription = "Catégories")
                    }
                }
            )
        },
        floatingActionButton = {
            if (activeTab == MobileTab.TASKS || activeTab == MobileTab.TODAY) {
                FloatingActionButton(
                    onClick = {
                        editingTask = null
                        showTaskDialog = true
                    },
                    containerColor = MaterialTheme.colorScheme.primary
                ) {
                    Icon(Icons.Default.Add, contentDescription = "Nouvelle tâche", tint = MaterialTheme.colorScheme.onPrimary)
                }
            }
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = activeTab == MobileTab.TASKS,
                    onClick = { activeTab = MobileTab.TASKS },
                    icon = { Icon(Icons.Default.Checklist, contentDescription = null) },
                    label = { Text(MobileTab.TASKS.label) }
                )
                NavigationBarItem(
                    selected = activeTab == MobileTab.TODAY,
                    onClick = { activeTab = MobileTab.TODAY },
                    icon = { Icon(Icons.Default.CalendarMonth, contentDescription = null) },
                    label = { Text(MobileTab.TODAY.label) }
                )
                NavigationBarItem(
                    selected = activeTab == MobileTab.WIDGETS,
                    onClick = { activeTab = MobileTab.WIDGETS },
                    icon = { Icon(Icons.Default.Widgets, contentDescription = null) },
                    label = { Text(MobileTab.WIDGETS.label) }
                )
                NavigationBarItem(
                    selected = activeTab == MobileTab.ARCHIVE,
                    onClick = { activeTab = MobileTab.ARCHIVE },
                    icon = { Icon(Icons.Default.Archive, contentDescription = null) },
                    label = { Text(MobileTab.ARCHIVE.label) }
                )
                NavigationBarItem(
                    selected = activeTab == MobileTab.SETTINGS,
                    onClick = { activeTab = MobileTab.SETTINGS },
                    icon = { Icon(Icons.Default.Settings, contentDescription = null) },
                    label = { Text(MobileTab.SETTINGS.label) }
                )
            }
        }
    ) { innerPadding ->
        when (activeTab) {
            MobileTab.TASKS -> {
                val activeTasks = tasks.filter { task ->
                    !task.isCompleted &&
                        task.status != TaskStatus.archived &&
                        (selectedCategoryFilter == null || task.categoryId == selectedCategoryFilter) &&
                        (searchQuery.isBlank() ||
                            task.title.contains(searchQuery, ignoreCase = true) ||
                            task.description.contains(searchQuery, ignoreCase = true))
                }

                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item {
                        OutlinedTextField(
                            value = searchQuery,
                            onValueChange = { searchQuery = it },
                            label = { Text("Rechercher une tâche...") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    if (categories.isNotEmpty()) {
                        item {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip(
                                    selected = selectedCategoryFilter == null,
                                    onClick = { selectedCategoryFilter = null },
                                    label = { Text("Toutes") }
                                )
                                categories.forEach { cat ->
                                    FilterChip(
                                        selected = selectedCategoryFilter == cat.id,
                                        onClick = {
                                            selectedCategoryFilter = if (selectedCategoryFilter == cat.id) null else cat.id
                                        },
                                        label = { Text(cat.name) }
                                    )
                                }
                            }
                        }
                    }
                    if (activeTasks.isEmpty()) {
                        item {
                            Text(
                                text = "Aucune tâche active. Touchez + pour créer votre première tâche.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(top = 24.dp)
                            )
                        }
                    } else {
                        items(activeTasks, key = { it.id }) { task ->
                            TaskCardItem(
                                task = task,
                                category = task.categoryId?.let { categoryMap[it] },
                                onComplete = {
                                    app.store.completeTaskById(it.id)
                                    triggerWidgetRefresh()
                                },
                                onProgressChange = { target, pct ->
                                    app.store.saveTask(
                                        target.copy(
                                            autoCompletionFromSubtasks = false,
                                            completionPercentage = pct
                                        )
                                    )
                                    triggerWidgetRefresh()
                                },
                                onEdit = {
                                    editingTask = it
                                    showTaskDialog = true
                                },
                                onDelete = {
                                    ReminderScheduler.cancelReminderForTask(app, it.id)
                                    app.store.deleteTask(it.id)
                                    triggerWidgetRefresh()
                                }
                            )
                        }
                    }
                }
            }

            MobileTab.TODAY -> {
                val urgentAndWeek = tasks.filter { !it.isCompleted && computeTaskUrgencyTier(it) <= 2 }
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item {
                        Text(
                            text = "Priorités du jour et de la semaine (${urgentAndWeek.size})",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    items(urgentAndWeek, key = { it.id }) { task ->
                        TaskCardItem(
                            task = task,
                            category = task.categoryId?.let { categoryMap[it] },
                            onComplete = {
                                app.store.completeTaskById(it.id)
                                triggerWidgetRefresh()
                            },
                            onProgressChange = { target, pct ->
                                app.store.saveTask(target.copy(completionPercentage = pct))
                                triggerWidgetRefresh()
                            },
                            onEdit = {
                                editingTask = it
                                showTaskDialog = true
                            },
                            onDelete = {
                                app.store.deleteTask(it.id)
                                triggerWidgetRefresh()
                            }
                        )
                    }
                }
            }

            MobileTab.WIDGETS -> {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    item {
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = "Multi-widgets écran d'accueil Android",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "Appuyez longuement sur l'écran d'accueil de votre Pixel 9a → Widgets → TasKing. Vous pouvez placer plusieurs widgets et choisir pour chacun vos catégories et tâches individuelles.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Button(onClick = {
                                    val nowIso = Instant.now().toString()
                                    app.store.saveWidgetConfig(
                                        WidgetConfig(
                                            id = UUID.randomUUID().toString(),
                                            name = "Widget #${widgets.size + 1}",
                                            groupBy = WidgetGroupBy.urgency,
                                            createdAt = nowIso,
                                            updatedAt = nowIso
                                        )
                                    )
                                    triggerWidgetRefresh()
                                }) {
                                    Text("Créer une prévisualisation de widget")
                                }
                            }
                        }
                    }

                    items(widgets, key = { it.id }) { widget ->
                        val resolved = resolveWidgetTasks(tasks, widget)
                        val groups = groupWidgetTasks(resolved, categories, widget)
                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = "♛ ${widget.name} (${resolved.size} tâches)",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold
                                )
                                groups.forEach { group ->
                                    Text(
                                        text = group.groupLabel.uppercase(),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                    group.tasks.forEach { t ->
                                        Text("• ${t.title}", style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            MobileTab.ARCHIVE -> {
                val completed = tasks.filter { it.isCompleted || it.status == TaskStatus.archived }
                val recurring = tasks.filter { it.isRecurring }
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (recurring.isNotEmpty()) {
                        item {
                            Text("Séries récurrentes (Streaks)", fontWeight = FontWeight.Bold)
                        }
                        items(recurring, key = { "streak_${it.id}" }) { r ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(14.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(r.title, fontWeight = FontWeight.SemiBold)
                                    Text("🔥 ${r.streakCount} (Record : ${r.bestStreak})")
                                }
                            }
                        }
                    }
                    item {
                        Text("Tâches terminées (${completed.size})", fontWeight = FontWeight.Bold)
                    }
                    items(completed, key = { it.id }) { task ->
                        TaskCardItem(
                            task = task,
                            category = task.categoryId?.let { categoryMap[it] },
                            onComplete = {
                                app.store.saveTask(
                                    it.copy(isCompleted = false, completionPercentage = 0, status = TaskStatus.todo)
                                )
                                triggerWidgetRefresh()
                            },
                            onProgressChange = { target, pct ->
                                app.store.saveTask(target.copy(completionPercentage = pct))
                                triggerWidgetRefresh()
                            },
                            onEdit = {
                                editingTask = it
                                showTaskDialog = true
                            },
                            onDelete = {
                                app.store.deleteTask(it.id)
                                triggerWidgetRefresh()
                            }
                        )
                    }
                }
            }

            MobileTab.SETTINGS -> {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Text("Apparence (Thème)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(
                            ThemeMode.system to "Système",
                            ThemeMode.light to "Clair",
                            ThemeMode.dark to "Sombre"
                        ).forEach { (mode, label) ->
                            FilterChip(
                                selected = themeMode == mode,
                                onClick = { app.store.setThemeMode(mode) },
                                label = { Text(label) }
                            )
                        }
                    }

                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text("Compte & Synchronisation", fontWeight = FontWeight.Bold)
                            Text("Compte actif : ${session.displayName} (${session.email})", style = MaterialTheme.typography.bodySmall)
                            Text("UID Firebase : ${session.uid}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(
                                text = if (syncError != null) syncError!! else "Firebase Cloud Firestore : Synchronisé en temps réel",
                                style = MaterialTheme.typography.bodySmall,
                                color = if (syncError != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
                            )
                        }
                    }

                    OutlinedButton(
                        onClick = {
                            onSignOut()
                            triggerWidgetRefresh()
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Se déconnecter / Changer de compte Google")
                    }
                }
            }
        }
    }

    if (showTaskDialog) {
        TaskEditorDialog(
            initialTask = editingTask,
            categories = categories,
            onDismiss = { showTaskDialog = false },
            onSave = { saved ->
                val persisted = app.store.saveTask(saved)
                ReminderScheduler.scheduleReminderForTask(app, persisted)
                triggerWidgetRefresh()
                showTaskDialog = false
            }
        )
    }

    if (showCategoriesDialog) {
        CategoryManagerDialog(
            categories = categories,
            onCreate = {
                app.store.saveCategory(it)
                triggerWidgetRefresh()
            },
            onDelete = {
                app.store.deleteCategory(it)
                triggerWidgetRefresh()
            },
            onDismiss = { showCategoriesDialog = false }
        )
    }
}
