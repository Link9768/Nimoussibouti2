// Build statique pour GitHub Pages : dist/ = public/ + modules navigateur + data.json précalculé.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, PUBLIC, CONTENT } from '../src/paths.mjs';
import { loadIndex, getFiche, couverture } from '../src/knowledge.mjs';
import { renderMarkdown } from '../src/markdown.mjs';

const DIST = path.join(ROOT, 'dist');
const lireJson = (n) => JSON.parse(fs.readFileSync(path.join(CONTENT, n), 'utf8'));

export function buildData() {
  const { fiches } = loadIndex();
  const checklistDate = lireJson('checklist-date.json');
  return {
    fiches: fiches.map((f) => ({
      id: f.id, titre: f.titre, carnet: f.carnet, niveau: f.niveau, sources: f.sources, mis_a_jour: f.mis_a_jour, origine: f.origine,
      sections: Object.fromEntries(Object.entries(f.sections).map(([k, v]) => [k, { md: v, html: renderMarkdown(v) }])),
      checklist: f.checklist, _recherche: f._recherche,
    })),
    couverture: couverture(),
    briseGlace: lireJson('brise-glace.json'),
    reglesMessage: lireJson('regles-message.json'),
    reglesJournal: lireJson('regles-journal.json'),
    checklistDate: checklistDate.groupes.map((g) => ({ nom: g.nom, fiches: g.fiches.map((id) => ({ id, titre: getFiche(id).titre, checklist: getFiche(id).checklist })) })),
  };
}

export function build(dest = DIST) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const f of fs.readdirSync(PUBLIC)) fs.copyFileSync(path.join(PUBLIC, f), path.join(dest, f));
  for (const f of ['checker.mjs', 'text.mjs', 'journal-core.mjs']) fs.copyFileSync(path.join(ROOT, 'src', f), path.join(dest, f));
  fs.writeFileSync(path.join(dest, 'data.json'), JSON.stringify(buildData()), 'utf8');
  return dest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log('Build : ' + build());
}
