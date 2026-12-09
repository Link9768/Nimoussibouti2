// Interface : SPA à routage par hash. Tout texte utilisateur passe par textContent ; seul le HTML
// déjà échappé au build (renderMarkdown) est injecté via innerHTML.
import { api } from './store.js';

const app = document.getElementById('app');
const NIVEAU = { fort: 'Preuve forte', moyen: 'Preuve moyenne', faible: 'Preuve faible', cadre: 'Cadre du projet' };
const CONTEXTES = { 'premier-message': 'Premier message', conversation: 'Conversation en cours', 'apres-date': 'Après un date', 'refus-recu': 'Refus reçu', tension: 'Tension / malentendu' };

function el(tag, attrs = {}, ...enfants) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat()) if (e != null && e !== false) n.append(e.nodeType ? e : document.createTextNode(e));
  return n;
}
const lienFiche = (id, texte) => el('a', { href: '#/fiche/' + encodeURIComponent(id) }, texte || id);
const badge = (niveau) => el('span', { class: 'badge ' + niveau }, NIVEAU[niveau] || niveau);
const htmlBloc = (html) => { const d = el('div'); d.innerHTML = html; return d; };
const erreur = (e) => el('p', { class: 'card alerte', role: 'alert' }, 'Erreur : ' + e.message);

async function copier(texte, bouton) {
  try { await navigator.clipboard.writeText(texte); bouton.textContent = 'Copié'; } catch { bouton.textContent = 'Copie impossible'; }
  setTimeout(() => (bouton.textContent = 'Copier'), 1500);
}

function carteBrise(it) {
  const b = el('button', { class: 'secondaire' }, 'Copier');
  b.addEventListener('click', () => copier(it.texte, b));
  return el('div', { class: 'card' },
    el('p', {}, '« ' + it.texte + ' »'),
    el('p', { class: 'muted' }, `${it.categorie} · niveau ${it.niveau} · ${it.contexte} · source : `, lienFiche(it.source.fiche), ` (${it.source.section})`),
    b);
}

/* ---------- Accueil ---------- */
async function accueil() {
  const [p, couv, bg] = await Promise.all([api('/api/fiches/00-principes'), api('/api/couverture'), api('/api/brise-glace?categorie=ouvrir')]);
  const jour = Math.floor(Date.now() / 86400000);
  const noms = Object.keys(p.sections).filter((n) => n.startsWith('Non négociable') || n.startsWith('Aucun jeu'));
  return el('div', {},
    el('h2', {}, 'Bienvenue'),
    el('p', {}, "Un coach bienveillant, local et sans promesse de résultat : tout ce qu'il propose vient de fiches sourcées."),
    el('section', { class: 'card' }, el('h3', {}, 'Nos principes'), noms.map((n) => el('div', {}, el('h4', {}, n), htmlBloc(p.sections[n].html))), lienFiche('00-principes', 'Tous les principes')),
    el('section', { class: 'card' }, el('h3', {}, 'Brise-glace du jour'), bg.length ? carteBrise(bg[jour % bg.length]) : null,
      el('p', { class: 'muted' }, 'Adapte toujours à un détail réel de son profil.')),
    el('section', { class: 'card' }, el('h3', {}, 'Couverture de la base'),
      el('p', {}, `${couv.total} fiches : ` + Object.entries(couv.parCarnet).map(([c, n]) => `${c} (${n})`).join(', ')),
      el('p', {}, 'Niveaux de preuve : ' + Object.entries(couv.parNiveau).map(([k, n]) => `${k} ${n}`).join(', ')),
      couv.manquantes.length ? el('p', { class: 'limites' }, 'Fiches prévues mais absentes (pas de source) : ' + couv.manquantes.join(', ')) : null,
      couv.nonMappes.length ? el('p', { class: 'limites' }, 'Originaux non mappés : ' + couv.nonMappes.join(', ')) : null));
}

