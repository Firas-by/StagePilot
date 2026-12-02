// ==========================================================================
// StagePilot - Client Web MVP (ES6 Natif + GSAP 3.12.5 Choreographie)
// ==========================================================================

const API_BASE = '/api';
const ALL_SKILLS = ['Node.js', 'SQL', 'JavaScript', 'UML', 'Git', 'Python', 'Linux', 'Docker', 'Reseaux', 'CSS'];
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  token: localStorage.getItem('stagepilot_token') || null,
  user: JSON.parse(localStorage.getItem('stagepilot_user') || 'null'),
  sujets: [],
  demandes: [],
  entreprises: [],
  notifications: [],
  auditLogs: [],
  selectedStudentDemandeId: null,
  selectedInboxDemandeId: null,
  inboxFilter: 'ALL',
  supervisorTab: 'triage',
  topicManageFilter: 'ALL',
  kpiValues: { pending: 0, accepted: 0, rejected: 0, seats: 0 },
  welcomeCollapsed: localStorage.getItem('stagepilot_welcome_collapsed') === 'true',
  applyingSubject: null
};

// --- INITIALISATION ---
document.addEventListener('DOMContentLoaded', async () => {
  applyWelcomeCollapsedState(false);

  if (!state.token || !state.user) {
    await switchDemoAccount('firas@univ.tn', false);
  } else {
    syncDemoDropdown();
    await loadAllWorkspaceData();
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllModals();
      document.getElementById('notifPopover').style.display = 'none';
    }
  });
});

function syncDemoDropdown() {
  const select = document.getElementById('demoAccountSelect');
  if (select && state.user && state.user.email) {
    select.value = state.user.email;
  }
}

// --- AUTHENTIFICATION & BASCULE DEMO ---
async function switchDemoAccount(email, notify = true) {
  try {
    const res = await fetch(`${API_BASE}/auth/demo-switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur || 'Erreur de connexion');

    state.token = data.token;
    state.user = data.utilisateur;
    state.selectedStudentDemandeId = null;
    state.selectedInboxDemandeId = null;
    state.supervisorTab = 'triage';
    state.kpiValues = { pending: 0, accepted: 0, rejected: 0, seats: 0 };

    localStorage.setItem('stagepilot_token', state.token);
    localStorage.setItem('stagepilot_user', JSON.stringify(state.user));

    syncDemoDropdown();
    await loadAllWorkspaceData();
    if (notify) {
      showToast(`Session active : ${state.user.nomComplet} (${state.user.role})`);
    }
  } catch (err) {
    showToast(err.message, true);
  }
}

function fillLogin(email, password) {
  document.getElementById('loginEmail').value = email;
  document.getElementById('loginPassword').value = password;
}

async function submitLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const motDePasse = document.getElementById('loginPassword').value;
  const errBox = document.getElementById('loginError');
  errBox.style.display = 'none';

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, motDePasse })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur || 'Identifiants invalides');

    state.token = data.token;
    state.user = data.utilisateur;
    state.selectedStudentDemandeId = null;
    state.selectedInboxDemandeId = null;
    state.supervisorTab = 'triage';
    state.kpiValues = { pending: 0, accepted: 0, rejected: 0, seats: 0 };

    localStorage.setItem('stagepilot_token', state.token);
    localStorage.setItem('stagepilot_user', JSON.stringify(state.user));

    syncDemoDropdown();
    closeModal('loginModal');
    await loadAllWorkspaceData();
    showToast(`Connecte en tant que ${state.user.nomComplet}`);
  } catch (err) {
    errBox.innerText = err.message;
    errBox.style.display = 'block';
  }
}

// --- CHARGEMENT DES DONNEES ---
async function loadAllWorkspaceData() {
  renderIdentityHeader();
  const headers = { Authorization: `Bearer ${state.token}` };

  const [sujetsRes, demandesRes, notifsRes, entRes] = await Promise.all([
    fetch(`${API_BASE}/sujets`, { headers }),
    fetch(`${API_BASE}/demandes`, { headers }),
    fetch(`${API_BASE}/notifications`, { headers }),
    fetch(`${API_BASE}/entreprises`)
  ]);

  const sujetsData = await sujetsRes.json();
  const demandesData = await demandesRes.json();
  const notifsData = await notifsRes.json();
  const entData = await entRes.json();

  state.sujets = sujetsData.sujets || [];
  state.demandes = demandesData.demandes || [];
  state.notifications = notifsData.notifications || [];
  state.entreprises = entData.entreprises || [];

  renderNotifications(notifsData.nonLues || 0);

  const studentView = document.getElementById('studentWorkspace');
  const supervisorView = document.getElementById('supervisorWorkspace');

  if (state.user.role === 'ETUDIANT') {
    supervisorView.style.display = 'none';
    studentView.style.display = 'grid';
    if (!state.selectedStudentDemandeId && state.demandes.length > 0) {
      state.selectedStudentDemandeId = state.demandes[0].id;
    }
    renderStudentSkills();
    renderStudentSummaryStrip();
    renderStudentDossierRail();
    renderSubjectsGrid(true);
  } else {
    studentView.style.display = 'none';
    supervisorView.style.display = 'block';
    if (!state.selectedInboxDemandeId && state.demandes.length > 0) {
      state.selectedInboxDemandeId = state.demandes[0].id;
    }
    renderSupervisorWorkspace();
    if (state.supervisorTab === 'audit') await fetchAuditLogs();
  }

  renderWelcomeStage();
}

function renderIdentityHeader() {
  document.getElementById('roleStamp').innerText = state.user.role;
  document.getElementById('userFullName').innerText = state.user.nomComplet;
  document.getElementById('userMatricule').innerText = state.user.matricule;
  document.getElementById('userFiliere').innerText =
    state.user.role === 'ETUDIANT' ? `Filiere ${state.user.filiere}` : state.user.filiere;
  document.getElementById('studentSkillsBar').style.display =
    state.user.role === 'ETUDIANT' ? 'flex' : 'none';
}

// --- COMPETENCES ETUDIANT (MATCHING TRANSPARENT) ---
function renderStudentSkills() {
  const container = document.getElementById('studentSkillsChips');
  const current = new Set((state.user.competences || []).map(c => c.toLowerCase()));

  container.innerHTML = ALL_SKILLS.map(skill => {
    const active = current.has(skill.toLowerCase());
    return `
      <button type="button" class="skill-toggle ${active ? 'active' : ''}" onclick="toggleStudentSkill('${skill}')">
        ${skill}
      </button>
    `;
  }).join('');
}

async function toggleStudentSkill(skill) {
  const current = new Set(state.user.competences || []);
  const existing = [...current].find(c => c.toLowerCase() === skill.toLowerCase());
  if (existing) {
    current.delete(existing);
  } else {
    current.add(skill);
  }

  const nextSkills = [...current];
  try {
    const res = await fetch(`${API_BASE}/profil/competences`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.token}`
      },
      body: JSON.stringify({ competences: nextSkills })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur);

    state.user.competences = data.competences;
    localStorage.setItem('stagepilot_user', JSON.stringify(state.user));
    renderStudentSkills();

    // Recharger les sujets pour actualiser les scores calculés côté serveur
    const sujetsRes = await fetch(`${API_BASE}/sujets`, {
      headers: { Authorization: `Bearer ${state.token}` }
    });
    const sujetsData = await sujetsRes.json();
    state.sujets = sujetsData.sujets || [];
    renderStudentSummaryStrip();
    renderSubjectsGrid(false);
    renderLiveFlowPanel(false);
  } catch (err) {
    showToast(err.message, true);
  }
}

