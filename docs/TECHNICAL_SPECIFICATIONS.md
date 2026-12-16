# Spécifications Techniques — TasKing

> **Version :** `1.0.0`  
> **Dernière mise à jour :** 2026-12-14  
> **Statut :** En cours d'implémentation  
> **Documents associés :**
> - [SPECIFICATIONS.md](./SPECIFICATIONS.md) — Spécifications fonctionnelles
> - [openapi.yaml](./openapi.yaml) — Contrat OpenAPI 3.1 de l'API REST

---

## 1. Vue d'ensemble de l'architecture (Option 4 : Natif Web + Natif Android + API REST + Firebase)

TasKing adopte une architecture **API-first & Cloud-native** reposant sur un backend **Firebase / Google Cloud** unique et deux applications clientes **natives** adaptées à leur support respectif tout en partageant exactement le même **Design System** :

```mermaid
flowchart LR
  subgraph Clients
    WEB["Application Web Native\n(React 19 + TS + Vite + Tailwind)"]
    AND["Application Android Native\n(Kotlin + Jetpack Compose + Glance Widgets)"]
    AI["Agents IA & Apps Tierces\n(OpenAPI 3.1 + X-API-Key)"]
  end

  subgraph FirebaseGCP["Firebase / Google Cloud"]
    AUTH["Firebase Authentication\n(Google Sign-In OAuth 2.0)"]
    HOST["Firebase Hosting\n(HTTPS + CSP/HSTS)"]
    API["Cloud Functions Gen 2\n(API REST Express + Triggers Sync)"]
    FS[("Cloud Firestore\n(Isolation /users/{uid})")]
    SM["Secret Manager\n(Clé AES-256-GCM + OAuth)"]
  end

  GCAL["Google Calendar API v3\n(Sous-calendrier TasKing)"]

  WEB -->|Auth + Temps réel Offline| AUTH
  WEB -->|SDK Firestore| FS
  WEB -->|API REST Bearer JWT| API
  HOST -.->|Sert| WEB

  AND -->|Credential Manager + Auth| AUTH
  AND -->|SDK Firestore Offline| FS
  AND -->|API REST Bearer JWT| API

  AI -->|HTTPS + X-API-Key| API

  API -->|Admin SDK| FS
  API -->|Chiffrement Refresh Token| SM
  API <-->|Sync Bidirectionnelle| GCAL
```

---

## 2. Stack technologique retenue

| Composant | Technologie | Justification |
| :--- | :--- | :--- |
| **Backend & API REST** | **Firebase Cloud Functions Gen 2** (Node.js 22, TypeScript, Express 5, Zod, Helmet) | Serverless managé sur Cloud Run, sécurité OAuth serveur, triggers Firestore natifs, compatibilité directe Firebase Auth. |
| **Base de données** | **Cloud Firestore** (Mode Natif / Standard) | Temps réel, mode hors-ligne natif sur Web et Android, isolation fine via `firestore.rules`. |
| **Authentification** | **Firebase Authentication** (Fournisseur Google Sign-In) | Isolation stricte par `uid`, gestion native Web + Android Credential Manager. |
| **Synchronisation Calendrier** | **Google Calendar API v3** (`googleapis`) via Cloud Functions | Stockage chiffré des jetons côté serveur, sous-calendrier dédié `TasKing`, synchronisation bidirectionnelle incrémentale (`syncToken` + webhook). |
| **Application Web Native** | **React 19 + TypeScript + Vite 6 + Tailwind CSS v4** | Performances natives navigateur, interface desktop riche (raccourcis, vues multiples, gestion clés API), déployée sur **Firebase Hosting**. |
| **Application Android Native** | **Kotlin 2 + Jetpack Compose (Material 3) + Jetpack Glance + WorkManager** | Fluidité native Pixel 9a, vrais multi-widgets ergonomiques configurables sur l'écran d'accueil, notifications locales fiables avec Snooze. |
| **Logique partagée (TS)** | **Package `shared/`** (TypeScript ESM/CJS) | Zéro duplication entre Web et Cloud Functions (schémas Zod, calcul de progression, récurrences, moteur de tri/filtrage des widgets, mapping calendrier). |
| **Tests** | **Vitest**, **Testing Library**, **Firebase Emulator Suite**, **@firebase/rules-unit-testing**, **Supertest**, **Playwright**, **JUnit 5 / Compose UI Test** | Couverture complète : unitaire, intégration, règles de sécurité, API, fonctionnel E2E Web, tests unitaires & instrumentation Android. |

