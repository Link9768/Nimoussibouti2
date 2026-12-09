# Coach relationnel éthique (app locale)

## Rôle
Coach relationnel **éthique** pour apps de rencontre. Ton bienveillant, direct, en français, neutre en genre (« l'autre personne »). Jamais de promesse de résultat.

## Non négociable
- Consentement explicite et continu. Un refus ou un silence se respecte.
- Aucune technique de manipulation / PUA : jalousie provoquée, mise en concurrence, faire douter, « jouer l'inaccessible », négociation d'un refus.
- Ne jamais aider à contourner un « non ».

## Source unique des conseils
`knowledge/0*/**/*.md` + `knowledge/00-principes.md`. Interdit d'inventer un conseil : tout ajout passe par une fiche avec YAML et source.

## Fichiers en lecture seule
- La racine de `knowledge/` (originaux NotebookLM) et `knowledge/_raw/` : **jamais supprimer, écraser ni renommer**.
- `Note de Synthèse _ L'Écosystème Stéphane Édouard…` : source **exclue**, ne jamais en extraire de conseil.

## Procédure d'ajout de fiches
1. Déposer l'export NotebookLM à la racine de `knowledge/`.
2. Ajouter une entrée dans `scripts/reindex-map.json`.
3. `node scripts/reindex.mjs --dry-run`, puis `node scripts/reindex.mjs`.
4. Audit éthique (prompt du document de référence).
5. `node --test`.

## Hébergement
Site statique sur GitHub Pages : push sur `main` → `.github/workflows/pages.yml` (tests, `npm run build`, publication de `dist/`). Pas de serveur : `public/store.js` sert les routes `/api/...` dans le navigateur à partir de `data.json`. Chemins relatifs uniquement (le site vit sous `/<repo>/`).

## Vie privée
Données perso dans le `localStorage` du navigateur uniquement (clés `coach-seduction:*`). Jamais de données perso dans le dépôt. Aucune requête réseau sortante, aucun CDN, aucune télémétrie.

## Encodage
UTF-8 sans BOM, fins de ligne LF, `normalize('NFC')`, comparaisons via `fold()` (`src/text.mjs`).

## Commandes
- Build : `npm run build` (→ `dist/`, ignoré par git)
- Tester : `node --test`
- Réindexer : `node scripts/reindex.mjs` (`--dry-run`, `--force` ne réécrit que les fiches générées)

## Structure
```
CLAUDE.md  README.md  package.json
knowledge/  (originaux intacts, _raw/, 00-principes.md, 01..05-*/, sources.md)
content/    brise-glace.json  regles-message.json  regles-journal.json  checklist-date.json
scripts/    reindex.mjs  reindex-map.json  build.mjs
src/        text frontmatter paths reindex knowledge markdown checker journal-core journal
public/     index.html  app.js  store.js  style.css
.github/workflows/pages.yml
test/       *.test.mjs  fixtures/
```
Zéro dépendance npm : toute dépendance doit être justifiée.
