// Languages the app is prepared for. English is the source language; VI and ZH fall back to EN key by key.
export const LOCALES = [
  { code: 'en', label: 'English', intl: 'en-US', ready: true },
  { code: 'vi', label: 'Tiếng Việt', intl: 'vi-VN', ready: true },
  { code: 'zh', label: '中文', intl: 'zh-CN', ready: false },
];
export const DEFAULT_LOCALE = 'en';
// VI is complete (tests/unit/i18n.test.js keeps it in step with EN). ZH falls back to EN key by key.
export const LANGUAGE_SWITCHER_ENABLED = true;
