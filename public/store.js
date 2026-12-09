// Remplace l'ancien serveur : mêmes routes /api/..., servies dans le navigateur.
// Contenu : data.json (généré par scripts/build.mjs). Données perso : localStorage de ce navigateur uniquement.
import { check } from './checker.mjs';
import { fold } from './text.mjs';
import { createJournalCore } from './journal-core.mjs';

const PREFIXE = 'coach-seduction:';
const data = await (await fetch('./data.json')).json();
const byId = new Map(data.fiches.map((f) => [f.id, f]));

const journal = createJournalCore({
  async lire(nom, defaut) {
    const t = localStorage.getItem(PREFIXE + nom);
    if (t == null) return defaut;
    try { return JSON.parse(t); } catch { return defaut; }
  },
  async ecrire(nom, v) { localStorage.setItem(PREFIXE + nom, JSON.stringify(v)); },
  async supprimer(nom) { localStorage.removeItem(PREFIXE + nom); },
}, data.reglesJournal);

const sansIndex = ({ _recherche, ...f }) => f;
const resume = ({ id, titre, carnet, niveau, sources, mis_a_jour }) => ({ id, titre, carnet, niveau, sources, mis_a_jour });
const introuvable = (m = 'Introuvable.') => { throw new Error(m); };

function filtrerBrise(q) {
  return data.briseGlace.filter((i) => (!q.get('categorie') || i.categorie === q.get('categorie')) &&
    (!q.get('niveau') || String(i.niveau) === q.get('niveau')) && (!q.get('contexte') || i.contexte === q.get('contexte')));
}

export async function api(url, { method = 'GET', body = {} } = {}) {
  const u = new URL(url, 'http://localhost');
  const q = u.searchParams;
  const [r0, r1, r2] = u.pathname.replace(/^\/api\//, '').split('/').map(decodeURIComponent);
  const m = method;

  if (r0 === 'fiches' && m === 'GET') {
    if (!r1) {
      const mots = fold(q.get('q') || '').split(' ').filter(Boolean);
      return data.fiches.filter((f) => (!q.get('carnet') || f.carnet === q.get('carnet')) && (!q.get('niveau') || f.niveau === q.get('niveau')) &&
        mots.every((x) => f._recherche.includes(x))).map(resume);
    }
    const f = byId.get(r1);
    return f && !r2 ? sansIndex(f) : introuvable('Fiche introuvable.');
  }
  if (r0 === 'checklist-date') return data.checklistDate;
  if (r0 === 'couverture') return data.couverture;
  if (r0 === 'brise-glace') {
    if (!r1) return filtrerBrise(q);
    let liste = filtrerBrise(q);
    if (liste.length > 1 && q.get('exclure')) liste = liste.filter((i) => i.id !== q.get('exclure'));
    return liste.length ? liste[Math.floor(Math.random() * liste.length)] : introuvable('Aucun brise-glace pour ces filtres.');
  }
  if (r0 === 'check' && m === 'POST') {
    let historique = [], autresMessages = [];
    if (body.conversationId) {
      const convs = await journal.listConversations();
      const c = convs.find((x) => x.id === body.conversationId) || introuvable('Conversation introuvable.');
      historique = c.messages;
      autresMessages = convs.filter((x) => x.id !== c.id).flatMap((x) => x.messages.filter((y) => y.de === 'moi').map((y) => y.texte));
    }
    return check(body.texte, { contexte: body.contexte, historique, dernierRecu: body.dernierRecu || '', autresMessages }, data.reglesMessage);
  }
  if (r0 === 'conversations') {
    if (!r1) return m === 'POST' ? journal.createConversation(body) : journal.listConversations();
    if (r2 === 'messages') return journal.addMessage(r1, body);
    if (m === 'PUT') return journal.updateConversation(r1, body);
    if (m === 'DELETE') { await journal.deleteConversation(r1); return { ok: true }; }
    const c = (await journal.getConversation(r1)) || introuvable('Conversation introuvable.');
    return { ...c, indicateurs: await journal.indicateurs(r1) };
  }
  if (r0 === 'checklist' && r1) return m === 'PUT' ? journal.setChecklist(r1, body) : journal.getChecklist(r1);
  if (r0 === 'reussites') return m === 'POST' ? journal.addReussite(body.texte) : journal.listReussites();
  if (r0 === 'export') return journal.exportAll();
  if (r0 === 'donnees' && m === 'DELETE' && body.confirmer === 'SUPPRIMER') { await journal.supprimerTout(); return { ok: true }; }
  return introuvable();
}
