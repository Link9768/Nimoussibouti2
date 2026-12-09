import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { reindex } from '../src/reindex.mjs';
import { parse, validate } from '../src/frontmatter.mjs';

const FIX = fileURLToPath(new URL('./fixtures/', import.meta.url));
const SECTIONS = ['Principe', 'Pourquoi ça marche', 'À faire', 'À éviter', 'Exemples de phrases', 'Points de désaccord ou limites', 'Checklist'];
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const F = (index, cible, titre = 'T ' + index) => ({ index, cible, titre, niveau: 'moyen', sources: ['Carl Rogers'], vigilance: null });
const MAP = [
  { source: 'Séduction Numérique.md', nb_fiches: 2, fiches: [F(1, '03-apps/profil-et-photos.md'), F(2, '03-apps/premiers-messages.md')] },
  { source: 'Art de Séduire.md', nb_fiches: 1, fiches: [{ ...F(1, '04-dates/premier-date.md'), vigilance: 'tactique fragile' }] },
  { source: "L'Écoute Active.md", nb_fiches: 1, fiches: [F(1, '02-communication/ecoute-active.md')] },
  { source: "Art de l'Intimité.md", nb_fiches: 1, fiches: [F(1, '01-attachement/creer-intimite.md')] },
  { source: 'Note exclue.md', exclure: true, raison: 'contraire à l’éthique du projet', fiches: [] },
];

function setup(map = MAP, extra = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reindex-'));
  const kd = path.join(tmp, 'knowledge');
  fs.mkdirSync(kd);
  for (const f of fs.readdirSync(FIX)) fs.copyFileSync(path.join(FIX, f), path.join(kd, f));
  fs.writeFileSync(path.join(kd, 'Note exclue.md'), '### Note\n\nIl faut apprendre à mentir vrai.\n');
  for (const [n, c] of Object.entries(extra)) fs.writeFileSync(path.join(kd, n), c);
  const mapPath = path.join(tmp, 'map.json');
  fs.writeFileSync(mapPath, JSON.stringify(map));
  return { tmp, kd, mapPath };
}
const hashes = (kd) => Object.fromEntries(fs.readdirSync(kd).filter((f) => f.endsWith('.md') && f !== 'sources.md').map((f) => [f, sha(path.join(kd, f))]));
const read = (kd, rel) => fs.readFileSync(path.join(kd, rel), 'utf8');

test('originaux intacts, _raw identique, relance sans écriture', async () => {
  const { kd, mapPath } = setup();
  const avant = hashes(kd);
  const r1 = await reindex({ knowledgeDir: kd, mapPath });
  assert.equal(r1.created.length, 5 + 1); // 5 fiches + sources.md
  assert.deepEqual(hashes(kd), avant);
  for (const f of Object.keys(avant)) assert.equal(sha(path.join(kd, '_raw', f)), avant[f]);
  const r2 = await reindex({ knowledgeDir: kd, mapPath });
  assert.equal(r2.created.length, 0);
  assert.equal(r2.skipped.length, 6);
  assert.deepEqual(hashes(kd), avant);
});

test('dry-run n’écrit rien', async () => {
  const { kd, mapPath } = setup();
  const r = await reindex({ knowledgeDir: kd, mapPath, dryRun: true });
  assert.equal(r.created.length, 6);
  assert.ok(!fs.existsSync(path.join(kd, '_raw')));
  assert.ok(!fs.existsSync(path.join(kd, '03-apps')));
});

test('copie _raw divergente : erreur et zéro modification', async () => {
  const { kd, mapPath } = setup();
  fs.mkdirSync(path.join(kd, '_raw'));
  fs.writeFileSync(path.join(kd, '_raw', 'Art de Séduire.md'), 'autre contenu');
  await assert.rejects(() => reindex({ knowledgeDir: kd, mapPath }), /_raw/);
  assert.ok(!fs.existsSync(path.join(kd, '03-apps')));
  assert.ok(!fs.existsSync(path.join(kd, 'sources.md')));
});

test('nb_fiches incorrect : erreur sans écriture', async () => {
  const map = JSON.parse(JSON.stringify(MAP));
  map[0].nb_fiches = 3;
  const { kd, mapPath } = setup(map);
  await assert.rejects(() => reindex({ knowledgeDir: kd, mapPath }), /nb_fiches/);
  assert.ok(!fs.existsSync(path.join(kd, '03-apps')));
  assert.ok(!fs.existsSync(path.join(kd, '_raw')));
});

