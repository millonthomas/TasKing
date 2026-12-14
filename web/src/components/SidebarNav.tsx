import type { Category } from '@tasking/shared';
import {
  Archive,
  Calendar,
  CalendarClock,
  Crown,
  FolderPlus,
  LayoutGrid,
  ListTodo,
  LogOut,
  Plus,
  Settings
} from 'lucide-react';
import type { AppUser } from '../auth/AuthContext';

export type ActiveNavTab = 'all' | 'today' | 'calendar' | 'widgets' | 'archive' | 'settings';

interface SidebarNavProps {
  user: AppUser;
  activeTab: ActiveNavTab;
  selectedCategoryId: string | null;
  categories: Category[];
  onSelectTab: (tab: ActiveNavTab) => void;
  onSelectCategory: (categoryId: string | null) => void;
  onOpenNewTask: () => void;
  onOpenCategoriesModal: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveNavTab; label: string; icon: typeof ListTodo }> = [
  { id: 'today', label: "Aujourd'hui & Semaine", icon: CalendarClock },
  { id: 'all', label: 'Toutes les tâches', icon: ListTodo },
  { id: 'calendar', label: 'Calendrier', icon: Calendar },
  { id: 'widgets', label: 'Mes Widgets', icon: LayoutGrid },
  { id: 'archive', label: 'Archives & Streaks', icon: Archive },
  { id: 'settings', label: 'Paramètres & API', icon: Settings }
];

/**
 * Input: SidebarNavProps with active navigation state, categories, and action callbacks.
 * Output: Desktop sidebar navigation matching the unified TasKing Design System.
 * Goal: Allow instant switching across views, category filters, quick task creation, and account sign-out.
 */
export function SidebarNav({
  user,
  activeTab,
  selectedCategoryId,
  categories,
  onSelectTab,
  onSelectCategory,
  onOpenNewTask,
  onOpenCategoriesModal,
  onLogout
}: SidebarNavProps) {
  return (
    <aside className="w-full md:w-72 shrink-0 bg-white dark:bg-[#111827] border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between p-4 gap-6">
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-md shadow-indigo-600/20">
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900 dark:text-white block leading-tight">
                TasKing
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Web & Android Sync
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tâche</span>
          </button>
        </div>

        <nav className="space-y-1" aria-label="Navigation principale">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id && selectedCategoryId === null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectCategory(null);
                  onSelectTab(item.id);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between px-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Catégories
            </span>
            <button
              type="button"
              onClick={onOpenCategoriesModal}
              title="Gérer les catégories"
              className="p-1 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
            {categories.length === 0 ? (
              <p className="text-xs text-slate-400 px-2 py-1">Aucune catégorie créée</p>
            ) : (
              categories.map((category) => {
                const isSelected = activeTab === 'all' && selectedCategoryId === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => {
                      onSelectTab('all');
                      onSelectCategory(isSelected ? null : category.id);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 dark:bg-slate-800 font-semibold text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: category.color }}
                    />
                    <span className="truncate">{category.name}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {user.displayName}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title="Se déconnecter"
          aria-label="Se déconnecter"
          className="p-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
