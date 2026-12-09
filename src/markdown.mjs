// Mini-rendu Markdown : le HTML est échappé AVANT toute transformation.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

function inline(s) {
  return s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(?!\s)(.+?)\*/g, '<em>$1</em>');
}

export function renderMarkdown(src) {
  const lignes = escapeHtml(src).split('\n');
  const out = [];
  let liste = false;
  const fermer = () => { if (liste) { out.push('</ul>'); liste = false; } };
  for (const l of lignes) {
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
      fermer();
      const n = Math.min(m[1].length + 1, 5);
      out.push(`<h${n}>${inline(m[2])}</h${n}>`);
    } else if ((m = l.match(/^- \[( |x)\]\s+(.*)$/i))) {
      if (!liste) { out.push('<ul class="checklist">'); liste = true; }
      out.push(`<li><input type="checkbox" disabled${m[1] !== ' ' ? ' checked' : ''}> ${inline(m[2])}</li>`);
    } else if ((m = l.match(/^[-*]\s+(.*)$/))) {
      if (!liste) { out.push('<ul>'); liste = true; }
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = l.match(/^&gt;\s?(.*)$/))) {
      fermer();
      out.push(`<blockquote>${inline(m[1])}</blockquote>`);
    } else if (l.trim() === '') {
      fermer();
    } else {
      fermer();
      out.push(`<p>${inline(l)}</p>`);
    }
  }
  fermer();
  return out.join('\n');
}
