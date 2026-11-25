import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import App from './shell/App';
import modules from './modules';
import { I18nProvider } from './platform/i18n';
import { registerModules } from './platform/registry';
import { PlatformProvider } from './platform/store';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import './index.css';

// Modules bundled with this build. Separately deployed modules would be added with loadRemoteModule(url).
registerModules(modules);

ReactDOM.createRoot(document.getElementById('root')).render(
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
