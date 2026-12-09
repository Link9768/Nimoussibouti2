import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { check } from '../src/checker.mjs';
import { CONTENT } from '../src/paths.mjs';

const lire = (n) => JSON.parse(fs.readFileSync(path.join(CONTENT, n), 'utf8'));
const regles = lire('regles-message.json');
const brise = lire('brise-glace.json');
const ids = (texte, ctx = {}) => check(texte, { contexte: 'premier-message', ...ctx }, regles).map((r) => r.regle);
const mots = (n) => Array.from({ length: n }, (_, i) => 'mot' + i).join(' ');

test('salutation seule -> message-generique', () => {
  for (const t of ['Salut ça va ?', 'Hey', 'cc', 'Ca va', 'Coucou !!', 'Hello, ça va?']) assert.ok(ids(t).includes('message-generique'), t);
  assert.ok(!ids("Salut ! J'ai vu ta photo en montagne, c'était où ?").includes('message-generique'));
});

test('items brise-glace « ouvrir » : aucune alerte en premier message', () => {
  for (const it of brise.filter((i) => i.categorie === 'ouvrir')) {
    const alertes = check(it.texte, { contexte: 'premier-message' }, regles).filter((r) => r.gravite === 'alerte');
    assert.deepEqual(alertes, [], it.id);
  }
});

test('longueur : 70 mots alerte, 30 mots conseil', () => {
  const long = check(mots(70) + ' ?', { contexte: 'premier-message' }, regles).find((r) => r.regle === 'trop-long');
  assert.equal(long.gravite, 'alerte');
  const moyen = check(mots(30) + ' ?', { contexte: 'premier-message' }, regles).find((r) => r.regle === 'trop-long');
  assert.equal(moyen.gravite, 'conseil');
  assert.ok(!ids('Quel plat sur ta photo ?').includes('trop-long'));
});

test('cas simples de la spécification', () => {
  assert.ok(ids("T'es vraiment magnifique").includes('compliment-physique'));
  assert.ok(ids('Pourquoi tu réponds plus ???', { contexte: 'conversation' }).includes('pression'));
  assert.ok(ids('Dommage pour toi', { contexte: 'refus-recu' }).includes('amertume'));
  assert.ok(ids('Allez, juste un bisou', { contexte: 'apres-date' }).includes('insistance-consentement'));
  assert.ok(ids('Tu es toujours en retard', { contexte: 'tension' }).includes('generalisation'));
});

test('historique et autres conversations', () => {
  const hist = [{ de: 'autre', texte: 'ok' }, { de: 'moi', texte: 'et toi ?' }, { de: 'moi', texte: 'tu es là ?' }];
  assert.ok(ids('Coucou', { contexte: 'conversation', historique: hist }).includes('relances-sans-reponse'));
  assert.ok(!ids('Coucou', { contexte: 'conversation', historique: hist.slice(0, 2) }).includes('relances-sans-reponse'));
  const t = "J'adore ta photo en montagne, c'était où ?";
  assert.ok(ids(t, { autresMessages: ["j'adore ta photo en montagne, c’était où ?"] }).includes('copier-coller'));
  assert.ok(!ids(t, { autresMessages: ['autre chose'] }).includes('copier-coller'));
});

test('accents et apostrophes équivalents', () => {
  assert.deepEqual(ids('Pourquoi tu réponds plus ???', { contexte: 'conversation' }), ids('Pourquoi tu reponds plus ???', { contexte: 'conversation' }));
  assert.ok(ids('T’es là ?', { contexte: 'conversation' }).includes('pression'));
  assert.ok(ids("T'es là ?", { contexte: 'conversation' }).includes('pression'));
});

test('« réponds » seul en début de phrase = pression, mais « je te réponds » non', () => {
  assert.ok(ids('Réponds-moi !', { contexte: 'conversation' }).includes('pression'));
  assert.ok(!ids('Je te réponds ce soir, ça marche ?', { contexte: 'conversation' }).includes('pression'));
});

test('couverture : chaque règle se déclenche sur au moins un cas, avec extrait', () => {
  const cas = [
    ['message-generique', 'Salut', {}], ['trop-long', mots(30), {}], ['sans-question', 'Belle photo de montagne', {}],
    ['questions-fermees', 'Tu es sportif ? Tu as un chien ?', { contexte: 'conversation' }],
    ['compliment-physique', 'Tu es très belle', {}], ['intrusif-trop-tot', 'Tu gagnes combien ?', {}],
    ['copier-coller', 'Même message', { autresMessages: ['même message'] }], ['pression', "T'es là ?", { contexte: 'conversation' }],
    ['relances-sans-reponse', 'Alors ?', { contexte: 'conversation', historique: [{ de: 'moi', texte: 'a' }, { de: 'moi', texte: 'b' }] }],
    ['amertume', 'Tu le regretteras', { contexte: 'refus-recu' }], ['negociation-refus', 'Mais pourquoi ?', { contexte: 'refus-recu' }],
    ['insistance-consentement', "T'avais dit oui", { contexte: 'apres-date' }], ['generalisation', 'Tu fais jamais rien', { contexte: 'tension' }],
    ['obligation', 'Tu dois changer', { contexte: 'tension' }],
    ['desequilibre', mots(50) + ' ?', { contexte: 'conversation', dernierRecu: 'ok' }],
  ];
  assert.equal(new Set(cas.map((c) => c[0])).size, regles.length);
  for (const [id, texte, ctx] of cas) {
    const r = check(texte, { contexte: 'premier-message', ...ctx }, regles).find((x) => x.regle === id);
    assert.ok(r, `règle non déclenchée : ${id}`);
    assert.ok(r.source.extrait && r.source.fiche && r.source.section && r.conseil && r.gravite, id);
  }
});

test('texte vide : erreur explicite ; contexte inconnu : erreur', () => {
  assert.throws(() => check('   ', { contexte: 'conversation' }, regles), /vide/i);
  assert.throws(() => check('abc', { contexte: 'nimporte' }, regles), /contexte/i);
});

test('alertes avant conseils', () => {
  const r = check('Salut', { contexte: 'premier-message' }, regles);
  const g = r.map((x) => x.gravite);
  assert.deepEqual(g, [...g].sort((a, b) => (a === 'alerte' ? -1 : 1) - (b === 'alerte' ? -1 : 1)));
});
