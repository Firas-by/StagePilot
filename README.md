# StagePilot — Plateforme de Gestion des Sujets et Demandes de Stage

> **Important — Statut Prototype / Démo MVP :**  
> Le code exécutable présent dans ce dépôt (`Node.js v22 + Express + SQLite natif node:sqlite + HTML5/CSS3/ES6 + GSAP`) constitue **exclusivement un prototype de démonstration fonctionnel (MVP)** conçu pour valider rapidement les parcours utilisateurs, les règles métier et l'ergonomie sans serveur externe ni étape de compilation.  
> **Architecture cible de production :** Pour le déploiement final de la plateforme, la pile retenue est **Angular / React (TypeScript)** côté front-end, **Java Spring Boot (Spring Web + Spring Security + JPA)** côté back-end, et **PostgreSQL** pour la persistance relationnelle.

---

## Pile Technologique : Démo MVP vs Cible Production

| Couche | Prototype MVP Démo (actuel) | Architecture Cible (Production) |
|---|---|---|
| **Client Web** | HTML5 sémantique, CSS3 (`MASTER.md`), JavaScript ES6 natif, GSAP `3.12.5` | **Angular** ou **React** (TypeScript, SPA modulaire) |
| **Backend & API REST** | Node.js v22 + Express `^4.21.2` + `cors` | **Java Spring Boot** (Spring Web, JPA / Hibernate) |
| **Authentification & RBAC** | `jsonwebtoken` (`HS256`, 24h) + `bcryptjs` | **Spring Security** (JWT / OAuth2 & rôles RBAC) |
| **Base de données** | SQLite natif (`node:sqlite`, fichier unique `stagepilot.db`) | **PostgreSQL** (schéma relationnel normalisé + migrations Flyway) |

---

## Fonctionnalités Clés du MVP Démo

1. **Parcours Complet de Demande de Stage (Cahier des Charges) :**
   - Consultation et filtrage multicritère des sujets disponibles (`PFE`, `PERFECTIONNEMENT`, `INITIATION` ; filières `DSI`, `RSI`, `SEM` ; places ouvertes uniquement).
   - Soumission d'une candidature avec lettre de motivation et **lien CV/portfolio optionnel (`lienCv`)**, transmise instantanément au responsable concerné.
   - **Règle d'unicité d'affectation & Auto-retrait (`RG-11`) :** dès qu'un étudiant est `ACCEPTEE` sur un sujet, toutes ses autres candidatures en attente (`SOUMISE` / `EN_EXAMEN`) passent automatiquement à `RETIREE` (avec notification et trace `RETRAIT_AUTO` dans le journal d'audit), et toute nouvelle candidature est bloquée (`HTTP 409`).
   - Espace **Responsable des Stages** (boîte de triage en vue scindée, gestion des sujets et journal d'audit) permettant d'examiner chaque dossier, de consulter le CV, d'**Accepter** ou de **Refuser avec motif obligatoire**, de **clôturer / réouvrir un sujet** (`PATCH /api/sujets/:id/statut`) et d'**exporter les demandes en CSV UTF-8** (`GET /api/export/demandes.csv`).
   - Notification en direct et affichage du verdict côté étudiant.

2. **Apports Originaux :**
   - **Circuit du Dossier en 4 étapes** (`Soumise -> En examen -> Décision -> Accord`) animé via GSAP (`scaleX` + tampon de validation, respectant `prefers-reduced-motion`).
   - **Score de Compatibilité Transparent (`X/Y`) :** calcul en temps réel entre les compétences cochées par l'étudiant et celles exigées par le sujet.
   - **Règles de Gestion Serveur (`RG-01` à `RG-11`) :** anti-doublon (`409`), blocage sur sujet clôturé (`400`), unicité d'affectation & auto-retrait (`RG-11`), décrémentation atomique des places à l'acceptation et clôture automatique à 0 place.
   - **Attestation Officielle d'Acceptation de Stage & Pré-Convention (A4)** générée et imprimable en PDF (`@media print`) dès l'acceptation.
   - **Journal d'Audit Horodaté** traçant soumissions, mises en examen, décisions, retraits manuels et automatiques (`RETRAIT_AUTO`), publications, clôtures/réouvertures et exports CSV.

---

## Documentation, Cahier des Charges & Conception UML 2.5

Le cahier des charges complet et les quatre diagrammes UML 2.5 (au format **draw.io** éditable sur [app.diagrams.net](https://app.diagrams.net) et exports PNG haute résolution) sont disponibles dans `docs/` :

- **[Cahier des Charges StagePilot — PDF Imprimable](docs/Cahier_des_charges_StagePilot.pdf)** · [Source Markdown](docs/01_cahier_des_charges_stagepilot.md)
- **[Diagramme de Classes UML 2.5 (PNG)](docs/diagrams/diagramme_classes.png)** · [Source draw.io](docs/diagrams/diagramme_classes.drawio)
- **[Diagramme de Cas d'Utilisation (PNG)](docs/diagrams/diagramme_cas_utilisation.png)** · [Source draw.io](docs/diagrams/diagramme_cas_utilisation.drawio)
- **[Diagramme de Séquence (PNG)](docs/diagrams/diagramme_sequence.png)** · [Source draw.io](docs/diagrams/diagramme_sequence.drawio)
- **[Diagramme d'États-Transitions (PNG)](docs/diagrams/diagramme_etats.png)** · [Source draw.io](docs/diagrams/diagramme_etats.drawio)
- **[Présentation de Soutenance (PowerPoint)](docs/StagePilot_Presentation.pptx)**

---

## Démarrage Rapide (Prototype Démo)

**Prérequis :** Node.js **v22+** (fournit `node:sqlite`).

```bash
npm --prefix backend install
npm run seed
npm start
```
*(Ou depuis `backend/` : `npm install && npm run seed && npm start`.)*

Ouvrez ensuite **`http://localhost:3006`**.

### Comptes de Démonstration (et bascule 1-clic intégrée dans l'en-tête)
| Rôle | Email | Mot de passe |
|---|---|---|
| **Étudiant 1 (DSI)** | `firas@univ.tn` | `etudiant123` |
| **Étudiante 2 (RSI)** | `sarra@univ.tn` | `etudiant123` |
| **Responsable Stages** | `nihel.sahli@univ.tn` | `responsable123` |
| **Responsable Entreprise** | `karim@vermeg.tn` | `responsable123` |

---

## Tests Automatisés

```bash
npm test
```
Vérifie **16 assertions bout-en-bout** (`backend/tests/stagepilot.test.js`) : authentification JWT, compatibilité `4/4`, soumission + `lienCv`, anti-doublon `RG-03`, sujet clôturé `RG-02`, RBAC `403`, refus sans motif `400`, acceptation + décrémentation des places + auto-retrait `RG-11` (`RETRAIT_AUTO`) + blocage double affectation `409`, bascule statut sujet `PATCH /api/sujets/:id/statut` et export CSV UTF-8 `GET /api/export/demandes.csv`.
