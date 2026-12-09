import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadIndex, getFiche, search, couverture } from '../src/knowledge.mjs';
import { renderMarkdown } from '../src/markdown.mjs';
import { KNOWLEDGE, ROOT } from '../src/paths.mjs';
import { fold } from '../src/text.mjs';
import { SECTIONS } from '../src/reindex.mjs';

const { fiches } = loadIndex();
const normales = fiches.filter((f) => f.carnet !== '00-principes');

test('29 fiches + 00-principes, rien depuis la racine ni _raw', () => {
  assert.equal(normales.length, 29);
  assert.equal(fiches.length, 30);
  assert.ok(fiches.some((f) => f.id === '00-principes'));
  assert.ok(fiches.every((f) => !f.id.startsWith('_raw') && (f.id === '00-principes' || f.id.includes('/'))));
});

test('champs, niveaux, carnet, sections, checklist', () => {
  for (const f of normales) {
    for (const c of ['titre', 'carnet', 'niveau', 'sources', 'mis_a_jour']) assert.ok(f[c] && f[c].length, `${f.id} : ${c}`);
    assert.ok(['fort', 'moyen', 'faible'].includes(f.niveau), f.id);
    assert.equal(f.carnet, f.id.split('/')[0]);
    assert.deepEqual(Object.keys(f.sections), SECTIONS, f.id);
    assert.ok(f.checklist.length >= 1, f.id);
  }
  assert.equal(fiches.find((f) => f.id === '00-principes').niveau, 'cadre');
});

test('toute .md à la racine est mappée ou exclue', () => {
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'reindex-map.json'), 'utf8'));
  const mappes = new Set(map.map((m) => m.source.normalize('NFC')));
  for (const n of fs.readdirSync(KNOWLEDGE).filter((x) => x.endsWith('.md') && !['00-principes.md', 'sources.md'].includes(x))) {
    assert.ok(mappes.has(n.normalize('NFC')), `non mappé : ${n}`);
  }
});

test('couverture signale bids-gottman manquant', () => {
  const c = couverture();
  assert.ok(c.manquantes.includes('02-communication/bids-gottman.md'));
  assert.equal(c.total, 29);
  assert.deepEqual(c.nonMappes, []);
  assert.equal(c.parCarnet['04-dates'], 6);
});

test('recherche insensible aux accents, getFiche liste blanche', () => {
  assert.ok(search({ q: 'seduction' }).length > 0);
  assert.ok(search({ q: 'ecoute' }).length > 0);
  assert.deepEqual(search({ q: 'séduction' }).map((f) => f.id), search({ q: 'seduction' }).map((f) => f.id));
  assert.equal(getFiche('../package'), null);
  assert.equal(getFiche('..\\..\\package'), null);
  assert.equal(getFiche('03-apps/premiers-messages').titre, 'Écrire un premier message');
  const fort = search({ niveau: 'fort', carnet: '01-attachement' });
  assert.ok(fort.length > 0 && fort.every((f) => f.niveau === 'fort' && f.carnet === '01-attachement'));
  assert.equal(search({ q: "qu’il" }).length, search({ q: "qu'il" }).length);
});

test('éthique : aucun marqueur de la source écartée', () => {
  for (const f of fiches) {
    const t = fold(JSON.stringify(f.sections) + f.titre);
    for (const m of ['mentir vrai', 'f pur', 'h pur', 'piege du confident', 'negging']) assert.ok(!t.includes(m), `${f.id} : ${m}`);
  }
});

test('00-principes : chaque citation existe verbatim dans une fiche', () => {
  const p = fiches.find((f) => f.id === '00-principes');
  const toutes = fold(normales.map((f) => Object.values(f.sections).join('\n')).join('\n')).replace(/\*/g, '');
  const citations = Object.values(p.sections).join('\n').split('\n').filter((l) => l.startsWith('> ')).map((l) => l.slice(2));
  assert.ok(citations.length >= 6);
  for (const c of citations) assert.ok(toutes.includes(fold(c).replace(/\*/g, '')), `citation absente des fiches : ${c}`);
});

test('markdown : échappe le HTML avant de rendre', () => {
  const h = renderMarkdown('## Titre\n\n<script>alert(1)</script> **gras** *ital*\n\n- a\n- [ ] b\n\n> cit');
  assert.ok(!h.includes('<script>'));
  assert.match(h, /&lt;script&gt;/);
  assert.match(h, /<strong>gras<\/strong>/);
  assert.match(h, /<em>ital<\/em>/);
  assert.match(h, /<li>a<\/li>/);
  assert.match(h, /type="checkbox"/);
  assert.match(h, /<blockquote>/);
  assert.ok(!renderMarkdown('"><img src=x onerror=alert(1)>').includes('<img'));
});
