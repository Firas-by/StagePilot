# Cahier des Charges - StagePilot

**Système Universitaire de Gestion des Sujets et Demandes de Stage (MVP)**  
**Version :** 2.0 (Édition Académique Complète)  
**Module :** Atelier Projet d'Intégration  
**Auteur :** Firas Ben Yacoub  
**Encadrante :** Madame Nihel Sahli  
**Date :** Décembre 2026  

---

## 1. Introduction et Portée du Projet

### 1.1 Contexte institutionnel
Dans le cadre du cursus universitaire en informatique (filières **DSI**, **RSI** et **SEM**), chaque étudiant doit effectuer des stages académiques obligatoires selon son niveau : **Stage d'Initiation** (4 semaines), **Stage de Perfectionnement** (4 semaines) et **Projet de Fin d'Études - PFE** (16 semaines). La mise en relation entre les offres proposées par les entreprises ou laboratoires partenaires, les candidats et la direction des stages constitue un processus administratif critique à chaque semestre.

### 1.2 Problématique
Dans les pratiques manuelles ou semi-informelles actuelles, la gestion des stages souffre de quatre limites structurelles :
1. **Dispersion de l'information :** les sujets circulent par courriels isolés, affichages ou messageries sans vue unifiée des places restantes ni du statut réel (`OUVERT` / `CLOTURE`).
2. **Opacité de l'adéquation profil/sujet :** les étudiants postulent sans indicateur objectif de correspondance entre leurs compétences techniques et les prérequis exigés.
3. **Absence de traçabilité du circuit :** une fois la demande envoyée, l'étudiant ignore si son dossier est en attente, en cours d'examen ou traité ; à l'inverse, le responsable peine à éviter les doublons ou les candidatures hors délai.
4. **Manque d'outillage de triage et d'export :** les refus manquent de motifs structurés, l'accès aux CV est éparpillé et la scolarité ne dispose pas d'un export CSV consolidé prêt à exploiter.

### 1.3 Objectifs du système
- **Centraliser** le catalogue des sujets de stage avec entreprises d'accueil, compétences requises, filières cibles et capacités en temps réel.
- **Assister** la candidature étudiante grâce à un calcul transparent de compatibilité (`scoreMatch / totalCriteres`) et un dépôt simplifié incluant lettre de motivation et lien CV/portfolio (`lienCv`).
- **Tracer** intégralement le cycle de vie des demandes (`SOUMISE` -> `EN_EXAMEN` -> `ACCEPTEE` / `REFUSEE` / `RETIREE`) avec notifications internes et journal d'audit horodaté.
- **Sécuriser** les règles métier côté serveur (contrôle RBAC par JWT, anti-doublon `RG-03`, blocage des sujets clôturés `RG-02`, décrémentation atomique des places).
- **Industrialiser** les sorties administratives : fiche officielle d'accord imprimable en PDF (`@media print`) et export CSV UTF-8 (`GET /api/export/demandes.csv`).

### 1.4 Portée (MVP P1 vs Évolutions P2/P3)
- **Dans le périmètre MVP livré (Priorité P1) :** authentification JWT & bascule rapide de démonstration, gestion des compétences étudiantes, catalogue filtrable, score de compatibilité, soumission avec `lienCv`, retrait volontaire, règle d'unicité d'affectation avec auto-retrait (`RG-11`), boîte de triage Responsable, gestion des statuts de sujets (`OUVERT` / `CLOTURE`), notifications internes, journal d'audit, accord imprimable PDF, export CSV UTF-8 et suite de 16 tests d'intégration automatisés.
- **Hors périmètre MVP / Perspectives (Priorités P2 & P3) :** envoi d'e-mails SMTP institutionnels (P2), dépôt du rapport final et grille jury (P2), tableaux de bord analytiques multi-promotions (P3) et signature électronique des conventions (P3).

### 1.5 Acronymes et définitions
| Terme | Définition |
|---|---|
| **MVP** | *Minimum Viable Product* : version fonctionnelle complète, testable et démontrable couvrant le cœur métier. |
| **RBAC** | *Role-Based Access Control* : contrôle d'accès strict basé sur le rôle (`ETUDIANT` ou `RESPONSABLE`). |
| **JWT** | *JSON Web Token* : jeton signé transmis en en-tête `Authorization: Bearer <token>` (expiration 24h). |
| **RF / RNF / RG** | Exigence Fonctionnelle / Exigence Non Fonctionnelle / Règle de Gestion métier. |
| **PFE** | Projet de Fin d'Études (stage de fin de cycle de 16 semaines). |

