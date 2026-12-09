// Mini-parseur YAML limité au schéma du projet : scalaires et listes « - x ».

export const CHAMPS = ['titre', 'carnet', 'niveau_de_preuve', 'sources', 'mis_a_jour'];
export const NIVEAUX = ['fort', 'moyen', 'faible', 'cadre'];

function unquote(v) {
  v = v.trim();
  if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) {
    return v.slice(1, -1).replace(/\\(["\\])/g, '$1');
  }
  return v;
}

function quote(v) {
  v = String(v);
  if (/[:#"]/.test(v) || /^[\s\-?&*!|>'%@`\[\]{}]/.test(v) || v !== v.trim() || v === '') {
    return '"' + v.replace(/(["\\])/g, '\\$1') + '"';
  }
  return v;
}

export function parse(text) {
  text = String(text).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, body: text };
  const meta = {};
  let cle = null;
  for (const ligne of m[1].split('\n')) {
    const item = ligne.match(/^\s+-\s+(.*)$/);
    if (item && cle) {
      if (!Array.isArray(meta[cle])) meta[cle] = [];
      meta[cle].push(unquote(item[1]));
      continue;
    }
    const kv = ligne.match(/^([A-Za-z_][\w]*):\s*(.*)$/);
    if (kv) {
      cle = kv[1];
      meta[cle] = kv[2] === '' ? [] : unquote(kv[2]);
    }
  }
  return { meta, body: text.slice(m[0].length) };
}

export function serialize(meta) {
  const lignes = ['---'];
  for (const [k, v] of Object.entries(meta)) {
    if (Array.isArray(v)) {
      lignes.push(`${k}:`);
      for (const x of v) lignes.push(`  - ${quote(x)}`);
    } else {
      lignes.push(`${k}: ${quote(v)}`);
    }
  }
  lignes.push('---');
  return lignes.join('\n');
}

export function validate(meta, { principes = false } = {}) {
  const erreurs = [];
  for (const c of CHAMPS) {
    const v = meta[c];
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) {
      erreurs.push(`champ manquant : ${c}`);
    }
  }
  if (meta.niveau_de_preuve) {
    const ok = principes ? ['cadre'] : ['fort', 'moyen', 'faible'];
    if (!ok.includes(meta.niveau_de_preuve)) erreurs.push(`niveau_de_preuve invalide : ${meta.niveau_de_preuve}`);
  }
  if (meta.sources !== undefined && !Array.isArray(meta.sources)) erreurs.push('sources doit être une liste');
  return erreurs;
}
