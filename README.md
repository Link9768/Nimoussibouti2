# Coach de séduction éthique

Application web statique (aucune dépendance), hébergée sur GitHub Pages : fiches sourcées, brise-glace, checker de message anti-ghost, checklist avant/après date, journal de conversations.

- **En ligne** : chaque push sur `main` lance `.github/workflows/pages.yml` (tests, build, publication de `dist/`).
- **Build** : `npm run build` → `dist/` (public/ + modules navigateur + `data.json` précalculé depuis `knowledge/` et `content/`).
- **Tester** : `node --test`
- **Mes données** : `localStorage` du navigateur, sur l'appareil utilisé (pas de synchro entre appareils, rien n'est envoyé). Export JSON et suppression depuis l'onglet « Mes conversations ».
- **Ajouter des fiches** : voir `CLAUDE.md` (déposer l'export dans `knowledge/`, compléter `scripts/reindex-map.json`, `node scripts/reindex.mjs`, puis push).
- **Éthique** : le consentement est non négociable ; un refus ou un silence se respecte ; aucune manipulation.
