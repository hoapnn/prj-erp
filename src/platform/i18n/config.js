// Languages the app is prepared for. English is the source language; VI and ZH fall back to EN key by key.
export const LOCALES = [
  { code: 'en', label: 'English', intl: 'en-US', ready: true },
  { code: 'vi', label: 'Tiếng Việt', intl: 'vi-VN', ready: true },
  { code: 'zh', label: '中文', intl: 'zh-CN', ready: true },
];
export const DEFAULT_LOCALE = 'en';
// VI is complete (tests/unit/i18n.test.js keeps it in step with EN). ZH covers the shell (home, login, nav, common); other namespaces fall back to EN key by key.
export const LANGUAGE_SWITCHER_ENABLED = true;
/** A language people can pick (and keep): English always; others once translated and the switcher is on */
export const isSelectable = (code) => code === DEFAULT_LOCALE || (LANGUAGE_SWITCHER_ENABLED && !!LOCALES.find((l) => l.code === code)?.ready);