test('chaque cible : YAML valide, 7 sections dans l’ordre, propre', async () => {
  const { kd, mapPath } = setup();
  await reindex({ knowledgeDir: kd, mapPath });
  for (const e of MAP.flatMap((m) => m.fiches)) {
    const txt = read(kd, e.cible);
    assert.ok(!txt.startsWith('\uFEFF'));
    assert.ok(!txt.includes('\r'));
    const { meta, body } = parse(txt);
    assert.deepEqual(validate(meta), [], e.cible);
    assert.equal(meta.carnet, e.cible.split('/')[0]);
    assert.match(meta.origine, /\.md#\d+$/);
    const heads = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
    assert.deepEqual(heads, SECTIONS, e.cible);
    assert.doesNotMatch(body, /\s\d{1,3}(,\s*\d{1,3})*\\?\.?\s*$/m, 'citation résiduelle ' + e.cible);
    assert.doesNotMatch(body, /^\p{Extended_Pictographic}/mu);
    assert.doesNotMatch(body, /Voici/);
    assert.doesNotMatch(body, /\\[.!\-=]/);
    assert.match(body, /- \[ \] /);
  }
});

test('Art de Séduire : numérotation cassée corrigée', async () => {
  const { kd, mapPath } = setup();
  await reindex({ knowledgeDir: kd, mapPath });
  const { body } = parse(read(kd, '04-dates/premier-date.md'));
  const principe = body.split('## Pourquoi')[0].replace('## Principe', '').trim();
  assert.doesNotMatch(principe, /^2\./);
  assert.match(principe, /^Organiser un premier rendez-vous/);
  assert.match(body, /Établir une liste rigide/);
  assert.match(body, /Point de vigilance \(audit éthique du projet\) : tactique fragile/);
  assert.match(body, /ne sont pas résolues/);
});

test('mono-fiche et fiches multiples : bon découpage', async () => {
  const { kd, mapPath } = setup();
  await reindex({ knowledgeDir: kd, mapPath });
  assert.match(read(kd, '03-apps/profil-et-photos.md'), /charge cognitive/);
  assert.match(read(kd, '03-apps/premiers-messages.md'), /Envoyer un banal « Salut »/);
  assert.match(read(kd, '02-communication/ecoute-active.md'), /Carl Rogers/);
  assert.match(read(kd, '01-attachement/creer-intimite.md'), /Altman/);
  assert.doesNotMatch(read(kd, '03-apps/premiers-messages.md'), /photos de profil/);
});

test('fichier exclu : pas de cible, copié dans _raw, listé dans sources.md', async () => {
  const { kd, mapPath } = setup();
  const r = await reindex({ knowledgeDir: kd, mapPath });
  assert.deepEqual(r.excluded, ['Note exclue.md']);
  assert.ok(fs.existsSync(path.join(kd, '_raw', 'Note exclue.md')));
  const src = read(kd, 'sources.md');
  assert.match(src, /## Sources écartées[\s\S]*Note exclue\.md/);
  assert.match(src, /bids-gottman/);
});

test('BOM + CRLF : sortie sans BOM, en LF', async () => {
  const brut = fs.readFileSync(path.join(FIX, "L'Écoute Active.md"), 'utf8').replace(/\n/g, '\r\n');
  const { kd, mapPath } = setup(MAP, { "L'Écoute Active.md": '\uFEFF' + brut });
  await reindex({ knowledgeDir: kd, mapPath });
  const txt = read(kd, '02-communication/ecoute-active.md');
  assert.ok(!txt.includes('\r') && !txt.startsWith('\uFEFF'));
  assert.deepEqual(validate(parse(txt).meta), []);
});

test('original non mappé : avertissement, aucune écriture', async () => {
  const { kd, mapPath } = setup(MAP, { 'Nouveau.md': '### Fiche pratique : X\n' });
  const r = await reindex({ knowledgeDir: kd, mapPath });
  assert.deepEqual(r.unmapped, ['Nouveau.md']);
  assert.ok(!fs.existsSync(path.join(kd, '_raw', 'Nouveau.md')));
});

test('garde-fou éthique : source mappée avec marqueurs PUA refusée', async () => {
  const map = [...MAP, { source: 'Pua.md', nb_fiches: 1, fiches: [F(1, '03-apps/pua.md')] }];
  const { kd, mapPath } = setup(map, { 'Pua.md': '### Fiche pratique : X\n\n### 1\\. L\'idée principale en une phrase\n\nIl faut mentir vrai.\n' });
  await assert.rejects(() => reindex({ knowledgeDir: kd, mapPath }), /éthique|marqueur/i);
  assert.ok(!fs.existsSync(path.join(kd, '03-apps')));
});

test('--force réécrit seulement les cibles', async () => {
  const { kd, mapPath } = setup();
  await reindex({ knowledgeDir: kd, mapPath });
  fs.writeFileSync(path.join(kd, '03-apps/profil-et-photos.md'), 'modifié');
  const avant = hashes(kd);
  const r = await reindex({ knowledgeDir: kd, mapPath, force: true });
  assert.ok(r.overwritten.includes('03-apps/profil-et-photos.md'));
  assert.match(read(kd, '03-apps/profil-et-photos.md'), /^---/);
  assert.deepEqual(hashes(kd), avant);
});
