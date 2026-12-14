# Spécifications Fonctionnelles — TasKing

> **Version :** `0.1.0` (Brouillon initial — en attente de validation des idées complémentaires et de l'architecture technique)  
> **Dernière mise à jour :** 2026-12-14  
> **Statut :** En cours de cadrage  
> **Document associé :** `docs/TECHNICAL_SPECIFICATIONS.md` *(sera créé dès validation des choix techniques)*

---

## 1. Présentation générale et objectifs

**TasKing** est une application hybride (Mobile + Web) de gestion et de suivi de tâches personnelles, conçue pour offrir une vue claire, ergonomique et toujours accessible des tâches à accomplir.

### Objectifs principaux
1. **Centralisation cloud par compte Google** : Stocker l'ensemble des tâches, catégories et préférences dans **Firebase**, strictement isolées par compte Google connecté.
2. **Accès hybride multi-supports** : Utiliser l'application aussi bien sur mobile que depuis un navigateur web sur ordinateur, avec synchronisation en temps réel.
3. **Gestion riche et réaliste des types de tâches** : Supporter les tâches à échéance maximale (*deadline*), les tâches planifiées à date fixe (avec durée et suivi binaire ou en pourcentage), et les tâches sans date obligatoire (uniques ou récurrentes, avec objectif personnel optionnel).
4. **Visibilité immédiate via un widget ergonomique** : Fournir un widget de liste organisée hautement lisible et filtrable (par catégories, tâches individuelles, ou combinaison des deux).
5. **Intégration native à Google Calendar** : Synchroniser automatiquement les tâches ajoutées avec le Google Calendar du même compte Google.

---

## 2. Authentification, Comptes et Sécurité des données

### 2.1 Connexion par compte Google
- Au lancement de l'application (si aucune session active n'est présente), l'utilisateur est invité à se connecter avec son **compte Google** (OAuth 2.0 via Firebase Authentication).
- **Isolation multi-utilisateurs stricte** :
  - Chaque utilisateur dispose de son propre espace de données identifié par son `uid` Firebase.
  - La connexion avec un compte Google A n'importe et n'affiche que les données du compte A.
  - La déconnexion puis reconnexion avec un compte Google B charge exclusivement les données du compte B (purge complète du cache local lors de la déconnexion).

### 2.2 Exigences de sécurité (Priorité n°1)
- **Contrôle d'accès côté serveur** : Règles de sécurité Firestore verrouillant toute lecture/écriture à `request.auth != null && request.auth.uid == userId`.
- **Validation des schémas** : Validation stricte des types, longueurs et bornes (ex. pourcentage entre `0` et `100`, champs obligatoires) à la fois côté client et côté règles de sécurité / backend.
- **Principe du moindre privilège OAuth** : Demander uniquement les permissions strictement nécessaires pour l'authentification et la gestion d'événements Google Calendar.
- **Protection des jetons et communications** : Toutes les communications réseau transitent exclusivement en HTTPS/TLS. Aucun secret ou jeton sensible (ex. `refresh_token`) n'est stocké en clair côté client.

---

## 3. Modèle métier : Catégories et Tâches

### 3.1 Catégories
L'utilisateur peut organiser ses tâches dans des **catégories** personnalisées.

| Attribut | Type | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Oui | Identifiant unique de la catégorie |
| `name` | `string` | Oui | Nom affiché (ex. *Travail*, *Personnel*, *Études*) |
| `color` | `string` | Oui | Code couleur hexadécimal pour le repérage visuel rapide |
| `icon` | `string` | Non | Icône associée (optionnelle) |
| `order` | `number` | Oui | Ordre d'affichage personnalisé |
| `createdAt` | `timestamp` | Oui | Date de création |
| `updatedAt` | `timestamp` | Oui | Date de dernière modification |

**Règles métier des catégories :**
- CRUD complet (création, renommage, changement de couleur/icône, réordonnancement, suppression).
- Une tâche peut être rattachée à une catégorie ou rester « Sans catégorie ».
- Lors de la suppression d'une catégorie contenant des tâches, l'utilisateur choisit entre réassigner ces tâches à « Sans catégorie » ou les supprimer (confirmation explicite requise).

---

### 3.2 Types de tâches

Toutes les tâches partagent un **socle commun** :

