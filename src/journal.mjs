// Journal sur disque (Node) : stockage JSON dans un dossier, écriture atomique. Logique : journal-core.mjs.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJournalCore } from './journal-core.mjs';

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const regles = JSON.parse(await fs.readFile(fileURLToPath(new URL('../content/regles-journal.json', import.meta.url)), 'utf8'));

export async function ecrireAtomique(fichier, contenu, { rename = fs.rename, delai = 100, essais = 5 } = {}) {
  const tmp = `${fichier}.${process.pid}.tmp`;
  await fs.writeFile(tmp, contenu, 'utf8');
  let derniere;
  for (let i = 0; i < essais; i++) {
    try { await rename(tmp, fichier); return; } catch (e) {
      derniere = e;
      if (!['EPERM', 'EBUSY'].includes(e.code)) break;
      if (i < essais - 1) await dormir(delai);
    }
  }
  await fs.rm(tmp, { force: true });
  throw derniere;
}

export function createJournal(dir) {
  const chemin = (n) => path.join(dir, n);
  return createJournalCore({
    async lire(nom, defaut) {
      let txt;
      try { txt = await fs.readFile(chemin(nom), 'utf8'); } catch (e) {
        if (e.code === 'ENOENT') return defaut;
        throw e;
      }
      try { return JSON.parse(txt); } catch {
        const base = nom.replace(/\.json$/, '');
        await fs.rename(chemin(nom), chemin(`${base}.corrompu-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
        return defaut;
      }
    },
    async ecrire(nom, data) {
      await fs.mkdir(dir, { recursive: true });
      await ecrireAtomique(chemin(nom), JSON.stringify(data, null, 2));
    },
    supprimer: (nom) => fs.rm(chemin(nom), { force: true }),
  }, regles);
}
