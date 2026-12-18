import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import App from './shell/App';
import modules from './modules';
import { I18nProvider } from './platform/i18n';
import { initScheme } from './platform/scheme';
import { loadRemoteModule, registerModules } from './platform/registry';
import { PlatformProvider } from './platform/store';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import './index.css';

// Modules bundled with this build; VITE_STATIC_MODULES=admin,… keeps only those (the rest come from remotes).
const only = import.meta.env.VITE_STATIC_MODULES;
registerModules(only ? modules.filter((m) => only.split(',').includes(m.id)) : modules);

/** Separately deployed modules listed in modules.remote.json next to index.html: [{ id, url, css? }] */
async function loadRemotes() {
  if (import.meta.env.MODE === 'single' || import.meta.env.DEV) return;
  try {
    const res = await fetch('./modules.remote.json', { cache: 'no-store' });
    if (!res.ok) return;
    for (const m of await res.json()) await loadRemoteModule(m.url, m.css).catch((e) => console.error(`Module ${m.id} failed to load`, e));
  } catch {
    /* no remote modules */
  }
}

const render = () => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <PlatformProvider>
          <App />
        </PlatformProvider>
      </I18nProvider>
    </MotionConfig>
  </React.StrictMode>,
);
initScheme();
loadRemotes().finally(render);
