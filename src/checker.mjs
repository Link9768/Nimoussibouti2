// Checker de message : règles locales déterministes (aucun appel externe, aucune réécriture).
import { fold } from './text.mjs';

export const CONTEXTES = ['premier-message', 'conversation', 'apres-date', 'refus-recu', 'tension'];

const mots = (s) => fold(s).split(/[^\p{L}\p{N}'-]+/u).filter(Boolean);
const normaliser = (s) => fold(s).replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
const phrases = (s) => s.split(/[.!?…]+/).map((x) => x.trim()).filter(Boolean);

const DETECTEURS = {
  'salutation-seule': (d, t) => {
    const m = normaliser(t).split(' ').filter(Boolean);
    return m.length > 0 && m.every((x) => d.mots.includes(x));
  },
  longueur: (d, t) => {
    const n = mots(t).length;
    if (n > d.alerte_mots) return 'alerte';
    if (n > d.conseil_mots || phrases(t).length > d.conseil_phrases) return 'conseil';
    return false;
  },
  'sans-question': (d, t) => !t.includes('?'),
  'questions-fermees': (d, t) => {
    const qs = (fold(t).match(/[^.!?\n]*\?/g) || []).map((q) => q.replace(/\?$/, '').trim());
    if (!qs.length) return false;
    return qs.every((q) => d.debuts.some((x) => q.startsWith(x)) && !d.ouverts.some((o) => q.includes(o)));
  },
  motifs: (d, t) => {
    const f = fold(t);
    return d.motifs.some((m) => new RegExp(m, 'u').test(f));
  },
  'copier-coller': (d, t, c) => (c.autresMessages || []).some((a) => normaliser(a) === normaliser(t)),
  relances: (d, t, c) => {
    let n = 0;
    for (const m of [...(c.historique || [])].reverse()) { if (m.de !== 'moi') break; n++; }
    return n >= d.seuil;
  },
  desequilibre: (d, t, c) => {
    if (!c.dernierRecu) return false;
    const a = mots(t).length;
    return a > d.min_mots && a > d.ratio * mots(c.dernierRecu).length;
  },
};

export function check(texte, { contexte, historique = [], dernierRecu = '', autresMessages = [] } = {}, regles) {
  if (typeof texte !== 'string' || !texte.trim()) throw new Error('Le texte à vérifier est vide.');
  if (!CONTEXTES.includes(contexte)) throw new Error(`contexte inconnu : ${contexte}`);
  const ctx = { historique, dernierRecu, autresMessages };
  const res = [];
  for (const r of regles) {
    if (!r.contextes.includes('tous') && !r.contextes.includes(contexte)) continue;
    const fn = DETECTEURS[r.detecteur.type];
    if (!fn) throw new Error(`détecteur inconnu : ${r.detecteur.type}`);
    const hit = fn(r.detecteur, texte, ctx);
    if (!hit) continue;
    res.push({ regle: r.id, gravite: typeof hit === 'string' ? hit : r.gravite, conseil: r.conseil, source: r.source });
  }
  return res.sort((a, b) => (a.gravite === b.gravite ? 0 : a.gravite === 'alerte' ? -1 : 1));
}
