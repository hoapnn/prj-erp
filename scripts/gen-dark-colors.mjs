// Regenerates the block of dark-scheme rules in src/index.css for Tailwind arbitrary colours (bg-[#f1f3f2], text-[#a06a0a]…).
// Light backgrounds become a deep tint of the same hue, dark text becomes a lighter tint; near-neutrals map to the palette.
// Run after adding new literal colours: node scripts/gen-dark-colors.mjs
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../src/index.css', import.meta.url);
const BEGIN = '/* BEGIN generated dark colours (scripts/gen-dark-colors.mjs) */';
const END = '/* END generated dark colours */';
const raw = execSync(String.raw`grep -rhoE "\b(bg|text|ring|border)-\[#[0-9a-fA-F]{6}\]" src --include=*.jsx --include=*.js || true`, { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
const uses = [...new Set(raw.split('\n').filter(Boolean))].sort();
const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => { const [r, g, b] = rgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const sat = (h) => { const [r, g, b] = rgb(h); return (Math.max(r, g, b) - Math.min(r, g, b)) / 255; };
const esc = (cls) => cls.replace(/[[\]#]/g, (c) => `\\${c}`);
const rules = [];
for (const u of uses) {
  const [, kind, hex] = u.match(/^(\w+)-\[#([0-9a-fA-F]{6})\]$/);
  const sel = `html[data-theme="dark"] .${esc(u)}`;
  if (kind === 'bg' && lum(hex) > 190) rules.push(`${sel} { background-color: ${sat(hex) < 0.07 ? 'rgb(var(--soft))' : `color-mix(in srgb, #${hex} 22%, rgb(var(--surface)))`}; }`);
  else if (kind === 'text' && lum(hex) < 160) rules.push(`${sel} { color: ${sat(hex) < 0.08 ? 'rgb(var(--ink))' : `color-mix(in srgb, #${hex} 40%, #fff)`}; }`);
  else if ((kind === 'border' || kind === 'ring') && lum(hex) > 190) rules.push(`${sel} { ${kind === 'ring' ? '--tw-ring-color' : 'border-color'}: rgb(255 255 255 / .12); }`);
}
const block = `${BEGIN}\n${rules.join('\n')}\n${END}`;
let css = readFileSync(FILE, 'utf8');
const reEsc = (t) => t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
css = css.includes(BEGIN) ? css.replace(new RegExp(`${reEsc(BEGIN)}[\\s\\S]*?${reEsc(END)}`), () => block) : `${css.trimEnd()}\n\n${block}\n`;
writeFileSync(FILE, css);
console.log(`${rules.length} dark colour rules`);
