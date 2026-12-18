// Minimal i18n layer: namespaced dictionaries, {var} interpolation, plurals via Intl.PluralRules,
// locale-aware number/date formatting. Dictionaries live in src/i18n/locales/<locale>/<namespace>.js
// and are picked up automatically.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LOCALE, LOCALES, isSelectable } from './config';
import { setFormatLocale } from '../format';

const files = import.meta.glob('./locales/*/*.js', { eager: true });
const PLURAL = ['zero', 'one', 'two', 'few', 'many', 'other'];
const isPlural = (v) => v && typeof v === 'object' && 'other' in v && Object.keys(v).every((k) => PLURAL.includes(k));

const DICT = {};
function flatten(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !isPlural(v)) flatten(v, key, out);
    else out[key] = v;
  }
}
for (const [path, mod] of Object.entries(files)) {
  const m = path.match(/\.\/locales\/([^/]+)\/([^/]+)\.js$/);
  if (!m) continue;
  DICT[m[1]] ??= {};
  flatten(mod.default, m[2], DICT[m[1]]);
}

/** Modules bring their own dictionaries (manifest.messages = { en: { sales: {...} } }) */
export function addMessages(messages = {}) {
  for (const [locale, namespaces] of Object.entries(messages)) {
    DICT[locale] ??= {};
    for (const [ns, dict] of Object.entries(namespaces)) flatten(dict, ns, DICT[locale]);
  }
}

const missing = new Set();
if (typeof window !== 'undefined') window.__i18nMissing = missing; // inspect in devtools to find untranslated keys

const interpolate = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] !== undefined && vars[k] !== null ? vars[k] : `{${k}}`));

export function translate(locale, key, vars) {
  let v = DICT[locale]?.[key];
  if (v === undefined) {
    if (locale !== DEFAULT_LOCALE) missing.add(`${locale}:${key}`);
    v = DICT[DEFAULT_LOCALE]?.[key];
  }
  if (v === undefined) {
    missing.add(`${DEFAULT_LOCALE}:${key}`);
    return key;
  }
  if (isPlural(v)) {
    const intl = LOCALES.find((l) => l.code === locale)?.intl || 'en-US';
    const rule = new Intl.PluralRules(intl).select(Number(vars?.count) || 0);
    v = v[rule] ?? v.other;
  }
  return interpolate(v, vars);
}

const I18nCtx = createContext(null);
const STORE_KEY = 'vvs-locale';

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORE_KEY);
      // a saved language that is no longer selectable (ZH before it is translated) falls back to English
      const code = isSelectable(saved) ? saved : DEFAULT_LOCALE;
      setFormatLocale(code);
      return code;
    } catch {
      return DEFAULT_LOCALE;
    }
  });
  const setLocale = useCallback((code) => {
    if (!isSelectable(code)) return;
    setFormatLocale(code); // before the re-render, so dates come out in the new language
    setLocaleState(code);
    try {
      localStorage.setItem(STORE_KEY, code);
    } catch {
      /* ignore */
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const value = useMemo(() => {
    const intl = LOCALES.find((l) => l.code === locale)?.intl || 'en-US';
    return {
      locale,
      setLocale,
      t: (key, vars) => translate(locale, key, vars),
      fmt: {
        number: (n, o) => new Intl.NumberFormat(intl, o).format(n),
        date: (d, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat(intl, o).format(new Date(d)),
        time: (d, o = { hour: 'numeric', minute: '2-digit' }) => new Intl.DateTimeFormat(intl, o).format(new Date(d)),
        relative: (ms) => {
          const rtf = new Intl.RelativeTimeFormat(intl, { numeric: 'auto' });
          const m = Math.round(ms / 60e3);
          if (Math.abs(m) < 60) return rtf.format(m, 'minute');
          const h = Math.round(m / 60);
          if (Math.abs(h) < 24) return rtf.format(h, 'hour');
          return rtf.format(Math.round(h / 24), 'day');
        },
      },
    };
  }, [locale, setLocale]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

/** const { t, fmt, locale } = useI18n(); t('admin.users.title') */
export const useI18n = () => useContext(I18nCtx);
export const useT = () => useContext(I18nCtx).t;
