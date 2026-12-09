// Teste la version navigateur (dist/store.js) sous Node, avec fetch et localStorage simulés.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from '../scripts/build.mjs';
import { ROOT } from '../src/paths.mjs';

let api, dist;
const rejette = (p, re) => assert.rejects(p, re);

before(async () => {
  dist = build(fs.mkdtempSync(path.join(os.tmpdir(), 'coach-dist-')));
  const stock = new Map();
  globalThis.localStorage = {
    getItem: (k) => (stock.has(k) ? stock.get(k) : null), setItem: (k, v) => stock.set(k, String(v)), removeItem: (k) => stock.delete(k),
  };
  globalThis.fetch = async (u) => ({ json: async () => JSON.parse(fs.readFileSync(path.join(dist, u.replace(/^\.\//, '')), 'utf8')) });
  ({ api } = await import(pathToFileURL(path.join(dist, 'store.js'))));
});

test('build : fichiers statiques, chemins relatifs', () => {
  for (const f of ['index.html', 'app.js', 'style.css', 'store.js', 'checker.mjs', 'text.mjs', 'journal-core.mjs', 'data.json']) {
    assert.ok(fs.existsSync(path.join(dist, f)), f);
  }
  assert.doesNotMatch(fs.readFileSync(path.join(dist, 'index.html'), 'utf8'), /(href|src)="\//);
});

test('fiches : filtres, recherche sans accents, détail', async () => {
  const r = await api('/api/fiches?niveau=fort&carnet=01-attachement');
  assert.ok(r.length > 0 && r.every((f) => f.niveau === 'fort' && f.carnet === '01-attachement'));
  const a = await api('/api/fiches?q=' + encodeURIComponent('séduction'));
  const b = await api('/api/fiches?q=seduction');
  assert.ok(a.length > 0);
  assert.deepEqual(a.map((f) => f.id), b.map((f) => f.id));
  const d = await api('/api/fiches/' + encodeURIComponent('03-apps/premiers-messages'));
  assert.ok(d.sections['À faire'].html.includes('<li>'));
  assert.ok(d.checklist.length > 0);
  assert.equal(d._recherche, undefined);
  await rejette(api('/api/fiches/..%2F..%2Fpackage'), /introuvable/i);
  await rejette(api('/api/inconnu'), /introuvable/i);
});

test('checklist-date, couverture, brise-glace', async () => {
  const g = await api('/api/checklist-date');
  assert.deepEqual(g.map((x) => x.nom), ['Avant', 'Pendant', 'Après']);
  assert.ok((await api('/api/couverture')).manquantes.includes('02-communication/bids-gottman.md'));
  const l = await api('/api/brise-glace?categorie=ouvrir');
  assert.ok(l.length > 0 && l.every((i) => i.categorie === 'ouvrir'));
  const t1 = await api('/api/brise-glace/tirage?categorie=ouvrir');
  const t2 = await api(`/api/brise-glace/tirage?categorie=ouvrir&exclure=${t1.id}`);
  assert.notEqual(t1.id, t2.id);
  await rejette(api('/api/brise-glace/tirage?categorie=nexistepas'), /Aucun/);
});

test('check : alerte sourcée, texte vide refusé', async () => {
  const r = await api('/api/check', { method: 'POST', body: { texte: 'Salut ça va ?', contexte: 'premier-message' } });
  assert.ok(r.some((x) => x.regle === 'message-generique' && x.gravite === 'alerte' && x.source.extrait));
  await rejette(api('/api/check', { method: 'POST', body: { texte: '', contexte: 'conversation' } }), /vide/);
});

test('journal en localStorage : conversation, check avec historique, export, suppression', async () => {
  const c = await api('/api/conversations', { method: 'POST', body: { alias: 'Sam', app: 'Hinge' } });
  await api(`/api/conversations/${c.id}/messages`, { method: 'POST', body: { de: 'moi', texte: 'Coucou' } });
  await api(`/api/conversations/${c.id}/messages`, { method: 'POST', body: { de: 'moi', texte: 'Tu es là ?' } });
  const g = await api(`/api/conversations/${c.id}`);
  assert.equal(g.messages.length, 2);
  assert.ok(g.indicateurs.some((i) => i.id === 'relances'));
  const ch = await api('/api/check', { method: 'POST', body: { texte: 'Alors ?', contexte: 'conversation', conversationId: c.id } });
  assert.ok(ch.some((x) => x.regle === 'relances-sans-reponse'));
  assert.equal((await api(`/api/conversations/${c.id}`, { method: 'PUT', body: { statut: 'vu' } })).statut, 'vu');
  await rejette(api('/api/conversations/inconnu'), /introuvable/i);
  await api('/api/checklist/general', { method: 'PUT', body: { a: true } });
  assert.deepEqual(await api('/api/checklist/general'), { a: true });
  await api('/api/reussites', { method: 'POST', body: { texte: 'ok' } });
  assert.equal((await api('/api/export')).conversations.length, 1);
  await rejette(api('/api/donnees', { method: 'DELETE', body: { confirmer: 'non' } }), /introuvable/i);
  await api('/api/donnees', { method: 'DELETE', body: { confirmer: 'SUPPRIMER' } });
  assert.deepEqual(await api('/api/conversations'), []);
});

test('vie privée : aucune URL externe ni fetch absolu dans public/ et src/', () => {
  for (const d of ['public', 'src']) for (const f of fs.readdirSync(path.join(ROOT, d))) {
    const t = fs.readFileSync(path.join(ROOT, d, f), 'utf8');
    for (const m of t.matchAll(/https?:\/\/[^\s"'`)]+/g)) assert.match(m[0], /^https?:\/\/(127\.0\.0\.1|localhost)/, `${f} : ${m[0]}`);
    assert.doesNotMatch(t, /fetch\(\s*['"`]https?:/, f);
  }
});
