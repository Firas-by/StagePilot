const express = require('express');
const cors = require('cors');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { db } = require('./database/db');
const { signToken, requireAuth, requireRole } = require('./middleware/auth');
const {
  parseTags,
  listerSujets,
  soumettreDemande,
  listerDemandesPourUtilisateur,
  traiterDemande,
  retirerDemande,
  creerSujet,
  basculerStatutSujet,
  exporterDemandesCsv
} = require('./services/stageService');

const app = express();
const PORT = process.env.PORT || 3006;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Logging minimal des requêtes API
app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) return next();
  const start = Date.now();
  res.on('finish', () => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
  });
  next();
});

// --- SANTE ---
app.get('/api/health', (req, res) => {
  res.json({ succes: true, service: 'StagePilot API', statut: 'UP', horodatage: new Date().toISOString() });
});

// --- AUTHENTIFICATION & PROFIL ---
app.post('/api/auth/login', (req, res) => {
  const { email, motDePasse } = req.body || {};
  if (!email || !motDePasse) {
    return res.status(400).json({ succes: false, erreur: 'Email et mot de passe requis.' });
  }

  const user = db.prepare('SELECT * FROM utilisateurs WHERE LOWER(email) = LOWER(?)').get(email.trim());
  if (!user || !bcrypt.compareSync(motDePasse, user.motDePasseHash)) {
    return res.status(401).json({ succes: false, erreur: 'Identifiants incorrects.' });
  }

  const token = signToken(user);
  res.json({
    succes: true,
    token,
    utilisateur: {
      id: user.id,
      matricule: user.matricule,
      nomComplet: user.nomComplet,
      email: user.email,
      role: user.role,
      filiere: user.filiere,
      competences: parseTags(user.competences)
    }
  });
});

// Bascule rapide pour démonstration orale (sélectionne un compte pré-configuré)
app.get('/api/auth/demo-comptes', (req, res) => {
  const comptes = db.prepare(`
    SELECT id, matricule, nomComplet, email, role, filiere, competences
    FROM utilisateurs
    ORDER BY role ASC, id ASC
  `).all().map(u => ({ ...u, competences: parseTags(u.competences) }));
  res.json({ succes: true, comptes });
});

app.post('/api/auth/demo-switch', (req, res) => {
  const { email } = req.body || {};
  const user = db.prepare('SELECT * FROM utilisateurs WHERE LOWER(email) = LOWER(?)').get((email || '').trim());
  if (!user) {
    return res.status(404).json({ succes: false, erreur: 'Compte de demonstration introuvable.' });
  }
  const token = signToken(user);
  res.json({
    succes: true,
    token,
    utilisateur: {
      id: user.id,
      matricule: user.matricule,
      nomComplet: user.nomComplet,
      email: user.email,
      role: user.role,
      filiere: user.filiere,
      competences: parseTags(user.competences)
    }
  });
});

app.put('/api/profil/competences', requireAuth, (req, res) => {
  const { competences } = req.body || {};
  if (!Array.isArray(competences)) {
    return res.status(400).json({ succes: false, erreur: 'Le champ competences doit etre un tableau.' });
  }
  const clean = competences.map(c => String(c).trim()).filter(Boolean);
  db.prepare('UPDATE utilisateurs SET competences = ? WHERE id = ?').run(JSON.stringify(clean), req.user.id);
  res.json({ succes: true, competences: clean });
});

// --- ENTREPRISES & SUJETS DE STAGE ---
app.get('/api/entreprises', (req, res) => {
  const entreprises = db.prepare('SELECT * FROM entreprises ORDER BY raisonSociale ASC').all();
  res.json({ succes: true, entreprises });
});

app.get('/api/sujets', (req, res) => {
  let currentUser = null;
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    try {
      const jwt = require('jsonwebtoken');
      const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET || 'stagepilot_secret_mvp_2026');
      currentUser = db.prepare('SELECT * FROM utilisateurs WHERE id = ?').get(decoded.id);
    } catch {
      currentUser = null;
    }
  }

  const sujets = listerSujets(req.query, currentUser);
  res.json({ succes: true, total: sujets.length, sujets });
});

