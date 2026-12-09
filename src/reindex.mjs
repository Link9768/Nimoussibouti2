// Réindexation déterministe des exports NotebookLM vers knowledge/0X-carnet/*.md
// Jamais d'écrasement des originaux ; écritures en mode exclusif sauf --force (cibles seulement).
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fold, stripCitations, unescapeMd } from './text.mjs';
import { serialize } from './frontmatter.mjs';

export const FICHES_SANS_SOURCE = ['02-communication/bids-gottman.md'];
export const SECTIONS = ['Principe', 'Pourquoi ça marche', 'À faire', 'À éviter', 'Exemples de phrases', 'Points de désaccord ou limites', 'Checklist'];
const FICHIERS_RACINE_GERES = ['00-principes.md', 'sources.md'];
const MARQUEURS_PUA = [/mentir vrai/, /piege du confident/, /negging/, /\\text\{\s*pur\s*\}/];
const TEXTE_DESACCORD = "Les références de cette fiche sont numérotées dans l'export NotebookLM et ne sont pas résolues : niveau de preuve à confirmer avec le prompt de synthèse.";
const CIBLE_OK = /^0[1-5]-[a-z0-9-]+\/[a-z0-9-]+\.md$/;

const CLES = [
  ["l'idee principale", 'principe'], ['pourquoi ca marche', 'pourquoi'], ["ce qu'il faut faire", 'faire'],
  ["ce qu'il faut eviter", 'eviter'], ['quelques exemples', 'exemples'], ['exemples de phrases', 'exemples'],
];

export function normalizeSource(text) {
  return String(text).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').normalize('NFC');
}

