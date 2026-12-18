// Builds a module dictionary from [english, vietnamese] pairs so both languages stay in step:
// An optional third argument { key: chinese } adds the zh locale (keys it lacks fall back to English).
// dict('production', { 'nav.bom': ['Bills of material', 'Định mức (BOM)'] }) → { en: { production: { nav: { bom } } }, vi: ... }
export function dict(ns, pairs, zh) {
  const out = { en: { [ns]: {} }, vi: { [ns]: {} }, ...(zh ? { zh: { [ns]: {} } } : {}) };
  for (const [path, [en, vi]] of Object.entries(pairs)) {
    for (const [loc, text] of [['en', en], ['vi', vi], ...(zh && zh[path] !== undefined ? [['zh', zh[path]]] : [])]) {
      const keys = path.split('.');
      let o = out[loc][ns];
      keys.slice(0, -1).forEach((k) => (o = o[k] ||= {}));
      o[keys[keys.length - 1]] = text;
    }
  }
  return out;
}