| Attribut commun | Type | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Oui | Identifiant unique de la tâche |
| `title` | `string` | Oui | Intitulé clair et concis de la tâche |
| `description` | `string` | Non | Détails, notes ou contexte supplémentaire |
| `type` | `enum` | Oui | `deadline` \| `scheduled` \| `flexible` |
| `categoryId` | `string \| null` | Non | Référence à une catégorie (ou `null` si non classée) |
| `status` | `enum` | Oui | `todo` \| `in_progress` \| `completed` \| `archived` |
| `calendarEventId` | `string \| null` | Non | Identifiant de l'événement synchronisé dans Google Calendar |
| `createdAt` | `timestamp` | Oui | Date de création |
| `updatedAt` | `timestamp` | Oui | Date de dernière modification |
| `completedAt` | `timestamp \| null` | Non | Date de complétion finale |

---

#### Type 1 : Tâches à deadline (`deadline`)
Tâches devant être terminées **au plus tard** à une date limite maximale, mais pouvant être réalisées **en avance**.

| Attribut spécifique | Type | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `deadlineAt` | `timestamp` | Oui | Date limite maximale (avec heure optionnelle, défaut fin de journée) |
| `hasDeadlineTime` | `boolean` | Oui | Indique si une heure précise est fixée ou seulement un jour |
| `estimatedDurationMinutes` | `number \| null` | Non | Durée estimée pour accomplir la tâche (facultative) |
| `completionPercentage` | `number` (`0..100`) | Oui | Niveau d'avancement actuel (défaut `0`) |

**Règles métier :**
- `completionPercentage == 0` → statut `todo`.
- `0 < completionPercentage < 100` → statut `in_progress`.
- `completionPercentage == 100` → statut `completed` (et enregistrement de `completedAt`).
- Si la date actuelle dépasse `deadlineAt` et que la tâche n'est pas à `100%`, elle est visuellement signalée **en retard** (*overdue*).
- La tâche peut être avancée ou terminée à tout moment avant `deadlineAt`.

---

#### Type 2 : Tâches à date (`scheduled`)
Événements ou tâches planifiés à une **date précise** et possédant une **durée précise** (de quelques heures à plusieurs journées ou semaines).

| Attribut spécifique | Type | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `startAt` | `timestamp` | Oui | Date (et heure si applicable) de début |
| `endAt` | `timestamp` | Oui | Date (et heure si applicable) de fin (`endAt > startAt`) |
| `isAllDay` | `boolean` | Oui | Indique si la tâche porte sur des journées/semaines entières sans horaire précis |
| `completionMode` | `enum` | Oui | `percentage` (0 à 100 %) ou `binary` (fait / non fait) |
| `completionPercentage` | `number \| null` | Si `percentage` | Niveau de complétion entre `0` et `100` |
| `isCompleted` | `boolean` | Oui | État complété (`true` si binaire coché ou si `completionPercentage == 100`) |

**Variantes supportées :**
1. **Variante A — À progression (`percentage`)** : Dispose d'un curseur / niveau de complétion de `0%` à `100%` (ex. un sprint de 5 jours, une formation sur 2 semaines).
2. **Variante B — Binaire (`binary`)** : Simplement complétée ou non (ex. rendez-vous, réunion, intervention ponctuelle de 2 heures).

**Règles métier :**
- La durée peut être saisie soit via une date/heure de fin, soit via un sélecteur de durée (heures, jours, semaines) calculant automatiquement `endAt`.
- `endAt` doit toujours être strictement postérieur à `startAt`.

---

#### Type 3 : Tâches uniques ou récurrentes sans date imposée (`flexible`)
Tâches sans échéance externe obligatoire mais devant être accomplies et rappelées à l'utilisateur.

| Attribut spécifique | Type | Obligatoire | Description |
| :--- | :--- | :---: | :--- |
| `isRecurring` | `boolean` | Oui | `false` pour une tâche unique, `true` pour une tâche récurrente |
| `recurrenceRule` | `object \| null` | Si `isRecurring` | Fréquence : `daily` \| `weekly` \| `monthly` \| `custom_interval`, jours éventuels, intervalle |
| `personalGoalDate` | `timestamp \| null` | Non | Date d'objectif personnel facultative |
| `reminderConfig` | `object \| null` | Non | Configuration de rappel (fréquence, heure préférée, actif/inactif) |
| `isCompleted` | `boolean` | Oui | État complété de l'occurrence courante |
| `lastCompletedAt` | `timestamp \| null` | Non | Date de dernière complétion (utile pour les récurrences) |

