import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, stripCitations, unescapeMd, slug } from '../src/text.mjs';

test('fold: accents, apostrophes, espaces', () => {
  assert.equal(fold('Séduction'), fold('seduction'));
  assert.equal(fold('qu’il'), fold("qu'il"));
  assert.equal(fold('a\u00A0b\u202Fc'), 'a b c');
  assert.equal(fold('  Ça   VA '), 'ca va');
});

test('stripCitations retire les numéros de citation', () => {
  assert.equal(stripCitations('visuelle 1-4.'), 'visuelle.');
  assert.equal(stripCitations("cerveau 1, 4, 5\\. À l'inverse"), "cerveau. À l'inverse");
  assert.equal(stripCitations('*"…balade !"* 10'), '*"…balade !"*');
  assert.equal(stripCitations('…exigences rigides 23, 24\\.'), '…exigences rigides.');
  assert.equal(stripCitations('texte 37, 57-60. Suite'), 'texte. Suite');
});

test('stripCitations conserve le vrai texte', () => {
  for (const s of [
    'vers 18h', 'Aron et al. (1997)', '2 à 3 personnes au maximum)', '(14 à 21 jours) permet',
    'en 2012.', 'respiration triangulaire (4-4-4 secondes)', '(r = -0,41)',
    'de 2 à 3 semaines ou 15 à 25 messages', 'environ 10 mots) suite',
  ]) assert.equal(stripCitations(s), s);
});

test('unescapeMd', () => {
  assert.equal(unescapeMd('super \\!'), 'super !');
  assert.equal(unescapeMd('fin\\.'), 'fin.');
  assert.equal(unescapeMd('(\\\\\\\\(r \\= \\-0,41\\\\\\\\))'), '(r = -0,41)');
  assert.equal(unescapeMd('a \\- b \\= c'), 'a - b = c');
});

test('slug ASCII', () => {
  assert.equal(slug("Style d'attachement de l'autre"), 'style-d-attachement-de-l-autre');
  assert.equal(slug('Écoute Été'), 'ecoute-ete');
});
