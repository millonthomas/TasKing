# Spécifications Fonctionnelles — TasKing

> **Version :** `1.0.0` (Validée — prête pour implémentation)  
> **Dernière mise à jour :** 2026-12-14  
> **Statut :** Validée  
> **Documents associés :**
> - [TECHNICAL_SPECIFICATIONS.md](./TECHNICAL_SPECIFICATIONS.md) — Architecture et spécifications techniques
> - [openapi.yaml](./openapi.yaml) — Contrat de l'API REST pour applications tierces et IA

---

## 1. Présentation générale et objectifs

**TasKing** est un écosystème natif multi-supports (**Application Web native** + **Application Android native** avec widgets d'écran d'accueil) partageant un **Design System unifié**, une **API REST sécurisée** (exploitable par des applications tierces et des assistants IA) et un **backend Firebase** isolé par compte Google.

### Objectifs principaux
1. **Centralisation cloud par compte Google** : Stockage dans **Firebase (Cloud Firestore)** strictement isolé par compte Google connecté (`uid`).
2. **Deux applications natives au style visuel unifié (Option 4)** :
   - **Application Web native** (bureau et navigateur) optimisée clavier/grand écran.
   - **Application Android native** (Kotlin + Jetpack Compose) optimisée tactile + **multi-widgets natifs** sur l'écran d'accueil (pas de version iOS requise).
   - Identité visuelle cohérente (couleurs, typographie, anatomie des cartes, thèmes clair/sombre) donnant l'expérience d'une même application adaptée à chaque support.
3. **Gestion complète des 3 types de tâches** : tâches à *deadline*, tâches *à date* (variante progression `0–100%` ou binaire), tâches *uniques/récurrentes* sans date obligatoire (avec objectif personnel facultatif), enrichies de sous-tâches, priorités, rappels et suivi de régularité.
4. **Multi-widgets ergonomiques** : Listes organisées hautement lisibles sur l'écran d'accueil Android (et panneau widget sur Web), configurables indépendamment par catégories complètes, tâches individuelles, ou combinaison des deux.
5. **Synchronisation bidirectionnelle avec Google Calendar** : Synchronisation automatique vers un sous-calendrier dédié « TasKing » (ou calendrier principal au choix) et remontée des modifications depuis Google Calendar.
6. **API REST sécurisée pour automatisation & IA** : Endpoints documentés OpenAPI 3.1 accessibles via clé API personnelle révocable ou jeton Firebase, permettant à une IA ou une application tierce de créer, lire, modifier, filtrer et compléter des tâches.

---

## 2. Authentification, Comptes et Sécurité des données

### 2.1 Connexion par compte Google
- Connexion obligatoire via **compte Google (OAuth 2.0 / Firebase Authentication)** sur Web et Android (Credential Manager).
- **Isolation multi-utilisateurs stricte** : chaque compte Google dispose de son propre espace isolé (`/users/{uid}/...`). Un changement de compte purge intégralement le cache local et les widgets avant de charger les données du nouveau compte.

### 2.2 Exigences de sécurité (Priorité absolue)
- Règles Firestore strictes (`request.auth != null && request.auth.uid == userId`) validant schémas, types, bornes et tailles.
- Stockage **strictement serveur et chiffré (AES-256-GCM)** des `refresh_token` Google Calendar (inaccessibles côté client).
- Clés API personnelles générées cryptographiquement, stockées **uniquement sous forme de hash SHA-256**, affichées une seule fois à la création, avec scopes granulaires, expiration optionnelle, révocation immédiate et rate-limiting.
- Communications HTTPS/TLS exclusives, en-têtes de sécurité web stricts (CSP, HSTS, X-Frame-Options, nosniff).

---

## 3. Modèle métier : Catégories, Tâches et Sous-tâches