---

## 2. Fondements du Projet et Acteurs

### 2.1 Parties prenantes
Le projet implique la direction académique des stages (représentée par l'encadrante **Madame Nihel Sahli**), les responsables d'entreprises partenaires (ex. **Vermeg Tunisia**, **Telnet Holding**, **Sofrecom Tunisie**, **Laboratoire RIADI**), les étudiants candidats des filières **DSI**, **RSI** et **SEM**, ainsi que l'équipe de réalisation (**Firas Ben Yacoub**).

### 2.2 Acteurs du système et matrice des responsabilités
| Acteur | Rôle technique | Responsabilités principales |
|---|---|---|
| **Étudiant** | `ETUDIANT` | Gérer ses compétences techniques, consulter/filtrer les sujets, évaluer sa compatibilité, soumettre une demande (motivation + `lienCv`), suivre son dossier (4 étapes), retirer une demande en attente, imprimer l'accord de stage si accepté. |
| **Responsable des Stages** | `RESPONSABLE` | Consulter les demandes reçues dans la boîte de triage, consulter le `lienCv`, mettre un dossier `EN_EXAMEN`, `ACCEPTEE` ou `REFUSEE` (motif obligatoire), publier/clôturer/réouvrir un sujet, consulter le journal d'audit et exporter les candidatures en CSV. |
| **Responsable Entreprise** | `RESPONSABLE` | Compte partenaire disposant des mêmes droits de supervision/validation sur la plateforme de démonstration (`karim@vermeg.tn`). |
| **Entreprise / Organisme** | Entité associée (`entreprises`) | Entité structurelle rattachée aux sujets de stage (raison sociale, secteur, ville, contact). |
| **Scolarité (P2)** | Exploitant externe | Consomme les exports CSV UTF-8 (`demandes-stagepilot.csv`) et les fiches d'accord imprimées. |

---

## 3. Description Générale et Contraintes

### 3.1 Perspective du produit
**StagePilot** est une application web autonome client/serveur servie directement par Express sur le port HTTP `3006`. Elle fonctionne sans dépendance externe lourde (pas de serveur SQL séparé, pas de bundler front-end obligatoire, pas de compilation C++ native), ce qui permet une démonstration immédiate sur tout poste disposant de **Node.js v22+**.

### 3.2 Hypothèses et dépendances
- Exécution sous **Node.js v22+** fournissant le module intégré `node:sqlite` (`DatabaseSync`).
- Persistance locale dans `backend/data/stagepilot.db` initialisée automatiquement par `initSchema()` et réinitialisable de manière idempotente via `npm run seed`.
- Client web moderne supportant ES6 natif, `Fetch API`, `Blob` download et CSS3 (`@media print`, `prefers-reduced-motion`).
- Librairie d'animation **GSAP 3.12.5** chargée via CDN avec dégradation gracieuse si hors-ligne ou si `prefers-reduced-motion: reduce` est actif.

### 3.3 Contraintes de réalisation
1. **Simplicité et maîtrise intégrale :** architecture claire en 3 couches (`server.js` -> `stageService.js` -> `db.js`), zéro ORM opaque.
2. **Design archival haute lisibilité :** respect strict des jetons `MASTER.md` (papier `#FAF8F5`, encre `#141820`, cobalt `#1D4ED8`, statuts émeraude/ambre/carmin, contraste WCAG AA >= 4.5:1).
3. **Sécurité côté serveur :** aucune règle métier critique ne doit dépendre uniquement du client web ; toutes les vérifications RBAC et d'intégrité sont appliquées dans Express et `StageService`.

---

## 4. Exigences Fonctionnelles (`RF-01` à `RF-14`)

Les priorités suivent l'échelle MoSCoW simplifiée : **P1** (Indispensable — implémenté et vérifié dans le MVP), **P2** (Souhaitable — évolution court terme), **P3** (Optionnel — extension future).

| ID | Exigence | Priorité | Description détaillée et interface associée |
|---|---|---|---|
| **RF-01** | Authentification JWT & Session démo | **P1** | Connexion par e-mail/mot de passe (`POST /api/auth/login`) avec vérification `bcryptjs` et émission d'un JWT (24h). Bascule 1-clic de démonstration via `GET /api/auth/demo-comptes` et `POST /api/auth/demo-switch`. |
| **RF-02** | Contrôle d'accès RBAC | **P1** | Middleware serveur `requireAuth` (HTTP `401`) et `requireRole('ETUDIANT' / 'RESPONSABLE')` (HTTP `403`) protégeant chaque route sensible. |
| **RF-03** | Gestion des compétences étudiant | **P1** | Consultation et mise à jour dynamique des tags de compétences de l'étudiant connecté (`PUT /api/profil/competences`) recalculant aussitôt les scores de compatibilité. |
| **RF-04** | Catalogue & Filtrage multicritère | **P1** | Listing des sujets (`GET /api/sujets`) filtrable par type (`PFE`, `PERFECTIONNEMENT`, `INITIATION`), filière (`DSI`, `RSI`, `SEM`), sujets ouverts uniquement (`ouvertsUniquement=true`) et recherche texte (`q`). |
| **RF-05** | Score de compatibilité transparent | **P1** | Calcul serveur et client (`calculerCompatibilite`) par intersection normalisée entre compétences de l'étudiant et `competencesRequises` du sujet, restitué sous forme `scoreMatch / totalCriteres` + jauge radiale SVG. |
| **RF-06** | Soumission de demande & lien CV | **P1** | Dépôt d'une candidature (`POST /api/demandes`) avec lettre de motivation (`>= 20` caractères) et champ optionnel `lienCv` (URL vers CV ou portfolio), générant une référence unique `DOS-2026-xxx`. |
| **RF-07** | Suivi en direct & Flux exécutif | **P1** | Visualisation côté étudiant du **Circuit du Dossier en 4 étapes** (`Soumise -> En examen -> Décision -> Accord`) animé via GSAP, complété par le panneau **Flux en direct des demandes** (`Catalogue -> Triage -> Valides` + `Dernier mouvement`). |
| **RF-08** | Retrait d'une demande en attente | **P1** | Possibilité pour l'étudiant de retirer volontairement sa propre demande tant qu'elle est au statut `SOUMISE` ou `EN_EXAMEN` (`PATCH /api/demandes/:id/retirer`). |
| **RF-09** | Boîte de triage & Décision motivée | **P1** | Vue scindée Responsable listant les dossiers reçus (`GET /api/demandes`), affichant le détail complet (dont le lien CV cliquable) et permettant de statuer (`PATCH /api/demandes/:id/decision`) : `EN_EXAMEN`, `ACCEPTEE` ou `REFUSEE` (motif obligatoire). |
| **RF-10** | Publication & Bascule statut sujet | **P1** | Création d'un nouveau sujet (`POST /api/sujets`) et bascule manuelle de statut `OUVERT` <-> `CLOTURE` (`PATCH /api/sujets/:id/statut` -> `basculerStatutSujet`) depuis l'onglet **Gestion des sujets**. |
| **RF-11** | Centre de notifications internes | **P1** | Création automatique de notifications lors des soumissions et décisions (`GET /api/notifications`), badge de compteur non-lu dans l'en-tête et acquittement (`POST /api/notifications/lire-tout`). |
| **RF-12** | Fiche d'Accord imprimable (PDF) | **P1** | Déblocage automatique pour toute demande `ACCEPTEE` d'une fiche officielle A4 prête à imprimer ou exporter en PDF via `@media print`. |
| **RF-13** | Journal d'Audit & Export CSV UTF-8 | **P1** | Consultation des 30 dernières traces horodatées (`GET /api/audit`) et téléchargement CSV UTF-8 authentifié (`GET /api/export/demandes.csv` -> `exporterDemandesCsv`) contenant 11 colonnes exploitables par la scolarité. |
| **RF-14** | Évolutions post-MVP | **P2 / P3** | Notifications e-mail SMTP automatisées (P2), dépôt numérique du rapport final et grille d'évaluation jury (P2), tableaux de bord statistiques par filière (P3) et signature électronique des conventions (P3). |

---

## 5. Exigences sur les Données (Modèle Conceptuel & Schéma SQLite)

Le système repose sur **6 entités normalisées** alignées strictement entre le diagramme de classes UML 2.5 et la base relationnelle SQLite (`PRAGMA foreign_keys = ON`) :

1. **`utilisateurs` (`Utilisateur`) :** `id` (PK), `matricule` (UNIQUE), `nomComplet`, `email` (UNIQUE), `motDePasseHash`, `role` (`CHECK IN ('ETUDIANT', 'RESPONSABLE')`), `filiere`, `competences` (JSON array sérialisé), `dateCreation` (ISO-8601).
2. **`entreprises` (`Entreprise`) :** `id` (PK), `raisonSociale`, `secteur`, `ville`, `contactEmail`.
3. **`sujets_stage` (`SujetStage`) :** `id` (PK), `code` (UNIQUE, ex. `SUJ-01`), `titre`, `description`, `typeStage` (`PFE` | `PERFECTIONNEMENT` | `INITIATION`), `filiereCible`, `dureeSemaines`, `lieu`, `competencesRequises` (JSON), `placesTotal`, `placesRestantes`, `dateCloture`, `statut` (`OUVERT` | `CLOTURE`), `entrepriseId` (FK), `responsableId` (FK).
4. **`demandes_stage` (`DemandeStage`) :** `id` (PK), `reference` (UNIQUE, ex. `DOS-2026-101`), `etudiantId` (FK), `sujetId` (FK), `statut` (`SOUMISE` | `EN_EXAMEN` | `ACCEPTEE` | `REFUSEE` | `RETIREE`), `lettreMotivation`, `lienCv` (`TEXT`, nullable — ajouté avec migration douce via `PRAGMA table_info(demandes_stage)` dans `initSchema()`), `competencesEtudiant` (JSON), `scoreMatch`, `totalCriteres`, `commentaireDecision`, `dateSoumission`, `dateDecision`.
5. **`notifications` (`Notification`) :** `id` (PK), `utilisateurId` (FK), `demandeId` (FK nullable), `titre`, `message`, `type` (`INFO` | `SUCCES` | `ALERTE`), `lue` (0/1), `dateCreation`.
6. **`journal_audit` (`JournalAudit`) :** `id` (PK), `acteurId` (FK nullable), `acteurNom`, `action` (`SOUMISSION`, `MISE_EN_EXAMEN`, `ACCEPTATION`, `REFUS`, `RETRAIT`, `RETRAIT_AUTO`, `PUBLICATION_SUJET`, `CLOTURE_SUJET`, `REOUVERTURE_SUJET`, `EXPORT_CSV`), `entite`, `entiteId`, `details`, `horodatage`.

*Alignement UML -> Domaine étendu (`Stage`, `Convention`, `SuiviStage [P2]`, `RapportEvaluation [P2]`) :* le diagramme de classes modélise explicitement la spécialisation `Etudiant --|> Utilisateur` et `ResponsableStage --|> Utilisateur`, la création logique d'un `Stage` (cardinalité `0..1` par étudiant via `RG-11`) et d'une `Convention` imprimable dès qu'une `DemandeStage` atteint l'état `ACCEPTEE`, ainsi que les extensions P2 de suivi et d'évaluation de soutenance.

---

## 6. Exigences Non Fonctionnelles (`RNF-01` à `RNF-12`)

| ID | Catégorie | Exigence mesurable |
|---|---|---|
| **RNF-01** | Ergonomie & Contraste | Respect du système `MASTER.md` (contraste texte >= 4.5:1 conforme WCAG AA, polices Fraunces / Plus Jakarta Sans / JetBrains Mono). |
| **RNF-02** | Responsivité | Rendu sans débordement horizontal sur poste bureau (`1440px`), tablette et mobile (`375px`, `scrollWidth <= innerWidth`). |
| **RNF-03** | Accessibilité motrice | Transitions GSAP basées uniquement sur `transform`/`opacity` (`220ms-320ms power3.out`), court-circuitées sous `prefers-reduced-motion: reduce`. |
| **RNF-04** | Sécurité des secrets | Hachage des mots de passe via `bcryptjs` ; jamais de retour de `motDePasseHash` dans les réponses API. |
| **RNF-05** | Authentification sans état | Jeton JWT signé (`HS256`, expiration `24h`) exigé sur toutes les routes privées (`/api/demandes`, `/api/notifications`, `/api/audit`, `/api/export/*`). |
| **RNF-06** | Performance API | Temps de réponse local < 50 ms sur requêtes SQLite synchrones (`DatabaseSync`) et limitation JSON `2mb`. |
| **RNF-07** | Intégrité référentielle | Activation systématique de `PRAGMA foreign_keys = ON` et suppressions en cascade contrôlées. |
| **RNF-08** | Migration sûre | Détection dynamique de la colonne `lienCv` par `PRAGMA table_info` évitant toute perte de données sur base existante. |
| **RNF-09** | Portabilité & Déploiement | Zéro dépendance native compilée (Node.js v22 natif) ; lancement unifié à la racine via `npm start`, `npm run seed`, `npm test`. |
| **RNF-10** | Maintenabilité front-end | Code vanilla ES6 lisible sans framework lourd, validé avec 0 erreur `node --check` et 0 constat `audit.py`. |
| **RNF-11** | Traçabilité | Chaque mutation critique génère une entrée immuable dans `journal_audit`. |
| **RNF-12** | Cloisonnement des données | Un utilisateur `ETUDIANT` ne peut lister ou retirer que ses propres demandes (`WHERE d.etudiantId = ?`). |

---

## 7. Règles de Gestion (`RG-01` à `RG-11`)

| Code | Intitulé | Énoncé de la règle métier | Application serveur |
|---|---|---|---|
| **RG-01** | Unicité identifiants | Le `matricule` et l'`email` d'un utilisateur ainsi que le `code` d'un sujet et la `reference` d'une demande sont uniques. | Contraintes SQL `UNIQUE` |
| **RG-02** | Éligibilité du sujet | Impossible de soumettre une demande sur un sujet `CLOTURE` ou dont `placesRestantes <= 0`. | `soumettreDemande()` -> HTTP `400` |
| **RG-03** | Anti-doublon actif | Un étudiant ne peut pas avoir plus d'une demande active (`statut != 'RETIREE'`) sur un même sujet. | `soumettreDemande()` -> HTTP `409` |
| **RG-04** | Motivation minimale | Toute lettre de motivation soumise doit contenir au moins 20 caractères non vides. | `soumettreDemande()` -> HTTP `400` |
| **RG-05** | Motif de refus obligatoire | Toute décision `REFUSEE` exige un commentaire explicite d'au moins 5 caractères. | `traiterDemande()` -> HTTP `400` |
| **RG-06** | Décrémentation & clôture auto | Lorsqu'une demande passe à `ACCEPTEE`, `placesRestantes` est décrémenté de 1 ; s'il atteint 0, le sujet passe automatiquement à `CLOTURE`. | `traiterDemande()` (HTTP `409` si 0 place) |
| **RG-07** | Conditions de retrait | Seul l'étudiant auteur peut retirer sa demande (`403` sinon), et uniquement avant décision finale (`ACCEPTEE`, `REFUSEE`, `RETIREE` -> `400`). | `retirerDemande()` -> `403` / `400` |
| **RG-08** | Isolation étudiante | `GET /api/demandes` filtre automatiquement sur `d.etudiantId = req.user.id` pour le rôle `ETUDIANT`. | `listerDemandesPourUtilisateur()` |
| **RG-09** | Privilèges Responsable | Seul le rôle `RESPONSABLE` peut statuer sur une demande, publier/basculer un sujet, consulter l'audit ou exporter le CSV. | `requireRole('RESPONSABLE')` -> `403` |
| **RG-10** | Audit systématique | Toute soumission, mise en examen, décision, retrait volontaire/automatique, publication, clôture/réouverture ou export CSV inscrit un enregistrement horodaté. | `enregistrerAudit()` |
| **RG-11** | Unicité d'affectation & Auto-retrait | Dès qu'un étudiant obtient le statut `ACCEPTEE` sur un sujet, toutes ses autres demandes en attente (`SOUMISE`, `EN_EXAMEN`) passent automatiquement à `RETIREE` (notification + trace `RETRAIT_AUTO`) et toute nouvelle soumission ou seconde acceptation est bloquée. | `soumettreDemande()` & `traiterDemande()` -> HTTP `409` |

---

## 8. Workflow Complet en Étapes

1. **Étape 1 — Connexion & Profil :** L'utilisateur s'authentifie par JWT (ou bascule via le sélecteur démo). L'étudiant ajuste éventuellement ses tags de compétences (`PUT /api/profil/competences`).
2. **Étape 2 — Exploration & Compatibilité :** Le catalogue (`GET /api/sujets`) affiche les sujets filtrés avec leur statut (`OUVERT`/`CLOTURE`), leurs places restantes et leur ratio de compatibilité (`X/Y`).
3. **Étape 3 — Soumission & Contrôles :** L'étudiant sélectionne un sujet ouvert, rédige sa motivation (`>= 20` caractères) et renseigne optionnellement `lienCv`. Le serveur vérifie `RG-02` et `RG-03`, crée le dossier `SOUMISE`, notifie le responsable et trace `SOUMISSION`.
4. **Étape 4 — Triage Responsable :** Le responsable ouvre l'onglet **Boîte de triage** (ou clique `Inspecter` depuis le **Flux en direct des demandes**), consulte le profil, la motivation et le lien CV cliquable, puis passe éventuellement le dossier `EN_EXAMEN`.
5. **Étape 5 — Décision & Impacts :** Le responsable clique **Accepter** (décrémentation atomique des places, clôture automatique à 0) ou **Refuser** (motif `>= 5` car.). L'étudiant reçoit une notification `SUCCES` ou `ALERTE` et son Circuit du Dossier s'anime jusqu'à l'étape finale.
6. **Étape 6 — Accord PDF, Gestion des Sujets & Export CSV :** Si acceptée, l'étudiant imprime sa **Fiche Officielle d'Accord de Stage**. Le responsable peut par ailleurs clôturer/réouvrir tout sujet dans **Gestion des sujets** (`PATCH /api/sujets/:id/statut`) et télécharger l'état global en CSV UTF-8 (`GET /api/export/demandes.csv`).

---

## 9. Architecture Technique (Démo MVP vs Cible Production)

### 9.1 Pile du prototype de démonstration (livrable actuel) et architecture cible
Le code livré dans ce dépôt constitue une **démonstration MVP exécutable immédiatement sans dépendance lourde** (Node.js v22 + Express + SQLite natif `node:sqlite` + client ES6/GSAP). Pour la version de production institutionnelle, l'architecture cible repose sur **Angular / React**, **Java Spring Boot** et **PostgreSQL**.

| Couche | Technologies du MVP Démo (actuel) | Technologies Cibles (Production P2/P3) |
|---|---|---|
| **Client Web** | HTML5 sémantique, CSS3 (`MASTER.md`), JavaScript ES6 natif, GSAP `3.12.5` | **Angular** ou **React** (TypeScript, SPA modulaire) |
| **Backend & API** | Node.js v22 + Express `^4.21.2` + `cors ^2.8.5` | **Java Spring Boot** (Spring Web, Spring Security, JPA) |
| **Sécurité** | `jsonwebtoken ^9.0.2` + `bcryptjs ^2.4.3` | Spring Security JWT / OAuth2 & RBAC |
| **Base de données** | `node:sqlite` (`DatabaseSync`), fichier unique `stagepilot.db` | **PostgreSQL** (schéma relationnel normalisé + migrations Flyway) |

### 9.2 Cartographie des routes API REST
| Méthode & Endpoint | Auth / Rôle | Service appelé | Description |
|---|---|---|---|
| `GET /api/health` | Public | — | État de santé de l'API (`UP`, horodatage). |
| `POST /api/auth/login` | Public | — | Authentification JWT par email + mot de passe. |
| `GET /api/auth/demo-comptes` | Public | — | Liste des 4 comptes de démonstration. |
| `POST /api/auth/demo-switch` | Public | — | Changement de compte instantané pour la démo orale. |
| `PUT /api/profil/competences` | `Auth` | — | Mise à jour du tableau JSON des compétences. |
| `GET /api/entreprises` | Public | — | Liste des entreprises et laboratoires partenaires. |
| `GET /api/sujets` | Optionnel | `listerSujets()` | Sujets filtrés + score de compatibilité si authentifié. |
| `POST /api/sujets` | `RESPONSABLE` | `creerSujet()` | Création d'un sujet (`SUJ-XX`) + trace audit. |
| `PATCH /api/sujets/:id/statut` | `RESPONSABLE` | `basculerStatutSujet()` | Bascule `OUVERT` <-> `CLOTURE` + trace `CLOTURE_SUJET` / `REOUVERTURE_SUJET`. |
| `GET /api/demandes` | `Auth` | `listerDemandesPourUtilisateur()` | Liste cloisonnée (`ETUDIANT`) ou globale (`RESPONSABLE`). |
| `POST /api/demandes` | `ETUDIANT` | `soumettreDemande()` | Création dossier (`lienCv` optionnel), contrôles `RG-02`/`RG-03`. |
| `PATCH /api/demandes/:id/decision` | `RESPONSABLE` | `traiterDemande()` | Décision `EN_EXAMEN` / `ACCEPTEE` / `REFUSEE` + places/notif/audit. |
| `PATCH /api/demandes/:id/retirer` | `ETUDIANT` | `retirerDemande()` | Retrait volontaire par l'auteur avant décision finale. |
| `GET /api/notifications` | `Auth` | — | 20 dernières notifications + compteur `nonLues`. |
| `POST /api/notifications/lire-tout` | `Auth` | — | Acquittement de toutes les notifications utilisateur. |
| `GET /api/audit` | `RESPONSABLE` | — | 30 dernières entrées du journal d'audit. |
| `GET /api/export/demandes.csv` | `RESPONSABLE` | `exporterDemandesCsv()` | Flux `text/csv; charset=utf-8` (11 colonnes) + trace `EXPORT_CSV`. |

---

## 10. Planning Prévisionnel Agile Scrum

| Sprint | Intitulé | Livrables principaux | État |
|---|---|---|---|
| **Sprint 0** | Cadrage & Conception UML | Analyse des besoins, règles `RG-01..RG-11`, conception des 4 diagrammes UML 2.5 sous draw.io, définition des jetons `MASTER.md`. | **Livré** |
| **Sprint 1** | Socle Backend & Catalogue | Schéma SQLite (`db.js`), jeu de données (`seed.js`), authentification JWT/RBAC (`auth.js`), catalogue filtrable et moteur de compatibilité. | **Livré** |
| **Sprint 2** | Workflow Demandes & Triage | Soumission, contrôle `RG-02`/`RG-03`, boîte de triage Responsable, décrémentation atomique, notifications, Circuit du Dossier GSAP, Fiche d'Accord PDF. | **Livré** |
| **Sprint 3** | Enrichissements & Recette | Ajout `lienCv` + migration `PRAGMA`, unicité d'affectation & auto-retrait (`RG-11`), `PATCH /api/sujets/:id/statut`, `GET /api/export/demandes.csv`, UI exécutive **Flux en direct**, suite de 16 tests, audit design et soutenance. | **Livré** |

---

## 11. Stratégie de Tests et Critères de Recette

### 11.1 Suite automatisée bout-en-bout (`npm test` -> `16/16 PASS`)
La suite `backend/tests/stagepilot.test.js` réinitialise la base via `seedDatabase()`, démarre le serveur Express sur un port éphémère et valide 16 assertions critiques :
1. Connexion étudiant (`firas@univ.tn`) avec JWT valide (`200`).
2. Connexion responsable (`nihel.sahli@univ.tn`, `200`).
3. Consultation des sujets filtrés (`filiere=DSI`) avec score de compatibilité `4/4` sur `SUJ-01`.
4. Soumission réussie d'une demande sur `SUJ-01` (`201`, statut `SOUMISE`).
5. Rejet d'une candidature en doublon sur le même sujet (`RG-03` -> HTTP `409`).
6. Rejet d'une demande sur sujet clôturé `SUJ-06` (`RG-02` -> HTTP `400`).
7. Sécurité RBAC : un étudiant ne peut pas statuer sur une demande (HTTP `403`).
8. Refus sans motif explicite rejeté (HTTP `400`).
9. Acceptation par responsable : statut `ACCEPTEE`, décrémentation `placesRestantes - 1`, auto-retrait de `DOS-2026-102` et `DOS-2026-103` (`RG-11`) et notifications envoyées à l'étudiant.
10. Isolation des données (`RNF-12`) : Firas ne voit que ses propres demandes.
11. Journal d'audit accessible au responsable et traçant `ACCEPTATION`.
12. Bascule statut sujet (`PATCH /api/sujets/:id/statut`) : rejet `403` pour étudiant, bascule `OUVERT` -> `CLOTURE` -> `OUVERT` et traces `CLOTURE_SUJET` / `REOUVERTURE_SUJET`.
13. Export CSV (`GET /api/export/demandes.csv`) : rejet `403` pour étudiant, `text/csv; charset=utf-8` avec les 11 en-têtes exacts et lignes attendues.
14. Demandes pré-chargées (`DOS-2026-102`) exposant correctement `lienCv`, contacts d'accord et `Madame Nihel Sahli`.
15. Unicité d'affectation (`RG-11`) : blocage d'une nouvelle candidature (`POST /api/demandes` -> `409`), rejet `400` sur dossier auto-retiré et blocage d'une seconde acceptation concurrente (`409`).
16. Journal d'audit traçant explicitement les actions `RETRAIT_AUTO` sur `DOS-2026-102` et `DOS-2026-103`.

### 11.2 Critères de recette qualité & UI
- **Zéro constat d'audit design :** exécution de `audit.py` sur `backend/public` -> `0 findings`, `0 tells`.
- **Vérification navigateur Playwright :** zéro erreur console/réseau sur `GET /`, rendu bureau (`1440px`) et mobile (`375px`, `scrollWidth <= innerWidth`), téléchargement Blob CSV validé.

---

## 12. Risques et Mesures Préventives

| Risque identifié | Probabilité | Impact | Mesure préventive & corrective |
|---|---|---|---|
| Sur-réservation d'un sujet à 1 place | Moyenne | Élevé | Vérification `placesRestantes <= 0` côté serveur dans `traiterDemande()` (HTTP `409`) et clôture automatique immédiate à `0`. |
| Migration destructive d'une base SQLite existante | Faible | Élevé | Inspection `PRAGMA table_info(demandes_stage)` avant `ALTER TABLE ADD COLUMN lienCv TEXT`. |
| Contournement d'autorisations par appel direct API | Moyenne | Critique | Double barrière `requireAuth` + `requireRole` sur chaque route protégée et filtrage SQL `etudiantId`. |
| Dérive fonctionnelle hors délai (scope creep P2/P3) | Moyenne | Moyen | Cloisonnement strict des livrables MVP P1 et report documenté des fonctionnalités P2/P3. |
| Régression d'affichage mobile ou accessibilité | Faible | Moyen | Règles `@media` testées à `375px`, contrastes vérifiés dans `MASTER.md` et support `prefers-reduced-motion`. |

---

## 13. Conception UML 2.5 (Draw.io)

Les quatre diagrammes normés UML 2.5 ont été modélisés au format éditable **draw.io** (`.drawio` dans `docs/diagrams/`, ouvrables sur `https://app.diagrams.net`) et exportés en PNG haute résolution :
- **Diagramme de Cas d'Utilisation (`diagramme_cas_utilisation.drawio` / `.png`) :** couvre les deux acteurs (`Étudiant`, `Responsable des Stages`), la frontière système et les relations `<<include>>` / `<<extend>>` (filtrage, règles `RG-02`/`RG-03`, compatibilité, accord PDF, décrémentation & notification, clôture/réouverture et export CSV).
- **Diagramme de Classes UML 2.5 (`diagramme_classes.drawio` / `.png`) :** modélise l'héritage (`Etudiant --|> Utilisateur`, `ResponsableStage --|> Utilisateur`), les entités du MVP (`Entreprise`, `SujetStage`, `DemandeStage`, `Notification`, `JournalAudit`), l'unicité d'affectation vers `Stage` (`0..1`, règle `RG-11`) et `Convention`, ainsi que les extensions P2 (`SuiviStage`, `RapportEvaluation`) avec 6 énumérations, visibilités `-`/`+`, multiplicités et méthodes.
- **Diagramme de Séquence (`diagramme_sequence.drawio` / `.png`) :** détaille les 4 phases du workflow complet entre acteurs, Interface Web, API REST, `StageService` et SQLite avec fragments combinés `alt` et `opt`.
- **Diagramme d'États-Transitions (`diagramme_etats.drawio` / `.png`) :** modélise conjointement le cycle de vie d'une `DemandeStage` (`SOUMISE`, `EN_EXAMEN`, `ACCEPTEE`, `REFUSEE`, `RETIREE` dont l'auto-retrait `RG-11`) et celui d'un `SujetStage` (`OUVERT`, `CLOTURE`).

---

## 14. Annexes et Références

### 14.1 Comptes de démonstration pré-chargés (`seed.js`)
| Rôle | Matricule | Nom complet | Email | Mot de passe |
|---|---|---|---|---|
| `ETUDIANT` | `ETU-2026-014` | Firas Ben Yacoub (`DSI`) | `firas@univ.tn` | `etudiant123` |
| `ETUDIANT` | `ETU-2026-028` | Sarra Trabelsi (`RSI`) | `sarra@univ.tn` | `etudiant123` |
| `RESPONSABLE` | `RESP-2026-001` | Madame Nihel Sahli | `nihel.sahli@univ.tn` | `responsable123` |
| `RESPONSABLE` | `RESP-2026-002` | Karim Mansouri (Vermeg) | `karim@vermeg.tn` | `responsable123` |

### 14.2 Format exact de l'export CSV (`GET /api/export/demandes.csv`)
En-tête UTF-8 (11 colonnes) :

`reference,etudiant,matricule,filiere,sujetCode,sujetTitre,entreprise,statut,scoreMatch,dateSoumission,dateDecision`

### 14.3 Références méthodologiques et normatives
1. **IEEE Std 830-1998** — *IEEE Recommended Practice for Software Requirements Specifications*.
2. **Ian Sommerville** — *Software Engineering* (10e édition), chapitres sur l'ingénierie des exigences et les tests.
3. **OMG UML 2.5.1** — *Unified Modeling Language Specification* (cas d'utilisation, classes, séquences, machines à états).
4. **W3C WCAG 2.1 (Niveau AA)** — *Web Content Accessibility Guidelines* (contraste >= 4.5:1 et navigation clavier).
