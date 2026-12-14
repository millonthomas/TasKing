package com.tasking.app.data.repository

import android.content.Context
import android.content.SharedPreferences
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.PersistentCacheSettings
import com.tasking.app.domain.logic.applyTaskCompletion
import com.tasking.app.domain.logic.normalizeTaskCompletion
import com.tasking.app.domain.logic.sortTasksSmart
import com.tasking.app.domain.model.Category
import com.tasking.app.domain.model.Task
import com.tasking.app.domain.model.TaskHistoryEntry
import com.tasking.app.domain.model.WidgetConfig
import com.tasking.app.domain.model.WidgetGroupBy
import com.tasking.app.ui.theme.ThemeMode
import com.tasking.app.widget.TasKingGlanceWidget
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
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
    val isFirebaseBacked: Boolean = true
)

/**
 * Account-isolated reactive store backed by real Firebase Authentication + Cloud Firestore (offline-first)
 * with a fast JSON cache mirror for immediate Glance home-screen widget rendering.
 */
class TasKingStore(private val context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("tasking_secure_store_v2", Context.MODE_PRIVATE)

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val _session = MutableStateFlow<AccountSession?>(null)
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

    private val _syncError = MutableStateFlow<String?>(null)
    val syncError: StateFlow<String?> = _syncError.asStateFlow()

    private val firestoreListeners = mutableListOf<ListenerRegistration>()
    private var authStateListener: FirebaseAuth.AuthStateListener? = null

    init {
        configureOfflineFirestore()
        attachFirebaseAuthListener()
    }

    /**
     * Input: None.
     * Output: True when Firebase is initialized via google-services.json.
     * Goal: Verify Firebase availability before accessing FirebaseAuth or Firestore.
     */
    fun isFirebaseAvailable(): Boolean = FirebaseApp.getApps(context).isNotEmpty()

    /**
     * Input: firebaseUser - Authenticated Google user from Firebase Auth.
     * Output: Activated AccountSession bound to the real Firebase UID.
     * Goal: Synchronize the store immediately after native Google Sign-In completes.
     */
    fun onFirebaseUserSignedIn(firebaseUser: FirebaseUser): AccountSession {
        val account = AccountSession(
            uid = firebaseUser.uid,
            email = firebaseUser.email.orEmpty(),
            displayName = firebaseUser.displayName ?: firebaseUser.email?.substringBefore("@") ?: "Utilisateur Google",
            isFirebaseBacked = true
        )
        prefs.edit().putString("active_uid", account.uid).apply()
        _session.value = account
        _syncError.value = null
        loadUserNamespace(account)
        return account
    }

    /**
     * Input: None.
     * Output: Unit.
     * Goal: Detach Firestore listeners and clear in-memory data when the user signs out.
     */
    fun clearSession() {
        detachFirestoreListeners()
        prefs.edit().remove("active_uid").apply()
        _session.value = null
        _tasks.value = emptyList()
        _categories.value = emptyList()
        _widgets.value = emptyList()
        _history.value = emptyList()
        _syncError.value = null
    }

    /**
     * Input: mode - Selected ThemeMode.
     * Output: Unit.
     * Goal: Persist Light/Dark/System theme preference.
     */
    fun setThemeMode(mode: ThemeMode) {
        prefs.edit().putString("theme_mode", mode.name).apply()
        _themeMode.value = mode
    }

    /**
     * Input: task - New or updated Task.
     * Output: Normalized Task written to local cache and real Firestore `/users/{uid}/tasks/{id}`.
     * Goal: Synchronize every task creation/edit seamlessly between Android and Web.
     */
    fun saveTask(task: Task): Task {
        val active = _session.value ?: return task
        val normalized = normalizeTaskCompletion(task, Instant.now().toString())
        val sorted = sortTasksSmart(_tasks.value.filterNot { it.id == normalized.id } + normalized)
        _tasks.value = sorted
        writeScopedList(active.uid, "tasks", sorted)

        if (active.isFirebaseBacked) {
            FirebaseFirestore.getInstance()
                .collection("users").document(active.uid)
                .collection("tasks").document(normalized.id)
                .set(FirestoreMapper.taskToMap(normalized))
                .addOnFailureListener { err ->
                    _syncError.value = "Erreur Firestore (tâche) : ${err.localizedMessage}"
                }
        }
        return normalized
    }

    /**
     * Input: taskId - Task identifier to complete.
     * Output: Completed/cycled Task or null.
     * Goal: Complete a task atomically in Firestore (with history log & streak bump) and refresh widgets.
     */
    fun completeTaskById(taskId: String): Task? {
        val active = _session.value ?: return null
        val existing = _tasks.value.firstOrNull { it.id == taskId } ?: return null
        val nowIso = Instant.now().toString()
        val outcome = applyTaskCompletion(existing, nowIso, UUID.randomUUID().toString())

        val nextTasks = sortTasksSmart(_tasks.value.map { if (it.id == taskId) outcome.updatedTask else it })
        val nextHistory = listOf(outcome.historyEntry) + _history.value
        _tasks.value = nextTasks
        _history.value = nextHistory
        writeScopedList(active.uid, "tasks", nextTasks)
        writeScopedList(active.uid, "history", nextHistory)

        if (active.isFirebaseBacked) {
            val db = FirebaseFirestore.getInstance()
            val batch = db.batch()
            val taskRef = db.collection("users").document(active.uid).collection("tasks").document(taskId)
            val histRef = db.collection("users").document(active.uid).collection("taskHistory").document(outcome.historyEntry.id)
            batch.set(taskRef, FirestoreMapper.taskToMap(outcome.updatedTask))
            batch.set(histRef, FirestoreMapper.historyToMap(outcome.historyEntry))
            batch.commit().addOnFailureListener { err ->
                _syncError.value = "Erreur Firestore (complétion) : ${err.localizedMessage}"
            }
        }
        return outcome.updatedTask
    }

    /**
     * Input: taskId - Task identifier to delete.
     * Output: Unit.
     * Goal: Permanently delete a task from Firestore and local mirror.
     */
    fun deleteTask(taskId: String) {
        val active = _session.value ?: return
        val remaining = _tasks.value.filterNot { it.id == taskId }
        _tasks.value = remaining
        writeScopedList(active.uid, "tasks", remaining)

        if (active.isFirebaseBacked) {
            FirebaseFirestore.getInstance()
                .collection("users").document(active.uid)
                .collection("tasks").document(taskId)
                .delete()
                .addOnFailureListener { err ->
                    _syncError.value = "Erreur Firestore (suppression) : ${err.localizedMessage}"
                }
        }
    }

    /**
     * Input: category - Category to create or update.
     * Output: Saved Category synced to Firestore `/users/{uid}/categories/{id}`.
     * Goal: Keep categories synchronized between Android and Web.
     */
    fun saveCategory(category: Category): Category {
        val active = _session.value ?: return category
        val updated = (_categories.value.filterNot { it.id == category.id } + category).sortedBy { it.order }
        _categories.value = updated
        writeScopedList(active.uid, "categories", updated)

        if (active.isFirebaseBacked) {
            FirebaseFirestore.getInstance()
                .collection("users").document(active.uid)
                .collection("categories").document(category.id)
                .set(FirestoreMapper.categoryToMap(category))
                .addOnFailureListener { err ->
                    _syncError.value = "Erreur Firestore (catégorie) : ${err.localizedMessage}"
                }
        }
        return category
    }

    /**
     * Input: categoryId - Category ID to delete.
     * Output: Unit.
     * Goal: Delete category and detach affected tasks atomically in Firestore.
     */
    fun deleteCategory(categoryId: String) {
        val active = _session.value ?: return
        val remaining = _categories.value.filterNot { it.id == categoryId }
        _categories.value = remaining
        writeScopedList(active.uid, "categories", remaining)

        val nowIso = Instant.now().toString()
        val affected = _tasks.value.filter { it.categoryId == categoryId }
        val detachedTasks = _tasks.value.map {
            if (it.categoryId == categoryId) it.copy(categoryId = null, updatedAt = nowIso) else it
        }
        _tasks.value = detachedTasks
        writeScopedList(active.uid, "tasks", detachedTasks)

        if (active.isFirebaseBacked) {
            val db = FirebaseFirestore.getInstance()
            val batch = db.batch()
            for (task in affected) {
                val updatedTask = task.copy(categoryId = null, updatedAt = nowIso)
                batch.set(
                    db.collection("users").document(active.uid).collection("tasks").document(task.id),
                    FirestoreMapper.taskToMap(updatedTask)
                )
            }
            batch.delete(
                db.collection("users").document(active.uid).collection("categories").document(categoryId)
            )
            batch.commit()
        }
    }

    /**
     * Input: config - WidgetConfig to persist.
     * Output: Saved WidgetConfig synced to Firestore `/users/{uid}/widgetConfigs/{id}`.
     * Goal: Sync widget configurations between Android Glance widgets and Web dashboard.
     */
    fun saveWidgetConfig(config: WidgetConfig): WidgetConfig {
        val active = _session.value ?: return config
        val updated = _widgets.value.filterNot { it.id == config.id } + config
        _widgets.value = updated
        writeScopedList(active.uid, "widgets", updated)

        if (active.isFirebaseBacked) {
            FirebaseFirestore.getInstance()
                .collection("users").document(active.uid)
                .collection("widgetConfigs").document(config.id)
                .set(FirestoreMapper.widgetToMap(config))
        }
        return config
    }

    /**
     * Input: widgetId - WidgetConfig identifier.
     * Output: Unit.
     * Goal: Delete widget config from Firestore and local mirror.
     */
    fun deleteWidgetConfig(widgetId: String) {
        val active = _session.value ?: return
        val remaining = _widgets.value.filterNot { it.id == widgetId }
        _widgets.value = remaining
        writeScopedList(active.uid, "widgets", remaining)

        if (active.isFirebaseBacked) {
            FirebaseFirestore.getInstance()
                .collection("users").document(active.uid)
                .collection("widgetConfigs").document(widgetId)
                .delete()
        }
    }

    /**
     * Input: appWidgetId - Android AppWidgetManager instance ID.
     * Output: Matching WidgetConfig or default config for this home-screen widget.
     * Goal: Support multiple independent Glance home-screen widgets per account.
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

    private fun configureOfflineFirestore() {
        if (!isFirebaseAvailable()) return
        runCatching {
            val db = FirebaseFirestore.getInstance()
            val settings = FirebaseFirestoreSettings.Builder()
                .setLocalCacheSettings(PersistentCacheSettings.newBuilder().build())
                .build()
            db.firestoreSettings = settings
        }
    }

    private fun attachFirebaseAuthListener() {
        if (!isFirebaseAvailable()) return
        val auth = FirebaseAuth.getInstance()
        val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
            val currentUser = firebaseAuth.currentUser
            if (currentUser != null) {
                if (_session.value?.uid != currentUser.uid) {
                    onFirebaseUserSignedIn(currentUser)
                }
            } else if (_session.value != null) {
                clearSession()
            }
        }
        authStateListener = listener
        auth.addAuthStateListener(listener)
        auth.currentUser?.let { onFirebaseUserSignedIn(it) }
    }

    private fun loadUserNamespace(account: AccountSession) {
        detachFirestoreListeners()
        _tasks.value = sortTasksSmart(readScopedList(account.uid, "tasks"))
        _categories.value = readScopedList<Category>(account.uid, "categories").sortedBy { it.order }
        _widgets.value = readScopedList(account.uid, "widgets")
        _history.value = readScopedList(account.uid, "history")

        if (account.isFirebaseBacked) {
            attachFirestoreRealtimeSync(account.uid)
        }
    }

    private fun attachFirestoreRealtimeSync(uid: String) {
        val db = FirebaseFirestore.getInstance()
        val userDoc = db.collection("users").document(uid)

        val taskReg = userDoc.collection("tasks").addSnapshotListener { snap, err ->
            if (err != null) {
                _syncError.value = "Sync tâches : ${err.localizedMessage}"
                return@addSnapshotListener
            }
            if (snap != null) {
                val remoteTasks = snap.documents.mapNotNull { doc ->
                    doc.data?.let { FirestoreMapper.taskFromMap(doc.id, it) }
                }
                val sorted = sortTasksSmart(remoteTasks)
                _tasks.value = sorted
                writeScopedList(uid, "tasks", sorted)
                _syncError.value = null
                refreshWidgetsAsync()
            }
        }

        val catReg = userDoc.collection("categories").addSnapshotListener { snap, err ->
            if (err != null || snap == null) return@addSnapshotListener
            val remoteCategories = snap.documents
                .mapNotNull { doc -> doc.data?.let { FirestoreMapper.categoryFromMap(doc.id, it) } }
                .sortedBy { it.order }
            _categories.value = remoteCategories
            writeScopedList(uid, "categories", remoteCategories)
            refreshWidgetsAsync()
        }

        val widgetReg = userDoc.collection("widgetConfigs").addSnapshotListener { snap, err ->
            if (err != null || snap == null) return@addSnapshotListener
            val remoteWidgets = snap.documents.mapNotNull { doc ->
                doc.data?.let { FirestoreMapper.widgetFromMap(doc.id, it) }
            }
            _widgets.value = remoteWidgets
            writeScopedList(uid, "widgets", remoteWidgets)
            refreshWidgetsAsync()
        }

        val histReg = userDoc.collection("taskHistory").addSnapshotListener { snap, err ->
            if (err != null || snap == null) return@addSnapshotListener
            val remoteHistory = snap.documents
                .mapNotNull { doc -> doc.data?.let { FirestoreMapper.historyFromMap(doc.id, it) } }
                .sortedByDescending { it.completedAt }
            _history.value = remoteHistory
            writeScopedList(uid, "history", remoteHistory)
        }

        firestoreListeners.addAll(listOf(taskReg, catReg, widgetReg, histReg))
    }

    private fun refreshWidgetsAsync() {
        CoroutineScope(Dispatchers.IO).launch {
            runCatching { TasKingGlanceWidget.refreshAll(context) }
        }
    }

    private fun detachFirestoreListeners() {
        firestoreListeners.forEach { it.remove() }
        firestoreListeners.clear()
    }

    private fun loadThemeMode(): ThemeMode {
        val raw = prefs.getString("theme_mode", ThemeMode.system.name)
        return runCatching { ThemeMode.valueOf(raw ?: ThemeMode.system.name) }.getOrDefault(ThemeMode.system)
    }

    private inline fun <reified T> readScopedList(uid: String, key: String): List<T> {
        val raw = prefs.getString("$uid:$key", null) ?: return emptyList()
        return runCatching { json.decodeFromString<List<T>>(raw) }.getOrDefault(emptyList())
    }

    private inline fun <reified T> writeScopedList(uid: String, key: String, items: List<T>) {
        prefs.edit().putString("$uid:$key", json.encodeToString(items)).apply()
    }
}
