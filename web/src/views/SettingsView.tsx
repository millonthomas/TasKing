import type { ApiKeyMetadata, ApiKeyScope, CalendarConnectionStatus, Task } from '@tasking/shared';
import { CalendarSync, Copy, KeyRound, Moon, RefreshCw, ShieldAlert, Sun, Laptop, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import type { ThemePreference } from '../hooks/useTheme';
import {
  fetchCalendarStatus,
  fetchPersonalApiKeys,
  isCloudFunctionsApiAvailable,
  mintPersonalApiKey,
  revokeApiKeyById,
  triggerCalendarSync
} from '../services/apiClient';

interface SettingsViewProps {
  uid: string;
  tasks: Task[];
  themePreference: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
}

const ALL_SCOPES: ApiKeyScope[] = [
  'tasks:read',
  'tasks:write',
  'categories:read',
  'categories:write',
  'widgets:read',
  'widgets:write'
];

/**
 * Input: SettingsViewProps with user UID, tasks, and theme control callbacks.
 * Output: Settings view for Theme, live Google Calendar bidirectional sync, and Personal API Keys.
 * Goal: Centralize appearance, Google Calendar synchronization, and AI API keys cleanly without 404 errors.
 */
export function SettingsView({ uid, tasks, themePreference, onThemeChange }: SettingsViewProps) {
  const { googleAccessToken, requestGoogleCalendarAccessToken } = useAuth();
  const [apiKeys, setApiKeys] = useState<ApiKeyMetadata[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<ApiKeyScope[]>([
    'tasks:read',
    'tasks:write',
    'categories:read'
  ]);
  const [freshPlaintextKey, setFreshPlaintextKey] = useState<string | null>(null);
  const [calendarStatus, setCalendarStatus] = useState<CalendarConnectionStatus | null>(null);
  const [useDedicatedCalendar, setUseDedicatedCalendar] = useState(true);
  const [bidirectionalSyncEnabled, setBidirectionalSyncEnabled] = useState(true);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudFunctionsLive, setCloudFunctionsLive] = useState<boolean>(false);

  useEffect(() => {
    void isCloudFunctionsApiAvailable().then(setCloudFunctionsLive).catch(() => undefined);
    void fetchPersonalApiKeys(uid).then(setApiKeys).catch(() => undefined);
    void fetchCalendarStatus(Boolean(googleAccessToken))
      .then(setCalendarStatus)
      .catch(() => undefined);
  }, [uid, googleAccessToken]);

  function toggleScope(scope: ApiKeyScope) {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope]
    );
  }

  async function handleCreateKey(event: FormEvent) {
    event.preventDefault();
    if (!newKeyName.trim() || selectedScopes.length === 0) {
      return;
    }
    const created = await mintPersonalApiKey(uid, newKeyName.trim(), selectedScopes, 90);
    setFreshPlaintextKey(created.plaintextKey);
    setApiKeys((prev) => [created.metadata, ...prev]);
    setNewKeyName('');
  }

  async function handleRevokeKey(keyId: string) {
    await revokeApiKeyById(uid, keyId);
    setApiKeys((prev) =>
      prev.map((key) => (key.id === keyId ? { ...key, revokedAt: new Date().toISOString() } : key))
    );
  }

  async function handleManualSync() {
    setIsSyncing(true);
    setSyncError(null);
    setSyncMessage('Synchronisation avec Google Calendar en cours...');
    try {
      const { summary, calendarSummary } = await triggerCalendarSync(
        uid,
        tasks,
        requestGoogleCalendarAccessToken,
        useDedicatedCalendar,
        bidirectionalSyncEnabled
      );
      setCalendarStatus((prev) => ({
        connected: true,
        calendarId: prev?.calendarId ?? null,
        calendarSummary,
        useDedicatedCalendar,
        bidirectionalSyncEnabled,
        lastSyncedAt: summary.syncedAt
      }));
      setSyncMessage(
        `Synchronisé avec « ${calendarSummary} » : ${summary.pushedToCalendar} tâche(s) envoyée(s), ${summary.pulledFromCalendar} mise(s) à jour depuis Calendar, ${summary.deletedFromCalendar} supprimée(s).`
      );
    } catch (err) {
      setSyncMessage(null);
      setSyncError(err instanceof Error ? err.message : 'Erreur de synchronisation Google Calendar.');
    } finally {
      setIsSyncing(false);
    }
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Paramètres, Calendrier & API IA</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Personnalisez l&apos;apparence, la synchronisation Google Calendar et vos clés API pour agents IA.
        </p>
      </div>

      {/* Theme Section */}
      <section className="p-6 rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Apparence (Thème)</h2>
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              ['system', 'Système', Laptop],
              ['light', 'Clair', Sun],
              ['dark', 'Sombre', Moon]
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              onClick={() => onThemeChange(value)}
              className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-semibold transition cursor-pointer ${
                themePreference === value
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Google Calendar Bidirectional Sync */}
      <section className="p-6 rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarSync className="w-5 h-5 text-emerald-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Google Calendar (Bidirectionnel)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Calendrier cible : {calendarStatus?.calendarSummary ?? 'TasKing'} ·{' '}
                {cloudFunctionsLive ? 'Serveur Cloud Functions (AES-256-GCM)' : 'OAuth Google direct sécurisé'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void handleManualSync()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Synchronisation...' : 'Synchroniser maintenant'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={useDedicatedCalendar}
              onChange={(event) => setUseDedicatedCalendar(event.target.checked)}
              className="rounded accent-indigo-600"
            />
            <span>Utiliser un sous-calendrier dédié « TasKing »</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={bidirectionalSyncEnabled}
              onChange={(event) => setBidirectionalSyncEnabled(event.target.checked)}
              className="rounded accent-indigo-600"
            />
            <span>Remonter les modifications depuis Google Calendar</span>
          </label>
        </div>

        {syncMessage && (
          <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 rounded-xl">
            {syncMessage}
          </p>
        )}

        {syncError && (
          <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-3.5 py-2.5 rounded-xl">
            {syncError}
          </p>
        )}
      </section>

      {/* Personal API Keys for AI & External Apps */}
      <section className="p-6 rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Clés API personnelles (Agents IA & Applications tierces)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Contrat OpenAPI 3.1 disponible sur <code className="font-mono">/api/v1/openapi.json</code> · Hachage SHA-256 côté serveur
            </p>
          </div>
        </div>

        {!cloudFunctionsLive && (
          <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-3">
            Note : Les Cloud Functions REST (<code className="font-mono">/api/v1</code>) seront actives pour les agents IA externes dès que le plan Blaze sera activé sur Firebase. Les clés générées ici fonctionnent en prévisualisation locale.
          </div>
        )}

        <form onSubmit={(event) => void handleCreateKey(event)} className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newKeyName}
              onChange={(event) => setNewKeyName(event.target.value)}
              placeholder="Nom de la clé (ex. Assistant Gemini, n8n...)"
              className="flex-1 min-w-52 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
            >
              Générer une clé
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {ALL_SCOPES.map((scope) => {
              const active = selectedScopes.includes(scope);
              return (
                <button
                  key={scope}
                  type="button"
                  onClick={() => toggleScope(scope)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition cursor-pointer ${
                    active
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-500 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {scope}
                </button>
              );
            })}
          </div>
        </form>

        {freshPlaintextKey && (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4" />
              <span>Copiez cette clé maintenant : elle ne sera plus jamais affichée.</span>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs font-mono bg-white dark:bg-slate-950 px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-900 break-all">
                {freshPlaintextKey}
              </code>
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(freshPlaintextKey)}
                aria-label="Copier la clé API"
                className="p-2 rounded-lg bg-amber-600 text-white hover:bg-amber-700 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          {apiKeys.length === 0 ? (
            <p className="text-xs text-slate-400">Aucune clé API générée pour le moment.</p>
          ) : (
            apiKeys.map((key) => (
              <div
                key={key.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {key.name}{' '}
                    <span className="font-mono text-slate-500 font-normal">({key.prefix})</span>
                  </p>
                  <p className="text-slate-500 mt-0.5">
                    Scopes : {key.scopes.join(', ')}
                    {key.revokedAt ? ' · RÉVOQUÉE' : ''}
                  </p>
                </div>

                {!key.revokedAt && (
                  <button
                    type="button"
                    onClick={() => void handleRevokeKey(key.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Révoquer</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