---

## 3. Infrastructure Google Cloud & Firebase

- **Projet GCP / Firebase** : `atlantean-force-489810-a5` (renommé **TasKing** — 3 anciens projets inutilisés `gen-lang-client-*` supprimés).
- **URL Web de production (Firebase Hosting)** : `https://atlantean-force-489810-a5.web.app`
- **Firebase Web App ID** : `1:854652092534:web:98b8831398ebf6fdac5f57`
- **Firebase Android App ID** : `1:854652092534:android:2042300f91b3127eac5f57` (`com.tasking.app`, empreintes debug SHA-1 & SHA-256 enregistrées)
- **Région principale** : `europe-west1` (Belgique) pour Cloud Firestore et Cloud Functions Gen 2 (latence minimale depuis la France + conformité RGPD).
- **Services activés** :
  - Firebase Authentication (Google Sign-In)
  - Cloud Firestore (`europe-west1`)
  - Cloud Functions Gen 2 & Cloud Build / Artifact Registry
  - Firebase Hosting
  - Google Calendar API (`calendar-json.googleapis.com`)
- **Application Android enregistrée** : `com.tasking.app` (`app/google-services.json` récupéré via Firebase CLI + empreinte SHA-1 debug enregistrée pour Google Sign-In).
- **Application Web enregistrée** : Configuration injectée via variables d'environnement Vite (`VITE_FIREBASE_*`).

---

## 4. Architecture des données Firestore

Toutes les données utilisateur sont strictement confinées sous `/users/{uid}` :

```text
/users/{uid}
  ├── (document profil : email, displayName, photoURL, themePreference, calendarSettings, createdAt, updatedAt)
  ├── /categories/{categoryId}
  ├── /tasks/{taskId}
  ├── /taskHistory/{historyId}          # Occurrences complétées (récurrences & statistiques streaks)
  ├── /widgetConfigs/{widgetId}         # Configurations des widgets (Web + appWidgetId Android)
  ├── /apiKeys/{keyId}                  # Métadonnées visibles par l'utilisateur (name, prefix, scopes, createdAt, lastUsedAt, revokedAt)
  └── /private/calendarTokens           # SERVEUR UNIQUEMENT (accès client 100% interdit) : refreshToken chiffré AES-256-GCM, syncToken, watchChannel

/apiKeysIndex/{keyHash}                 # SERVEUR UNIQUEMENT (accès client 100% interdit) : résolution O(1) SHA-256(apiKey) -> { uid, keyId, scopes, active, expiresAt }
```

### Index composites Firestore (`firestore.indexes.json`)
1. `tasks`: `(status ASC, deadlineAt ASC)`
2. `tasks`: `(categoryId ASC, status ASC, updatedAt DESC)`
3. `tasks`: `(type ASC, status ASC, startAt ASC)`
4. `tasks`: `(calendarEventId ASC)` (pour la résolution rapide lors de la synchronisation bidirectionnelle Calendar → TasKing)

---

## 5. Architecture Sécurité (Priorité n°1)

