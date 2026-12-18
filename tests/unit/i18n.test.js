// Every English string has a Vietnamese translation with the same {placeholders}.
// Dictionaries: platform/i18n/locales/<locale>/<namespace>.js and each module's messages*.js ({ en: {...}, vi: {...} }).
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../../src');
const PLURAL = ['zero', 'one', 'two', 'few', 'many', 'other'];
const isPlural = (v) => v && typeof v === 'object' && 'other' in v && Object.keys(v).every((k) => PLURAL.includes(k));
function flatten(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !isPlural(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

export async function dictionaries() {
  const dict = { en: {}, vi: {} };
  for (const loc of ['en', 'vi']) {
    const dir = join(SRC, 'platform/i18n/locales', loc);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
      const mod = await import(join(dir, f));
      flatten(mod.default, f.replace(/\.js$/, ''), dict[loc]);
    }
  }
  const modules = readdirSync(join(SRC, 'modules'), { withFileTypes: true }).filter((d) => d.isDirectory());
  for (const m of modules) {
    for (const f of readdirSync(join(SRC, 'modules', m.name)).filter((x) => /^messages.*\.js$/.test(x))) {
      const mod = (await import(join(SRC, 'modules', m.name, f))).default;
      for (const loc of ['en', 'vi']) for (const [ns, d] of Object.entries(mod[loc] || {})) flatten(d, ns, dict[loc]);
    }
  }
  return dict;
}

const vars = (v) => {
  const all = isPlural(v) ? Object.values(v).join(' ') : String(v);
  return [...new Set(all.match(/\{\w+\}/g) || [])].sort();
};

describe('Vietnamese translation', async () => {
  const { en, vi } = await dictionaries();
  it('covers every English key', () => {
    const missing = Object.keys(en).filter((k) => vi[k] === undefined);
    expect(missing, `${missing.length} keys without a Vietnamese string`).toEqual([]);
  });
  it('keeps the placeholders of each string', () => {
    const wrong = Object.keys(en)
      .filter((k) => vi[k] !== undefined)
      .filter((k) => JSON.stringify(vars(en[k])) !== JSON.stringify(vars(vi[k])))
      .map((k) => `${k}: ${vars(en[k]).join(',')} ≠ ${vars(vi[k]).join(',')}`);
    expect(wrong).toEqual([]);
  });
  it('has no keys English doesn’t have (typos)', () => {
    expect(Object.keys(vi).filter((k) => en[k] === undefined)).toEqual([]);
  });
});

describe('selectable languages', async () => {
  const { isSelectable } = await import('../../src/platform/i18n/config');
  it('English and finished translations only', () => {
    expect(['en', 'vi', 'zh', 'fr', null].map(isSelectable)).toEqual([true, true, true, false, false]);
  });
});

describe('Chinese translation (partial)', async () => {
  const { en } = await dictionaries();
  const { readdirSync } = await import('node:fs');
  const dir = join(SRC, 'platform/i18n/locales/zh');
  const zh = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) flatten((await import(join(dir, f))).default, f.replace(/\.js$/, ''), zh);
  it('has only keys English has, with the same placeholders', () => {
    expect(Object.keys(zh).filter((k) => en[k] === undefined)).toEqual([]);
    expect(Object.keys(zh).filter((k) => JSON.stringify(vars(en[k])) !== JSON.stringify(vars(zh[k])))).toEqual([]);
  });
});
