package com.tasking.app.data.repository

import android.content.Context
import android.content.SharedPreferences
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.tasking.app.domain.logic.applyTaskCompletion
import com.tasking.app.domain.logic.normalizeTaskCompletion
import com.tasking.app.domain.logic.sortTasksSmart
import com.tasking.app.domain.model.Category
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskHistoryEntry
import com.tasking.app.domain.model.WidgetConfig
import com.tasking.app.domain.model.WidgetGroupBy
import com.tasking.app.ui.theme.ThemeMode
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.time.Instant
import java.util.UUID

@Serializable
data class AccountSession(
    val uid: String,
    val email: String,
    val displayName: String,
    val isFirebaseBacked: Boolean = false
)

/**
 * Account-isolated reactive store backed by Firestore (offline-first when configured)
 * and a fast local JSON mirror used for instant UI & Android Glance Widget rendering.
 */
class TasKingStore(private val context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("tasking_secure_store_v1", Context.MODE_PRIVATE)

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val _session = MutableStateFlow<AccountSession?>(loadActiveSession())
    val session: StateFlow<AccountSession?> = _session.asStateFlow()

    private val _tasks = MutableStateFlow<List<Task>>(emptyList())
    val tasks: StateFlow<List<Task>> = _tasks.asStateFlow()

    private val _categories = MutableStateFlow<List<Category>>(emptyList())
    val categories: StateFlow<List<Category>> = _categories.asStateFlow()

    private val _widgets = MutableStateFlow<List<WidgetConfig>>(emptyList())
    val widgets: StateFlow<List<WidgetConfig>> = _widgets.asStateFlow()

    private val _history = MutableStateFlow<List<TaskHistoryEntry>>(emptyList())
    val history: StateFlow<List<TaskHistoryEntry>> = _history.asStateFlow()

    private val _themeMode = MutableStateFlow(loadThemeMode())
    val themeMode: StateFlow<ThemeMode> = _themeMode.asStateFlow()

    private val firestoreListeners = mutableListOf<ListenerRegistration>()

    init {
        _session.value?.let { loadUserNamespace(it) }
    }

    /**
     * Input: None.
     * Output: True when Firebase was initialized via google-services.json.
     * Goal: Allow seamless cloud Firestore sync when Firebase project is attached, while remaining 100% usable offline.
     */
    fun isFirebaseAvailable(): Boolean = FirebaseApp.getApps(context).isNotEmpty()

    /**
     * Input: email - User Google email, displayName - User display name, uidOverride - Optional Firebase UID.
     * Output: Activated AccountSession.
     * Goal: Sign in an account and strictly isolate all tasks, categories, widgets, and history under its UID.
     */
    fun signIn(email: String, displayName: String, uidOverride: String? = null): AccountSession {
        val cleanEmail = email.trim().lowercase()
        val uid = uidOverride ?: "acct_${cleanEmail.replace(Regex("[^a-z0-9]"), "_")}"
        val nextSession = AccountSession(
            uid = uid,
            email = cleanEmail,
            displayName = displayName.trim().ifEmpty { cleanEmail.substringBefore("@") },
            isFirebaseBacked = isFirebaseAvailable()
        )
        prefs.edit().putString("active_session", json.encodeToString(nextSession)).apply()
        _session.value = nextSession
        loadUserNamespace(nextSession)
        return nextSession
    }

    /**
     * Input: None.
     * Output: Unit.
     * Goal: Sign out current account, detach Firestore listeners, and clear active in-memory state cleanly.
     */
    fun signOut() {
        detachFirestoreListeners()
        prefs.edit().remove("active_session").apply()
        _session.value = null
        _tasks.value = emptyList()
        _categories.value = emptyList()
        _widgets.value = emptyList()
        _history.value = emptyList()
    }

    /**
     * Input: mode - Selected ThemeMode.
     * Output: Unit.
     * Goal: Persist and apply Light/Dark/System theme preference.
     */
    fun setThemeMode(mode: ThemeMode) {
        prefs.edit().putString("theme_mode", mode.name).apply()
        _themeMode.value = mode
    }

    /**
     * Input: task - New or edited task.
     * Output: Normalized saved Task.
     * Goal: Save task into the active user's namespace and mirror to Firestore if available.
     */
    fun saveTask(task: Task): Task {
        val activeSession = _session.value ?: return task
        val normalized = normalizeTaskCompletion(task, Instant.now().toString())
        val updated = (_tasks.value.filterNot { it.id == normalized.id } + normalized)
        val sorted = sortTasksSmart(updated)
        _tasks.value = sorted
        writeScopedList(activeSession.uid, "tasks", sorted)
        syncTaskToFirestore(activeSession, normalized)
        return normalized
    }

    /**
     * Input: taskId - Task identifier to complete (supports recurring streaks).
     * Output: Updated Task or null if not found.
     * Goal: Complete a task from UI, notification action, or Glance home-screen widget.
     */
    fun completeTaskById(taskId: String): Task? {
        val activeSession = _session.value ?: return null
        val existing = _tasks.value.firstOrNull { it.id == taskId } ?: return null
        val nowIso = Instant.now().toString()
        val outcome = applyTaskCompletion(existing, nowIso, UUID.randomUUID().toString())

        val nextTasks = sortTasksSmart(_tasks.value.map { if (it.id == taskId) outcome.updatedTask else it })
        val nextHistory = listOf(outcome.historyEntry) + _history.value
        _tasks.value = nextTasks
        _history.value = nextHistory
        writeScopedList(activeSession.uid, "tasks", nextTasks)
        writeScopedList(activeSession.uid, "history", nextHistory)
        syncTaskToFirestore(activeSession, outcome.updatedTask)
        return outcome.updatedTask
    }

    /**
     * Input: taskId - Task identifier to delete.
     * Output: Unit.
     * Goal: Permanently remove a task from active account storage and Firestore.
     */
    fun deleteTask(taskId: String) {
        val activeSession = _session.value ?: return
        val remaining = _tasks.value.filterNot { it.id == taskId }
        _tasks.value = remaining
        writeScopedList(activeSession.uid, "tasks", remaining)
        if (activeSession.isFirebaseBacked) {
            runCatching {
                FirebaseFirestore.getInstance()
                    .collection("users").document(activeSession.uid)
                    .collection("tasks").document(taskId)
                    .delete()
            }
        }
    }

    /**
     * Input: category - Category to create or update.
     * Output: Saved Category.
     * Goal: Persist a user category sorted by display order.
     */
    fun saveCategory(category: Category): Category {
        val activeSession = _session.value ?: return category
        val updated = (_categories.value.filterNot { it.id == category.id } + category).sortedBy { it.order }
        _categories.value = updated
        writeScopedList(activeSession.uid, "categories", updated)
        if (activeSession.isFirebaseBacked) {
            runCatching {
                FirebaseFirestore.getInstance()
                    .collection("users").document(activeSession.uid)
                    .collection("categories").document(category.id)
                    .set(category)
            }
        }
        return category
    }

    /**
     * Input: categoryId - Target category ID.
     * Output: Unit.
     * Goal: Delete category and cleanly detach any tasks referencing it.
     */
    fun deleteCategory(categoryId: String) {
        val activeSession = _session.value ?: return
        val remaining = _categories.value.filterNot { it.id == categoryId }
        _categories.value = remaining
        writeScopedList(activeSession.uid, "categories", remaining)

        val nowIso = Instant.now().toString()
        val detachedTasks = _tasks.value.map {
            if (it.categoryId == categoryId) it.copy(categoryId = null, updatedAt = nowIso) else it
        }
        _tasks.value = detachedTasks
        writeScopedList(activeSession.uid, "tasks", detachedTasks)
    }

    /**
     * Input: config - WidgetConfig to persist.
     * Output: Saved WidgetConfig.
     * Goal: Save a multi-widget configuration (used by both Android Home Screen Glance widgets and in-app preview).
     */
    fun saveWidgetConfig(config: WidgetConfig): WidgetConfig {
        val activeSession = _session.value ?: return config
        val updated = _widgets.value.filterNot { it.id == config.id } + config
        _widgets.value = updated
        writeScopedList(activeSession.uid, "widgets", updated)
        return config
    }

    /**
     * Input: widgetId - WidgetConfig identifier.
     * Output: Unit.
     * Goal: Delete a saved widget configuration.
     */
    fun deleteWidgetConfig(widgetId: String) {
        val activeSession = _session.value ?: return
        val remaining = _widgets.value.filterNot { it.id == widgetId }
        _widgets.value = remaining
        writeScopedList(activeSession.uid, "widgets", remaining)
    }

    /**
     * Input: appWidgetId - Android AppWidgetManager widget instance ID.
     * Output: Matching WidgetConfig for this home-screen widget, or a sensible default config.
     * Goal: Support multiple independent Glance widgets on the Pixel 9a home screen.
     */
    fun getWidgetConfigForAppWidgetId(appWidgetId: Int): WidgetConfig {
        val matched = _widgets.value.firstOrNull { it.androidAppWidgetId == appWidgetId }
        if (matched != null) return matched
        val nowIso = Instant.now().toString()
        return WidgetConfig(
            id = "android_widget_$appWidgetId",
            name = "TasKing",
            groupBy = WidgetGroupBy.urgency,
            androidAppWidgetId = appWidgetId,
            createdAt = nowIso,
            updatedAt = nowIso
        )
    }

    private fun loadUserNamespace(account: AccountSession) {
        detachFirestoreListeners()
        _tasks.value = sortTasksSmart(readScopedList(account.uid, "tasks"))
        _categories.value = readScopedList<Category>(account.uid, "categories").sortedBy { it.order }
        _widgets.value = readScopedList(account.uid, "widgets")
        _history.value = readScopedList(account.uid, "history")

        if (account.isFirebaseBacked) {
            attachFirestoreSync(account.uid)
        }
    }

    private fun attachFirestoreSync(uid: String) {
        runCatching {
            val db = FirebaseFirestore.getInstance()
            val taskReg = db.collection("users").document(uid).collection("tasks")
                .addSnapshotListener { snap, _ ->
                    if (snap != null) {
                        val remoteTasks = snap.documents.mapNotNull { doc ->
                            runCatching {
                                json.decodeFromString<Task>(json.encodeToString(doc.data?.mapValues { it.value?.toString() } ?: emptyMap()))
                            }.getOrNull()
                        }
                        if (remoteTasks.isNotEmpty()) {
                            val sorted = sortTasksSmart(remoteTasks)
                            _tasks.value = sorted
                            writeScopedList(uid, "tasks", sorted)
                        }
                    }
                }
            firestoreListeners.add(taskReg)
        }
    }

    private fun syncTaskToFirestore(account: AccountSession, task: Task) {
        if (!account.isFirebaseBacked) return
        runCatching {
            FirebaseFirestore.getInstance()
                .collection("users").document(account.uid)
                .collection("tasks").document(task.id)
                .set(task)
        }
    }

    private fun detachFirestoreListeners() {
        firestoreListeners.forEach { it.remove() }
        firestoreListeners.clear()
    }

    private fun loadActiveSession(): AccountSession? {
        val raw = prefs.getString("active_session", null) ?: return null
        return runCatching { json.decodeFromString<AccountSession>(raw) }.getOrNull()
    }

    private fun loadThemeMode(): ThemeMode {
        val raw = prefs.getString("theme_mode", ThemeMode.system.name)
        return runCatching { ThemeMode.valueOf(raw ?: ThemeMode.system.name) }.getOrDefault(ThemeMode.system)
    }

    private inline fun <reified T> readScopedList(uid: String, key: String): List<T> {
        val raw = prefs.getString("${uid}:$key", null) ?: return emptyList()
        return runCatching { json.decodeFromString<List<T>>(raw) }.getOrDefault(emptyList())
    }

    private inline fun <reified T> writeScopedList(uid: String, key: String, items: List<T>) {
        prefs.edit().putString("${uid}:$key", json.encodeToString(items)).apply()
    }
}
