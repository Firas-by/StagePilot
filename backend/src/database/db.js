const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const dataDir = path.resolve(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'stagepilot.db');
const db = new DatabaseSync(dbPath);

// Activer les clés étrangères pour garantir l'intégrité référentielle
db.exec('PRAGMA foreign_keys = ON;');

/**
 * Initialise le schéma relationnel StagePilot (6 entités alignées sur le diagramme de classes UML)
 */
function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS utilisateurs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      matricule TEXT UNIQUE NOT NULL,
      nomComplet TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      motDePasseHash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ETUDIANT', 'RESPONSABLE')),
      filiere TEXT NOT NULL,
      competences TEXT NOT NULL DEFAULT '[]',
      dateCreation TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS entreprises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      raisonSociale TEXT NOT NULL,
      secteur TEXT NOT NULL,
      ville TEXT NOT NULL,
      contactEmail TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sujets_stage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      titre TEXT NOT NULL,
      description TEXT NOT NULL,
      typeStage TEXT NOT NULL CHECK(typeStage IN ('PFE', 'PERFECTIONNEMENT', 'INITIATION')),
      filiereCible TEXT NOT NULL,
      dureeSemaines INTEGER NOT NULL,
      lieu TEXT NOT NULL,
      competencesRequises TEXT NOT NULL DEFAULT '[]',
      placesTotal INTEGER NOT NULL,
      placesRestantes INTEGER NOT NULL,
      dateCloture TEXT NOT NULL,
      statut TEXT NOT NULL DEFAULT 'OUVERT' CHECK(statut IN ('OUVERT', 'CLOTURE')),
      entrepriseId INTEGER NOT NULL REFERENCES entreprises(id) ON DELETE CASCADE,
      responsableId INTEGER NOT NULL REFERENCES utilisateurs(id)
    );

    CREATE TABLE IF NOT EXISTS demandes_stage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reference TEXT UNIQUE NOT NULL,
      etudiantId INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
      sujetId INTEGER NOT NULL REFERENCES sujets_stage(id) ON DELETE CASCADE,
      statut TEXT NOT NULL CHECK(statut IN ('SOUMISE', 'EN_EXAMEN', 'ACCEPTEE', 'REFUSEE', 'RETIREE')),
      lettreMotivation TEXT NOT NULL,
      lienCv TEXT,
      competencesEtudiant TEXT NOT NULL DEFAULT '[]',
      scoreMatch INTEGER NOT NULL DEFAULT 0,
      totalCriteres INTEGER NOT NULL DEFAULT 0,
      commentaireDecision TEXT,
      dateSoumission TEXT NOT NULL,
      dateDecision TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      utilisateurId INTEGER NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
      demandeId INTEGER REFERENCES demandes_stage(id) ON DELETE CASCADE,
      titre TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('INFO', 'SUCCES', 'ALERTE')),
      lue INTEGER NOT NULL DEFAULT 0,
      dateCreation TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS journal_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      acteurId INTEGER REFERENCES utilisateurs(id),
      acteurNom TEXT NOT NULL,
      action TEXT NOT NULL,
      entite TEXT NOT NULL,
      entiteId TEXT NOT NULL,
      details TEXT NOT NULL,
      horodatage TEXT NOT NULL
    );
  `);

  // Migration douce pour bases SQLite existantes sans la colonne lienCv
  const colonnesDemande = db.prepare('PRAGMA table_info(demandes_stage)').all();
  if (!colonnesDemande.some(col => col.name === 'lienCv')) {
    db.exec('ALTER TABLE demandes_stage ADD COLUMN lienCv TEXT;');
  }
}

initSchema();

module.exports = { db, initSchema };