/* ---------- Fiches ---------- */
async function fiches() {
  const liste = el('div', { class: 'grid' });
  const q = el('input', { type: 'search', placeholder: 'Rechercher (sans accents)…', 'aria-label': 'Recherche' });
  const carnet = el('select', { 'aria-label': 'Carnet' }, el('option', { value: '' }, 'Tous les carnets'), ...['01-attachement', '02-communication', '03-apps', '04-dates', '05-soi'].map((c) => el('option', { value: c }, c)));
  const niveau = el('select', { 'aria-label': 'Niveau de preuve' }, el('option', { value: '' }, 'Tous niveaux'), ...['fort', 'moyen', 'faible'].map((c) => el('option', { value: c }, c)));
  async function maj() {
    const params = new URLSearchParams({ q: q.value, carnet: carnet.value, niveau: niveau.value });
    try {
      const r = await api('/api/fiches?' + params);
      liste.replaceChildren(...(r.length ? r.map((f) => el('div', { class: 'card' }, el('h3', {}, lienFiche(f.id, f.titre)), badge(f.niveau), el('p', { class: 'muted' }, f.carnet))) : [el('p', {}, 'Aucune fiche.')]));
    } catch (e) { liste.replaceChildren(erreur(e)); }
  }
  for (const c of [q, carnet, niveau]) c.addEventListener('input', maj);
  await maj();
  return el('div', {}, el('h2', {}, 'Fiches'), el('div', { class: 'row' }, q, carnet, niveau), liste);
}

async function fiche(id) {
  const f = await api('/api/fiches/' + encodeURIComponent(id));
  const sec = (n) => f.sections[n] ? el('section', { class: 'card' }, el('h3', {}, n), htmlBloc(f.sections[n].html)) : null;
  const colonnes = ['À faire', 'À éviter', 'Exemples de phrases'].filter((n) => f.sections[n]);
  const autres = Object.keys(f.sections).filter((n) => !colonnes.includes(n) && !['Points de désaccord ou limites', 'Checklist'].includes(n));
  return el('div', {},
    el('p', {}, el('a', { href: '#/fiches' }, '← Fiches')),
    el('h2', {}, f.titre), badge(f.niveau), el('span', { class: 'muted' }, ` ${f.carnet} · mis à jour ${f.mis_a_jour}`),
    el('p', { class: 'muted' }, 'Sources : ' + f.sources.join(' ; ')),
    autres.map(sec),
    colonnes.length ? el('div', { class: 'cols' }, colonnes.map(sec)) : null,
    f.sections['Points de désaccord ou limites'] ? el('section', { class: 'limites' }, el('h3', {}, 'Points de désaccord ou limites'), htmlBloc(f.sections['Points de désaccord ou limites'].html)) : null,
    sec('Checklist'));
}

/* ---------- Brise-glace ---------- */
async function briseGlace() {
  const cats = ['ouvrir', 'relancer', 'approfondir', 'proposer-un-date', 'pendant-le-date', 'consentement', 'apres-le-date', 'clore-poliment'];
  const cat = el('select', { 'aria-label': 'Catégorie' }, el('option', { value: '' }, 'Toutes catégories'), ...cats.map((c) => el('option', { value: c }, c)));
  const niv = el('select', { 'aria-label': 'Niveau' }, el('option', { value: '' }, 'Tous niveaux'), ...[1, 2, 3, 4].map((n) => el('option', { value: n }, 'Niveau ' + n)));
  const ctx = el('select', { 'aria-label': 'Contexte' }, el('option', { value: '' }, 'Tous contextes'), ...['profil', 'bio', 'app', 'conversation', 'date', 'apres-date'].map((c) => el('option', { value: c }, c)));
  const liste = el('div'); const tirage = el('div'); let dernier = '';
  const params = () => new URLSearchParams({ categorie: cat.value, niveau: niv.value, contexte: ctx.value });
  async function maj() { try { const r = await api('/api/brise-glace?' + params()); liste.replaceChildren(...(r.length ? r.map(carteBrise) : [el('p', {}, 'Aucun résultat.')])); } catch (e) { liste.replaceChildren(erreur(e)); } }
  for (const c of [cat, niv, ctx]) c.addEventListener('input', maj);
  const btn = el('button', {}, 'Tirer au hasard');
  btn.addEventListener('click', async () => {
    try { const p = params(); if (dernier) p.set('exclure', dernier); const it = await api('/api/brise-glace/tirage?' + p); dernier = it.id; tirage.replaceChildren(carteBrise(it)); }
    catch (e) { tirage.replaceChildren(erreur(e)); }
  });
  await maj();
  return el('div', {}, el('h2', {}, 'Brise-glace'), el('p', { class: 'muted' }, 'Adapte toujours à un détail réel de son profil.'),
    el('div', { class: 'row' }, cat, niv, ctx, btn), tirage, liste);
}