app.post('/api/sujets', requireAuth, requireRole('RESPONSABLE'), (req, res, next) => {
  try {
    const sujet = creerSujet(req.body || {}, req.user);
    res.status(201).json({ succes: true, sujet });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/sujets/:id/statut', requireAuth, requireRole('RESPONSABLE'), (req, res, next) => {
  try {
    const { statut } = req.body || {};
    const sujet = basculerStatutSujet({
      sujetId: Number(req.params.id),
      responsable: req.user,
      statut
    });
    res.json({ succes: true, sujet });
  } catch (err) {
    next(err);
  }
});

// --- DEMANDES DE STAGE (WORKFLOW PRINCIPAL) ---
app.get('/api/demandes', requireAuth, (req, res) => {
  const demandes = listerDemandesPourUtilisateur(req.user);
  res.json({ succes: true, total: demandes.length, demandes });
});

app.post('/api/demandes', requireAuth, requireRole('ETUDIANT'), (req, res, next) => {
  try {
    const { sujetId, lettreMotivation, competences, lienCv } = req.body || {};
    const demande = soumettreDemande({
      etudiantId: req.user.id,
      sujetId: Number(sujetId),
      lettreMotivation,
      competencesOverride: competences,
      lienCv
    });
    res.status(201).json({ succes: true, demande });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/demandes/:id/decision', requireAuth, requireRole('RESPONSABLE'), (req, res, next) => {
  try {
    const { statut, commentaireDecision } = req.body || {};
    const { demande, autoRetirees } = traiterDemande({
      demandeId: Number(req.params.id),
      responsable: req.user,
      decision: statut,
      commentaire: commentaireDecision
    });
    res.json({ succes: true, demande, autoRetirees });
  } catch (err) {
    next(err);
  }
});

app.patch('/api/demandes/:id/retirer', requireAuth, requireRole('ETUDIANT'), (req, res, next) => {
  try {
    const demande = retirerDemande(Number(req.params.id), req.user);
    res.json({ succes: true, demande });
  } catch (err) {
    next(err);
  }
});

// --- NOTIFICATIONS & JOURNAL D'AUDIT ---
app.get('/api/notifications', requireAuth, (req, res) => {
  const notifications = db.prepare(`
    SELECT * FROM notifications WHERE utilisateurId = ? ORDER BY id DESC LIMIT 20
  `).all(req.user.id);
  const nonLues = notifications.filter(n => n.lue === 0).length;
  res.json({ succes: true, nonLues, notifications });
});

app.post('/api/notifications/lire-tout', requireAuth, (req, res) => {
  db.prepare('UPDATE notifications SET lue = 1 WHERE utilisateurId = ?').run(req.user.id);
  res.json({ succes: true });
});

app.get('/api/audit', requireAuth, requireRole('RESPONSABLE'), (req, res) => {
  const logs = db.prepare('SELECT * FROM journal_audit ORDER BY id DESC LIMIT 30').all();
  res.json({ succes: true, logs });
});

app.get('/api/export/demandes.csv', requireAuth, requireRole('RESPONSABLE'), (req, res, next) => {
  try {
    const csv = exporterDemandesCsv(req.user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="demandes-stagepilot.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// --- CLIENT WEB STATIQUE ---
const publicDir = path.resolve(__dirname, '../public');
app.use(express.static(publicDir));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(publicDir, 'index.html'));
});

// Gestionnaire d'erreurs centralisé
app.use((err, req, res, next) => {
  console.error('Erreur API :', err.message);
  res.status(err.status || 500).json({
    succes: false,
    erreur: err.message || 'Erreur interne du serveur.'
  });
});

let server;
if (require.main === module) {
  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`StagePilot demarre sur http://localhost:${PORT}`);
  });
}

module.exports = { app, server };
