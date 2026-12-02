const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'stagepilot_secret_mvp_2026';

/**
 * Génère un jeton JWT signé contenant l'identifiant et le rôle de l'utilisateur.
 */
function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      matricule: user.matricule,
      nomComplet: user.nomComplet,
      email: user.email,
      role: user.role
    },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

/**
 * Vérifie la présence et la validité du header Authorization: Bearer <token>.
 */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ succes: false, erreur: 'Authentification requise.' });
  }

  try {
    const token = header.slice(7);
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    return res.status(401).json({ succes: false, erreur: 'Session expirée ou jeton invalide.' });
  }
}

/**
 * Restreint l'accès à un ou plusieurs rôles métier ('ETUDIANT', 'RESPONSABLE').
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        succes: false,
        erreur: `Accès refusé : rôle requis (${roles.join(' ou ')}).`
      });
    }
    next();
  };
}

module.exports = { signToken, requireAuth, requireRole };
