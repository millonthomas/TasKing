import type { Category, Task, TaskHistoryEntry, WidgetConfig } from '@tasking/shared';
import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AuthScreen } from './components/AuthScreen';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import { SidebarNav, type ActiveNavTab } from './components/SidebarNav';
import { TaskEditorModal } from './components/TaskEditorModal';
import { WidgetConfigModal } from './components/WidgetConfigModal';
import { useTheme } from './hooks/useTheme';
import { removeCategory, saveCategory, subscribeToCategories } from './services/categoryRepository';
import {
  completeTaskWithHistory,
  removeTask,
  saveTask,
  subscribeToTaskHistory,
  subscribeToTasks
} from './services/taskRepository';
import {
  removeWidgetConfig,
  saveWidgetConfig,
  subscribeToWidgets
} from './services/widgetRepository';
import {
  deleteCalendarEventInBrowser,
  syncSingleTaskInBrowser
} from './services/googleCalendarBrowserSync';
import { AllTasksView } from './views/AllTasksView';
import { ArchiveView } from './views/ArchiveView';
import { CalendarView } from './views/CalendarView';
import { SettingsView } from './views/SettingsView';
import { TodayWeekView } from './views/TodayWeekView';
import { WidgetsView } from './views/WidgetsView';

/**
 * Input: None (consumes AuthContext and repository subscriptions).
 * Output: Authenticated TasKing workspace shell coordinating all 6 views and modals.
 * Goal: Keep all user data strictly scoped to the signed-in Google account with real-time updates.
 */