// --- CATALOGUE DES SUJETS ---
function applySubjectFilters() {
  renderSubjectsGrid(false);
}

function renderSubjectsGrid(animateEntrance) {
  const grid = document.getElementById('subjectsGrid');
  const q = (document.getElementById('searchInput').value || '').trim().toLowerCase();
  const typeFilter = document.getElementById('filterType').value;
  const filiereFilter = document.getElementById('filterFiliere').value;
  const openOnly = document.getElementById('filterOpenOnly').checked;

  const activeDemandBySujet = new Map();
  state.demandes.forEach(d => {
    if (d.statut !== 'RETIREE') {
      activeDemandBySujet.set(d.sujetId, d);
    }
  });

  const filtered = state.sujets.filter(s => {
    if (typeFilter !== 'TOUS' && s.typeStage !== typeFilter) return false;
    if (filiereFilter !== 'TOUTES' && s.filiereCible !== filiereFilter && s.filiereCible !== 'TOUTES') return false;
    if (openOnly && (s.statut !== 'OUVERT' || s.placesRestantes <= 0)) return false;
    if (q) {
      const hay = `${s.code} ${s.titre} ${s.description} ${s.entrepriseNom}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="panel-card" style="text-align: center; color: var(--ink-muted);">
        Aucun sujet ne correspond aux filtres selectionnes.
      </div>
    `;
    return;
  }

  const studentSet = new Set((state.user.competences || []).map(c => c.toLowerCase()));

  const studentAlreadyAccepted = state.demandes.some(d => d.statut === 'ACCEPTEE');

  grid.innerHTML = filtered.map(s => {
    const existing = activeDemandBySujet.get(s.id);
    const match = s.compatibilite || { scoreMatch: 0, totalCriteres: s.competencesRequises.length };
    const isStrong = match.totalCriteres > 0 && match.scoreMatch >= Math.ceil(match.totalCriteres * 0.75);
    const isClosed = s.statut !== 'OUVERT' || s.placesRestantes <= 0;

    let actionBtn = '';
    if (existing) {
      actionBtn = `
        <button type="button" class="btn btn-outline btn-sm" onclick="selectStudentDossier(${existing.id})">
          Voir dossier ${existing.reference}
        </button>
      `;
    } else if (studentAlreadyAccepted) {
      actionBtn = `<button type="button" class="btn btn-outline btn-sm" disabled>Stage deja valide</button>`;
    } else if (isClosed) {
      actionBtn = `<button type="button" class="btn btn-outline btn-sm" disabled>Sujet cloture</button>`;
    } else {
      actionBtn = `
        <button type="button" class="btn btn-primary btn-sm" onclick="openApplyModal(${s.id})">
          Postuler a ce sujet
        </button>
      `;
    }

    const reqHtml = s.competencesRequises.map(req => {
      const matched = studentSet.has(req.toLowerCase());
      return `<span class="req-chip ${matched ? 'matched' : ''}">${req}</span>`;
    }).join('');

    return `
      <article class="subject-card" data-sujet-id="${s.id}">
        <div class="subject-top">
          <div class="subject-ids">
            <span class="mono-tag">${s.code}</span>
            <span class="type-badge">${s.typeStage}</span>
            <span class="type-badge">${s.filiereCible}</span>
            <span class="status-stamp status-${s.statut}">${s.statut}</span>
          </div>
          <span class="match-pill ${isStrong ? 'strong' : ''}">
            Compatibilite ${match.scoreMatch}/${match.totalCriteres}
          </span>
        </div>

        <h2 class="subject-title">${escapeHtml(s.titre)}</h2>
        <p class="subject-desc">${escapeHtml(s.description)}</p>

        <div class="subject-specs">
          <span><strong>Entreprise :</strong> ${escapeHtml(s.entrepriseNom)}</span>
          <span><strong>Lieu :</strong> ${escapeHtml(s.lieu)}</span>
          <span><strong>Duree :</strong> ${s.dureeSemaines} semaines</span>
          <span><strong>Places :</strong> <span class="mono-num">${s.placesRestantes}/${s.placesTotal}</span></span>
          <span><strong>Responsable :</strong> ${escapeHtml(s.responsableNom)}</span>
        </div>

        <div class="subject-bottom">
          <div class="req-skills">${reqHtml}</div>
          ${actionBtn}
        </div>
      </article>
    `;
  }).join('');

  if (animateEntrance && !prefersReducedMotion && typeof gsap !== 'undefined') {
    gsap.fromTo('.subject-card',
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.22, stagger: 0.05, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
  }
}

// --- CIRCUIT DU DOSSIER (LEFT RAIL ETUDIANT + THE ONE MOTION) ---
function selectStudentDossier(demandeId) {
  state.selectedStudentDemandeId = demandeId;
  renderStudentDossierRail();
}

function renderStudentDossierRail() {
  const countBadge = document.getElementById('studentRequestsCount');
  const tabsEl = document.getElementById('studentRequestsSelector');
  const detailEl = document.getElementById('activeDossierDetail');

  countBadge.innerText = state.demandes.length;

  if (state.demandes.length === 0) {
    tabsEl.innerHTML = '';
    detailEl.innerHTML = `
      <div class="pipeline-box" style="text-align: center; color: var(--ink-muted);">
        Aucune demande soumise pour le moment. Selectionnez un sujet dans la liste pour deposer votre dossier.
      </div>
    `;
    return;
  }

  tabsEl.innerHTML = state.demandes.map(d => `
    <button type="button"
      class="dossier-tab-btn ${d.id === state.selectedStudentDemandeId ? 'active' : ''}"
      onclick="selectStudentDossier(${d.id})">
      ${d.reference}
    </button>
  `).join('');

  const d = state.demandes.find(item => item.id === state.selectedStudentDemandeId) || state.demandes[0];
  state.selectedStudentDemandeId = d.id;

  // Calcul d'avancement du pipeline (0.0 -> 1.0)
  let progressRatio = 0.05;
  let step2Class = '';
  let step3Class = '';
  let step4Class = '';

  if (d.statut === 'SOUMISE') {
    progressRatio = 0.08;
  } else if (d.statut === 'EN_EXAMEN') {
    progressRatio = 0.42;
    step2Class = 'done';
  } else if (d.statut === 'ACCEPTEE') {
    progressRatio = 1;
    step2Class = 'done';
    step3Class = 'accepted';
    step4Class = 'accepted';
  } else if (d.statut === 'REFUSEE') {
    progressRatio = 0.72;
    step2Class = 'done';
    step3Class = 'rejected';
  } else if (d.statut === 'RETIREE') {
    progressRatio = 0;
  }

  const stampText = formatStatusLabel(d.statut);

  const safeCvUrl = sanitizeCvUrl(d.lienCv);

  detailEl.innerHTML = `
    <div class="pipeline-box">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span class="mono-tag">${d.reference}</span>
        <span id="activeDecisionStamp" class="status-stamp status-${d.statut}">${stampText}</span>
      </div>

      <div class="pipeline-track-wrap" aria-label="Etapes de la demande">
        <div class="pipeline-line-bg"></div>
        <div id="activePipelineFill" class="pipeline-line-fill"></div>

        <div class="pipeline-step done">
          <span class="step-node">1</span>
          <span class="step-label">Soumise</span>
        </div>
        <div class="pipeline-step ${step2Class}">
          <span class="step-node">2</span>
          <span class="step-label">En examen</span>
        </div>
        <div class="pipeline-step ${step3Class}">
          <span class="step-node">3</span>
          <span class="step-label">Decision</span>
        </div>
        <div class="pipeline-step ${step4Class}">
          <span class="step-node">4</span>
          <span class="step-label">Accord</span>
        </div>
      </div>
    </div>

    <div class="dossier-meta-list">
      <div><strong>Sujet :</strong> ${d.sujetCode} - ${escapeHtml(d.sujetTitre)}</div>
      <div><strong>Entreprise :</strong> ${escapeHtml(d.entrepriseNom)}</div>
      <div><strong>Responsable :</strong> ${escapeHtml(d.responsableNom)}</div>
      <div><strong>Compatibilite :</strong> <span class="mono-tag">${d.scoreMatch}/${d.totalCriteres}</span></div>
      <div><strong>Soumise le :</strong> <span class="mono-num">${formatDate(d.dateSoumission)}</span></div>
      ${safeCvUrl ? `<div><strong>CV joint :</strong> <a class="cv-link-row" href="${escapeHtml(safeCvUrl)}" target="_blank" rel="noopener noreferrer">Ouvrir le CV</a></div>` : ''}
    </div>

    ${d.commentaireDecision ? `
      <div class="feedback-note">
        <strong>Reponse du responsable :</strong><br>
        ${escapeHtml(d.commentaireDecision)}
      </div>
    ` : ''}

    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
      ${d.statut === 'ACCEPTEE' ? `
        <button type="button" class="btn btn-primary btn-sm" style="flex: 1;" onclick="openAgreementModal(${d.id})">
          Voir l accord imprimable
        </button>
      ` : ''}
      ${['SOUMISE', 'EN_EXAMEN'].includes(d.statut) ? `
        <button type="button" class="btn btn-outline btn-sm" style="flex: 1;" onclick="withdrawDemande(${d.id})">
          Retirer la demande
        </button>
      ` : ''}
    </div>
  `;

  // The One Motion : Pipeline draw + completed step nodes + stamp lock
  const fillEl = document.getElementById('activePipelineFill');
  const stampEl = document.getElementById('activeDecisionStamp');
  const activeNodes = detailEl.querySelectorAll('.pipeline-step.done .step-node, .pipeline-step.accepted .step-node, .pipeline-step.rejected .step-node');
  const metaEl = detailEl.querySelector('.dossier-meta-list');

  if (!prefersReducedMotion && typeof gsap !== 'undefined' && fillEl && stampEl) {
    const tl = gsap.timeline();
    tl.fromTo(fillEl,
      { scaleX: 0 },
      { scaleX: progressRatio, duration: 0.32, ease: 'power3.out' }
    );
    if (activeNodes.length > 0) {
      tl.fromTo(activeNodes,
        { scale: 0.88, opacity: 0.35 },
        { scale: 1, opacity: 1, duration: 0.22, stagger: 0.05, ease: 'power3.out', clearProps: 'transform,opacity' },
        0.04
      );
    }
    tl.fromTo(stampEl,
      { scale: 1.08, opacity: 0.2 },
      { scale: 1, opacity: 1, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' },
      0.1
    );
    if (metaEl) {
      gsap.fromTo(metaEl,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
    }
  } else if (fillEl) {
    fillEl.style.transform = `scaleX(${progressRatio})`;
  }
}

// --- SOUMISSION D'UNE DEMANDE ---
function openApplyModal(sujetId) {
  const s = state.sujets.find(item => item.id === sujetId);
  if (!s) return;

  state.applyingSubject = s;
  document.getElementById('applyError').style.display = 'none';
  document.getElementById('applySubjectCode').innerText = s.code;
  document.getElementById('applyModalTitle').innerText = s.titre;
  document.getElementById('applyMotivation').value = '';
  document.getElementById('applyLienCv').value = '';

  const match = s.compatibilite || { scoreMatch: 0, totalCriteres: s.competencesRequises.length };
  document.getElementById('applySubjectSummary').innerHTML = `
    <div><strong>Entreprise :</strong> ${escapeHtml(s.entrepriseNom)} (${escapeHtml(s.lieu)})</div>
    <div><strong>Responsable destinaire :</strong> ${escapeHtml(s.responsableNom)}</div>
    <div><strong>Controle d eligibilite :</strong> Sujet ouvert (${s.placesRestantes} place(s)) | Compatibilite <span class="mono-tag">${match.scoreMatch}/${match.totalCriteres}</span></div>
  `;

  openModal('applyModal');
}

async function submitApplication() {
  if (!state.applyingSubject) return;
  const lettreMotivation = document.getElementById('applyMotivation').value.trim();
  const lienCv = document.getElementById('applyLienCv').value.trim();
  const errBox = document.getElementById('applyError');
  errBox.style.display = 'none';

  try {
    const res = await fetch(`${API_BASE}/demandes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.token}`
      },
      body: JSON.stringify({
        sujetId: state.applyingSubject.id,
        lettreMotivation,
        competences: state.user.competences,
        lienCv: lienCv || undefined
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur || 'Echec de soumission');

    closeModal('applyModal');
    state.selectedStudentDemandeId = data.demande.id;
    await loadAllWorkspaceData();
    showToast(`Demande ${data.demande.reference} transmise a ${data.demande.responsableNom}.`);
  } catch (err) {
    errBox.innerText = err.message;
    errBox.style.display = 'block';
  }
}

async function withdrawDemande(demandeId) {
  try {
    const res = await fetch(`${API_BASE}/demandes/${demandeId}/retirer`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${state.token}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur || 'Impossible de retirer');

    await loadAllWorkspaceData();
    showToast(`Demande ${data.demande.reference} retiree.`);
  } catch (err) {
    showToast(err.message, true);
  }
}

// --- ACCORD DE STAGE IMPRIMABLE (ATTESTATION A4) ---
function formatDateLong(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

function buildOfficialSealSvg() {
  return `
    <svg class="doc-official-seal" viewBox="0 0 110 110" aria-hidden="true">
      <circle cx="55" cy="55" r="50" fill="none" stroke="currentColor" stroke-width="2.2" />
      <circle cx="55" cy="55" r="43" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="3 2" />
      <text x="55" y="34" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="7.2" font-weight="700" letter-spacing="0.8" fill="currentColor">DIRECTION DES STAGES</text>
      <rect x="13" y="42" width="84" height="24" rx="3" fill="#ECFDF5" stroke="currentColor" stroke-width="1.5" />
      <text x="55" y="57.5" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.6" font-weight="700" letter-spacing="0.6" fill="currentColor">ACCORD VALIDE</text>
      <text x="55" y="82" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="7.5" font-weight="600" letter-spacing="1" fill="currentColor">STAGEPILOT</text>
    </svg>
  `;
}

function openAgreementModal(demandeId) {
  const d = state.demandes.find(item => item.id === demandeId);
  if (!d) return;

  const safeCvUrl = sanitizeCvUrl(d.lienCv);
  const skillsText = (d.competencesEtudiant || []).length > 0
    ? d.competencesEtudiant.map(escapeHtml).join(', ')
    : 'Non renseignees';
  const issueDate = formatDateLong(d.dateDecision || d.dateSoumission);
  const generatedDate = formatDateLong(new Date().toISOString());
  const secteur = d.entrepriseSecteur || 'Technologies de l Information';
  const contactEnt = d.entrepriseContact || '-';
  const respEmail = d.responsableEmail || '-';

  const sheet = document.getElementById('agreementSheet');
  sheet.innerHTML = `
    <header class="doc-masthead">
      <div>
        <div class="doc-ministry">Republique Tunisienne | Ministere de l Enseignement Superieur</div>
        <div class="doc-institution">Direction des Stages &amp; Projets de Fin d Etudes</div>
        <div class="doc-dept">Departement Technologies de l Informatique | Plateforme StagePilot</div>
      </div>
      <div class="doc-ref-box">
        <span class="mono-tag">REF : STG-${escapeHtml(d.reference)}</span>
        <span class="doc-date-issue">Emis le ${issueDate}</span>
        <span class="status-stamp status-ACCEPTEE">ACCORD VALIDE</span>
      </div>
    </header>

    <div class="doc-title-block">
      <h3 class="doc-title">Attestation d Acceptation de Stage &amp; Pre-Convention</h3>
    </div>

    <p class="doc-preamble">
      La Direction des Stages du Departement Technologies de l Informatique certifie que la demande
      <strong>${escapeHtml(d.reference)}</strong> soumise par l etudiant(e) <strong>${escapeHtml(d.etudiantNom)}</strong>
      (Matricule <span class="mono-num">${escapeHtml(d.etudiantMatricule)}</span>, filiere <strong>${escapeHtml(d.etudiantFiliere)}</strong>)
      a ete examinee et officiellement approuvee pour l execution du sujet <strong>${escapeHtml(d.sujetCode)}</strong>
      au sein de l organisme d accueil <strong>${escapeHtml(d.entrepriseNom)}</strong> (${escapeHtml(secteur)}, ${escapeHtml(d.entrepriseVille)}).
    </p>

    <div class="doc-section-title">1. Identification du Stagiaire</div>
    <table class="doc-table">
      <tbody>
        <tr>
          <th>Nom complet</th>
          <td><strong>${escapeHtml(d.etudiantNom)}</strong></td>
          <th>Matricule</th>
          <td class="mono-num">${escapeHtml(d.etudiantMatricule)}</td>
        </tr>
        <tr>
          <th>Filiere</th>
          <td>${escapeHtml(d.etudiantFiliere)}</td>
          <th>E-mail</th>
          <td>${escapeHtml(d.etudiantEmail)}</td>
        </tr>
        ${safeCvUrl ? `
          <tr>
            <th>Lien CV / Portfolio</th>
            <td colspan="3">
              <a class="cv-link-row" style="margin-top: 0;" href="${escapeHtml(safeCvUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(safeCvUrl)}</a>
            </td>
          </tr>
        ` : ''}
      </tbody>
    </table>

    <div class="doc-section-title">2. Organisme d Accueil &amp; Sujet Retenu</div>
    <table class="doc-table">
      <tbody>
        <tr>
          <th>Raison sociale</th>
          <td><strong>${escapeHtml(d.entrepriseNom)}</strong></td>
          <th>Secteur &amp; Ville</th>
          <td>${escapeHtml(secteur)} | ${escapeHtml(d.entrepriseVille)}</td>
        </tr>
        <tr>
          <th>Contact entreprise</th>
          <td>${escapeHtml(contactEnt)}</td>
          <th>Responsable</th>
          <td><strong>${escapeHtml(d.responsableNom)}</strong> (${escapeHtml(respEmail)})</td>
        </tr>
        <tr>
          <th>Sujet retenu</th>
          <td colspan="3"><strong>${escapeHtml(d.sujetCode)} - ${escapeHtml(d.sujetTitre)}</strong></td>
        </tr>
        <tr>
          <th>Type &amp; Duree</th>
          <td>${escapeHtml(d.sujetType)} (${d.sujetDuree} semaines)</td>
          <th>Compatibilite</th>
          <td class="mono-num"><strong>${d.scoreMatch}/${d.totalCriteres}</strong> criteres valides</td>
        </tr>
        <tr>
          <th>Competences</th>
          <td colspan="3">${skillsText}</td>
        </tr>
      </tbody>
    </table>

    <div class="doc-observation">
      <div class="doc-observation-label">Decision &amp; Visa d Approbation</div>
      <div>${escapeHtml(d.commentaireDecision || 'Candidature approuvee pour edition de la convention de stage.')}</div>
    </div>

    <div class="doc-clauses">
      <div><strong>Article 1 (Encadrement) :</strong> Le stagiaire beneficie d un double encadrement assure par un maitre de stage designe par l organisme d accueil et un encadrant pedagogique du departement.</div>
      <div><strong>Article 2 (Assiduite &amp; Confidentialite) :</strong> Le stagiaire s engage a respecter le reglement interieur de l organisme d accueil et a preserver la confidentialite des donnees manipulees.</div>
      <div><strong>Article 3 (Convention) :</strong> La presente attestation vaut accord de principe et doit etre suivie du depot de la convention de stage signee par les trois parties avant le demarrage effectif.</div>
    </div>

    <div class="doc-signatures">
      <div class="doc-sign-box">
        <div>
          <div class="doc-sign-role">L Etudiant(e) Stagiaire</div>
          <div class="doc-sign-name">${escapeHtml(d.etudiantNom)}</div>
        </div>
        <div class="doc-sign-note">Lu et approuve (signature)</div>
      </div>

      <div class="doc-sign-box">
        <div>
          <div class="doc-sign-role">Le Responsable des Stages</div>
          <div class="doc-sign-name">${escapeHtml(d.responsableNom)}</div>
        </div>
        <div class="doc-stamp-wrap">
          <div class="doc-sign-note" style="flex: 1;">Visa academique</div>
          ${buildOfficialSealSvg()}
        </div>
      </div>

      <div class="doc-sign-box">
        <div>
          <div class="doc-sign-role">L Organisme d Accueil</div>
          <div class="doc-sign-name">${escapeHtml(d.entrepriseNom)}</div>
        </div>
        <div class="doc-sign-note">Cachet et signature</div>
      </div>
    </div>

    <footer class="doc-footer">
      <span>Document officiel genere par StagePilot | Ref. STG-${escapeHtml(d.reference)}</span>
      <span class="mono-num">Edition du ${generatedDate}</span>
    </footer>
  `;

  openModal('agreementModal');
}

// --- ESPACE RESPONSABLE (SPLIT-VIEW TRIAGE, SUJETS, AUDIT, EXPORT CSV) ---
function tweenKpiNumber(elementId, fromVal, toVal) {
  const el = document.getElementById(elementId);
  if (!el) return;
  if (prefersReducedMotion || typeof gsap === 'undefined' || fromVal === toVal) {
    el.innerText = toVal;
    return;
  }
  const counter = { val: fromVal };
  gsap.to(counter, {
    val: toVal,
    duration: 0.32,
    ease: 'power3.out',
    onUpdate: () => {
      el.innerText = Math.round(counter.val);
    }
  });
}

function renderSupervisorWorkspace() {
  const pending = state.demandes.filter(d => d.statut === 'SOUMISE' || d.statut === 'EN_EXAMEN').length;
  const accepted = state.demandes.filter(d => d.statut === 'ACCEPTEE').length;
  const rejected = state.demandes.filter(d => d.statut === 'REFUSEE').length;
  const seats = state.sujets.reduce((sum, s) => sum + (s.statut === 'OUVERT' ? s.placesRestantes : 0), 0);

  tweenKpiNumber('kpiPending', state.kpiValues.pending, pending);
  tweenKpiNumber('kpiAccepted', state.kpiValues.accepted, accepted);
  tweenKpiNumber('kpiRejected', state.kpiValues.rejected, rejected);
  tweenKpiNumber('kpiSeats', state.kpiValues.seats, seats);
  state.kpiValues = { pending, accepted, rejected, seats };

  const triageCountEl = document.getElementById('tabCountTriage');
  const sujetsCountEl = document.getElementById('tabCountSujets');
  if (triageCountEl) triageCountEl.innerText = state.demandes.length;
  if (sujetsCountEl) sujetsCountEl.innerText = state.sujets.length;

  renderInboxList();
  renderInboxDetail();
  renderSubjectsManageList();
  renderSupervisorBreakdown(accepted, pending, rejected);
  applySupervisorTabState(false);
}

function switchSupervisorTab(tab) {
  if (!['triage', 'sujets', 'audit'].includes(tab)) return;
  state.supervisorTab = tab;
  applySupervisorTabState(true);
  if (tab === 'audit') {
    fetchAuditLogs();
  }
}

function applySupervisorTabState(animatePanel) {
  document.querySelectorAll('.sup-tab-btn').forEach(btn => {
    const isActive = btn.getAttribute('data-tab') === state.supervisorTab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  const panels = {
    triage: document.getElementById('panelTriage'),
    sujets: document.getElementById('panelSujets'),
    audit: document.getElementById('panelAudit')
  };

  Object.entries(panels).forEach(([key, panel]) => {
    if (!panel) return;
    const active = key === state.supervisorTab;
    panel.style.display = active ? 'block' : 'none';
    if (active && animatePanel && !prefersReducedMotion && typeof gsap !== 'undefined') {
      gsap.fromTo(panel,
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
    }
  });
}

function setInboxFilter(filter) {
  state.inboxFilter = filter;
  document.querySelectorAll('#panelTriage .chip-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-status') === filter);
  });
  renderInboxList();
  renderInboxDetail();
}

function getFilteredInbox() {
  return state.demandes.filter(d => {
    if (state.inboxFilter === 'PENDING') return d.statut === 'SOUMISE' || d.statut === 'EN_EXAMEN';
    if (state.inboxFilter === 'ACCEPTEE') return d.statut === 'ACCEPTEE';
    if (state.inboxFilter === 'REFUSEE') return d.statut === 'REFUSEE';
    return true;
  });
}

function selectInboxDemande(id) {
  state.selectedInboxDemandeId = id;
  renderInboxList();
  renderInboxDetail(true);
}

function renderInboxList() {
  const listEl = document.getElementById('inboxList');
  const items = getFilteredInbox();

  if (items.length === 0) {
    listEl.innerHTML = `<div class="panel-card" style="color: var(--ink-muted);">Aucune demande dans cette categorie.</div>`;
    return;
  }

  if (!items.some(i => i.id === state.selectedInboxDemandeId)) {
    state.selectedInboxDemandeId = items[0].id;
  }

  listEl.innerHTML = items.map(d => `
    <button type="button"
      class="inbox-item ${d.id === state.selectedInboxDemandeId ? 'selected' : ''}"
      onclick="selectInboxDemande(${d.id})">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
        <span class="mono-tag">${d.reference}</span>
        <span class="status-stamp status-${d.statut}">${formatStatusLabel(d.statut)}</span>
      </div>
      <div style="font-weight: 700; font-size: 14px;">${escapeHtml(d.etudiantNom)} <span style="font-weight: 500; color: var(--ink-muted);">(${d.etudiantFiliere})</span></div>
      <div style="font-size: 13px; color: var(--ink-secondary);">${d.sujetCode} - ${escapeHtml(d.sujetTitre)}</div>
      <div style="font-size: 12px; color: var(--ink-muted);">Match ${d.scoreMatch}/${d.totalCriteres} | ${formatDate(d.dateSoumission)}</div>
    </button>
  `).join('');
}

function renderInboxDetail(animateReveal = false) {
  const detailEl = document.getElementById('inboxDetail');
  const items = getFilteredInbox();
  const d = items.find(i => i.id === state.selectedInboxDemandeId);

  if (!d) {
    detailEl.innerHTML = `<p style="color: var(--ink-muted);">Selectionnez un dossier pour l examiner.</p>`;
    return;
  }

  const reqSet = new Set((d.sujetCompetences || []).map(c => c.toLowerCase()));
  const studentSkillsHtml = (d.competencesEtudiant || []).map(sk => {
    const isHit = reqSet.has(sk.toLowerCase());
    return `<span class="req-chip ${isHit ? 'matched' : ''}">${escapeHtml(sk)}</span>`;
  }).join('');

  const safeCvUrl = sanitizeCvUrl(d.lienCv);
  const canDecide = d.statut !== 'RETIREE';

  detailEl.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; margin-bottom: 16px;">
      <div>
        <span class="mono-tag">${d.reference}</span>
        <h2 style="font-family: var(--font-display); font-size: 22px; margin-top: 6px;">${escapeHtml(d.etudiantNom)}</h2>
        <div style="font-size: 13px; color: var(--ink-secondary);">${d.etudiantMatricule} | Filiere ${d.etudiantFiliere} | ${escapeHtml(d.etudiantEmail)}</div>
      </div>
      <span id="supervisorDecisionStamp" class="status-stamp status-${d.statut}">${formatStatusLabel(d.statut)}</span>
    </div>

    <div class="apply-summary">
      <div><strong>Sujet vise :</strong> ${d.sujetCode} - ${escapeHtml(d.sujetTitre)} (${escapeHtml(d.entrepriseNom)})</div>
      <div><strong>Places restantes sur ce sujet :</strong> <span class="mono-num">${d.sujetPlacesRestantes}</span> | <strong>Compatibilite :</strong> <span class="mono-tag">${d.scoreMatch}/${d.totalCriteres}</span></div>
      ${safeCvUrl ? `
        <div>
          <a class="cv-link-row" href="${escapeHtml(safeCvUrl)}" target="_blank" rel="noopener noreferrer">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
            <span>Consulter le CV (${escapeHtml(safeCvUrl)})</span>
          </a>
        </div>
      ` : `<div style="font-size: 12px; color: var(--ink-muted); margin-top: 4px;">Aucun lien CV joint a cette candidature.</div>`}
    </div>

    <div style="margin-bottom: 14px;">
      <div style="font-size: 12px; font-weight: 700; color: var(--ink-muted); text-transform: uppercase; margin-bottom: 6px;">Competences du candidat</div>
      <div class="req-skills">${studentSkillsHtml}</div>
    </div>

    <div style="margin-bottom: 18px;">
      <div style="font-size: 12px; font-weight: 700; color: var(--ink-muted); text-transform: uppercase; margin-bottom: 6px;">Lettre de motivation</div>
      <div class="feedback-note" style="margin-bottom: 0; background: var(--bg-paper);">
        ${escapeHtml(d.lettreMotivation)}
      </div>
    </div>

    ${canDecide ? `
      <div class="form-field" style="border-top: 1px solid var(--border-hairline); padding-top: 16px;">
        <label for="decisionComment">Commentaire ou motif de decision</label>
        <div class="motif-chips">
          <button type="button" class="skill-toggle" onclick="fillDecisionNote('Profil technique conforme. Accord valide pour le demarrage du stage.')">Accord standard</button>
          <button type="button" class="skill-toggle" onclick="fillDecisionNote('Capacite d accueil deja atteinte sur ce sujet.')">Capacite atteinte</button>
          <button type="button" class="skill-toggle" onclick="fillDecisionNote('Prerequis techniques insuffisants pour la mission demandee.')">Profil inadapte</button>
        </div>
        <textarea id="decisionComment" rows="3" placeholder="Saisissez un retour constructif (obligatoire en cas de refus)...">${escapeHtml(d.commentaireDecision || '')}</textarea>

        <div class="decision-actions">
          ${d.statut === 'SOUMISE' ? `
            <button type="button" class="btn btn-outline" onclick="sendDecision(${d.id}, 'EN_EXAMEN')">
              Mettre en examen
            </button>
          ` : ''}
          <button type="button" class="btn btn-accept" onclick="sendDecision(${d.id}, 'ACCEPTEE')" ${d.statut === 'ACCEPTEE' ? 'disabled' : ''}>
            Accepter le stage
          </button>
          <button type="button" class="btn btn-reject" onclick="sendDecision(${d.id}, 'REFUSEE')" ${d.statut === 'REFUSEE' ? 'disabled' : ''}>
            Refuser avec motif
          </button>
        </div>
      </div>
    ` : ''}
  `;

  if (animateReveal && !prefersReducedMotion && typeof gsap !== 'undefined') {
    gsap.fromTo(detailEl,
      { opacity: 0.4, y: 8 },
      { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
  }
}

// --- GESTION DES SUJETS (RESPONSABLE) ---
function setTopicManageFilter(status) {
  state.topicManageFilter = status;
  document.querySelectorAll('.sup-topic-filter').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-topic-status') === status);
  });
  renderSubjectsManageList();
}

function renderSubjectsManageList() {
  const container = document.getElementById('subjectsManageList');
  if (!container) return;

  const list = state.sujets.filter(s => {
    if (state.topicManageFilter === 'ALL') return true;
    return s.statut === state.topicManageFilter;
  });

  if (list.length === 0) {
    container.innerHTML = `<div style="color: var(--ink-muted); padding: 12px 0;">Aucun sujet dans cette categorie.</div>`;
    return;
  }

  container.innerHTML = list.map(s => {
    const isOpen = s.statut === 'OUVERT';
    const nextStatus = isOpen ? 'CLOTURE' : 'OUVERT';
    const actionLabel = isOpen ? 'Cloturer' : 'Reouvrir';
    const actionClass = isOpen ? 'btn btn-outline btn-sm' : 'btn btn-primary btn-sm';

    return `
      <article class="subject-manage-row" data-manage-sujet-id="${s.id}">
        <div class="subject-manage-main">
          <div class="subject-ids">
            <span class="mono-tag">${s.code}</span>
            <span class="type-badge">${s.typeStage}</span>
            <span class="type-badge">${s.filiereCible}</span>
            <span class="status-stamp status-${s.statut}">${formatStatusLabel(s.statut)}</span>
          </div>
          <h3 class="subject-manage-title">${escapeHtml(s.titre)}</h3>
          <div class="subject-manage-meta">
            <span><strong>Entreprise :</strong> ${escapeHtml(s.entrepriseNom)}</span>
            <span><strong>Places :</strong> <span class="mono-num">${s.placesRestantes}/${s.placesTotal}</span></span>
            <span><strong>Responsable :</strong> ${escapeHtml(s.responsableNom)}</span>
          </div>
        </div>
        <div class="subject-manage-actions">
          <button type="button" class="${actionClass}" onclick="toggleSubjectStatus(${s.id}, '${nextStatus}')">
            ${actionLabel}
          </button>
        </div>
      </article>
    `;
  }).join('');
}

async function toggleSubjectStatus(sujetId, targetStatut) {
  try {
    const res = await fetch(`${API_BASE}/sujets/${sujetId}/statut`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.token}`
      },
      body: JSON.stringify({ statut: targetStatut })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur || 'Impossible de modifier le statut du sujet');

    await loadAllWorkspaceData();
    const label = data.sujet.statut === 'CLOTURE' ? 'cloture' : 'reouvert';
    showToast(`Sujet ${data.sujet.code} ${label}.`);
  } catch (err) {
    showToast(err.message, true);
  }
}

// --- EXPORT CSV (RESPONSABLE) ---
async function exportDemandesCsv() {
  const btn = document.getElementById('exportCsvBtn');
  if (btn) btn.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/export/demandes.csv`, {
      headers: { Authorization: `Bearer ${state.token}` }
    });
    if (!res.ok) {
      let msg = 'Echec de l export CSV';
      try {
        const errData = await res.json();
        if (errData && errData.erreur) msg = errData.erreur;
      } catch {
        // Ignore parse error on non-JSON response
      }
      throw new Error(msg);
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'demandes-stagepilot.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    showToast('Export CSV telecharge (demandes-stagepilot.csv).');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

function fillDecisionNote(text) {
  const input = document.getElementById('decisionComment');
  if (input) input.value = text;
}

async function sendDecision(demandeId, statut) {
  const commentEl = document.getElementById('decisionComment');
  const commentaireDecision = commentEl ? commentEl.value.trim() : '';

  try {
    const res = await fetch(`${API_BASE}/demandes/${demandeId}/decision`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.token}`
      },
      body: JSON.stringify({ statut, commentaireDecision })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur || 'Echec lors de la decision');

    await loadAllWorkspaceData();
    const stampEl = document.getElementById('supervisorDecisionStamp');
    if (!prefersReducedMotion && typeof gsap !== 'undefined' && stampEl) {
      gsap.fromTo(stampEl, { scale: 1.1 }, { scale: 1, duration: 0.22, ease: 'power3.out' });
    }
    const autoCount = Array.isArray(data.autoRetirees) ? data.autoRetirees.length : 0;
    const autoMsg = autoCount > 0 ? ` (${autoCount} autre(s) demande(s) retiree(s) automatiquement)` : '';
    showToast(`Decision ${formatStatusLabel(statut)} enregistree pour ${data.demande.reference}.${autoMsg}`);
  } catch (err) {
    showToast(err.message, true);
  }
}

// --- PUBLICATION DE SUJET (RESPONSABLE) ---
function openCreateTopicModal() {
  document.getElementById('topicError').style.display = 'none';
  const select = document.getElementById('topicCompany');
  select.innerHTML = state.entreprises.map(e => `<option value="${e.id}">${escapeHtml(e.raisonSociale)}</option>`).join('');
  openModal('topicModal');
}

async function submitNewTopic() {
  const errBox = document.getElementById('topicError');
  errBox.style.display = 'none';

  const payload = {
    titre: document.getElementById('topicTitle').value.trim(),
    entrepriseId: document.getElementById('topicCompany').value,
    typeStage: document.getElementById('topicType').value,
    filiereCible: document.getElementById('topicFiliere').value,
    placesTotal: document.getElementById('topicSeats').value,
    competencesRequises: document.getElementById('topicSkills').value,
    description: document.getElementById('topicDesc').value.trim()
  };

  try {
    const res = await fetch(`${API_BASE}/sujets`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.token}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.erreur || 'Echec de publication');

    closeModal('topicModal');
    await loadAllWorkspaceData();
    showToast(`Nouveau sujet ${data.sujet.code} publie.`);
  } catch (err) {
    errBox.innerText = err.message;
    errBox.style.display = 'block';
  }
}

