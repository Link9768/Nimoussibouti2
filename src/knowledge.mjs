// Chargement de l'index des fiches : knowledge/0X-*/ + 00-principes.md. Ignore la racine et _raw/.
import fs from 'node:fs';
import path from 'node:path';
import { KNOWLEDGE, ROOT } from './paths.mjs';
import { parse } from './frontmatter.mjs';
import { fold } from './text.mjs';
import { FICHES_SANS_SOURCE } from './reindex.mjs';

export const CARNETS = ['01-attachement', '02-communication', '03-apps', '04-dates', '05-soi'];
const cache = new Map();

function sectionsDe(body) {
  const sections = {};
  const parts = body.split(/^## (.+)$/m);
  for (let i = 1; i < parts.length; i += 2) sections[parts[i].trim()] = parts[i + 1].trim();
  return sections;
}

function lire(abs, id) {
  const { meta, body } = parse(fs.readFileSync(abs, 'utf8').normalize('NFC'));
  const sections = sectionsDe(body);
  const checklist = (sections['Checklist'] || '').split('\n').map((l) => l.match(/^- \[ \] (.*)$/)?.[1]).filter(Boolean);
  return {
    id, titre: meta.titre, carnet: meta.carnet, niveau: meta.niveau_de_preuve,
    sources: meta.sources || [], mis_a_jour: meta.mis_a_jour, origine: meta.origine || '',
    sections, checklist,
    _recherche: fold([meta.titre, ...(meta.sources || []), ...Object.values(sections)].join('\n')),
  };
}

export function loadIndex({ dir = KNOWLEDGE, fresh = false } = {}) {
  if (!fresh && cache.has(dir)) return cache.get(dir);
  const fiches = [];
  const principes = path.join(dir, '00-principes.md');
  if (fs.existsSync(principes)) fiches.push(lire(principes, '00-principes'));
  for (const carnet of CARNETS) {
    const d = path.join(dir, carnet);
    if (!fs.existsSync(d)) continue;
    for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.md')).sort()) {
      fiches.push(lire(path.join(d, f), `${carnet}/${f.replace(/\.md$/, '')}`));
    }
  }
  const index = { fiches, byId: new Map(fiches.map((f) => [f.id, f])) };
  cache.set(dir, index);
  return index;
}

const resume = ({ id, titre, carnet, niveau, sources, mis_a_jour }) => ({ id, titre, carnet, niveau, sources, mis_a_jour });

export function getFiche(id, opts) {
  if (typeof id !== 'string') return null;
  return loadIndex(opts).byId.get(id) || null;
}

export function search({ q = '', carnet = '', niveau = '' } = {}, opts) {
  const mots = fold(q).split(' ').filter(Boolean);
  return loadIndex(opts).fiches
    .filter((f) => (!carnet || f.carnet === carnet) && (!niveau || f.niveau === niveau) && mots.every((m) => f._recherche.includes(m)))
    .map(resume);
}

export function couverture(opts = {}) {
  const { fiches, byId } = loadIndex(opts);
  const dir = opts.dir || KNOWLEDGE;
  const normales = fiches.filter((f) => f.carnet !== '00-principes');
  const parCarnet = Object.fromEntries(CARNETS.map((c) => [c, normales.filter((f) => f.carnet === c).length]));
  const parNiveau = { fort: 0, moyen: 0, faible: 0 };
  for (const f of normales) parNiveau[f.niveau] = (parNiveau[f.niveau] || 0) + 1;
  const mapPath = opts.mapPath || path.join(ROOT, 'scripts', 'reindex-map.json');
  let attendues = [...FICHES_SANS_SOURCE];
  let mappes = new Set();
  if (fs.existsSync(mapPath)) {
    const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
    attendues = [...map.flatMap((m) => m.fiches.map((f) => f.cible)), ...FICHES_SANS_SOURCE];
    mappes = new Set(map.map((m) => m.source.normalize('NFC')));
  }
  const manquantes = attendues.filter((c) => !byId.has(c.replace(/\.md$/, '')));
  const nonMappes = fs.readdirSync(dir).filter((n) => n.endsWith('.md') && !['00-principes.md', 'sources.md'].includes(n) && !mappes.has(n.normalize('NFC')));
  return { total: normales.length, parCarnet, parNiveau, manquantes, nonMappes };
}
