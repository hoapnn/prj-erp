// The eight operations modules have a Chinese dictionary with the same keys and {placeholders} as English
import { describe, expect, it } from 'vitest';

const MODS = ['production', 'quality', 'maintenance', 'service', 'logistics', 'marketing', 'insight', 'controlling'];
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !('other' in v) ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const vars = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();

describe.each(MODS)('zh: %s', (m) => {
  it('has every English key, nothing extra, same placeholders', async () => {
    const x = (await import(`../../src/modules/${m}/messages.js`)).default;
    const en = Object.fromEntries(flat(x.en[m]));
    const zh = Object.fromEntries(flat(x.zh?.[m] || {}));
    expect(Object.keys(en).filter((k) => zh[k] === undefined)).toEqual([]);
    expect(Object.keys(zh).filter((k) => en[k] === undefined)).toEqual([]);
    expect(Object.keys(zh).filter((k) => vars(en[k]) !== vars(zh[k]))).toEqual([]);
  });
});