// --- JOURNAL D'AUDIT ---
async function fetchAuditLogs() {
  try {
    const res = await fetch(`${API_BASE}/audit`, {
      headers: { Authorization: `Bearer ${state.token}` }
    });
    const data = await res.json();
    if (!res.ok) return;

    const tbody = document.getElementById('auditTableBody');
    tbody.innerHTML = (data.logs || []).map(l => `
      <tr>
        <td class="mono-num">${formatDate(l.horodatage)}</td>
        <td>${escapeHtml(l.acteurNom)}</td>
        <td><span class="mono-tag">${l.action}</span></td>
        <td class="mono-tag">${l.entiteId}</td>
        <td>${escapeHtml(l.details)}</td>
      </tr>
    `).join('');
  } catch {
    // Silencieux en mode demo
  }
}

// --- NOTIFICATIONS ---
function renderNotifications(unreadCount) {
  const badge = document.getElementById('notifCountBadge');
  badge.style.display = unreadCount > 0 ? 'flex' : 'none';
  badge.innerText = unreadCount;

  const list = document.getElementById('notifList');
  if (state.notifications.length === 0) {
    list.innerHTML = `<div class="notif-item" style="color: var(--ink-muted);">Aucune notification.</div>`;
    return;
  }

  list.innerHTML = state.notifications.map(n => `
    <div class="notif-item ${n.lue === 0 ? 'unread' : ''}">
      <div class="notif-item-title">${escapeHtml(n.titre)}</div>
      <div class="notif-item-msg">${escapeHtml(n.message)}</div>
    </div>
  `).join('');
}

