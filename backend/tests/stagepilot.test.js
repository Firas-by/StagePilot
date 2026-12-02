const assert = require('node:assert');
const { app } = require('../src/server');
const { db } = require('../src/database/db');
const { seedDatabase } = require('../src/database/seed');

async function runTests() {
  console.log('Demarrage de la suite de tests StagePilot...\n');
  seedDatabase();

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  let firasToken = '';
  let respToken = '';
  let createdDemandeId = null;
  let passed = 0;
  let total = 0;

  async function check(name, fn) {
    total++;
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      console.error(`  [FAIL] ${name}: ${err.message}`);
    }
  }

  await check('1. Connexion etudiant (firas@univ.tn) avec JWT valide', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'firas@univ.tn', motDePasse: 'etudiant123' })
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data.utilisateur.role, 'ETUDIANT');
    assert.ok(data.token);
    firasToken = data.token;
  });

  await check('2. Connexion responsable (nihel.sahli@univ.tn)', async () => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nihel.sahli@univ.tn', motDePasse: 'responsable123' })
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data.utilisateur.role, 'RESPONSABLE');
    respToken = data.token;
  });

  await check('3. Consultation des sujets avec score de compatibilite calcule', async () => {
    const res = await fetch(`${baseUrl}/api/sujets?filiere=DSI`, {
      headers: { Authorization: `Bearer ${firasToken}` }
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.ok(data.sujets.length >= 2);
    const suj1 = data.sujets.find(s => s.code === 'SUJ-01');
    assert.strictEqual(suj1.compatibilite.scoreMatch, 4);
    assert.strictEqual(suj1.compatibilite.totalCriteres, 4);
  });

  await check('4. Soumission reussie d une demande sur SUJ-01 avec lienCv', async () => {
    const suj1 = db.prepare("SELECT id FROM sujets_stage WHERE code = 'SUJ-01'").get();
    const lienCv = 'https://portfolio.univ.tn/firas-cv.pdf';
    const res = await fetch(`${baseUrl}/api/demandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${firasToken}` },
      body: JSON.stringify({
        sujetId: suj1.id,
        lettreMotivation: 'Je maitrise Node.js, SQL et UML et je souhaite integrer Vermeg pour ce PFE.',
        lienCv
      })
    });
    const data = await res.json();
    assert.strictEqual(res.status, 201);
    assert.strictEqual(data.demande.statut, 'SOUMISE');
    assert.strictEqual(data.demande.scoreMatch, 4);
    assert.strictEqual(data.demande.lienCv, lienCv);
    createdDemandeId = data.demande.id;
  });

  await check('5. Rejet d une candidature en doublon sur le meme sujet (RG-03 -> 409)', async () => {
    const suj1 = db.prepare("SELECT id FROM sujets_stage WHERE code = 'SUJ-01'").get();
    const res = await fetch(`${baseUrl}/api/demandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${firasToken}` },
      body: JSON.stringify({
        sujetId: suj1.id,
        lettreMotivation: 'Nouvelle tentative identique sur le meme sujet.'
      })
    });
    assert.strictEqual(res.status, 409);
  });

  await check('6. Rejet d une demande sur sujet cloture (RG-02 -> 400)', async () => {
    const suj6 = db.prepare("SELECT id FROM sujets_stage WHERE code = 'SUJ-06'").get();
    const res = await fetch(`${baseUrl}/api/demandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${firasToken}` },
      body: JSON.stringify({
        sujetId: suj6.id,
        lettreMotivation: 'Tentative sur un sujet deja cloture.'
      })
    });
    assert.strictEqual(res.status, 400);
  });

  await check('7. Securite RBAC : un etudiant ne peut pas decider d une demande (403)', async () => {
    const res = await fetch(`${baseUrl}/api/demandes/${createdDemandeId}/decision`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${firasToken}` },
      body: JSON.stringify({ statut: 'ACCEPTEE' })
    });
    assert.strictEqual(res.status, 403);
  });

  await check('8. Refus sans motif explicite rejete (400)', async () => {
    const res = await fetch(`${baseUrl}/api/demandes/${createdDemandeId}/decision`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${respToken}` },
      body: JSON.stringify({ statut: 'REFUSEE', commentaireDecision: '' })
    });
    assert.strictEqual(res.status, 400);
  });

  await check('9. Acceptation par responsable -> decremente placesRestantes, notifie & auto-retire (RG-11)', async () => {
    const before = db.prepare("SELECT placesRestantes FROM sujets_stage WHERE code = 'SUJ-01'").get();
    const res = await fetch(`${baseUrl}/api/demandes/${createdDemandeId}/decision`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${respToken}` },
      body: JSON.stringify({ statut: 'ACCEPTEE', commentaireDecision: 'Dossier complet et 4/4 criteres valides.' })
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.strictEqual(data.demande.statut, 'ACCEPTEE');
    assert.ok(Array.isArray(data.autoRetirees));
    assert.strictEqual(data.autoRetirees.length, 2);
    assert.ok(data.autoRetirees.includes('DOS-2026-102'));
    assert.ok(data.autoRetirees.includes('DOS-2026-103'));

    const dos102 = db.prepare("SELECT statut FROM demandes_stage WHERE reference = 'DOS-2026-102'").get();
    const dos103 = db.prepare("SELECT statut FROM demandes_stage WHERE reference = 'DOS-2026-103'").get();
    assert.strictEqual(dos102.statut, 'RETIREE');
    assert.strictEqual(dos103.statut, 'RETIREE');

    const after = db.prepare("SELECT placesRestantes FROM sujets_stage WHERE code = 'SUJ-01'").get();
    assert.strictEqual(after.placesRestantes, before.placesRestantes - 1);

    const notifRes = await fetch(`${baseUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${firasToken}` }
    });
    const notifData = await notifRes.json();
    assert.ok(notifData.notifications.some(n => n.demandeId === createdDemandeId && n.type === 'SUCCES'));
    assert.ok(notifData.notifications.some(n => n.type === 'INFO' && n.message.includes('DOS-2026-102')));
  });

  await check('10. Isolation des donnees : Firas ne voit que ses propres demandes (RNF-12)', async () => {
    const res = await fetch(`${baseUrl}/api/demandes`, {
      headers: { Authorization: `Bearer ${firasToken}` }
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.ok(data.demandes.every(d => d.etudiantEmail === 'firas@univ.tn'));
  });

  await check('11. Journal d audit accessible au responsable et trace les actions', async () => {
    const res = await fetch(`${baseUrl}/api/audit`, {
      headers: { Authorization: `Bearer ${respToken}` }
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    assert.ok(data.logs.some(l => l.action === 'ACCEPTATION'));
  });

  await check('12. Bascule statut sujet (PATCH /api/sujets/:id/statut) RBAC + audit', async () => {
    const suj2 = db.prepare("SELECT id FROM sujets_stage WHERE code = 'SUJ-02'").get();

    const forbiddenRes = await fetch(`${baseUrl}/api/sujets/${suj2.id}/statut`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${firasToken}` },
      body: JSON.stringify({ statut: 'CLOTURE' })
    });
    assert.strictEqual(forbiddenRes.status, 403);

    const closeRes = await fetch(`${baseUrl}/api/sujets/${suj2.id}/statut`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${respToken}` },
      body: JSON.stringify({})
    });
    const closeData = await closeRes.json();
    assert.strictEqual(closeRes.status, 200);
    assert.strictEqual(closeData.sujet.statut, 'CLOTURE');

    const reopenRes = await fetch(`${baseUrl}/api/sujets/${suj2.id}/statut`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${respToken}` },
      body: JSON.stringify({ statut: 'OUVERT' })
    });
    const reopenData = await reopenRes.json();
    assert.strictEqual(reopenRes.status, 200);
    assert.strictEqual(reopenData.sujet.statut, 'OUVERT');

    const auditRes = await fetch(`${baseUrl}/api/audit`, {
      headers: { Authorization: `Bearer ${respToken}` }
    });
    const auditData = await auditRes.json();
    assert.ok(auditData.logs.some(l => l.action === 'CLOTURE_SUJET' && l.entiteId === 'SUJ-02'));
    assert.ok(auditData.logs.some(l => l.action === 'REOUVERTURE_SUJET' && l.entiteId === 'SUJ-02'));
  });

  await check('13. Export CSV demandes (GET /api/export/demandes.csv) RBAC + format UTF-8', async () => {
    const forbiddenRes = await fetch(`${baseUrl}/api/export/demandes.csv`, {
      headers: { Authorization: `Bearer ${firasToken}` }
    });
    assert.strictEqual(forbiddenRes.status, 403);

    const res = await fetch(`${baseUrl}/api/export/demandes.csv`, {
      headers: { Authorization: `Bearer ${respToken}` }
    });
    assert.strictEqual(res.status, 200);
    const contentType = res.headers.get('content-type') || '';
    assert.ok(contentType.includes('text/csv'));
    assert.ok(contentType.toLowerCase().includes('utf-8'));

    const csv = await res.text();
    const lines = csv.trim().split('\n');
    assert.strictEqual(
      lines[0],
      'reference,etudiant,matricule,filiere,sujetCode,sujetTitre,entreprise,statut,scoreMatch,dateSoumission,dateDecision'
    );
    assert.ok(lines.length >= 5);
    assert.ok(lines.some(line => line.includes('DOS-2026-101') && line.includes('Sarra Trabelsi')));
  });

  await check('14. Demandes pre-chargees exposent lienCv et contacts accord', async () => {
    const res = await fetch(`${baseUrl}/api/demandes`, {
      headers: { Authorization: `Bearer ${respToken}` }
    });
    const data = await res.json();
    assert.strictEqual(res.status, 200);
    const dos102 = data.demandes.find(d => d.reference === 'DOS-2026-102');
    assert.ok(dos102);
    assert.ok(dos102.lienCv && dos102.lienCv.startsWith('https://'));
    assert.ok(dos102.entrepriseSecteur);
    assert.ok(dos102.entrepriseContact);
    assert.ok(dos102.responsableEmail);
    assert.strictEqual(dos102.responsableNom, 'Madame Nihel Sahli');
  });

  await check('15. Unicite affectation (RG-11) : nouvelle candidature et double acceptation bloquees (409)', async () => {
    const suj5 = db.prepare("SELECT id FROM sujets_stage WHERE code = 'SUJ-05'").get();
    const postRes = await fetch(`${baseUrl}/api/demandes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${firasToken}` },
      body: JSON.stringify({
        sujetId: suj5.id,
        lettreMotivation: 'Tentative de seconde candidature apres stage deja valide.'
      })
    });
    assert.strictEqual(postRes.status, 409);

    const dos102Row = db.prepare("SELECT id FROM demandes_stage WHERE reference = 'DOS-2026-102'").get();
    const retiredRes = await fetch(`${baseUrl}/api/demandes/${dos102Row.id}/decision`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${respToken}` },
      body: JSON.stringify({ statut: 'ACCEPTEE', commentaireDecision: 'Demande deja auto-retiree.' })
    });
    assert.strictEqual(retiredRes.status, 400);

    // Simule une candidature concurrente SOUMISE pour verifier le verrou serveur RG-11 sur decision
    const firasRow = db.prepare("SELECT id FROM utilisateurs WHERE email = 'firas@univ.tn'").get();
    const insertConcurrent = db.prepare(`
      INSERT INTO demandes_stage (reference, etudiantId, sujetId, statut, lettreMotivation, competencesEtudiant, scoreMatch, totalCriteres, dateSoumission)
      VALUES ('DOS-2026-999', ?, ?, 'SOUMISE', 'Test concurrence RG-11', '[]', 2, 4, ?)
    `).run(firasRow.id, suj5.id, new Date().toISOString());

    const reAcceptRes = await fetch(`${baseUrl}/api/demandes/${insertConcurrent.lastInsertRowid}/decision`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${respToken}` },
      body: JSON.stringify({ statut: 'ACCEPTEE', commentaireDecision: 'Tentative double affectation.' })
    });
    assert.strictEqual(reAcceptRes.status, 409);
  });

  await check('16. Audit trace RETRAIT_AUTO suite a acceptation (RG-11)', async () => {
    const auditRes = await fetch(`${baseUrl}/api/audit`, {
      headers: { Authorization: `Bearer ${respToken}` }
    });
    const auditData = await auditRes.json();
    assert.strictEqual(auditRes.status, 200);
    assert.ok(auditData.logs.some(l => l.action === 'RETRAIT_AUTO' && l.entiteId === 'DOS-2026-102'));
    assert.ok(auditData.logs.some(l => l.action === 'RETRAIT_AUTO' && l.entiteId === 'DOS-2026-103'));
  });

  server.close();
  console.log(`\nResultat : ${passed}/${total} tests valides.`);
  process.exit(passed === total ? 0 : 1);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
