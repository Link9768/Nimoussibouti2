import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, serialize, validate } from '../src/frontmatter.mjs';

const meta = {
  titre: 'Écrire un premier message: simple',
  carnet: '03-apps',
  niveau_de_preuve: 'moyen',
  sources: ['Synthèse NotebookLM « Séduction Numérique » (références non résolues)', 'Carl Rogers'],
  mis_a_jour: '2026-12',
  origine: 'Séduction Numérique.md#3',
};

test('aller-retour complet', () => {
  const txt = serialize(meta) + '\n\n## Principe\nTexte\n';
  const { meta: m, body } = parse(txt);
  assert.deepEqual(m, meta);
  assert.match(body, /^\s*## Principe/);
});

test('valeur avec deux-points ou # entre guillemets', () => {
  const s = serialize({ titre: 'a: b # c' });
  assert.match(s, /titre: "a: b # c"/);
  assert.equal(parse(s + '\n\nx').meta.titre, 'a: b # c');
});

test('BOM accepté', () => {
  const { meta: m } = parse('\uFEFF' + serialize(meta) + '\n\ncorps');
  assert.equal(m.titre, meta.titre);
});

test('validate liste les champs manquants', () => {
  const errs = validate({ titre: 'x' });
  assert.ok(errs.some((e) => e.includes('carnet')));
  assert.deepEqual(validate(meta), []);
  assert.ok(validate({ ...meta, niveau_de_preuve: 'top' }).length > 0);
});

test('sans en-tête', () => {
  assert.deepEqual(parse('juste du texte').meta, {});
});
