// Fails when a module imports another module's code, or platform/ui import a module.
// Allowed: modules/<id> → platform, ui, assets, shell-contracts (platform/*). Shell may import module manifests only.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, relative, sep } from 'node:path';

const SRC = resolve('src');
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(SRC).filter((f) => /\.(jsx?|tsx?)$/.test(f));
const area = (abs) => {
  const parts = relative(SRC, abs).split(sep);
  if (parts[0] === 'modules') return parts.length === 2 ? 'modules-index' : `modules/${parts[1]}`; // modules/index.js lists manifests
  return parts[0];
};
const IMPORT = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;
const problems = [];
for (const f of files) {
  const from = area(f);
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(IMPORT)) {
    const to = area(resolve(dirname(f), m[1]));
    if (to === from) continue;
    const rel = relative(SRC, f);
    if (from.startsWith('modules/') && to.startsWith('modules/')) problems.push(`${rel}: imports ${m[1]} (another module)`);
    if ((from === 'platform' || from === 'ui') && (to.startsWith('modules/') || to === 'shell')) problems.push(`${rel}: ${from} must not import ${m[1]}`);
    if ((from === 'shell' || from === 'modules-index') && to.startsWith('modules/') && !/\/manifest(\.[jt]sx?)?$/.test(m[1])) problems.push(`${rel}: shell may only import module manifests, not ${m[1]}`);
  }
}
if (problems.length) {
  console.error(`Boundary check: ${problems.length} problem(s)\n` + problems.join('\n'));
  process.exit(1);
}
console.log(`Boundary check: ${files.length} files OK`);