### 5.1 Règles Firestore (`firestore.rules`)
- Rédigées par l'agent spécialiste `firestore-rules-author`.
- **Déni par défaut** sur toute la base (`match /{document=**} { allow read, write: if false; }`).
- Accès `/users/{uid}/categories`, `/tasks`, `/taskHistory`, `/widgetConfigs` autorisé uniquement si `request.auth != null && request.auth.uid == uid`, avec validation stricte des champs, types, bornes (`completionPercentage` dans `[0, 100]`, longueur des chaînes, enums valides).
- `/users/{uid}/private/**` et `/apiKeysIndex/**` : **`allow read, write: if false;`** (accessibles exclusivement via Firebase Admin SDK dans les Cloud Functions).
- `/users/{uid}/apiKeys/{keyId}` : lecture autorisée au propriétaire (aucun secret stocké, uniquement préfixe et métadonnées) ; création/révocation passent obligatoirement par l'API Cloud Functions authentifiée par Firebase ID Token.

### 5.2 Sécurité de l'API REST (`/api/v1`)
1. **Authentification duale** :
   - **Firebase ID Token** : vérifié via `admin.auth().verifyIdToken(token, true)` (vérification de révocation incluse).
   - **Clé API personnelle (`X-API-Key`)** : format `tk_live_<64 hex chars>`, hachage **SHA-256** et comparaison en temps constant (`crypto.timingSafeEqual`), vérification d'état actif, date d'expiration et scopes requis (`tasks:read`, `tasks:write`, `categories:read`, `categories:write`, `widgets:read`, `widgets:write`).
   - Les routes sensibles (`/api/v1/api-keys`, `/api/v1/calendar/*`) **refusent** les clés API et exigent strictement un Firebase ID Token.
2. **Chiffrement des jetons OAuth Google Calendar** :
   - Algorithme **AES-256-GCM** avec vecteur d'initialisation (IV) aléatoire 96 bits par chiffrement et tag d'authentification 128 bits.
   - Clé maître 256 bits stockée dans Secret Manager (`CALENDAR_TOKEN_ENCRYPTION_KEY`), jamais en code source ni dans Git.
3. **Protection réseau & validation** :
   - `helmet` (en-têtes HTTP sécurisés), CORS restrictif sur origines autorisées (domaine Firebase Hosting + localhost en dev), limite de taille JSON (`100kb`).
   - Validation systématique de tous les corps/paramètres/query via **Zod** (rejet strict des champs inconnus).
   - Rate-limiting par `uid`/clé API/IP sur les routes de l'API REST.
   - Journalisation structurée sans jamais logger de tokens, clés API ou données sensibles.

### 5.3 Sécurité Web & Android
- **Web (Firebase Hosting)** : En-têtes `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy` stricte.
- **Android** : `usesCleartextTraffic="false"`, `network_security_config.xml` HTTPS uniquement, purge totale du cache local & widgets lors de la déconnexion, `ProGuard/R8` activé en release.

---

## 6. Design System Unifié (Web & Android)

Les deux applications partagent les mêmes jetons visuels pour garantir une continuité d'expérience parfaite :

| Token | Mode Clair | Mode Sombre | Usage |
| :--- | :--- | :--- | :--- |
| `primary` | `#4F46E5` (Royal Indigo) | `#818CF8` | Actions principales, sélection active, branding TasKing |
| `accent` | `#D97706` (Amber Gold) | `#FBBF24` | Objectifs personnels, streaks, icône couronne |
| `background` | `#F8FAFC` | `#0B1120` | Fond principal d'écran |
| `surface` | `#FFFFFF` | `#111827` | Cartes de tâches, widgets, panneaux latéraux |
| `surfaceElevated` | `#F1F5F9` | `#1E293B` | Champs de saisie, chips inactifs, barres de progression |
| `border` | `#E2E8F0` | `#1E293B` | Bordures subtiles (1px / 1dp) |
| `textPrimary` | `#0F172A` | `#F8FAFC` | Titres et contenus principaux |
| `textSecondary` | `#475569` | `#94A3B8` | Métadonnées, dates, descriptions |
| `danger` | `#EF4444` | `#F87171` | Tâches en retard, priorité urgente, suppression |
| `warning` | `#F97316` | `#FB923C` | Priorité haute, échéance proche |
| `success` | `#10B981` | `#34D399` | Tâches terminées, synchronisation OK |

