import type { Category } from '@tasking/shared';
import { Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CATEGORY_COLOR_PALETTE } from '../config/designTokens';

interface CategoryManagerModalProps {
  categories: Category[];
  onClose: () => void;
  onSaveCategory: (category: Category) => Promise<void>;
  onDeleteCategory: (categoryId: string) => Promise<void>;
}

/**
 * Input: CategoryManagerModalProps with current categories and CRUD callbacks.
 * Output: Modal to create, recolor, and remove task categories.
 * Goal: Enable effortless category organization shared across all views and widgets.
 */
export function CategoryManagerModal({
  categories,
  onClose,
  onSaveCategory,
  onDeleteCategory
}: CategoryManagerModalProps) {
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CATEGORY_COLOR_PALETTE[0]);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    const nowIso = new Date().toISOString();
    await onSaveCategory({
      id: crypto.randomUUID(),
      name: trimmed,
      color,
      icon: 'folder',
      order: categories.length,
      createdAt: nowIso,
      updatedAt: nowIso
    });
    setName('');
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Gérer les catégories</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <form onSubmit={(event) => void handleCreate(event)} className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Nouvelle catégorie (ex. Travail, Études...)"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Créer</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {CATEGORY_COLOR_PALETTE.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={`Couleur ${swatch}`}
                  className={`w-7 h-7 rounded-full transition cursor-pointer ${
                    color === swatch ? 'ring-2 ring-offset-2 ring-indigo-600 dark:ring-offset-slate-900 scale-110' : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {categories.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-4">
                Aucune catégorie pour le moment.
              </p>
            ) : (
              categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: cat.color }} />
                    <span className="text-sm font-medium text-slate-900 dark:text-white">{cat.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onDeleteCategory(cat.id)}
                    aria-label={`Supprimer ${cat.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
