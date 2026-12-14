import { Crown, ShieldCheck, CalendarCheck2, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { firebaseServices } from '../config/firebase';

/**
 * Input: None (reads AuthContext).
 * Output: Branded Google Sign-In landing screen.
 * Goal: Authenticate the user with their Google account before loading any private task data.
 */
export function AuthScreen() {
  const { signInWithGoogle, signInLocalAccount, error } = useAuth();
  const [demoEmail, setDemoEmail] = useState('millon.thomas28@gmail.com');

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-slate-50 to-amber-50 dark:from-[#0B1120] dark:via-[#0F172A] dark:to-[#1E1B4B] p-6">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/30">
            <Crown className="w-9 h-9 text-amber-300" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            TasKing
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Organisez vos tâches par catégories, échéances et widgets — synchronisées avec votre compte Google et Google Calendar.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/70 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>Données isolées et chiffrées par compte Google (Firebase)</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CalendarCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Synchronisation bidirectionnelle avec Google Calendar</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <span>API REST OpenAPI 3.1 sécurisée pour IA & automatisations</span>
          </div>
        </div>

        {error && (
          <div className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-3">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="w-full py-3.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white font-semibold shadow-md shadow-indigo-600/20 transition flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <span>Se connecter avec Google</span>
        </button>

        {!firebaseServices.isConfigured && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
              Mode local hors-ligne (choisissez un compte simulé pour tester l&apos;isolation multi-comptes) :
            </p>
            <div className="flex gap-2">
              <input
                type="email"
                aria-label="Adresse e-mail du compte"
                value={demoEmail}
                onChange={(event) => setDemoEmail(event.target.value)}
                className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => signInLocalAccount(demoEmail, demoEmail.split('@')[0] || 'Utilisateur')}
                className="px-3 py-2 text-xs font-medium rounded-xl bg-slate-900 dark:bg-slate-700 text-white hover:opacity-90 cursor-pointer"
              >
                Ouvrir
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