---

## 7. Architecture des modules (Convention : 1 fichier par fonctionnalité)

### 7.1 `shared/` (Logique métier & contrats partagés)
- `src/types/` : `task.types.ts`, `category.types.ts`, `widget.types.ts`, `apiKey.types.ts`, `calendar.types.ts`
- `src/domain/` :
  - `completionCalculator.ts` — Calcul automatique du `%` depuis les sous-tâches et déduction du statut.
  - `recurrenceEngine.ts` — Calcul de la prochaine occurrence et gestion des streaks.
  - `widgetFilterEngine.ts` — Résolution des tâches d'un widget (union catégories + tâches individuelles - exclusions).
  - `taskSorter.ts` — Tri intelligent par urgence, priorité, date et groupement.
  - `calendarMapper.ts` — Conversion bidirectionnelle Tâche ↔ Événement Google Calendar.
- `src/validation/` : schémas Zod (`taskSchemas.ts`, `categorySchemas.ts`, `widgetSchemas.ts`, `apiKeySchemas.ts`).

### 7.2 `functions/` (Cloud Functions Gen 2 & API REST)
- `src/security/` : `tokenCrypto.ts`, `apiKeyHasher.ts`, `authMiddleware.ts`, `rateLimiter.ts`
- `src/services/` : `taskService.ts`, `categoryService.ts`, `widgetService.ts`, `apiKeyService.ts`, `googleCalendarClient.ts`, `calendarSyncService.ts`
- `src/routes/` : `tasksRoutes.ts`, `categoriesRoutes.ts`, `widgetsRoutes.ts`, `apiKeysRoutes.ts`, `calendarRoutes.ts`, `openApiRoutes.ts`
- `src/triggers/` : `onTaskWrittenSync.ts`
- `src/app.ts` & `src/index.ts`

### 7.3 `web/` (Application Web Native)
- Architecture modulaire React 19 + TypeScript + Vite + Tailwind CSS v4 :
  - `src/config/firebase.ts` (avec persistance offline IndexedDB)
  - `src/auth/` (Google Sign-In + scopes Calendar sur demande)
  - `src/repositories/` (accès Firestore temps réel par entité)
  - `src/services/apiClient.ts` (appels API REST sécurisés)
  - `src/views/` (une vue par fichier : `AllTasksView`, `TodayWeekView`, `CalendarView`, `WidgetsView`, `ArchiveView`, `SettingsView`)
  - `src/components/` (un composant par fonctionnalité : `TaskCard`, `TaskEditorModal`, `SubtaskChecklist`, `CategorySidebar`, `WidgetCard`, `WidgetConfigModal`, `ApiKeysManager`, `CalendarSyncSettings`)

### 7.4 `android/` (Application Android Native — Pixel 9a / Android 14–16)
- `minSdk = 26`, `targetSdk = 35`, `compileSdk = 35`, Kotlin + Jetpack Compose + Material 3 + Jetpack Glance `1.1.1`.
- **Multi-widgets Jetpack Glance** :
  - `TasKingGlanceWidget.kt` : rendu adaptatif clair/sombre, liste défilante groupée, barre couleur catégorie, progression `%` ou case à cocher interactive (`ToggleTaskActionCallback`), bouton `+` d'ajout rapide, bouton rafraîchir.
  - `WidgetConfigActivity.kt` : écran natif de configuration par instance `appWidgetId` permettant de choisir catégories complètes, tâches individuelles, groupement et nom du widget, synchronisé avec Firestore `/users/{uid}/widgetConfigs/{widgetId}` et un cache local rapide `DataStore` pour un affichage instantané même hors-ligne.
- **Notifications & Snooze** :
  - `ReminderScheduler.kt` + `ReminderReceiver.kt` + `SnoozeActionReceiver.kt` (notifications avec actions directes *Terminer*, *+15 min*, *+1h*, *Demain*).

