import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CONTENT } from '../src/paths.mjs';
import { getFiche } from '../src/knowledge.mjs';
import { fold } from '../src/text.mjs';

const lire = (n) => JSON.parse(fs.readFileSync(path.join(CONTENT, n), 'utf8'));
const brise = lire('brise-glace.json');
const regles = lire('regles-message.json');
const checklist = lire('checklist-date.json');
const CATEGORIES = ['ouvrir', 'relancer', 'approfondir', 'proposer-un-date', 'pendant-le-date', 'consentement', 'apres-le-date', 'clore-poliment'];
const sansMarques = (s) => fold(s).replace(/\*/g, '');

function verbatim(source, texte) {
  const f = getFiche(source.fiche);
  assert.ok(f, `fiche inconnue : ${source.fiche}`);
  const sec = f.sections[source.section];
  assert.ok(sec, `section inconnue : ${source.fiche} / ${source.section}`);
  assert.ok(sansMarques(sec).includes(sansMarques(texte)), `texte absent de ${source.fiche} (${source.section}) : ${texte}`);
}

test('brise-glace : ids uniques, catégories valides, texte verbatim dans la fiche', () => {
  assert.ok(brise.length >= 25);
  const ids = new Set();
  for (const it of brise) {
    assert.ok(!ids.has(it.id), `id dupliqué ${it.id}`);
    ids.add(it.id);
    assert.ok(CATEGORIES.includes(it.categorie), it.id);
    assert.ok(Number.isInteger(it.niveau) && it.niveau >= 1 && it.niveau <= 4, it.id);
    assert.ok(it.contexte, it.id);
    verbatim(it.source, it.texte);
  }
  for (const c of CATEGORIES) assert.ok(brise.some((i) => i.categorie === c), `catégorie vide : ${c}`);
  assert.deepEqual([...new Set(brise.filter((i) => i.categorie === 'approfondir').map((i) => i.niveau))].sort(), [1, 2, 3, 4]);
});

test('brise-glace : aucun exemple professionnel, liste noire éthique', () => {
  for (const it of brise) {
    assert.doesNotMatch(fold(it.texte), /rapport|reunion|dossier|planning/, it.id);
    for (const mot of ['jaloux', 'concurrence', 'faire douter', 'inaccessible', 'allez,', 'juste un']) {
      assert.ok(!fold(it.texte).includes(mot), `${it.id} : ${mot}`);
    }
  }
});

test('règles du checker : source et extrait verbatim, ids uniques', () => {
  const ids = new Set();
  assert.equal(regles.length, 15);
  for (const r of regles) {
    assert.ok(!ids.has(r.id));
    ids.add(r.id);
    assert.ok(['alerte', 'conseil'].includes(r.gravite), r.id);
    assert.ok(r.conseil && r.detecteur?.type, r.id);
    verbatim({ fiche: r.source.fiche, section: r.source.section }, r.source.extrait);
  }
});

test('journal : règles sourcées', () => {
  for (const r of lire('regles-journal.json')) verbatim(r.source, r.source.extrait);
});

test('checklist-date : fiches existantes avec une Checklist', () => {
  assert.deepEqual(checklist.groupes.map((g) => g.nom), ['Avant', 'Pendant', 'Après']);
  for (const g of checklist.groupes) {
    assert.ok(g.fiches.length > 0);
    for (const id of g.fiches) {
      const f = getFiche(id);
      assert.ok(f, id);
      assert.ok(f.checklist.length > 0, id);
    }
  }
});