/* ---------- Checker ---------- */
function resultatsCheck(zone, r) {
  if (!r.length) { zone.replaceChildren(el('p', { class: 'card' }, 'Aucun piège connu détecté. Ça ne garantit pas une réponse.')); return; }
  zone.replaceChildren(...r.map((x) => el('div', { class: 'card ' + x.gravite },
    el('strong', {}, (x.gravite === 'alerte' ? 'Alerte : ' : 'Conseil : ') + x.conseil),
    el('details', {}, el('summary', {}, 'Pourquoi ?'), el('blockquote', {}, '« ' + x.source.extrait + ' »'), el('p', { class: 'muted' }, 'Fiche : ', lienFiche(x.source.fiche), ` (${x.source.section})`)))));
}

async function checker() {
  const convs = await api('/api/conversations');
  const texte = el('textarea', { 'aria-label': 'Ton message', placeholder: 'Colle ou écris ton brouillon ici…' });
  const ctx = el('select', { 'aria-label': 'Contexte' }, Object.entries(CONTEXTES).map(([k, v]) => el('option', { value: k }, v)));
  const conv = el('select', { 'aria-label': 'Conversation du journal' }, el('option', { value: '' }, 'Aucune conversation'), ...convs.map((c) => el('option', { value: c.id }, c.alias)));
  const dernier = el('input', { type: 'text', placeholder: 'Dernier message reçu (optionnel)', 'aria-label': 'Dernier message reçu' });
  const zone = el('div', { 'aria-live': 'polite' });
  const btn = el('button', {}, 'Vérifier');
  btn.addEventListener('click', async () => {
    try { resultatsCheck(zone, await api('/api/check', { method: 'POST', body: { texte: texte.value, contexte: ctx.value, conversationId: conv.value || undefined, dernierRecu: dernier.value } })); }
    catch (e) { zone.replaceChildren(erreur(e)); }
  });
  const refus = el('div');
  async function majRefus() {
    if (ctx.value !== 'refus-recu') { refus.replaceChildren(); return; }
    const r = await api('/api/brise-glace?categorie=clore-poliment');
    refus.replaceChildren(el('h3', {}, 'Clore poliment'), ...r.map(carteBrise));
  }
  ctx.addEventListener('input', majRefus);
  return el('div', {}, el('h2', {}, 'Checker de message'),
    el('p', { class: 'muted' }, "Règles locales issues des fiches. Rien ne quitte cet ordinateur et rien n'est réécrit à ta place."),
    el('div', { class: 'row' }, ctx, conv), texte, el('div', { class: 'row' }, dernier, btn), zone, refus);
}