---

## 8. Stratégie de tests complets

| Niveau | Cible | Outils | Vérifications clés |
| :--- | :--- | :--- | :--- |
| **Tests unitaires (TS)** | `shared/` et `functions/` | **Vitest** | Calcul `%` sous-tâches, récurrences & streaks, filtrage multi-widgets, tri intelligent, mapping Google Calendar, crypto AES-256-GCM, hashage SHA-256 API Keys, validation Zod. |
| **Tests unitaires (Kotlin)** | `android/` logique métier | **JUnit 5 / Kotlin Test** | Parité exacte avec `shared/` : calcul `%`, récurrences, filtrage widget, tri, sérialisation. |
| **Tests d'intégration API** | `functions/` Express REST API | **Vitest + Supertest** | CRUD complet tâches/catégories/widgets/clés API, authentification Bearer JWT vs `X-API-Key`, vérification scopes, rate-limiting, rejet entrées malveillantes, synchro Calendar (API mockée). |
| **Tests de sécurité Firestore** | `firestore.rules` | **Firebase Emulator + `@firebase/rules-unit-testing`** | Isolation stricte compte A vs compte B (lecture/écriture croisée refusée), blocage total `/private/**` et `/apiKeysIndex/**`, rejet des payloads hors-schéma. |
| **Tests composants Web** | `web/` composants React | **Vitest + React Testing Library** | Création des 3 types de tâches, gestion sous-tâches, configuration widget, bascule thème. |
| **Tests fonctionnels E2E** | `web/` application complète | **Playwright** | Parcours utilisateur complets de bout en bout (connexion émulée, catégories, 3 types de tâches, progression, recherche, archives, widgets, clés API). |
| **Tests techniques & Build** | Monorepo complet | **TypeScript `--noEmit`**, **ESLint**, **`npm audit`**, **Gradle `testDebugUnitTest` & `assembleDebug`** | Zéro erreur de compilation/lint, audit sécurité dépendances, génération APK installable et déployée sur Pixel 9a. |

---

## 9. Historique des révisions

| Version | Date | Auteur | Modifications |
| :--- | :--- | :--- | :--- |
| `1.0.0` | 2026-12-14 | Agent | Création initiale des spécifications techniques complètes (Option 4 Native Web + Native Android + REST API IA + Cloud Functions Gen 2 + Google Calendar bidirectionnel). |
| `1.1.0` | 2026-12-14 | Agent | Implémentation complète du monorepo (`shared/`, `functions/`, `web/`, `android/`, `firestore.rules`, `tests/firestore-rules/`), validation des tests unitaires, d'intégration REST API, de sécurité Firestore Emulator et E2E Playwright (Edge). |
| `1.2.0` | 2026-12-14 | Agent | Provisionnement Firebase complet sur `atlantean-force-489810-a5` (Auth Google, Firestore `europe-west1`, règles & index, Hosting live `https://atlantean-force-489810-a5.web.app`, app Android + `google-services.json`), push GitHub multi-compte (`millonthomas`) et déploiement sur Pixel 9a. |
| `1.3.0` | 2026-12-14 | Agent | Authentification Google native Android via Credential Manager (`GoogleSignInHelper`) + mapper Firestore temps réel (`FirestoreMapper`) aligné avec le Web ; synchronisation Google Calendar bidirectionnelle directe via OAuth v3 sur Web (`googleCalendarBrowserSync.ts`) sans erreur 404 en plan Spark (bascule automatique vers Cloud Functions dès activation Blaze). |
| `1.3.1` | 2026-12-16 | Agent | Durcissement avancé de `firestore.rules` (validations strictes `reminderConfig`, `recurrenceRule.daysOfWeek`, sous-tâches, intégrité `id == docId`, support natif `timestamp`, blocage récursif `/private/**` et `/apiKeysIndex/**`), tests négatifs étendus et redéploiement live sur Firebase. |
