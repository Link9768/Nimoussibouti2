import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const KNOWLEDGE = path.join(ROOT, 'knowledge');
export const CONTENT = path.join(ROOT, 'content');
export const PUBLIC = path.join(ROOT, 'public');

export function dataDir() {
  if (process.env.COACH_DATA_DIR) return process.env.COACH_DATA_DIR;
  if (process.env.LOCALAPPDATA) return path.join(process.env.LOCALAPPDATA, 'CoachSeduction');
  return path.join(os.homedir(), '.coach-seduction');
}