function AuthenticatedWorkspace() {
  const { user, googleAccessToken, logout } = useAuth();
  const { preference: themePreference, setPreference: setThemePreference } = useTheme();

  const [activeTab, setActiveTab] = useState<ActiveNavTab>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [widgets, setWidgets] = useState<WidgetConfig[]>([]);
  const [history, setHistory] = useState<TaskHistoryEntry[]>([]);

  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingWidget, setEditingWidget] = useState<WidgetConfig | null>(null);
  const [isWidgetModalOpen, setIsWidgetModalOpen] = useState(false);

  useEffect(() => {
    setActiveTab('all');
    setSelectedCategoryId(null);
    if (!user) {
      setTasks([]);
      setCategories([]);
      setWidgets([]);
      setHistory([]);
      return undefined;
    }
    const unsubTasks = subscribeToTasks(user.uid, setTasks);
    const unsubCategories = subscribeToCategories(user.uid, setCategories);
    const unsubWidgets = subscribeToWidgets(user.uid, setWidgets);
    const unsubHistory = subscribeToTaskHistory(user.uid, setHistory);
    return () => {
      unsubTasks();
      unsubCategories();
      unsubWidgets();
      unsubHistory();
    };
  }, [user]);

  if (!user) {
    return <AuthScreen />;
  }

  async function handleSaveAndMirrorTask(taskPayload: Task) {
    if (!user) return;
    const saved = await saveTask(user.uid, taskPayload);
    if (googleAccessToken) {
      void syncSingleTaskInBrowser(user.uid, saved, googleAccessToken).catch(() => undefined);
    }
  }

  async function handleDeleteAndMirrorTask(task: Task) {
    if (!user) return;
    await removeTask(user.uid, task.id);
    if (googleAccessToken && task.calendarEventId) {
      void deleteCalendarEventInBrowser(
        googleAccessToken,
        task.calendarId ?? 'primary',
        task.calendarEventId
      ).catch(() => undefined);
    }
  }

  async function handleComplete(task: Task) {
    if (!user) return;
    if (task.isCompleted && !task.isRecurring) {
      await handleSaveAndMirrorTask({
        ...task,
        isCompleted: false,
        completionPercentage: 0,
        status: 'todo',
        completedAt: null
      });
      return;
    }
    const updated = await completeTaskWithHistory(user.uid, task);
    if (googleAccessToken) {
      void syncSingleTaskInBrowser(user.uid, updated, googleAccessToken).catch(() => undefined);
    }
  }

  async function handleProgressChange(task: Task, percentage: number) {
    if (!user) return;
    await handleSaveAndMirrorTask({
      ...task,
      autoCompletionFromSubtasks: false,
      completionPercentage: percentage
    });
  }

  async function handleArchiveToggle(task: Task) {
    if (!user) return;
    const isRestoring = task.status === 'archived' || task.isCompleted;
    await handleSaveAndMirrorTask({
      ...task,
      status: isRestoring ? 'todo' : 'archived',
      isCompleted: isRestoring ? false : task.isCompleted,
      completionPercentage: isRestoring && task.completionPercentage === 100 ? 0 : task.completionPercentage
    });
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-50">
      <SidebarNav
        user={user}
        activeTab={activeTab}
        selectedCategoryId={selectedCategoryId}
        categories={categories}
        onSelectTab={setActiveTab}
        onSelectCategory={setSelectedCategoryId}
        onOpenNewTask={() => {
          setEditingTask(null);
          setIsTaskModalOpen(true);
        }}
        onOpenCategoriesModal={() => setIsCategoryModalOpen(true)}
        onLogout={() => void logout()}
      />

      <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full mx-auto">
        {activeTab === 'all' && (
          <AllTasksView
            tasks={tasks}
            categories={categories}
            selectedCategoryId={selectedCategoryId}
            onOpenNewTask={() => {
              setEditingTask(null);
              setIsTaskModalOpen(true);
            }}
            onComplete={(t) => void handleComplete(t)}
            onProgressChange={(t, pct) => void handleProgressChange(t, pct)}
            onEdit={(t) => {
              setEditingTask(t);
              setIsTaskModalOpen(true);
            }}
            onArchiveToggle={(t) => void handleArchiveToggle(t)}
            onDelete={(t) => void handleDeleteAndMirrorTask(t)}
          />
        )}

        {activeTab === 'today' && (
          <TodayWeekView
            tasks={tasks}
            categories={categories}
            onComplete={(t) => void handleComplete(t)}
            onProgressChange={(t, pct) => void handleProgressChange(t, pct)}
            onEdit={(t) => {
              setEditingTask(t);
              setIsTaskModalOpen(true);
            }}
            onArchiveToggle={(t) => void handleArchiveToggle(t)}
            onDelete={(t) => void handleDeleteAndMirrorTask(t)}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            tasks={tasks}
            categories={categories}
            onEditTask={(t) => {
              setEditingTask(t);
              setIsTaskModalOpen(true);
            }}
          />
        )}

        {activeTab === 'widgets' && (
          <WidgetsView
            widgets={widgets}
            tasks={tasks}
            categories={categories}
            onCreateWidget={() => {
              setEditingWidget(null);
              setIsWidgetModalOpen(true);
            }}
            onConfigureWidget={(widget) => {
              setEditingWidget(widget);
              setIsWidgetModalOpen(true);
            }}
            onDeleteWidget={(id) => void removeWidgetConfig(user.uid, id)}
            onComplete={(t) => void handleComplete(t)}
            onProgressChange={(t, pct) => void handleProgressChange(t, pct)}
            onEditTask={(t) => {
              setEditingTask(t);
              setIsTaskModalOpen(true);
            }}
            onArchiveTask={(t) => void handleArchiveToggle(t)}
            onDeleteTask={(t) => void handleDeleteAndMirrorTask(t)}
          />
        )}

        {activeTab === 'archive' && (
          <ArchiveView
            tasks={tasks}
            categories={categories}
            history={history}
            onComplete={(t) => void handleComplete(t)}
            onProgressChange={(t, pct) => void handleProgressChange(t, pct)}
            onEdit={(t) => {
              setEditingTask(t);
              setIsTaskModalOpen(true);
            }}
            onRestore={(t) => void handleArchiveToggle(t)}
            onDelete={(t) => void handleDeleteAndMirrorTask(t)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            uid={user.uid}
            tasks={tasks}
            themePreference={themePreference}
            onThemeChange={setThemePreference}
          />
        )}
      </main>

      {isTaskModalOpen && (
        <TaskEditorModal
          initialTask={editingTask}
          categories={categories}
          onClose={() => setIsTaskModalOpen(false)}
          onSave={handleSaveAndMirrorTask}
        />
      )}

      {isCategoryModalOpen && (
        <CategoryManagerModal
          categories={categories}
          onClose={() => setIsCategoryModalOpen(false)}
          onSaveCategory={async (categoryPayload) => {
            await saveCategory(user.uid, categoryPayload);
          }}
          onDeleteCategory={async (catId) => {
            const affected = tasks.filter((t) => t.categoryId === catId);
            await removeCategory(user.uid, catId, affected, false);
          }}
        />
      )}

      {isWidgetModalOpen && (
        <WidgetConfigModal
          initialWidget={editingWidget}
          categories={categories}
          tasks={tasks}
          onClose={() => setIsWidgetModalOpen(false)}
          onSave={async (widgetPayload) => {
            await saveWidgetConfig(user.uid, widgetPayload);
          }}
        />
      )}
    </div>
  );
}

/**
 * Input: None.
 * Output: Root TasKing Web application wrapped with AuthProvider.
 * Goal: Bootstrap authentication and workspace UI cleanly.
 */
export function App() {
  return (
    <AuthProvider>
      <AuthenticatedWorkspace />
    </AuthProvider>
  );
}
