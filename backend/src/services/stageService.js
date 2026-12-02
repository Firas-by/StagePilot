const { db } = require('../database/db');

function parseTags(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Calcule l'intersection transparente entre les compétences de l'étudiant et celles du sujet.
 * Retourne le nombre de critères couverts, le total requis et les compétences correspondantes.
 */
function calculerCompatibilite(etudiantCompetences, sujetCompetences) {
  const normalizedStudent = new Set(etudiantCompetences.map(c => c.trim().toLowerCase()));
  const matched = sujetCompetences.filter(req => normalizedStudent.has(req.trim().toLowerCase()));
  return {
    scoreMatch: matched.length,
    totalCriteres: sujetCompetences.length,
    competencesCochees: matched
  };
}

function enregistrerAudit(acteurId, acteurNom, action, entite, entiteId, details) {
  db.prepare(`
    INSERT INTO journal_audit (acteurId, acteurNom, action, entite, entiteId, details, horodatage)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(acteurId, acteurNom, action, entite, String(entiteId), details, new Date().toISOString());
}

function creerNotification(utilisateurId, demandeId, titre, message, type = 'INFO') {
  db.prepare(`
    INSERT INTO notifications (utilisateurId, demandeId, titre, message, type, lue, dateCreation)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(utilisateurId, demandeId, titre, message, type, new Date().toISOString());
}

/**
 * Liste les sujets de stage enrichis avec les informations entreprise, responsable et compatibilité.
 */
function listerSujets(filters = {}, etudiant = null) {
  let sql = `
    SELECT
      s.*,
      e.raisonSociale AS entrepriseNom,
      e.secteur AS entrepriseSecteur,
      e.ville AS entrepriseVille,
      u.nomComplet AS responsableNom,
      u.email AS responsableEmail
    FROM sujets_stage s
    JOIN entreprises e ON e.id = s.entrepriseId
    JOIN utilisateurs u ON u.id = s.responsableId
    WHERE 1=1
  `;
  const params = [];

  if (filters.typeStage && filters.typeStage !== 'TOUS') {
    sql += ' AND s.typeStage = ?';
    params.push(filters.typeStage.toUpperCase());
  }
  if (filters.filiere && filters.filiere !== 'TOUTES') {
    sql += ' AND (s.filiereCible = ? OR s.filiereCible = ?)';
    params.push(filters.filiere.toUpperCase(), 'TOUTES');
  }
  if (filters.ouvertsUniquement === 'true' || filters.ouvertsUniquement === true) {
    sql += " AND s.statut = 'OUVERT' AND s.placesRestantes > 0";
  }
  if (filters.q) {
    sql += ' AND (LOWER(s.titre) LIKE ? OR LOWER(s.description) LIKE ? OR LOWER(e.raisonSociale) LIKE ? OR LOWER(s.code) LIKE ?)';
    const pattern = `%${filters.q.trim().toLowerCase()}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  sql += " ORDER BY CASE WHEN s.statut = 'OUVERT' THEN 0 ELSE 1 END, s.id ASC";
  const rows = db.prepare(sql).all(...params);

  const studentSkills = etudiant ? parseTags(etudiant.competences) : [];

  return rows.map(row => {
    const reqSkills = parseTags(row.competencesRequises);
    const match = etudiant ? calculerCompatibilite(studentSkills, reqSkills) : null;
    return {
      ...row,
      competencesRequises: reqSkills,
      compatibilite: match
    };
  });
}

/**
 * Soumet une demande de stage par un étudiant authentifié.
 * Applique les règles métier : sujet ouvert, places restantes > 0, anti-doublon (RG-02, RG-03).
 */
function soumettreDemande({ etudiantId, sujetId, lettreMotivation, competencesOverride, lienCv }) {
  const etudiant = db.prepare('SELECT * FROM utilisateurs WHERE id = ? AND role = ?').get(etudiantId, 'ETUDIANT');
  if (!etudiant) {
    throw Object.assign(new Error('Étudiant introuvable.'), { status: 404 });
  }

  const sujet = db.prepare(`
    SELECT s.*, e.raisonSociale AS entrepriseNom
    FROM sujets_stage s
    JOIN entreprises e ON e.id = s.entrepriseId
    WHERE s.id = ?
  `).get(sujetId);

  if (!sujet) {
    throw Object.assign(new Error('Sujet de stage introuvable.'), { status: 404 });
  }
  if (sujet.statut !== 'OUVERT' || sujet.placesRestantes <= 0) {
    throw Object.assign(new Error('Ce sujet est clôturé ou n a plus de places disponibles (RG-02).'), { status: 400 });
  }

  const stageValide = db.prepare(`
    SELECT id, reference FROM demandes_stage
    WHERE etudiantId = ? AND statut = 'ACCEPTEE'
  `).get(etudiantId);

  if (stageValide) {
    throw Object.assign(
      new Error(`Vous avez déjà un stage validé (${stageValide.reference}) ; vous ne pouvez plus postuler à d'autres sujets (RG-11).`),
      { status: 409 }
    );
  }

  const doublon = db.prepare(`
    SELECT id, reference, statut FROM demandes_stage
    WHERE etudiantId = ? AND sujetId = ? AND statut != 'RETIREE'
  `).get(etudiantId, sujetId);

  if (doublon) {
    throw Object.assign(new Error(`Vous avez déjà soumis une demande (${doublon.reference}) sur ce sujet (RG-03).`), { status: 409 });
  }

  if (!lettreMotivation || lettreMotivation.trim().length < 20) {
    throw Object.assign(new Error('Veuillez rédiger une motivation d au moins 20 caractères.'), { status: 400 });
  }

  let cleanLienCv = null;
  if (typeof lienCv === 'string' && lienCv.trim()) {
    cleanLienCv = lienCv.trim();
    if (/^(javascript|data|vbscript):/i.test(cleanLienCv)) {
      throw Object.assign(new Error('Lien CV invalide.'), { status: 400 });
    }
  }

  const studentSkills = Array.isArray(competencesOverride) && competencesOverride.length > 0
    ? competencesOverride
    : parseTags(etudiant.competences);
  const reqSkills = parseTags(sujet.competencesRequises);
  const match = calculerCompatibilite(studentSkills, reqSkills);

  const countRow = db.prepare('SELECT COUNT(*) AS total FROM demandes_stage').get();
  const reference = `DOS-2026-${101 + Number(countRow.total)}`;
  const nowIso = new Date().toISOString();

  const res = db.prepare(`
    INSERT INTO demandes_stage (
      reference, etudiantId, sujetId, statut, lettreMotivation, lienCv,
      competencesEtudiant, scoreMatch, totalCriteres, dateSoumission
    ) VALUES (?, ?, ?, 'SOUMISE', ?, ?, ?, ?, ?, ?)
  `).run(
    reference,
    etudiantId,
    sujetId,
    lettreMotivation.trim(),
    cleanLienCv,
    JSON.stringify(studentSkills),
    match.scoreMatch,
    match.totalCriteres,
    nowIso
  );

  const demandeId = Number(res.lastInsertRowid);

  // Transmettre au responsable concerné via notification + audit
  creerNotification(
    sujet.responsableId,
    demandeId,
    `Nouvelle demande recue (${reference})`,
    `${etudiant.nomComplet} (${etudiant.filiere}) a postule pour ${sujet.code} : ${sujet.titre}.`,
    'INFO'
  );

  enregistrerAudit(
    etudiant.id,
    etudiant.nomComplet,
    'SOUMISSION',
    'DemandeStage',
    reference,
    `Demande soumise sur ${sujet.code} (${sujet.entrepriseNom}) - Match ${match.scoreMatch}/${match.totalCriteres}`
  );

  return getDemandeById(demandeId);
}

const DEMANDE_SELECT_SQL = `
  SELECT
    d.*,
    u.nomComplet AS etudiantNom,
    u.matricule AS etudiantMatricule,
    u.email AS etudiantEmail,
    u.filiere AS etudiantFiliere,
    s.code AS sujetCode,
    s.titre AS sujetTitre,
    s.typeStage AS sujetType,
    s.dureeSemaines AS sujetDuree,
    s.lieu AS sujetLieu,
    s.competencesRequises AS sujetCompetences,
    s.placesRestantes AS sujetPlacesRestantes,
    s.statut AS sujetStatut,
    s.responsableId AS responsableId,
    r.nomComplet AS responsableNom,
    r.email AS responsableEmail,
    e.raisonSociale AS entrepriseNom,
    e.secteur AS entrepriseSecteur,
    e.ville AS entrepriseVille,
    e.contactEmail AS entrepriseContact
  FROM demandes_stage d
  JOIN utilisateurs u ON u.id = d.etudiantId
  JOIN sujets_stage s ON s.id = d.sujetId
  JOIN utilisateurs r ON r.id = s.responsableId
  JOIN entreprises e ON e.id = s.entrepriseId
`;

function formatDemandeRow(row) {
  return {
    ...row,
    competencesEtudiant: parseTags(row.competencesEtudiant),
    sujetCompetences: parseTags(row.sujetCompetences)
  };
}

/**
 * Récupère une demande complète avec les jointures étudiant, sujet, entreprise et responsable.
 */
function getDemandeById(demandeId) {
  const row = db.prepare(`${DEMANDE_SELECT_SQL} WHERE d.id = ?`).get(demandeId);
  return row ? formatDemandeRow(row) : null;
}

/**
 * Liste les demandes selon le rôle :
 * - ETUDIANT : uniquement ses propres demandes (RNF-12)
 * - RESPONSABLE : toutes les demandes (avec filtre éventuel sur ses sujets ou toutes)
 */
function listerDemandesPourUtilisateur(user) {
  let sql = DEMANDE_SELECT_SQL;
  const params = [];

  if (user.role === 'ETUDIANT') {
    sql += ' WHERE d.etudiantId = ?';
    params.push(user.id);
  }

  sql += ' ORDER BY d.id DESC';
  const rows = db.prepare(sql).all(...params);

  return rows.map(formatDemandeRow);
}

/**
 * Décision ou mise en examen par un responsable (EN_EXAMEN, ACCEPTEE, REFUSEE).
 * Décrémente atomiquement placesRestantes en cas d'acceptation et clôt le sujet si plein.
 */
function traiterDemande({ demandeId, responsable, decision, commentaire }) {
  const demande = getDemandeById(demandeId);
  if (!demande) {
    throw Object.assign(new Error('Demande de stage introuvable.'), { status: 404 });
  }

  const statutsValides = ['EN_EXAMEN', 'ACCEPTEE', 'REFUSEE'];
  if (!statutsValides.includes(decision)) {
    throw Object.assign(new Error('Statut de décision invalide.'), { status: 400 });
  }

  if (demande.statut === 'RETIREE') {
    throw Object.assign(new Error('Impossible de traiter une demande retirée par l étudiant.'), { status: 400 });
  }

  if (decision === 'REFUSEE' && (!commentaire || commentaire.trim().length < 5)) {
    throw Object.assign(new Error('Un motif explicite est obligatoire en cas de refus.'), { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const autoRetirees = [];

  if (decision === 'ACCEPTEE' && demande.statut !== 'ACCEPTEE') {
    const autreAcceptee = db.prepare(`
      SELECT id, reference FROM demandes_stage
      WHERE etudiantId = ? AND statut = 'ACCEPTEE' AND id != ?
    `).get(demande.etudiantId, demandeId);

    if (autreAcceptee) {
      throw Object.assign(
        new Error(`Cet étudiant possède déjà un stage validé (${autreAcceptee.reference}) (RG-11).`),
        { status: 409 }
      );
    }

    if (demande.sujetPlacesRestantes <= 0) {
      throw Object.assign(new Error('Plus aucune place disponible sur ce sujet.'), { status: 409 });
    }
    const newPlaces = demande.sujetPlacesRestantes - 1;
    const newSujetStatut = newPlaces === 0 ? 'CLOTURE' : 'OUVERT';
    db.prepare('UPDATE sujets_stage SET placesRestantes = ?, statut = ? WHERE id = ?')
      .run(newPlaces, newSujetStatut, demande.sujetId);
  }

  const dateDec = decision === 'EN_EXAMEN' ? null : nowIso;
  db.prepare(`
    UPDATE demandes_stage
    SET statut = ?, commentaireDecision = ?, dateDecision = ?
    WHERE id = ?
  `).run(decision, commentaire ? commentaire.trim() : null, dateDec, demandeId);

  // RG-11 : Auto-retrait des autres demandes en attente (SOUMISE / EN_EXAMEN) dès qu'un stage est accepté
  if (decision === 'ACCEPTEE') {
    const pendingOthers = db.prepare(`
      SELECT id, reference, sujetId FROM demandes_stage
      WHERE etudiantId = ? AND id != ? AND statut IN ('SOUMISE', 'EN_EXAMEN')
    `).all(demande.etudiantId, demandeId);

    if (pendingOthers.length > 0) {
      const motifAuto = `Retrait automatique : stage deja valide sur ${demande.reference}.`;
      const updateOther = db.prepare(`
        UPDATE demandes_stage
        SET statut = 'RETIREE', commentaireDecision = ?, dateDecision = ?
        WHERE id = ?
      `);

      for (const other of pendingOthers) {
        updateOther.run(motifAuto, nowIso, other.id);
        autoRetirees.push(other.reference);
        enregistrerAudit(
          responsable.id,
          responsable.nomComplet,
          'RETRAIT_AUTO',
          'DemandeStage',
          other.reference,
          motifAuto
        );
      }

      creerNotification(
        demande.etudiantId,
        demandeId,
        `Retrait automatique (${autoRetirees.join(', ')})`,
        `Suite a la validation de ${demande.reference}, vos autres candidatures en attente (${autoRetirees.join(', ')}) ont ete retirees automatiquement (RG-11).`,
        'INFO'
      );
    }
  }

  const notifTitle = decision === 'ACCEPTEE'
    ? `Demande acceptee (${demande.reference})`
    : decision === 'REFUSEE'
      ? `Demande refusee (${demande.reference})`
      : `Dossier mis en examen (${demande.reference})`;

  const notifMsg = decision === 'ACCEPTEE'
    ? `Felicitations ! Votre stage "${demande.sujetTitre}" chez ${demande.entrepriseNom} a ete valide par ${responsable.nomComplet}.`
    : decision === 'REFUSEE'
      ? `Votre demande pour "${demande.sujetTitre}" n a pas ete retenue. Motif : ${commentaire.trim()}`
      : `${responsable.nomComplet} examine actuellement votre dossier pour "${demande.sujetTitre}".`;

  creerNotification(
    demande.etudiantId,
    demande.id,
    notifTitle,
    notifMsg,
    decision === 'ACCEPTEE' ? 'SUCCES' : (decision === 'REFUSEE' ? 'ALERTE' : 'INFO')
  );

  enregistrerAudit(
    responsable.id,
    responsable.nomComplet,
    decision === 'ACCEPTEE' ? 'ACCEPTATION' : (decision === 'REFUSEE' ? 'REFUS' : 'MISE_EN_EXAMEN'),
    'DemandeStage',
    demande.reference,
    commentaire ? commentaire.trim() : `Transition vers ${decision}`
  );

  return { demande: getDemandeById(demandeId), autoRetirees };
}

/**
 * Permet à l'étudiant de retirer sa propre demande tant qu'elle n'est pas finalisée.
 */
function retirerDemande(demandeId, etudiant) {
  const demande = getDemandeById(demandeId);
  if (!demande) {
    throw Object.assign(new Error('Demande introuvable.'), { status: 404 });
  }
  if (demande.etudiantId !== etudiant.id) {
    throw Object.assign(new Error('Vous ne pouvez retirer que vos propres demandes.'), { status: 403 });
  }
  if (['ACCEPTEE', 'REFUSEE', 'RETIREE'].includes(demande.statut)) {
    throw Object.assign(new Error('Cette demande ne peut plus être retirée.'), { status: 400 });
  }

  db.prepare(`UPDATE demandes_stage SET statut = 'RETIREE', dateDecision = ? WHERE id = ?`)
    .run(new Date().toISOString(), demandeId);

  enregistrerAudit(
    etudiant.id,
    etudiant.nomComplet,
    'RETRAIT',
    'DemandeStage',
    demande.reference,
    `Retrait volontaire de la candidature sur ${demande.sujetCode}`
  );

  return getDemandeById(demandeId);
}

/**
 * Permet à un responsable de publier un nouveau sujet de stage pendant la démonstration.
 */
function creerSujet(payload, responsable) {
  const { titre, description, typeStage, filiereCible, dureeSemaines, lieu, competencesRequises, placesTotal, entrepriseId, dateCloture } = payload;
  if (!titre || !description || !entrepriseId) {
    throw Object.assign(new Error('Titre, description et entreprise sont obligatoires.'), { status: 400 });
  }

  const countRow = db.prepare('SELECT COUNT(*) AS total FROM sujets_stage').get();
  const code = `SUJ-${String(Number(countRow.total) + 1).padStart(2, '0')}`;
  const places = Math.max(1, parseInt(placesTotal, 10) || 1);
  const skills = Array.isArray(competencesRequises)
    ? competencesRequises
    : String(competencesRequises || '').split(',').map(s => s.trim()).filter(Boolean);

  const res = db.prepare(`
    INSERT INTO sujets_stage (
      code, titre, description, typeStage, filiereCible, dureeSemaines, lieu,
      competencesRequises, placesTotal, placesRestantes, dateCloture, statut, entrepriseId, responsableId
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OUVERT', ?, ?)
  `).run(
    code,
    titre.trim(),
    description.trim(),
    (typeStage || 'PFE').toUpperCase(),
    (filiereCible || 'DSI').toUpperCase(),
    parseInt(dureeSemaines, 10) || 16,
    (lieu || 'Tunis').trim(),
    JSON.stringify(skills),
    places,
    places,
    dateCloture || '2027-02-28',
    Number(entrepriseId),
    responsable.id
  );

  enregistrerAudit(
    responsable.id,
    responsable.nomComplet,
    'PUBLICATION_SUJET',
    'SujetStage',
    code,
    `Nouveau sujet publie : ${titre.trim()} (${places} place(s))`
  );

  return db.prepare('SELECT * FROM sujets_stage WHERE id = ?').get(Number(res.lastInsertRowid));
}

/**
 * Bascule le statut d'un sujet de stage entre OUVERT et CLOTURE (RESPONSABLE).
 */
function basculerStatutSujet({ sujetId, responsable, statut }) {
  const sujet = db.prepare('SELECT * FROM sujets_stage WHERE id = ?').get(sujetId);
  if (!sujet) {
    throw Object.assign(new Error('Sujet de stage introuvable.'), { status: 404 });
  }

  let nouveauStatut;
  if (statut !== undefined && statut !== null && String(statut).trim() !== '') {
    const cible = String(statut).trim().toUpperCase();
    if (!['OUVERT', 'CLOTURE'].includes(cible)) {
      throw Object.assign(new Error('Statut de sujet invalide (OUVERT ou CLOTURE attendu).'), { status: 400 });
    }
    nouveauStatut = cible;
  } else {
    nouveauStatut = sujet.statut === 'OUVERT' ? 'CLOTURE' : 'OUVERT';
  }

  db.prepare('UPDATE sujets_stage SET statut = ? WHERE id = ?').run(nouveauStatut, sujetId);

  const action = nouveauStatut === 'CLOTURE' ? 'CLOTURE_SUJET' : 'REOUVERTURE_SUJET';
  enregistrerAudit(
    responsable.id,
    responsable.nomComplet,
    action,
    'SujetStage',
    sujet.code,
    `Statut du sujet ${sujet.code} bascule de ${sujet.statut} vers ${nouveauStatut}`
  );

  const updated = db.prepare(`
    SELECT
      s.*,
      e.raisonSociale AS entrepriseNom,
      e.secteur AS entrepriseSecteur,
      e.ville AS entrepriseVille,
      u.nomComplet AS responsableNom,
      u.email AS responsableEmail
    FROM sujets_stage s
    JOIN entreprises e ON e.id = s.entrepriseId
    JOIN utilisateurs u ON u.id = s.responsableId
    WHERE s.id = ?
  `).get(sujetId);

  return {
    ...updated,
    competencesRequises: parseTags(updated.competencesRequises)
  };
}

function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exporte toutes les demandes de stage au format CSV UTF-8 pour la scolarité.
 */
function exporterDemandesCsv(responsable) {
  const demandes = listerDemandesPourUtilisateur(responsable);
  const entetes = [
    'reference',
    'etudiant',
    'matricule',
    'filiere',
    'sujetCode',
    'sujetTitre',
    'entreprise',
    'statut',
    'scoreMatch',
    'dateSoumission',
    'dateDecision'
  ];

  const lignes = [entetes.join(',')];
  for (const d of demandes) {
    const champs = [
      d.reference,
      d.etudiantNom,
      d.etudiantMatricule,
      d.etudiantFiliere,
      d.sujetCode,
      d.sujetTitre,
      d.entrepriseNom,
      d.statut,
      d.scoreMatch,
      d.dateSoumission,
      d.dateDecision || ''
    ];
    lignes.push(champs.map(escapeCsvCell).join(','));
  }

  enregistrerAudit(
    responsable.id,
    responsable.nomComplet,
    'EXPORT_CSV',
    'DemandeStage',
    'TOUS',
    `Export CSV de ${demandes.length} demande(s)`
  );

  return lignes.join('\n');
}

module.exports = {
  parseTags,
  calculerCompatibilite,
  listerSujets,
  soumettreDemande,
  listerDemandesPourUtilisateur,
  traiterDemande,
  retirerDemande,
  creerSujet,
  basculerStatutSujet,
  exporterDemandesCsv
};
