import type {
  Category,
  CompletionMode,
  RecurrenceFrequency,
  Subtask,
  Task,
  TaskPriority,
  TaskType
} from '@tasking/shared';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { dateTimeLocalToIso, isoToDateTimeLocal } from '../utils/dateFormatters';
import { SubtaskChecklist } from './SubtaskChecklist';

interface TaskEditorModalProps {
  initialTask: Task | null;
  categories: Category[];
  onClose: () => void;
  onSave: (task: Task) => Promise<void>;
}

/**
 * Input: TaskEditorModalProps containing optional existing task, categories, and save/close handlers.
 * Output: Full-featured modal supporting all 3 task types (deadline, scheduled binary/percentage, flexible unique/recurring), subtasks, priority, and reminders.
 * Goal: Provide an intuitive, validated form for creating and editing any TasKing task.
 */
export function TaskEditorModal({
  initialTask,
  categories,
  onClose,
  onSave
}: TaskEditorModalProps) {
  const [title, setTitle] = useState(initialTask?.title ?? '');
  const [description, setDescription] = useState(initialTask?.description ?? '');
  const [type, setType] = useState<TaskType>(initialTask?.type ?? 'deadline');
  const [categoryId, setCategoryId] = useState<string>(initialTask?.categoryId ?? '');
  const [priority, setPriority] = useState<TaskPriority>(initialTask?.priority ?? 'medium');
  const [subtasks, setSubtasks] = useState<Subtask[]>(initialTask?.subtasks ?? []);
  const [autoCompletionFromSubtasks, setAutoCompletionFromSubtasks] = useState(
    initialTask?.autoCompletionFromSubtasks ?? true
  );

  // Deadline fields
  const [deadlineAt, setDeadlineAt] = useState(
    isoToDateTimeLocal(initialTask?.deadlineAt ?? new Date(Date.now() + 86400000).toISOString())
  );
  const [hasDeadlineTime, setHasDeadlineTime] = useState(initialTask?.hasDeadlineTime ?? true);
  const [estimatedDurationMinutes, setEstimatedDurationMinutes] = useState(
    initialTask?.estimatedDurationMinutes ? String(initialTask.estimatedDurationMinutes) : ''
  );

  // Scheduled fields
  const [startAt, setStartAt] = useState(
    isoToDateTimeLocal(initialTask?.startAt ?? new Date(Date.now() + 3600000).toISOString())
  );
  const [endAt, setEndAt] = useState(
    isoToDateTimeLocal(initialTask?.endAt ?? new Date(Date.now() + 7200000).toISOString())
  );
  const [isAllDay, setIsAllDay] = useState(initialTask?.isAllDay ?? false);
  const [completionMode, setCompletionMode] = useState<CompletionMode>(
    initialTask?.completionMode ?? (type === 'deadline' ? 'percentage' : 'binary')
  );
  const [completionPercentage, setCompletionPercentage] = useState(
    initialTask?.completionPercentage ?? 0
  );

  // Flexible fields
  const [isRecurring, setIsRecurring] = useState(initialTask?.isRecurring ?? false);
  const [recurrenceFrequency, setRecurrenceFrequency] = useState<RecurrenceFrequency>(
    initialTask?.recurrenceRule?.frequency ?? 'weekly'
  );
  const [recurrenceInterval, setRecurrenceInterval] = useState(
    String(initialTask?.recurrenceRule?.interval ?? 1)
  );
  const [personalGoalDate, setPersonalGoalDate] = useState(
    isoToDateTimeLocal(initialTask?.personalGoalDate ?? null)
  );
  const [reminderEnabled, setReminderEnabled] = useState(
    initialTask?.reminderConfig?.enabled ?? true
  );
  const [reminderOffsetMinutes, setReminderOffsetMinutes] = useState(
    String(initialTask?.reminderConfig?.offsetMinutesBefore ?? 30)
  );
  const [formError, setFormError] = useState<string | null>(null);

  function handleTypeSwitch(nextType: TaskType) {
    setType(nextType);
    if (nextType === 'deadline') {
      setCompletionMode('percentage');
    } else if (nextType === 'flexible') {
      setCompletionMode('binary');
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Le titre de la tâche est obligatoire.');
      return;
    }

    const deadlineIso = type === 'deadline' ? dateTimeLocalToIso(deadlineAt) : null;
    const startIso = type === 'scheduled' ? dateTimeLocalToIso(startAt) : null;
    const endIso = type === 'scheduled' ? dateTimeLocalToIso(endAt) : null;
    const goalIso = type === 'flexible' ? dateTimeLocalToIso(personalGoalDate) : null;

    if (type === 'deadline' && !deadlineIso) {
      setFormError('Veuillez renseigner une date limite.');
      return;
    }
    if (type === 'scheduled') {
      if (!startIso || !endIso || Date.parse(endIso) <= Date.parse(startIso)) {
        setFormError('La date de fin doit être strictement postérieure à la date de début.');
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const durationNum = estimatedDurationMinutes.trim() ? Number(estimatedDurationMinutes) : null;

    const payload: Task = {
      id: initialTask?.id ?? crypto.randomUUID(),
      title: title.trim(),
      description: description.trim(),
      type,
      categoryId: categoryId || null,
      priority,
      status: initialTask?.status ?? 'todo',
      subtasks,
      autoCompletionFromSubtasks,
      deadlineAt: deadlineIso,
      hasDeadlineTime,
      estimatedDurationMinutes: durationNum && durationNum > 0 ? Math.round(durationNum) : null,
      startAt: startIso,
      endAt: endIso,
      isAllDay,
      completionMode: type === 'deadline' ? 'percentage' : type === 'flexible' ? 'binary' : completionMode,
      completionPercentage,
      isCompleted: initialTask?.isCompleted ?? false,
      isRecurring: type === 'flexible' ? isRecurring : false,
      recurrenceRule:
        type === 'flexible' && isRecurring
          ? {
              frequency: recurrenceFrequency,
              interval: Math.max(1, Number(recurrenceInterval) || 1)
            }
          : null,
      personalGoalDate: goalIso,
      streakCount: initialTask?.streakCount ?? 0,
      bestStreak: initialTask?.bestStreak ?? 0,
      reminderConfig: reminderEnabled
        ? {
            enabled: true,
            offsetMinutesBefore: Math.max(0, Number(reminderOffsetMinutes) || 0),
            snoozedUntil: initialTask?.reminderConfig?.snoozedUntil ?? null
          }
        : null,
      calendarEventId: initialTask?.calendarEventId ?? null,
      calendarId: initialTask?.calendarId ?? null,
      calendarSyncStatus: initialTask?.calendarSyncStatus ?? 'pending',
      calendarEtag: initialTask?.calendarEtag ?? null,
      lastSyncSource: 'app',
      createdAt: initialTask?.createdAt ?? nowIso,
      updatedAt: nowIso,
      completedAt: initialTask?.completedAt ?? null,
      lastCompletedAt: initialTask?.lastCompletedAt ?? null
    };

    await onSave(payload);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {initialTask ? 'Modifier la tâche' : 'Nouvelle tâche'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(event) => void handleSubmit(event)} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {formError && (
            <div className="text-sm text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-3">
              {formError}
            </div>
          )}

          {/* Type selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['deadline', 'À deadline'],
                ['scheduled', 'À date'],
                ['flexible', 'Unique / Récurrente']
              ] as Array<[TaskType, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => handleTypeSwitch(value)}
                className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                  type === value
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Titre *</span>
              <input
                type="text"
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Ex. Rendre le dossier client..."
                className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Description</span>
              <textarea
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Notes, liens, contexte..."
                className="mt-1 w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Catégorie</span>
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
              >
                <option value="">Sans catégorie</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Priorité</span>
              <select
                value={priority}
                onChange={(event) => setPriority(event.target.value as TaskPriority)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm"
              >
                <option value="low">Basse</option>
                <option value="medium">Moyenne</option>
                <option value="high">Haute</option>
                <option value="urgent">Urgente</option>
              </select>
            </label>
          </div>

          {/* Conditional Type Fields */}
          {type === 'deadline' && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Date limite maximale *
                  </span>
                  <input
                    type="datetime-local"
                    required
                    value={deadlineAt}
                    onChange={(event) => setDeadlineAt(event.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Durée estimée (minutes, optionnel)
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={estimatedDurationMinutes}
                    onChange={(event) => setEstimatedDurationMinutes(event.target.value)}
                    placeholder="Ex. 90"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={hasDeadlineTime}
                    onChange={(event) => setHasDeadlineTime(event.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <span>Inclure l&apos;heure exacte dans Google Calendar</span>
                </label>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-300">Avancement :</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={completionPercentage}
                    onChange={(event) => setCompletionPercentage(Number(event.target.value))}
                    className="accent-indigo-600"
                  />
                  <span className="font-semibold w-8">{completionPercentage}%</span>
                </div>
              </div>
            </div>
          )}

          {type === 'scheduled' && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Début *</span>
                  <input
                    type="datetime-local"
                    required
                    value={startAt}
                    onChange={(event) => setStartAt(event.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Fin *</span>
                  <input
                    type="datetime-local"
                    required
                    value={endAt}
                    onChange={(event) => setEndAt(event.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={isAllDay}
                    onChange={(event) => setIsAllDay(event.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <span>Journée(s) / semaine(s) entière(s)</span>
                </label>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-300">Mode de complétion :</span>
                  <select
                    value={completionMode}
                    onChange={(event) => setCompletionMode(event.target.value as CompletionMode)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="binary">Binaire (Fait / Non fait)</option>
                    <option value="percentage">Progression (0 à 100 %)</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {type === 'flexible' && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(event) => setIsRecurring(event.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <span>Tâche récurrente (avec suivi de série / streak)</span>
                </label>
              </div>

              {isRecurring && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Fréquence</span>
                    <select
                      value={recurrenceFrequency}
                      onChange={(event) => setRecurrenceFrequency(event.target.value as RecurrenceFrequency)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    >
                      <option value="daily">Quotidienne</option>
                      <option value="weekly">Hebdomadaire</option>
                      <option value="monthly">Mensuelle</option>
                      <option value="custom_days">Intervalle (jours)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Tous les</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={recurrenceInterval}
                      onChange={(event) => setRecurrenceInterval(event.target.value)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </label>
                </div>
              )}

              <label className="block">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Date d&apos;objectif personnel (optionnel)
                </span>
                <input
                  type="datetime-local"
                  value={personalGoalDate}
                  onChange={(event) => setPersonalGoalDate(event.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </label>
            </div>
          )}

          {/* Subtasks */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Sous-tâches (Checklist)
              </span>
              {(type === 'deadline' || completionMode === 'percentage') && (
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={autoCompletionFromSubtasks}
                    onChange={(event) => setAutoCompletionFromSubtasks(event.target.checked)}
                    className="rounded accent-indigo-600"
                  />
                  <span>Calculer le % automatiquement</span>
                </label>
              )}
            </div>
            <SubtaskChecklist subtasks={subtasks} onChange={setSubtasks} />
          </div>

          {/* Reminders */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(event) => setReminderEnabled(event.target.checked)}
                className="rounded accent-indigo-600"
              />
              <span>Activer un rappel</span>
            </label>
            {reminderEnabled && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Avant (min) :</span>
                <input
                  type="number"
                  min={0}
                  max={43200}
                  value={reminderOffsetMinutes}
                  onChange={(event) => setReminderOffsetMinutes(event.target.value)}
                  className="w-20 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
            >
              {initialTask ? 'Enregistrer' : 'Créer la tâche'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
