// Languages the app is prepared for. English is the source language; VI and ZH fall back to EN key by key.
export const LOCALES = [
  { code: 'en', label: 'English', intl: 'en-US' },
  { code: 'vi', label: 'Tiếng Việt', intl: 'vi-VN' },
  { code: 'zh', label: '中文', intl: 'zh-CN' },
];
export const DEFAULT_LOCALE = 'en';
// Turn on once the VI/ZH dictionaries are complete (see docs/I18N.md). Until then the picker stays hidden.
export const LANGUAGE_SWITCHER_ENABLED = false;
