#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reindex, formaterRapport } from '../src/reindex.mjs';
import { KNOWLEDGE } from '../src/paths.mjs';

const args = process.argv.slice(2);
const mapPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'reindex-map.json');
try {
  const r = await reindex({ knowledgeDir: KNOWLEDGE, mapPath, dryRun: args.includes('--dry-run'), force: args.includes('--force') });
  console.log(formaterRapport(r));
} catch (e) {
  console.error('ERREUR : ' + e.message);
  process.exitCode = 1;
}
