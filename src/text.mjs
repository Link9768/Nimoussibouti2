// Utilitaires texte : normalisation, citations NotebookLM, échappements Markdown.

export function fold(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘ʼ`]/g, "'")
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Un groupe de nombres (1 à 3 chiffres) séparés par , ou -, précédé d'un espace
// (pas de « à » avant) et suivi d'un point ou de la fin de ligne.
const CITATION =
  /(?<!à)[ \t]+\d{1,3}(?:-\d{1,3})?(?:,[ \t]*\d{1,3}(?:-\d{1,3})?)*(?:[ \t]*\\?(\.)(?=\s|$)|(?=[ \t]*$))/gm;

export function stripCitations(s) {
  return String(s).replace(CITATION, (m, dot, offset, whole) => {
    if (!dot) return '';
    return /["»”]\*$/.test(whole.slice(Math.max(0, offset - 2), offset)) ? '' : '.';
  });
}

export function unescapeMd(s) {
  return String(s)
    .replace(/\(\\{2,}\(/g, '(')
    .replace(/\\{2,}\)\)/g, ')')
    .replace(/\\([.!\-=()$])/g, '$1');
}

export function slug(s) {
  return fold(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
