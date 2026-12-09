import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createJournal, ecrireAtomique } from '../src/journal.mjs';
import { dataDir, ROOT } from '../src/paths.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'journal-'));
const msgs = (n, de, texte = 'un message') => Array.from({ length: n }, () => ({ de, texte }));

test('CRUD conversation + messages, accents et emoji conservés', async () => {
  const dir = tmp();
  const j = createJournal(dir);
  const c = await j.createConversation({ alias: 'Camille (Tinder) 🌿', app: 'Tinder' });
  assert.equal(c.statut, 'en-cours');
  await j.addMessage(c.id, { de: 'moi', texte: 'Été à Noël : « café ? » 😀' });
  const relu = createJournal(dir);
  const g = await relu.getConversation(c.id);
  assert.equal(g.alias, 'Camille (Tinder) 🌿');
  assert.equal(g.messages[0].texte, 'Été à Noël : « café ? » 😀');
  await j.updateConversation(c.id, { statut: 'clos', notes: 'note' });
  assert.equal((await j.getConversation(c.id)).statut, 'clos');
  assert.equal((await j.listConversations()).length, 1);
  await j.deleteConversation(c.id);
  assert.equal((await j.listConversations()).length, 0);
  assert.equal(await j.getConversation('inconnu'), null);
  await assert.rejects(() => j.addMessage(c.id, { de: 'moi', texte: 'x' }));
});

test('validation des entrées', async () => {
  const j = createJournal(tmp());
  await assert.rejects(() => j.createConversation({}), /alias/);
  const c = await j.createConversation({ alias: 'A' });
  await assert.rejects(() => j.addMessage(c.id, { de: 'robot', texte: 'x' }), /de/);
  await assert.rejects(() => j.addMessage(c.id, { de: 'moi', texte: '  ' }), /texte/);
  await assert.rejects(() => j.updateConversation(c.id, { statut: 'zzz' }), /statut/);
});

test('écriture atomique : fichier .tmp puis rename, retries EPERM/EBUSY', async () => {
  const dir = tmp();
  const f = path.join(dir, 'x.json');
  let essais = 0;
  const rename = async (a, b) => { if (++essais < 3) throw Object.assign(new Error('busy'), { code: 'EPERM' }); return fs.promises.rename(a, b); };
  await ecrireAtomique(f, '{"a":1}', { rename, delai: 1 });
  assert.equal(essais, 3);
  assert.equal(fs.readFileSync(f, 'utf8'), '{"a":1}');
  assert.deepEqual(fs.readdirSync(dir), ['x.json']);
  let n = 0;
  const toujoursOccupe = async () => { n++; throw Object.assign(new Error('busy'), { code: 'EBUSY' }); };
  await assert.rejects(() => ecrireAtomique(f, '{}', { rename: toujoursOccupe, delai: 1 }), /busy/);
  assert.equal(n, 5);
  assert.equal(fs.readFileSync(f, 'utf8'), '{"a":1}');
});

test('JSON corrompu : renommé, jamais supprimé, repart vide', async () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'conversations.json'), '{pas du json');
  const j = createJournal(dir);
  assert.deepEqual(await j.listConversations(), []);
  const sauv = fs.readdirSync(dir).filter((x) => /^conversations\.corrompu-.+\.json$/.test(x));
  assert.equal(sauv.length, 1);
  assert.equal(fs.readFileSync(path.join(dir, sauv[0]), 'utf8'), '{pas du json');
});

test('indicateurs : relances, équilibre, fenêtre, simultanées', async () => {
  const j = createJournal(tmp());
  const ind = async (c) => (await j.indicateurs(c.id)).map((i) => i.id);
  const a = await j.createConversation({ alias: 'A' });
  for (const m of [...msgs(1, 'autre'), ...msgs(2, 'moi')]) await j.addMessage(a.id, m);
  assert.ok((await ind(a)).includes('relances'));

  const b = await j.createConversation({ alias: 'B' });
  for (const m of [{ de: 'autre', texte: 'ok' }, { de: 'moi', texte: 'x '.repeat(30) }, { de: 'autre', texte: 'oui' }, { de: 'moi', texte: 'y '.repeat(30) }]) await j.addMessage(b.id, m);
  const ib = await j.indicateurs(b.id);
  assert.ok(ib.some((i) => i.id === 'equilibre'));
  assert.ok(ib.every((i) => i.source.extrait && i.source.fiche));

  const c = await j.createConversation({ alias: 'C' });
  for (let i = 0; i < 8; i++) { await j.addMessage(c.id, { de: 'moi', texte: 'q ?' }); await j.addMessage(c.id, { de: 'autre', texte: 'r' }); }
  assert.ok((await ind(c)).includes('fenetre'));
  await j.updateConversation(c.id, { statut: 'date-prevu' });
  assert.ok(!(await ind(c)).includes('fenetre'));

  const d = await j.createConversation({ alias: 'D' });
  await j.addMessage(d.id, { de: 'autre', texte: 'salut' });
  const vieux = await j.getConversation(d.id);
  vieux.cree_le = new Date(Date.now() - 15 * 86400000).toISOString();
  await j.updateConversation(d.id, { cree_le: vieux.cree_le });
  assert.ok((await ind(d)).includes('fenetre'));

  // 4 en cours (A, B, D + E) → rappel ; après clôture d'une → plus de rappel
  const e = await j.createConversation({ alias: 'E' });
  assert.ok((await ind(e)).includes('simultanees'));
  await j.updateConversation(a.id, { statut: 'clos' });
  assert.ok(!(await ind(e)).includes('simultanees'));
});

test('checklists et carnet des réussites (max 3 par jour)', async () => {
  const j = createJournal(tmp());
  assert.deepEqual(await j.getChecklist('general'), {});
  await j.setChecklist('general', { 'a': true });
  assert.deepEqual(await j.getChecklist('general'), { a: true });
  await j.setChecklist('general', {});
  assert.deepEqual(await j.getChecklist('general'), {});
  for (let i = 0; i < 3; i++) await j.addReussite('réussite ' + i);
  await assert.rejects(() => j.addReussite('une de trop'), /3/);
  assert.equal((await j.listReussites()).length, 3);
});

test('export et supprimerTout : seulement les 3 fichiers connus', async () => {
  const dir = tmp();
  const j = createJournal(dir);
  await j.createConversation({ alias: 'A' });
  await j.setChecklist('general', { x: true });
  await j.addReussite('ok');
  const exp = await j.exportAll();
  assert.equal(exp.conversations.length, 1);
  assert.equal(exp.reussites.length, 1);
  assert.deepEqual(exp.checklists, { general: { x: true } });
  fs.writeFileSync(path.join(dir, 'autre.txt'), 'garder');
  fs.writeFileSync(path.join(dir, 'conversations.corrompu-1.json'), 'garder');
  await j.supprimerTout();
  assert.deepEqual(fs.readdirSync(dir).sort(), ['autre.txt', 'conversations.corrompu-1.json']);
  assert.deepEqual(await j.listConversations(), []);
});

test('dataDir par défaut : hors projet et hors OneDrive', () => {
  const sauve = process.env.COACH_DATA_DIR;
  delete process.env.COACH_DATA_DIR;
  try {
    const d = dataDir();
    assert.ok(!path.resolve(d).startsWith(path.resolve(ROOT)));
    assert.ok(!/onedrive/i.test(d));
    process.env.COACH_DATA_DIR = 'X:\\perso';
    assert.equal(dataDir(), 'X:\\perso');
  } finally {
    if (sauve === undefined) delete process.env.COACH_DATA_DIR; else process.env.COACH_DATA_DIR = sauve;
  }
});
