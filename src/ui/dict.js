// Builds a module dictionary from [english, vietnamese] pairs so both languages stay in step:
// dict('production', { 'nav.bom': ['Bills of material', 'Định mức (BOM)'] }) → { en: { production: { nav: { bom } } }, vi: ... }
export function dict(ns, pairs) {
  const out = { en: { [ns]: {} }, vi: { [ns]: {} } };
  for (const [path, [en, vi]] of Object.entries(pairs)) {
    for (const [loc, text] of [['en', en], ['vi', vi]]) {
      const keys = path.split('.');
      let o = out[loc][ns];
      keys.slice(0, -1).forEach((k) => (o = o[k] ||= {}));
      o[keys[keys.length - 1]] = text;
    }
  }
  return out;
}
