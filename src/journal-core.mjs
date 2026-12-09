// Logique du journal, indépendante du stockage (Node : fichiers JSON ; navigateur : localStorage).
// stockage = { lire(nom, defaut), ecrire(nom, data), supprimer(nom) }, tous async.
import { fold } from './text.mjs';

export const FICHIERS = ['conversations.json', 'checklists.json', 'reussites.json'];
const STATUTS = ['en-cours', 'date-prevu', 'vu', 'clos'];
const invalide = (m) => Object.assign(new Error(m), { code: 'INVALIDE' });
const nbMots = (s) => fold(s).split(/\s+/).filter(Boolean).length;
const jourLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function createJournalCore({ lire, ecrire, supprimer }, regles) {
  const regle = (id) => regles.find((r) => r.id === id);
  // Sérialise les opérations pour éviter les écritures concurrentes.
  let file = Promise.resolve();
  const seq = (fn) => { const p = file.then(fn); file = p.catch(() => {}); return p; };

  const lireConvs = () => lire('conversations.json', []);
  const trouver = (convs, id) => {
    const c = convs.find((x) => x.id === id);
    if (!c) throw Object.assign(new Error('conversation introuvable'), { code: 'INTROUVABLE' });
    return c;
  };

  return {
    listConversations: () => seq(lireConvs),
    getConversation: (id) => seq(async () => (await lireConvs()).find((c) => c.id === id) || null),
    createConversation: (d = {}) => seq(async () => {
      if (typeof d.alias !== 'string' || !d.alias.trim()) throw invalide('alias requis');
      if (d.statut !== undefined && !STATUTS.includes(d.statut)) throw invalide('statut invalide');
      const convs = await lireConvs();
      const c = {
        id: crypto.randomUUID(), alias: d.alias.trim().slice(0, 80), app: String(d.app || '').slice(0, 60),
        statut: d.statut || 'en-cours', cree_le: new Date().toISOString(),
        ...(d.date_rdv ? { date_rdv: String(d.date_rdv) } : {}), notes: String(d.notes || '').slice(0, 5000), messages: [],
      };
      convs.push(c);
      await ecrire('conversations.json', convs);
      return c;
    }),
    updateConversation: (id, patch = {}) => seq(async () => {
      const convs = await lireConvs();
      const c = trouver(convs, id);
      if (patch.statut !== undefined && !STATUTS.includes(patch.statut)) throw invalide('statut invalide');
      for (const k of ['alias', 'app', 'statut', 'date_rdv', 'notes', 'cree_le']) if (patch[k] !== undefined) c[k] = String(patch[k]);
      if (!c.alias.trim()) throw invalide('alias requis');
      await ecrire('conversations.json', convs);
      return c;
    }),
    deleteConversation: (id) => seq(async () => {
      const convs = await lireConvs();
      trouver(convs, id);
      await ecrire('conversations.json', convs.filter((c) => c.id !== id));
    }),
    addMessage: (id, m = {}) => seq(async () => {
      if (!['moi', 'autre'].includes(m.de)) throw invalide("champ « de » invalide (moi ou autre)");
      if (typeof m.texte !== 'string' || !m.texte.trim()) throw invalide('texte vide');
      const convs = await lireConvs();
      const c = trouver(convs, id);
      c.messages.push({ le: m.le || new Date().toISOString(), de: m.de, texte: m.texte.slice(0, 5000) });
      await ecrire('conversations.json', convs);
      return c;
    }),
    indicateurs: (id) => seq(async () => {
      const convs = await lireConvs();
      const c = trouver(convs, id);
      const out = [];
      const ajoute = (rid, texte, gravite = 'conseil') => out.push({ id: rid, gravite, texte, source: regle(rid).source });
      let fin = 0;
      for (const m of [...c.messages].reverse()) { if (m.de !== 'moi') break; fin++; }
      if (fin >= 2) ajoute('relances', `Tu as envoyé ${fin} messages de suite sans réponse : laisse du temps, ne relance pas.`, 'alerte');
      const moi = c.messages.filter((m) => m.de === 'moi');
      const autre = c.messages.filter((m) => m.de === 'autre');
      const mMoi = moi.reduce((n, m) => n + nbMots(m.texte), 0);
      const mAutre = autre.reduce((n, m) => n + nbMots(m.texte), 0);
      if (moi.length >= 2 && autre.length >= 1 && mMoi > 2 * mAutre) {
        const q = moi.filter((m) => m.texte.includes('?')).length;
        ajoute('equilibre', `Tu écris plus de 2 fois plus que l'autre personne (${mMoi} mots contre ${mAutre}) ; ${q} de tes ${moi.length} messages contiennent une question.`);
      }
      const jours = (Date.now() - new Date(c.cree_le).getTime()) / 86400000;
      if (c.statut === 'en-cours' && !c.date_rdv && (2 * Math.min(moi.length, autre.length) >= 15 || (jours >= 14 && autre.length >= 1))) {
        ajoute('fenetre', 'Les échanges durent : et si tu proposais un café ?');
      }
      if (convs.filter((x) => x.statut === 'en-cours').length > 3) {
        ajoute('simultanees', 'Plus de 3 conversations en cours : rappel, 2 à 3 personnes au maximum.');
      }
      return out;
    }),
    getChecklist: (cle) => seq(async () => (await lire('checklists.json', {}))[cle] || {}),
    setChecklist: (cle, etat) => seq(async () => {
      if (typeof cle !== 'string' || !cle || !etat || typeof etat !== 'object' || Array.isArray(etat)) throw invalide('checklist invalide');
      const all = await lire('checklists.json', {});
      all[cle] = Object.fromEntries(Object.entries(etat).filter(([, v]) => v === true));
      await ecrire('checklists.json', all);
      return all[cle];
    }),
    listReussites: () => seq(() => lire('reussites.json', [])),
    addReussite: (texte) => seq(async () => {
      if (typeof texte !== 'string' || !texte.trim()) throw invalide('texte vide');
      const liste = await lire('reussites.json', []);
      const jour = jourLocal();
      if (liste.filter((r) => r.jour === jour).length >= 3) throw invalide('3 réussites maximum par jour');
      const r = { id: crypto.randomUUID(), le: new Date().toISOString(), jour, texte: texte.trim().slice(0, 500) };
      liste.push(r);
      await ecrire('reussites.json', liste);
      return r;
    }),
    exportAll: () => seq(async () => ({
      exporte_le: new Date().toISOString(), conversations: await lireConvs(),
      checklists: await lire('checklists.json', {}), reussites: await lire('reussites.json', []),
    })),
    supprimerTout: () => seq(async () => { for (const f of FICHIERS) await supprimer(f); }),
  };
}