export function sectionOf(ligne) {
  if (ligne.length >= 90 || /^\s*[*-]\s/.test(ligne)) return null;
  const t = fold(ligne.replace(/^[#*\s\d.\\]+/, '').replace(/\*\*/g, ''));
  for (const [cle, id] of CLES) if (t.startsWith(cle)) return id;
  return null;
}

const TITRE = /^#{1,4}\s+(Fiche( pratique)?\s*\d*\s*:|\d+\\?\.\s)/;
const estTitre = (l) => TITRE.test(l) && !sectionOf(l);

// Retire l'intro NotebookLM (avant le premier titre) et la ligne finale à emoji, découpe en fiches.
export function splitFiches(text) {
  const lignes = normalizeSource(text).split('\n');
  while (lignes.length && (lignes.at(-1).trim() === '' || /^\p{Extended_Pictographic}/u.test(lignes.at(-1)))) lignes.pop();
  const idx = lignes.flatMap((l, i) => (estTitre(l) ? [i] : []));
  return idx.map((d, k) => lignes.slice(d + 1, k + 1 < idx.length ? idx[k + 1] : lignes.length));
}

const nettoyer = (l) => unescapeMd(stripCitations(l)).replace(/\s+$/, '');

export function parseFiche(lignes) {
  const brut = { principe: [], pourquoi: [], faire: [], eviter: [], exemples: [] };
  let cur = null;
  for (const l of lignes) {
    const s = sectionOf(l);
    if (s) { cur = s; continue; }
    if (!cur) continue;
    const n = nettoyer(l).replace(/^\s*\*\s+/, '- ').replace(/^\s*-\s+/, '- ');
    if (n.trim()) brut[cur].push(n.trim());
  }
  const para = (ls) => ls.map((x) => x.replace(/^\d+\.\s+/, '')).join(' ');
  return {
    principe: para(brut.principe), pourquoi: para(brut.pourquoi),
    faire: brut.faire, eviter: brut.eviter, exemples: brut.exemples,
  };
}

function checklist(faire) {
  return faire.filter((x) => x.startsWith('- ')).map((x) => {
    const t = x.slice(2);
    const m = t.match(/^\*\*(.+?)\*\*\s*:/);
    return `- [ ] ${m ? m[1] : t}`;
  });
}

export function renderFiche(entree, sections, origine, nomSource) {
  const base = nomSource.replace(/\.md$/, '');
  const meta = {
    titre: entree.titre, carnet: entree.cible.split('/')[0], niveau_de_preuve: entree.niveau,
    sources: [...(entree.sources || []), `Synthèse NotebookLM « ${base} » (références numérotées non résolues)`],
    mis_a_jour: '2026-12', origine,
  };
  const desaccord = [TEXTE_DESACCORD];
  if (entree.vigilance) desaccord.push(`Point de vigilance (audit éthique du projet) : ${entree.vigilance}`);
  const bloc = (titre, corps) => `## ${titre}\n\n${corps}\n`;
  return [
    serialize(meta), '',
    bloc('Principe', sections.principe),
    bloc('Pourquoi ça marche', sections.pourquoi),
    bloc('À faire', sections.faire.join('\n')),
    bloc('À éviter', sections.eviter.join('\n')),
    bloc('Exemples de phrases', sections.exemples.join('\n')),
    bloc('Points de désaccord ou limites', desaccord.join('\n\n')),
    bloc('Checklist', checklist(sections.faire).join('\n')),
  ].join('\n');
}

export function renderSources(map) {
  const parCarnet = new Map();
  for (const m of map) for (const f of m.fiches || []) {
    const carnet = f.cible.split('/')[0];
    const id = f.cible.replace(/\.md$/, '');
    for (const s of f.sources || []) {
      if (!parCarnet.has(carnet)) parCarnet.set(carnet, new Map());
      const c = parCarnet.get(carnet);
      if (!c.has(s)) c.set(s, []);
      c.get(s).push(id);
    }
  }
  const out = ['# Sources et références', '', 'Fichier généré par `node scripts/reindex.mjs` : ne pas modifier à la main.', '', '## Sources nommées dans les fiches', ''];
  for (const carnet of [...parCarnet.keys()].sort()) {
    out.push(`### ${carnet}`, '');
    for (const [s, ids] of [...parCarnet.get(carnet)].sort((a, b) => a[0].localeCompare(b[0], 'fr'))) out.push(`- ${s} : ${ids.join(', ')}`);
    out.push('');
  }
  out.push('## Références non résolues', '',
    "Les citations numérotées des exports NotebookLM (ex. `1, 4, 7`) renvoient à une bibliographie qui n'a pas été exportée. Elles sont retirées des fiches (les originaux dans `knowledge/_raw/` les conservent). Les fiches sans auteur ni étude nommés sont de niveau « faible » ou « moyen » selon la règle du plan.", '',
    'Exports NotebookLM concernés :', '');
  for (const m of map.filter((x) => !x.exclure)) out.push(`- ${m.source}`);
  out.push('', '## Sources écartées', '');
  for (const m of map.filter((x) => x.exclure)) out.push(`- ${m.source} : ${m.raison || 'écartée'}`);
  out.push('', '## Fiches prévues sans source', '');
  for (const f of FICHES_SANS_SOURCE) out.push(`- ${f}`);
  return out.join('\n') + '\n';
}

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const existe = (p) => fs.access(p).then(() => true, () => false);

export async function reindex({ knowledgeDir, mapPath, dryRun = false, force = false }) {
  const map = JSON.parse(await fs.readFile(mapPath, 'utf8'));
  const rapport = { created: [], skipped: [], overwritten: [], rawCreated: [], rawSkipped: [], unmapped: [], excluded: [], dryRun };
  const entrees = await fs.readdir(knowledgeDir, { withFileTypes: true });
  const racine = new Map(entrees.filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => [e.name.normalize('NFC'), e.name]));
  const rawDir = path.join(knowledgeDir, '_raw');

  const copies = [];   // { src, dst, nom }
  const cibles = [];   // { rel, contenu }
  for (const m of map) {
    const reel = racine.get(m.source.normalize('NFC'));
    if (!reel) throw new Error(`original introuvable dans knowledge/ : ${m.source}`);
    const src = path.join(knowledgeDir, reel);
    copies.push({ src, dst: path.join(rawDir, reel), nom: reel });
    if (m.exclure) { rapport.excluded.push(m.source); continue; }
    const texte = normalizeSource(await fs.readFile(src, 'utf8'));
    const f = fold(texte);
    const marq = MARQUEURS_PUA.find((r) => r.test(f) || r.test(texte));
    if (marq) throw new Error(`garde-fou éthique : marqueur ${marq} dans ${m.source}, traitement refusé`);
    const blocs = splitFiches(texte);
    if (blocs.length !== m.nb_fiches) throw new Error(`nb_fiches : ${m.source} contient ${blocs.length} fiche(s), la table en attend ${m.nb_fiches}`);
    for (const e of m.fiches) {
      if (!CIBLE_OK.test(e.cible)) throw new Error(`cible invalide : ${e.cible}`);
      const bloc = blocs[e.index - 1];
      if (!bloc) throw new Error(`fiche n°${e.index} absente de ${m.source}`);
      cibles.push({ rel: e.cible, contenu: renderFiche(e, parseFiche(bloc), `${m.source}#${e.index}`, m.source) });
    }
  }
  cibles.push({ rel: 'sources.md', contenu: renderSources(map) });

  const mappes = new Set(map.map((m) => m.source.normalize('NFC')));
  for (const n of racine.keys()) if (!mappes.has(n) && !FICHIERS_RACINE_GERES.includes(n)) rapport.unmapped.push(n);
  rapport.unmapped.sort();

  // Vérification des copies _raw existantes (aucune écriture avant d'avoir tout validé).
  const aCopier = [];
  for (const c of copies) {
    if (await existe(c.dst)) {
      if (sha(await fs.readFile(c.dst)) !== sha(await fs.readFile(c.src))) throw new Error(`_raw/${c.nom} existe et diffère de l'original : abandon, rien n'est modifié`);
      rapport.rawSkipped.push(c.nom);
    } else aCopier.push(c);
  }

  const aEcrire = [];
  for (const c of cibles) {
    const abs = path.join(knowledgeDir, ...c.rel.split('/'));
    if (await existe(abs)) {
      if (force) { rapport.overwritten.push(c.rel); aEcrire.push({ ...c, abs, ecraser: true }); }
      else rapport.skipped.push(c.rel);
    } else { rapport.created.push(c.rel); aEcrire.push({ ...c, abs }); }
  }
  for (const c of aCopier) rapport.rawCreated.push(c.nom);

  if (!dryRun) {
    if (aCopier.length) await fs.mkdir(rawDir, { recursive: true });
    for (const c of aCopier) await fs.copyFile(c.src, c.dst, constants.COPYFILE_EXCL);
    for (const c of aEcrire) {
      await fs.mkdir(path.dirname(c.abs), { recursive: true });
      await fs.writeFile(c.abs, c.contenu, { encoding: 'utf8', flag: c.ecraser ? 'w' : 'wx' });
    }
  }
  return rapport;
}

export function formaterRapport(r) {
  const l = (t, a) => `${t} (${a.length})${a.length ? ' :\n' + a.map((x) => '  - ' + x).join('\n') : ''}`;
  return [
    r.dryRun ? 'Simulation (--dry-run) : aucune écriture.' : 'Réindexation terminée.',
    l('Fichiers à créer / créés', r.created), l('Fichiers existants ignorés', r.skipped),
    l('Fichiers écrasés (--force)', r.overwritten), l('Copies _raw créées', r.rawCreated),
    l('Copies _raw déjà présentes (identiques)', r.rawSkipped),
    l('AVERTISSEMENT originaux non mappés', r.unmapped), l('Originaux exclus', r.excluded),
  ].join('\n');
}