function toggleNotifications() {
  const pop = document.getElementById('notifPopover');
  pop.style.display = pop.style.display === 'none' ? 'block' : 'none';
}

async function markAllNotificationsRead() {
  await fetch(`${API_BASE}/notifications/lire-tout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${state.token}` }
  });
  state.notifications.forEach(n => { n.lue = 1; });
  renderNotifications(0);
}

// --- MODALS & UTILITAIRES ---
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('open');
  if (!prefersReducedMotion && typeof gsap !== 'undefined') {
    const dlg = el.querySelector('.modal-dialog');
    if (dlg) {
      gsap.fromTo(dlg,
        { opacity: 0, y: 12, scale: 0.97 },
        { opacity: 1, y: 0, scale: 1, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' }
      );
    }
  }
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

function closeAllModals() {
  document.querySelectorAll('.modal-backdrop.open').forEach(m => m.classList.remove('open'));
}

function resetHome() {
  window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
}

function formatStatusLabel(statut) {
  const labels = {
    SOUMISE: 'Soumise',
    EN_EXAMEN: 'En examen',
    ACCEPTEE: 'Acceptee',
    REFUSEE: 'Refusee',
    RETIREE: 'Retiree',
    OUVERT: 'Ouvert',
    CLOTURE: 'Cloture'
  };
  return labels[statut] || statut;
}

function sanitizeCvUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
  return '';
}

function formatDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg, isError = false) {
  const stack = document.getElementById('toastStack');
  const toast = document.createElement('div');
  toast.className = `toast ${isError ? 'error' : ''}`;
  toast.innerText = msg;
  stack.appendChild(toast);

  if (!prefersReducedMotion && typeof gsap !== 'undefined') {
    gsap.fromTo(toast, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out' });
    gsap.to(toast, {
      opacity: 0,
      y: 6,
      duration: 0.22,
      delay: 3.2,
      ease: 'power2.in',
      onComplete: () => toast.remove()
    });
  } else {
    window.setTimeout(() => toast.remove(), 3200);
  }
}

// --- WELCOME BANNER & FLUX EN DIRECT DES DEMANDES ---
function renderWelcomeStage() {
  if (!state.user) return;
  const isStudent = state.user.role === 'ETUDIANT';
  const openSubjects = state.sujets.filter(s => s.statut === 'OUVERT').length;
  const openSeats = state.sujets.reduce((sum, s) => sum + (s.statut === 'OUVERT' ? s.placesRestantes : 0), 0);
  const pendingCount = state.demandes.filter(d => d.statut === 'SOUMISE' || d.statut === 'EN_EXAMEN').length;

  document.getElementById('welcomeEyebrow').innerText = isStudent ? 'Espace Etudiant' : 'Espace Responsable';
  document.getElementById('welcomeHeading').innerText = `Bienvenue, ${state.user.nomComplet}`;
  document.getElementById('welcomeCollapsedTitle').innerText = `Bienvenue, ${state.user.nomComplet}`;
  document.getElementById('welcomeSubtitle').innerText = isStudent
    ? 'Consultez les sujets ouverts, evaluez votre compatibilite et suivez chaque dossier en direct.'
    : 'Pilotez les candidatures recues, gerez l ouverture des sujets et suivez la repartition des decisions.';

  document.getElementById('welcomeMetricOpen').innerText = openSubjects;
  document.getElementById('welcomeMetricSecondLabel').innerText = isStudent ? 'Vos demandes' : 'Dossiers a traiter';
  document.getElementById('welcomeMetricSecond').innerText = isStudent ? state.demandes.length : pendingCount;
  document.getElementById('welcomeMetricSeats').innerText = openSeats;

  const ctaBtn = document.getElementById('welcomeCtaBtn');
  if (ctaBtn) {
    ctaBtn.innerText = isStudent ? 'Explorer les sujets' : 'Traiter les dossiers';
  }

  renderLiveFlowPanel(true);
}

function renderLiveFlowPanel(animateEntrance = false) {
  const openSubjects = state.sujets.filter(s => s.statut === 'OUVERT').length;
  const openSeats = state.sujets.reduce((sum, s) => sum + (s.statut === 'OUVERT' ? s.placesRestantes : 0), 0);
  const pendingCount = state.demandes.filter(d => d.statut === 'SOUMISE' || d.statut === 'EN_EXAMEN').length;
  const acceptedCount = state.demandes.filter(d => d.statut === 'ACCEPTEE').length;

  const totalPill = document.getElementById('flowTotalPill');
  const openEl = document.getElementById('flowOpenCount');
  const seatsEl = document.getElementById('flowSeatsSub');
  const pendingEl = document.getElementById('flowPendingCount');
  const acceptedEl = document.getElementById('flowAcceptedCount');

  if (totalPill) totalPill.innerText = `${state.demandes.length} dossier${state.demandes.length > 1 ? 's' : ''}`;
  if (openEl) openEl.innerText = `${openSubjects} sujet${openSubjects > 1 ? 's' : ''}`;
  if (seatsEl) seatsEl.innerText = `${openSeats} place${openSeats > 1 ? 's' : ''} ouverte${openSeats > 1 ? 's' : ''}`;
  if (pendingEl) pendingEl.innerText = `${pendingCount} en attente`;
  if (acceptedEl) acceptedEl.innerText = `${acceptedCount} accepte${acceptedCount > 1 ? 's' : ''}`;

  const latestCard = document.getElementById('latestActivityCard');
  if (latestCard) {
    const sorted = [...state.demandes].sort((a, b) => {
      const ta = new Date(a.dateDecision || a.dateSoumission).getTime() || 0;
      const tb = new Date(b.dateDecision || b.dateSoumission).getTime() || 0;
      return tb - ta;
    });

    const latest = sorted[0];
    if (!latest) {
      latestCard.innerHTML = `
        <div class="latest-activity-meta">
          <span class="latest-kicker">Dernier mouvement</span>
          <div class="latest-activity-title" style="color: var(--ink-muted);">Aucune candidature enregistree pour le moment.</div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" onclick="handleWelcomeCta()">Voir le catalogue</button>
      `;
    } else {
      const timestamp = formatDate(latest.dateDecision || latest.dateSoumission);
      latestCard.innerHTML = `
        <div class="latest-activity-meta">
          <div class="latest-activity-top">
            <span class="latest-kicker">Dernier mouvement</span>
            <span class="mono-tag">${latest.reference}</span>
            <span class="status-stamp status-${latest.statut}">${formatStatusLabel(latest.statut)}</span>
            <span class="latest-time mono-num">${timestamp}</span>
          </div>
          <div class="latest-activity-title">${escapeHtml(latest.etudiantNom)} - ${latest.sujetCode} : ${escapeHtml(latest.sujetTitre)}</div>
        </div>
        <button type="button" class="btn btn-outline btn-sm" onclick="inspectLatestDemande(${latest.id})">Inspecter</button>
      `;
    }
  }

  const panel = document.getElementById('liveFlowPanel');
  if (animateEntrance && panel && !state.welcomeCollapsed && !prefersReducedMotion && typeof gsap !== 'undefined') {
    gsap.fromTo(panel,
      { opacity: 0, y: 8 },
      { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
  }
}

function toggleWelcomeStage() {
  state.welcomeCollapsed = !state.welcomeCollapsed;
  localStorage.setItem('stagepilot_welcome_collapsed', String(state.welcomeCollapsed));
  applyWelcomeCollapsedState(true);
}

function applyWelcomeCollapsedState(animateReveal) {
  const body = document.getElementById('welcomeBody');
  const bar = document.getElementById('welcomeCollapsedBar');
  if (!body || !bar) return;

  body.style.display = state.welcomeCollapsed ? 'none' : 'grid';
  bar.style.display = state.welcomeCollapsed ? 'flex' : 'none';

  if (!state.welcomeCollapsed && animateReveal && !prefersReducedMotion && typeof gsap !== 'undefined') {
    gsap.fromTo(body,
      { opacity: 0, y: 8 },
      { opacity: 1, y: 0, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
  }
}

function handleWelcomeCta() {
  const behavior = prefersReducedMotion ? 'auto' : 'smooth';
  if (state.user && state.user.role === 'ETUDIANT') {
    const target = document.getElementById('subjectsGrid');
    if (target) target.scrollIntoView({ behavior, block: 'start' });
  } else {
    switchSupervisorTab('triage');
    const target = document.getElementById('panelTriage');
    if (target) target.scrollIntoView({ behavior, block: 'start' });
  }
}

function handleFlowStageClick(stage) {
  const behavior = prefersReducedMotion ? 'auto' : 'smooth';
  const isStudent = state.user && state.user.role === 'ETUDIANT';

  if (stage === 'catalogue') {
    if (isStudent) {
      const openOnlyEl = document.getElementById('filterOpenOnly');
      if (openOnlyEl) openOnlyEl.checked = true;
      renderSubjectsGrid(false);
      const grid = document.getElementById('subjectsGrid');
      if (grid) grid.scrollIntoView({ behavior, block: 'start' });
    } else {
      switchSupervisorTab('sujets');
      setTopicManageFilter('OUVERT');
      const panel = document.getElementById('panelSujets');
      if (panel) panel.scrollIntoView({ behavior, block: 'start' });
    }
    return;
  }

  if (stage === 'triage') {
    if (isStudent) {
      const pending = state.demandes.find(d => d.statut === 'SOUMISE' || d.statut === 'EN_EXAMEN');
      if (pending) selectStudentDossier(pending.id);
      const rail = document.querySelector('.dossier-rail');
      if (rail) rail.scrollIntoView({ behavior, block: 'start' });
    } else {
      switchSupervisorTab('triage');
      setInboxFilter('PENDING');
      const panel = document.getElementById('panelTriage');
      if (panel) panel.scrollIntoView({ behavior, block: 'start' });
    }
    return;
  }

  if (stage === 'valides') {
    if (isStudent) {
      const accepted = state.demandes.find(d => d.statut === 'ACCEPTEE');
      if (accepted) selectStudentDossier(accepted.id);
      const rail = document.querySelector('.dossier-rail');
      if (rail) rail.scrollIntoView({ behavior, block: 'start' });
    } else {
      switchSupervisorTab('triage');
      setInboxFilter('ACCEPTEE');
      const panel = document.getElementById('panelTriage');
      if (panel) panel.scrollIntoView({ behavior, block: 'start' });
    }
  }
}

function inspectLatestDemande(demandeId) {
  const behavior = prefersReducedMotion ? 'auto' : 'smooth';
  if (state.user && state.user.role === 'ETUDIANT') {
    selectStudentDossier(demandeId);
    const rail = document.querySelector('.dossier-rail');
    if (rail) rail.scrollIntoView({ behavior, block: 'start' });
  } else {
    switchSupervisorTab('triage');
    setInboxFilter('ALL');
    selectInboxDemande(demandeId);
    const detail = document.getElementById('inboxDetail');
    if (detail) detail.scrollIntoView({ behavior, block: 'center' });
  }
}

function renderStudentSummaryStrip() {
  const openSujets = state.sujets.filter(s => s.statut === 'OUVERT');
  let sumRatio = 0;
  let counted = 0;
  let bestScore = 0;
  let bestTotal = 0;
  let bestPct = -1;

  openSujets.forEach(s => {
    const m = s.compatibilite;
    if (m && m.totalCriteres > 0) {
      const ratio = m.scoreMatch / m.totalCriteres;
      sumRatio += ratio;
      counted += 1;
      if (ratio > bestPct) {
        bestPct = ratio;
        bestScore = m.scoreMatch;
        bestTotal = m.totalCriteres;
      }
    }
  });

  const avgPct = counted > 0 ? Math.round((sumRatio / counted) * 100) : 0;
  const circumference = 213.63;
  const targetOffset = circumference - (circumference * avgPct) / 100;

  const circleEl = document.getElementById('studentGaugeCircle');
  const pctEl = document.getElementById('studentGaugePct');
  const subEl = document.getElementById('studentGaugeSub');

  if (circleEl) {
    circleEl.classList.toggle('strong', avgPct >= 75);
    if (!prefersReducedMotion && typeof gsap !== 'undefined') {
      const proxy = { val: 0, offset: circumference };
      gsap.to(proxy, {
        val: avgPct,
        offset: targetOffset,
        duration: 0.32,
        ease: 'power3.out',
        onUpdate: () => {
          circleEl.style.strokeDashoffset = proxy.offset.toFixed(2);
          if (pctEl) pctEl.innerText = `${Math.round(proxy.val)}%`;
        }
      });
    } else {
      circleEl.style.strokeDashoffset = targetOffset.toFixed(2);
      if (pctEl) pctEl.innerText = `${avgPct}%`;
    }
  }

  if (subEl) {
    subEl.innerText = counted > 0
      ? `Meilleur profil : ${bestScore}/${bestTotal} criteres`
      : 'Aucun sujet ouvert a evaluer';
  }

  const soumises = state.demandes.filter(d => d.statut === 'SOUMISE').length;
  const enExamen = state.demandes.filter(d => d.statut === 'EN_EXAMEN').length;
  const acceptees = state.demandes.filter(d => d.statut === 'ACCEPTEE').length;

  const sEl = document.getElementById('sumSoumises');
  const eEl = document.getElementById('sumEnExamen');
  const aEl = document.getElementById('sumAcceptees');
  if (sEl) sEl.innerText = soumises;
  if (eEl) eEl.innerText = enExamen;
  if (aEl) aEl.innerText = acceptees;
}

function renderSupervisorBreakdown(accepted, pending, rejected) {
  const total = accepted + pending + rejected;
  const summaryEl = document.getElementById('breakdownSummaryText');
  const segAccepted = document.getElementById('segAccepted');
  const segPending = document.getElementById('segPending');
  const segRejected = document.getElementById('segRejected');
  const track = document.querySelector('.stacked-bar-track');

  if (!segAccepted || !segPending || !segRejected) return;

  if (total === 0) {
    if (summaryEl) summaryEl.innerText = 'Aucune candidature active';
    segAccepted.style.flexGrow = '0';
    segPending.style.flexGrow = '0';
    segRejected.style.flexGrow = '0';
    return;
  }

  const pctAccepted = Math.round((accepted / total) * 100);
  const pctPending = Math.round((pending / total) * 100);
  const pctRejected = Math.max(0, 100 - pctAccepted - pctPending);

  if (summaryEl) {
    summaryEl.innerText = `${pctAccepted}% acceptees | ${pctPending}% en attente | ${pctRejected}% refusees`;
  }

  segAccepted.style.flexGrow = String(accepted);
  segPending.style.flexGrow = String(pending);
  segRejected.style.flexGrow = String(rejected);

  if (track && !prefersReducedMotion && typeof gsap !== 'undefined') {
    gsap.fromTo(track,
      { scaleX: 0 },
      { scaleX: 1, duration: 0.32, ease: 'power3.out', clearProps: 'transform' }
    );
  }
}
