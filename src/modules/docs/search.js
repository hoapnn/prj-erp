// Document search: number, title, tags, file names of every version, linked records and notes (accents ignored).
import { stripAccents } from '../../platform/clock';

const norm = (x) => stripAccents(String(x || '').toLowerCase());
export function searchDocs(docs, q) {
  const s = norm(q.trim());
  if (s.length < 2) return [];
  const words = s.split(/\s+/).filter(Boolean);
  return docs
    .map((d) => {
      const hay = norm([d.number, d.name, d.tags.join(' '), d.versions.map((v) => v.file).join(' '), d.links.map((l) => l.label).join(' '), d.description].join(' '));
      if (!words.every((w) => hay.includes(w))) return null;
      const score = (norm(d.name).includes(s) ? 3 : 0) + (norm(d.number).includes(s) ? 3 : 0) + (d.tags.some((x) => norm(x) === s) ? 2 : 0);
      return { d, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || b.d.updatedAt.localeCompare(a.d.updatedAt))
    .map((x) => x.d);
}