/* ---------- Avant le date ---------- */
async function avantLeDate() {
  const [groupes, convs] = await Promise.all([api('/api/checklist-date'), api('/api/conversations')]);
  const choix = el('select', { 'aria-label': 'Conversation' }, el('option', { value: 'general' }, 'Général'), ...convs.map((c) => el('option', { value: c.id }, c.alias)));
  const zone = el('div');
  let etat = {};
  async function charger() {
    etat = await api('/api/checklist/' + encodeURIComponent(choix.value));
    zone.replaceChildren(...groupes.map((g) => el('section', { class: 'card' }, el('h3', {}, g.nom),
      g.fiches.map((f) => el('div', {}, el('h4', {}, lienFiche(f.id, f.titre)),
        el('ul', { class: 'checklist' }, f.checklist.map((txt, i) => {
          const cle = f.id + '#' + i;
          const cb = el('input', { type: 'checkbox', id: 'cb-' + cle, checked: !!etat[cle] });
          cb.addEventListener('change', async () => {
            if (cb.checked) etat[cle] = true; else delete etat[cle];
            await api('/api/checklist/' + encodeURIComponent(choix.value), { method: 'PUT', body: etat });
          });
          const lab = el('label', { for: 'cb-' + cle }); lab.append(' ' + txt.replace(/\*\*/g, ''));
          return el('li', {}, cb, lab);
        })))))));
  }
  choix.addEventListener('input', charger);
  const reset = el('button', { class: 'secondaire' }, 'Réinitialiser');
  reset.addEventListener('click', async () => { await api('/api/checklist/' + encodeURIComponent(choix.value), { method: 'PUT', body: {} }); charger(); });
  await charger();
  return el('div', {}, el('h2', {}, 'Avant le date'), el('p', { class: 'muted' }, 'Cases issues des sections Checklist des fiches.'), el('div', { class: 'row' }, choix, reset), zone);
}

/* ---------- Journal ---------- */
async function journal() {
  const [convs, reussites] = await Promise.all([api('/api/conversations'), api('/api/reussites')]);
  const alias = el('input', { type: 'text', placeholder: 'Alias (pas de nom complet ni de numéro)', 'aria-label': 'Alias', maxlength: 80 });
  const app = el('input', { type: 'text', placeholder: 'Application', 'aria-label': 'Application' });
  const ajout = el('button', {}, 'Créer');
  ajout.addEventListener('click', async () => {
    try { const c = await api('/api/conversations', { method: 'POST', body: { alias: alias.value, app: app.value } }); location.hash = '#/journal/' + c.id; }
    catch (e) { alias.setCustomValidity(e.message); alias.reportValidity(); }
  });
  const reu = el('input', { type: 'text', placeholder: 'Une réussite du jour (1 à 3 par jour)', 'aria-label': 'Réussite' });
  const reuBtn = el('button', {}, 'Ajouter');
  const reuListe = el('ul');
  const dessiner = (l) => reuListe.replaceChildren(...l.slice().reverse().map((r) => el('li', {}, `${r.jour} : ${r.texte}`)));
  dessiner(reussites);
  reuBtn.addEventListener('click', async () => {
    try { await api('/api/reussites', { method: 'POST', body: { texte: reu.value } }); reu.value = ''; dessiner(await api('/api/reussites')); }
    catch (e) { reu.setCustomValidity(e.message); reu.reportValidity(); }
  });
  const suppr = el('button', { class: 'danger' }, 'Supprimer toutes mes données');
  suppr.addEventListener('click', async () => {
    if (!confirm('Supprimer définitivement toutes tes conversations, checklists et réussites ?')) return;
    if (prompt('Tape SUPPRIMER pour confirmer') !== 'SUPPRIMER') return;
    await api('/api/donnees', { method: 'DELETE', body: { confirmer: 'SUPPRIMER' } });
    route();
  });
  return el('div', {}, el('h2', {}, 'Mes conversations'),
    el('p', { class: 'limites' }, "N'enregistre ni nom complet, ni numéro, ni adresse. Les données restent dans ce navigateur, sur cet appareil (pas de synchro entre téléphone et ordinateur)."),
    el('div', { class: 'row' }, alias, app, ajout),
    convs.length ? convs.map((c) => el('div', { class: 'card' }, el('a', { href: '#/journal/' + c.id }, c.alias), ` · ${c.app || 'app ?'} · ${c.statut} · ${c.messages.length} message(s)`)) : el('p', {}, 'Aucune conversation.'),
    el('section', { class: 'card' }, el('h3', {}, 'Carnet des réussites'), el('div', { class: 'row' }, reu, reuBtn), reuListe),
    el('div', { class: 'row' }, el('button', { class: 'secondaire', onclick: async () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(await api('/api/export'), null, 2)], { type: 'application/json' }));
      el('a', { href: url, download: 'coach-seduction-export.json' }).click();
      URL.revokeObjectURL(url);
    } }, 'Exporter en JSON'), suppr));
}

