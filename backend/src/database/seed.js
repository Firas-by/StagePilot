const bcrypt = require('bcryptjs');
const { db, initSchema } = require('./db');

/**
 * Peuple la base SQLite avec un jeu de données réaliste pour démonstration MVP.
 * Peut être ré-exécuté à volonté (idempotent via reset contrôlé).
 */
function seedDatabase() {
  initSchema();

  db.exec(`
    DELETE FROM journal_audit;
    DELETE FROM notifications;
    DELETE FROM demandes_stage;
    DELETE FROM sujets_stage;
    DELETE FROM entreprises;
    DELETE FROM utilisateurs;
    DELETE FROM sqlite_sequence;
  `);

  const now = new Date();
  const isoNow = now.toISOString();
  const minusHours = (h) => new Date(now.getTime() - h * 3600 * 1000).toISOString();

  const studentHash = bcrypt.hashSync('etudiant123', 8);
  const respHash = bcrypt.hashSync('responsable123', 8);

  // 1. Utilisateurs (2 Étudiants + 2 Responsables)
  const insertUser = db.prepare(`
    INSERT INTO utilisateurs (matricule, nomComplet, email, motDePasseHash, role, filiere, competences, dateCreation)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const etu1 = insertUser.run(
    'ETU-2026-014',
    'Firas Ben Yacoub',
    'firas@univ.tn',
    studentHash,
    'ETUDIANT',
    'DSI',
    JSON.stringify(['Node.js', 'SQL', 'JavaScript', 'UML', 'Git']),
    isoNow
  ).lastInsertRowid;

  const etu2 = insertUser.run(
    'ETU-2026-028',
    'Sarra Trabelsi',
    'sarra@univ.tn',
    studentHash,
    'ETUDIANT',
    'RSI',
    JSON.stringify(['Linux', 'Docker', 'Python', 'Reseaux', 'SQL']),
    isoNow
  ).lastInsertRowid;

  const resp1 = insertUser.run(
    'RESP-2026-001',
    'Madame Nihel Sahli',
    'nihel.sahli@univ.tn',
    respHash,
    'RESPONSABLE',
    'Direction des Stages IT',
    JSON.stringify(['Gouvernance', 'UML', 'Audit']),
    isoNow
  ).lastInsertRowid;

  const resp2 = insertUser.run(
    'RESP-2026-002',
    'Karim Mansouri (Vermeg)',
    'karim@vermeg.tn',
    respHash,
    'RESPONSABLE',
    'Partenaire Entreprise',
    JSON.stringify(['Node.js', 'Java', 'Architecture']),
    isoNow
  ).lastInsertRowid;

  // 2. Entreprises & Organismes d'accueil
  const insertEntreprise = db.prepare(`
    INSERT INTO entreprises (raisonSociale, secteur, ville, contactEmail)
    VALUES (?, ?, ?, ?)
  `);

  const entVermeg = insertEntreprise.run('Vermeg Tunisia', 'Fintech & Logiciels Bancaires', 'Tunis (Lac 1)', 'stages@vermeg.tn').lastInsertRowid;
  const entTelnet = insertEntreprise.run('Telnet Holding', 'Ingenierie & Systemes Embarques', 'Ariana (Technopole)', 'pfe@telnet.tn').lastInsertRowid;
  const entSofrecom = insertEntreprise.run('Sofrecom Tunisie', 'Conseil IT & Telecoms', 'Tunis (Centre Urbain Nord)', 'campus@sofrecom.tn').lastInsertRowid;
  const entLabo = insertEntreprise.run('Laboratoire RIADI', 'Recherche & IA Appliquee', 'La Manouba', 'contact@riadi.rnu.tn').lastInsertRowid;

  // 3. Sujets de stage disponibles (6 sujets réalistes)
  const insertSujet = db.prepare(`
    INSERT INTO sujets_stage (
      code, titre, description, typeStage, filiereCible, dureeSemaines, lieu,
      competencesRequises, placesTotal, placesRestantes, dateCloture, statut, entrepriseId, responsableId
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const suj1 = insertSujet.run(
    'SUJ-01',
    'API REST & Portail Temps Reel de Suivi Bancaire',
    'Conception et developpement d une passerelle Node.js + SQLite/PostgreSQL avec journalisation des transactions et tableau de bord analytique.',
    'PFE',
    'DSI',
    16,
    'Tunis (Lac 1)',
    JSON.stringify(['Node.js', 'SQL', 'JavaScript', 'UML']),
    2,
    2,
    '2027-01-31',
    'OUVERT',
    entVermeg,
    resp1
  ).lastInsertRowid;

  const suj2 = insertSujet.run(
    'SUJ-02',
    'Automatisation CI/CD & Conteneurisation de Microservices',
    'Mise en place de pipelines de deploiement reproductibles sous Docker, monitoring Linux et durcissement reseau des environnements de test.',
    'PFE',
    'RSI',
    16,
    'Tunis (Centre Urbain Nord)',
    JSON.stringify(['Docker', 'Linux', 'Reseaux', 'Git']),
    2,
    2,
    '2027-01-25',
    'OUVERT',
    entSofrecom,
    resp1
  ).lastInsertRowid;

  const suj3 = insertSujet.run(
    'SUJ-03',
    'Passerelle IoT & Collecte de Telemetrie Industrielle',
    'Developpement d un collecteur leger en Python/Node.js pour remonter les capteurs terrain et detecter les anomalies en temps reel.',
    'PERFECTIONNEMENT',
    'SEM',
    4,
    'Ariana (Technopole)',
    JSON.stringify(['Python', 'Linux', 'SQL', 'Reseaux']),
    3,
    2,
    '2027-02-15',
    'OUVERT',
    entTelnet,
    resp2
  ).lastInsertRowid;

  const suj4 = insertSujet.run(
    'SUJ-04',
    'Indexation Semantique de Documents Universitaires',
    'Creation d un outil web d archivage et de recherche rapide pour les memoires et rapports de stage avec export structure.',
    'PFE',
    'DSI',
    16,
    'La Manouba',
    JSON.stringify(['Python', 'SQL', 'JavaScript', 'UML']),
    1,
    1,
    '2027-01-20',
    'OUVERT',
    entLabo,
    resp1
  ).lastInsertRowid;

  const suj5 = insertSujet.run(
    'SUJ-05',
    'Refonte Front-end & Accessibilite d un Guichet Etudiant',
    'Amelioration de l ergonomie web (contraste WCAG AA, navigation clavier, responsive mobile) et optimisation des formulaires d inscription.',
    'INITIATION',
    'DSI',
    4,
    'Tunis (Centre Urbain Nord)',
    JSON.stringify(['JavaScript', 'CSS', 'Git', 'UML']),
    2,
    2,
    '2027-02-10',
    'OUVERT',
    entSofrecom,
    resp1
  ).lastInsertRowid;

  const suj6 = insertSujet.run(
    'SUJ-06',
    'Audit de Securite & Scan de Vulnerabilites Web',
    'Campagne de tests d intrusion maitrises (OWASP Top 10) et redaction d un plan de remediation pour les applications internes.',
    'PFE',
    'RSI',
    16,
    'Tunis (Lac 1)',
    JSON.stringify(['Reseaux', 'Linux', 'Python', 'SQL']),
    1,
    0,
    '2026-12-20',
    'CLOTURE',
    entVermeg,
    resp2
  ).lastInsertRowid;

  // 4. Demandes de stage pré-chargées (pour illustrer tout le cycle dès l'ouverture)
  const insertDemande = db.prepare(`
    INSERT INTO demandes_stage (
      reference, etudiantId, sujetId, statut, lettreMotivation, lienCv,
      competencesEtudiant, scoreMatch, totalCriteres, commentaireDecision, dateSoumission, dateDecision
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Demande 1 (Sarra -> SUJ-03 : ACCEPTEE)
  const dem1 = insertDemande.run(
    'DOS-2026-101',
    etu2,
    suj3,
    'ACCEPTEE',
    'Passionnee par la telemetrie et les systemes Linux, j ai deja realise un projet de collecte MQTT en Python lors du semestre precedent.',
    'https://portfolio.univ.tn/cv/sarra-trabelsi.pdf',
    JSON.stringify(['Linux', 'Docker', 'Python', 'Reseaux', 'SQL']),
    4,
    4,
    'Profil technique tres solide (4/4 criteres). Accord confirme pour la session de fevrier.',
    minusHours(36),
    minusHours(12)
  ).lastInsertRowid;

  // Demande 2 (Firas -> SUJ-04 : EN_EXAMEN, prête à être acceptée/refusée)
  const dem2 = insertDemande.run(
    'DOS-2026-102',
    etu1,
    suj4,
    'EN_EXAMEN',
    'Je souhaite mettre en pratique ma maitrise de SQL, JavaScript et de la modelisation UML pour structurer la base de memoires du laboratoire RIADI.',
    'https://github.com/firas-by/cv-stage-2026',
    JSON.stringify(['Node.js', 'SQL', 'JavaScript', 'UML', 'Git']),
    3,
    4,
    null,
    minusHours(5),
    null
  ).lastInsertRowid;

  // Demande 3 (Firas -> SUJ-02 : SOUMISE, en attente pour demontrer RG-11 auto-retrait si DOS-2026-102 est acceptee)
  const dem3 = insertDemande.run(
    'DOS-2026-103',
    etu1,
    suj2,
    'SOUMISE',
    'Interesse par les pipelines Docker et Linux, je souhaite elargir mes competences DevOps au sein de Sofrecom Tunisie.',
    'https://github.com/firas-by/cv-stage-2026',
    JSON.stringify(['Node.js', 'SQL', 'JavaScript', 'UML', 'Git']),
    1,
    4,
    null,
    minusHours(2),
    null
  ).lastInsertRowid;

  // 5. Notifications associées
  const insertNotif = db.prepare(`
    INSERT INTO notifications (utilisateurId, demandeId, titre, message, type, lue, dateCreation)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertNotif.run(
    etu2,
    dem1,
    'Demande acceptee (DOS-2026-101)',
    'Votre candidature pour "Passerelle IoT & Collecte de Telemetrie" a ete acceptee. Votre fiche d accord est prete.',
    'SUCCES',
    0,
    minusHours(12)
  );

  insertNotif.run(
    etu1,
    dem2,
    'Dossier en cours d examen (DOS-2026-102)',
    'Madame Nihel Sahli consulte actuellement votre demande pour le sujet SUJ-04.',
    'INFO',
    0,
    minusHours(4)
  );

  insertNotif.run(
    resp1,
    dem3,
    'Nouvelle demande recue (DOS-2026-103)',
    'Firas Ben Yacoub a soumis une demande pour le sujet SUJ-02 (Sofrecom Tunisie).',
    'INFO',
    0,
    minusHours(2)
  );

  // 6. Journal d'audit initial
  const insertAudit = db.prepare(`
    INSERT INTO journal_audit (acteurId, acteurNom, action, entite, entiteId, details, horodatage)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertAudit.run(etu2, 'Sarra Trabelsi', 'SOUMISSION', 'DemandeStage', 'DOS-2026-101', 'Soumission sur SUJ-03 (Score 4/4)', minusHours(36));
  insertAudit.run(resp2, 'Karim Mansouri (Vermeg)', 'ACCEPTATION', 'DemandeStage', 'DOS-2026-101', 'Decision ACCEPTEE ; places SUJ-03 decremente (3 -> 2)', minusHours(12));
  insertAudit.run(etu1, 'Firas Ben Yacoub', 'SOUMISSION', 'DemandeStage', 'DOS-2026-102', 'Soumission sur SUJ-04 (Score 3/4)', minusHours(5));
  insertAudit.run(resp1, 'Madame Nihel Sahli', 'MISE_EN_EXAMEN', 'DemandeStage', 'DOS-2026-102', 'Passage du dossier en cours d examen', minusHours(4));
  insertAudit.run(etu1, 'Firas Ben Yacoub', 'SOUMISSION', 'DemandeStage', 'DOS-2026-103', 'Soumission sur SUJ-02 (Score 1/4)', minusHours(2));

  console.log('Base SQLite StagePilot initialisee avec succes (4 utilisateurs, 4 entreprises, 6 sujets, 3 demandes).');
}

if (require.main === module) {
  seedDatabase();
}

module.exports = { seedDatabase };