**Règles métier :**
- **Tâche unique (`isRecurring = false`)** : Une fois marquée terminée, passe en statut `completed`.
- **Tâche récurrente (`isRecurring = true`)** : Lorsqu'une occurrence est complétée, l'historique est enregistré (`lastCompletedAt`), et la tâche est automatiquement réinitialisée pour le prochain cycle selon `recurrenceRule` (avec mise à jour de `personalGoalDate` si elle suivait la récurrence).
- La `personalGoalDate` est visuellement distinguée d'une *deadline* stricte (ex. badge « Objectif » plutôt qu'alerte critique).

---

## 4. Widget de liste organisée

Le widget est un composant central de TasKing : il doit permettre en un coup d'œil de voir exactement les tâches que l'utilisateur souhaite garder en tête.

### 4.1 Sélection personnalisée du contenu
L'utilisateur configure le contenu affiché dans le widget grâce à un **sélecteur combinable** :
- **Par catégories complètes** : sélectionner une ou plusieurs catégories (toutes les tâches actives de ces catégories apparaissent automatiquement, y compris les futures tâches ajoutées à ces catégories).
- **Par tâches individuelles** : sélectionner/épingler des tâches spécifiques indépendamment de leur catégorie.
- **Combinaison des deux** : union sans doublon des tâches appartenant aux catégories sélectionnées et des tâches sélectionnées individuellement (avec option d'exclure une tâche précise si souhaité).

### 4.2 Ergonomie et organisation visuelle
- **Hiérarchisation claire** :
  - Groupement configurable : par **urgence / échéance**, par **catégorie**, ou par **type de tâche**.
  - Tri par défaut intelligent : tâches en retard → aujourd'hui → prochaines échéances/dates → tâches sans date avec objectif → tâches flexibles.
- **Lisibilité immédiate** :
  - Pastille / barre latérale de la couleur de la catégorie.
  - Icône distincte par type de tâche (sablier/drapeau pour *deadline*, calendrier pour *à date*, boucle/épingle pour *récurrente/unique*).
  - Barre de progression fine et pourcentage visible pour les tâches à complétion (`0–100%`).
  - Case à cocher rapide pour les tâches binaires.
  - Indicateur temporel humain (ex. *Dans 2 jours*, *Aujourd'hui 14h–16h*, *Objectif : vend.*, *En retard de 1j*).
- **Actions rapides depuis le widget** :
  - Cocher une tâche binaire directement depuis le widget.
  - Ouvrir directement le détail d'une tâche (ex. pour ajuster son `%` de complétion) ou le formulaire d'ajout rapide (`+`).
  - Bouton de rafraîchissement et synchronisation automatique à chaque changement.

---

## 5. Synchronisation avec Google Calendar

Chaque tâche ajoutée dans TasKing est synchronisée avec le **Google Calendar** du compte Google connecté.

### 5.1 Correspondance par type de tâche

| Type de tâche | Comportement dans Google Calendar |
| :--- | :--- |
| **Tâche à date (`scheduled`)** | Création d'un événement couvrant exactement `[startAt, endAt]` (horaire précis ou événement sur plusieurs jours si `isAllDay = true`). |
| **Tâche à deadline (`deadline`)** | Si une durée estimée et une heure sont présentes : événement se terminant à `deadlineAt` (ou créneau de la durée estimée). Sinon : événement journée entière / rappel à la date de `deadlineAt` préfixé (ex. `[Deadline] Titre`). |
| **Tâche flexible (`flexible`) avec objectif personnel** | Événement journée entière à `personalGoalDate` préfixé (ex. `[Objectif] Titre`). Si récurrente, règle RRULE synchronisée ou création par occurrence. |
| **Tâche flexible (`flexible`) sans aucune date** | *Point à confirmer avec l'utilisateur* : par défaut, non ajoutée à une date arbitraire tant qu'aucune date d'objectif n'est définie (ou ajout au jour courant / Google Tasks selon préférence). |

### 5.2 Cycle de vie de la synchronisation
- **Création** : Ajout dans Firestore → création de l'événement Google Calendar → sauvegarde du `calendarEventId` dans la tâche.
- **Modification** : Toute mise à jour de titre, description, date, durée ou progression met à jour l'événement correspondant (ex. ajout de `[60%]` ou `[✓]` dans le titre/description).
- **Suppression** : La suppression d'une tâche supprime l'événement associé dans Google Calendar.
- **Résilience** : En cas d'erreur réseau ou d'indisponibilité temporaire de l'API Google Calendar, la tâche reste enregistrée dans Firestore avec un statut de synchronisation (`pending` / `error`) et une reprise automatique (*retry*).

---

## 6. Exigences non-fonctionnelles

1. **Hybride Web + Mobile** : Interface responsive adaptée aussi bien aux écrans mobiles qu'aux écrans desktop (navigateur web).
2. **Sécurité** : Priorité absolue sur l'authentification OAuth2, les règles Firestore, la validation des entrées, les en-têtes HTTP de sécurité (CSP, HSTS) et le chiffrement des jetons sensibles.
3. **Maintenabilité & Qualité du code** :
   - Responsabilité unique par fonction (commentée avec entrée, sortie, objectif).
   - Nommage descriptif des variables.
   - Un fichier par fonctionnalité ; extraction systématique de toute logique dupliquée.
4. **Stratégie de tests exhaustive** :
   - **Tests unitaires** : logique métier, calculs de progression, récurrences, filtres du widget, formatage calendrier.
   - **Tests d'intégration** : Firestore + règles de sécurité (isolation inter-comptes), synchronisation calendrier (API mockée et émulateurs Firebase).
   - **Tests fonctionnels (E2E)** : parcours utilisateur complets de bout en bout.
   - **Tests techniques & sécurité** : linting strict, typage strict, audit de sécurité, vérification des rejets d'accès non autorisés.

---

## 7. Idées complémentaires proposées (À valider)

| ID | Idée proposée | Bénéfice utilisateur | Statut |
| :---: | :--- | :--- | :---: |
| **I1** | **Sous-calendrier dédié « TasKing » dans Google Calendar** | Évite de polluer le calendrier principal et permet d'afficher/masquer toutes les tâches en un clic dans Google Calendar. | `À valider` |
| **I2** | **Sous-tâches (checklists) avec calcul automatique du `%`** | Permet de décomposer une tâche à deadline ou à date en étapes, le pourcentage de complétion se mettant à jour automatiquement (tout en restant modifiable manuellement). | `À valider` |
| **I3** | **Niveaux de priorité** (Basse, Moyenne, Haute, Urgente) | Aide à ordonner efficacement le widget, surtout pour les tâches sans date ou ayant la même échéance. | `À valider` |
| **I4** | **Multi-widgets configurables** | Permet d'afficher plusieurs widgets distincts sur l'écran d'accueil (ex. un widget *Travail* et un widget *Personnel*), chacun avec ses propres filtres. | `À valider` |
| **I5** | **Système de rappels et notifications avec Snooze** | Rappels configurables (ex. J-1 avant deadline, 30 min avant événement, rappels récurrents pour tâches sans date) avec report rapide. | `À valider` |
| **I6** | **Mode Hors-ligne (Offline-first)** | Consultation, création et cochage des tâches sans réseau, avec synchronisation Firestore et Google Calendar automatique au retour de la connexion. | `À valider` |
| **I7** | **Historique / Archives & suivi de régularité (Streaks)** | Permet de consulter ou restaurer les tâches terminées et de visualiser sa régularité sur les tâches récurrentes. | `À valider` |
| **I8** | **Vues multiples (Liste, Aujourd'hui/Semaine, Calendrier intégré) + Recherche globale** | Ergonomie renforcée sur Web et Mobile pour retrouver rapidement une tâche et visualiser sa charge de travail. | `À valider` |
| **I9** | **Thème Clair / Sombre automatique (App + Widget)** | Confort visuel optimal de jour comme de nuit, respectant les préférences système. | `À valider` |
| **I10** | **Synchronisation Google Calendar bidirectionnelle (Phase 2)** | Si un événement est déplacé directement dans Google Calendar, la nouvelle date remonte dans TasKing (en Phase 1 : unidirectionnelle TasKing → Calendar pour plus de fiabilité). | `À valider` |

---

## 8. Historique des révisions

| Version | Date | Auteur | Modifications |
| :--- | :--- | :--- | :--- |
| `0.1.0` | 2026-12-14 | Agent | Création initiale des spécifications fonctionnelles complètes et liste des idées complémentaires à valider. |