async function conversation(id) {
  const c = await api('/api/conversations/' + id);
  const fil = el('div');
  const dessiner = (m) => fil.replaceChildren(...m.map((x) => el('div', { class: 'msg ' + x.de }, x.texte)));
  dessiner(c.messages);
  const texte = el('textarea', { 'aria-label': 'Message', placeholder: 'Message…' });
  const de = el('select', { 'aria-label': 'Auteur' }, el('option', { value: 'moi' }, 'Moi'), el('option', { value: 'autre' }, "L'autre personne"));
  const envoyer = el('button', {}, 'Ajouter au journal');
  const zone = el('div');
  envoyer.addEventListener('click', async () => {
    try { await api(`/api/conversations/${id}/messages`, { method: 'POST', body: { de: de.value, texte: texte.value } }); route(); }
    catch (e) { zone.replaceChildren(erreur(e)); }
  });
  const verifier = el('button', { class: 'secondaire' }, 'Vérifier ce brouillon');
  verifier.addEventListener('click', async () => {
    const dernier = [...c.messages].reverse().find((m) => m.de === 'autre');
    try { resultatsCheck(zone, await api('/api/check', { method: 'POST', body: { texte: texte.value, contexte: 'conversation', conversationId: id, dernierRecu: dernier?.texte || '' } })); }
    catch (e) { zone.replaceChildren(erreur(e)); }
  });
  const statut = el('select', { 'aria-label': 'Statut' }, ['en-cours', 'date-prevu', 'vu', 'clos'].map((s) => el('option', { value: s, selected: s === c.statut }, s)));
  statut.addEventListener('input', async () => { await api('/api/conversations/' + id, { method: 'PUT', body: { statut: statut.value } }); route(); });
  const notes = el('textarea', { 'aria-label': 'Notes' }); notes.value = c.notes || '';
  const sauvNotes = el('button', { class: 'secondaire' }, 'Enregistrer les notes');
  sauvNotes.addEventListener('click', async () => { await api('/api/conversations/' + id, { method: 'PUT', body: { notes: notes.value } }); sauvNotes.textContent = 'Enregistré'; });
  const del = el('button', { class: 'danger' }, 'Supprimer cette conversation');
  del.addEventListener('click', async () => { if (confirm('Supprimer cette conversation ?')) { await api('/api/conversations/' + id, { method: 'DELETE' }); location.hash = '#/journal'; } });
  return el('div', {}, el('p', {}, el('a', { href: '#/journal' }, '← Mes conversations')),
    el('h2', {}, c.alias), el('div', { class: 'row' }, statut, el('span', { class: 'muted' }, c.app || '')),
    c.indicateurs.map((i) => el('div', { class: 'card ' + i.gravite }, i.texte, el('p', { class: 'muted' }, 'Fiche : ', lienFiche(i.source.fiche), ` · « ${i.source.extrait} »`))),
    fil, el('div', { class: 'row' }, de), texte, el('div', { class: 'row' }, envoyer, verifier), zone,
    el('h3', {}, 'Notes'), notes, sauvNotes, el('div', { class: 'row' }, del));
}

/* ---------- Routage ---------- */
async function route() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [, a, ...reste] = hash.split('/');
  const arg = decodeURIComponent(reste.join('/'));
  try {
    let vue;
    if (!a) vue = await accueil();
    else if (a === 'fiches') vue = await fiches();
    else if (a === 'fiche') vue = await fiche(arg);
    else if (a === 'brise-glace') vue = await briseGlace();
    else if (a === 'checker') vue = await checker();
    else if (a === 'avant-le-date') vue = await avantLeDate();
    else if (a === 'journal') vue = arg ? await conversation(arg) : await journal();
    else vue = el('p', {}, 'Page introuvable.');
    app.replaceChildren(vue);
  } catch (e) { app.replaceChildren(erreur(e)); }
  app.focus();
}
window.addEventListener('hashchange', route);
route();