### 3.1 Catégories
| Attribut | Type | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Oui | Identifiant unique |
| `name` | `string` | Oui | Nom affiché (1–60 caractères) |
| `color` | `string` | Oui | Couleur hexadécimale (`#RRGGBB`) |
| `icon` | `string` | Non | Identifiant d'icône (ex. `work`, `home`, `school`, `fitness`, `shopping`) |
| `order` | `number` | Oui | Position d'affichage |
| `createdAt` / `updatedAt` | `timestamp` | Oui | Horodatages |

### 3.2 Socle commun des tâches
| Attribut | Type | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Oui | Identifiant unique |
| `title` | `string` | Oui | Intitulé (1–200 caractères) |
| `description` | `string` | Non | Notes détaillées (jusqu'à 5000 caractères) |
| `type` | `enum` | Oui | `deadline` \| `scheduled` \| `flexible` |
| `categoryId` | `string \| null` | Non | Référence catégorie (`null` = Sans catégorie) |
| `priority` | `enum` | Oui | `low` \| `medium` \| `high` \| `urgent` (défaut : `medium`) |
| `status` | `enum` | Oui | `todo` \| `in_progress` \| `completed` \| `archived` |
| `subtasks` | `Subtask[]` | Non | Checklist `{ id, title, isCompleted, order }` |
| `autoCompletionFromSubtasks` | `boolean` | Oui | Si `true` et sous-tâches présentes, calcule automatiquement `completionPercentage` |
| `reminderConfig` | `ReminderConfig \| null` | Non | Rappels configurables + date de snooze éventuelle (`snoozedUntil`) |
| `calendarEventId` | `string \| null` | Non | ID de l'événement synchronisé dans Google Calendar |
| `calendarId` | `string \| null` | Non | ID du calendrier Google cible (`primary` ou sous-calendrier `TasKing`) |
| `calendarSyncStatus` | `enum` | Oui | `synced` \| `pending` \| `error` \| `not_applicable` |
| `calendarEtag` | `string \| null` | Non | ETag Google Calendar pour détection anti-boucle bidirectionnelle |
| `createdAt` / `updatedAt` / `completedAt` | `timestamp` | Oui/Non | Horodatages du cycle de vie |

### 3.3 Les 3 Types de tâches

#### Type 1 : Tâches à deadline (`deadline`)
- `deadlineAt` (`timestamp`, obligatoire) : date limite maximale (réalisable avant cette date).
- `hasDeadlineTime` (`boolean`) : indique si une heure précise est fixée.
- `estimatedDurationMinutes` (`number | null`, facultatif) : durée estimée.
- `completionPercentage` (`number`, `0..100`) : niveau d'avancement (calculé automatiquement depuis les sous-tâches si activé, ou ajusté manuellement).
- **Règles** : `0` → `todo`, `1..99` → `in_progress`, `100` → `completed`. Si `now > deadlineAt` et non complétée → marquée **en retard**.

#### Type 2 : Tâches à date (`scheduled`)
- `startAt` (`timestamp`, obligatoire) & `endAt` (`timestamp`, obligatoire, `endAt > startAt`) : date et durée précises (heures, journées, semaines…).
- `isAllDay` (`boolean`) : événement journée(s) entière(s) ou horaire précis.
- `completionMode` (`enum`) :
  - `percentage` : suivi de `0%` à `100%` (manuel ou via sous-tâches).
  - `binary` : simplement complétée (`true`) ou non (`false`).
- `completionPercentage` (`number | null`) et `isCompleted` (`boolean`).

#### Type 3 : Tâches uniques ou récurrentes sans date imposée (`flexible`)
- `isRecurring` (`boolean`) : unique (`false`) ou récurrente (`true`).
- `recurrenceRule` (`object | null`) : `{ frequency: 'daily' | 'weekly' | 'monthly' | 'custom_days', interval: number, daysOfWeek?: number[] }`.
- `personalGoalDate` (`timestamp | null`, facultatif) : date d'objectif personnel distinguée visuellement d'une deadline stricte.
- `isCompleted` (`boolean`), `lastCompletedAt` (`timestamp | null`).
- `streakCount` (`number`) & `bestStreak` (`number`) : suivi de régularité pour les tâches récurrentes.
- **Règles** : Lors de la complétion d'une tâche récurrente, incrémentation du streak, archivage dans l'historique d'occurrences, puis réinitialisation automatique pour le cycle suivant (en avançant `personalGoalDate` si elle était définie).

---

## 4. Multi-Widgets de liste organisée

- **Multi-instances (Android)** : L'utilisateur peut placer plusieurs widgets TasKing sur son écran d'accueil, chacun identifié par son `appWidgetId` et lié à sa propre configuration persistée (`WidgetConfig`).
- **Tableau de widgets (Web)** : L'application Web propose une vue « Mes Widgets » réutilisant exactement les mêmes `WidgetConfig` synchronisées sur Firestore.
- **Sélection combinable** :
  - `selectedCategoryIds`: liste des catégories complètes à inclure.
  - `selectedTaskIds`: liste des tâches individuelles épinglées à inclure.
  - `excludedTaskIds`: tâches éventuellement masquées d'une catégorie sélectionnée.
  - `includeCompleted`: afficher ou masquer les tâches terminées (défaut `false`).
  - `groupBy`: `urgency` | `category` | `type` | `none`.
- **Ergonomie visuelle** :
  - Bandeau de couleur de catégorie à gauche, icône du type, badge priorité, indicateur temporel humain (*Retard 1j*, *Auj. 14h–16h*, *Objectif ven.*), barre de progression ou case à cocher interactive directe, bouton d'ajout rapide `+` et thème Clair/Sombre synchronisé avec le système.

---

## 5. Synchronisation bidirectionnelle avec Google Calendar

### 5.1 Sous-calendrier dédié
- Par défaut, TasKing crée (ou réutilise) un sous-calendrier Google Calendar nommé **« TasKing »** (configurable dans les paramètres pour basculer vers le calendrier principal `primary` si souhaité).

### 5.2 Règles de correspondance
| Type de tâche | Représentation Google Calendar |
| :--- | :--- |
| `scheduled` | Événement exact `[startAt, endAt]` (horaire ou multi-jours). |
| `deadline` | Si heure + durée estimée : créneau `[deadlineAt - durée, deadlineAt]`. Sinon : événement journée entière `[Deadline] Titre` à la date limite. |
| `flexible` avec `personalGoalDate` | Événement journée entière `[Objectif] Titre` (+ RRULE si récurrente). |
| `flexible` sans date | Non ajoutée au calendrier tant qu'aucune `personalGoalDate` n'est définie (`calendarSyncStatus = 'not_applicable'`). |

### 5.3 Bidirectionnalité
- **TasKing → Calendar** : Synchronisation automatique sur création, modification, avancement (`[60%]`, `[✓]`) et suppression.
- **Calendar → TasKing** : Synchronisation incrémentale via `syncToken` (déclenchée par webhook Google Calendar push + bouton « Synchroniser maintenant » + tâche planifiée) mettant à jour les dates/titres/suppressions modifiés depuis Google Calendar, avec protection anti-boucle via `etag`.

---

## 6. API REST pour applications tierces & automatisation IA

- **Préfixe** : `/api/v1` (documenté via **OpenAPI 3.1** dans [openapi.yaml](./openapi.yaml) et exposé sur `GET /api/v1/openapi.json`).
- **Authentification** :
  - `Authorization: Bearer <firebase_id_token>` (utilisé par les apps Web/Android ou scripts authentifiés).
  - `X-API-Key: tk_live_<secret>` (clé API personnelle générée dans les paramètres de TasKing, idéale pour les agents IA, webhooks, Zapier/n8n ou scripts personnels).
- **Opérations exposées** :
  - `GET / POST /api/v1/tasks`, `GET / PATCH / DELETE /api/v1/tasks/:id`
  - `POST /api/v1/tasks/:id/complete` (complétion rapide / gestion automatique des récurrences & streaks)
  - `PATCH /api/v1/tasks/:id/progress` (mise à jour du `%` ou bascule de sous-tâches)
  - `GET / POST / PATCH / DELETE /api/v1/categories`
  - `GET / POST / PATCH / DELETE /api/v1/widgets` + `GET /api/v1/widgets/:id/resolved-tasks`
  - `GET / POST / DELETE /api/v1/api-keys` (gestion des clés API, requiert Firebase ID Token uniquement — jamais manipulable par une clé API)
  - `POST /api/v1/calendar/connect`, `POST /api/v1/calendar/sync`, `GET /api/v1/calendar/status`, `POST /api/v1/calendar/disconnect`

---

## 7. Vues applicatives, Rappels, Hors-ligne et Archives

- **Vues disponibles sur Web et Android** :
  1. **Toutes les tâches** (filtrable par catégorie, type, priorité, statut + recherche globale instantanée).
  2. **Aujourd'hui & Cette semaine** (tâches en retard, échéances du jour, événements de la semaine, objectifs personnels proches).
  3. **Calendrier intégré** (grille mensuelle / hebdomadaire des tâches datées et deadlines).
  4. **Mes Widgets** (prévisualisation et configuration des sélections de widgets).
  5. **Archives & Historique** (tâches terminées/archivées, restauration en un clic, tableau des *streaks* de récurrence).
  6. **Paramètres** (compte Google, connexion & choix du sous-calendrier Google Calendar, gestion des clés API IA/externes, thème Clair/Sombre/Système).
- **Rappels & Snooze** :
  - Notifications natives Android (WorkManager / AlarmManager avec actions rapides *Terminer*, *+15 min*, *+1h*, *Demain*) et rappels navigateur Web (Notifications API quand l'onglet est actif).
- **Mode Hors-ligne (Offline-first)** :
  - Persistance locale Firestore activée sur Web (IndexedDB) et Android (SQLite cache Firestore) avec synchronisation transparente au retour du réseau.

---

## 8. Tableau de suivi des fonctionnalités complémentaires (Validées)

| ID | Fonctionnalité | Statut |
| :---: | :--- | :---: |
| **I1** | Sous-calendrier dédié « TasKing » dans Google Calendar | `Validée` |
| **I2** | Sous-tâches (checklists) avec calcul automatique du `%` | `Validée` |
| **I3** | Niveaux de priorité (`low`, `medium`, `high`, `urgent`) | `Validée` |
| **I4** | Multi-widgets configurables | `Validée` |
| **I5** | Système de rappels & notifications avec Snooze | `Validée` |
| **I6** | Mode Hors-ligne (Offline-first) | `Validée` |
| **I7** | Historique / Archives & suivi de régularité (Streaks) | `Validée` |
| **I8** | Vues multiples (Liste, Aujourd'hui/Semaine, Calendrier) + Recherche globale | `Validée` |
| **I9** | Thème Clair / Sombre automatique (App + Widget) | `Validée` |
| **I10** | Synchronisation Google Calendar bidirectionnelle | `Validée` |
| **I11** | **API REST sécurisée + OpenAPI 3.1 (Apps tierces & Agents IA)** | `Validée` |
| **I12** | **Architecture 2 apps natives distinctes (Web natif + Android natif) au Design System unifié** | `Validée` |

---

## 9. Historique des révisions

| Version | Date | Auteur | Modifications |
| :--- | :--- | :--- | :--- |
| `0.1.0` | 2026-12-14 | Agent | Création initiale des spécifications fonctionnelles. |
| `1.0.0` | 2026-12-14 | Agent | Validation de `I1`–`I10`, ajout de l'API REST pour IA/apps tierces (`I11`), passage à l'architecture 2 apps natives Web + Android sans iOS (`I12`). |
