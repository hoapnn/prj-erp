import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, relative, resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

const require = createRequire(import.meta.url);

/*
 * Build modes
 *   npm run build:single           → dist-single/index.html, everything in one file (the artifact demo)
 *   npm run build:shared           → dist/shared/*.js, one copy of React & co. shared by the shell and every module
 *   npm run build                  → dist/ shell (micro-frontend host); shared libraries come from the import map
 *   MODULE=crm npm run build:module → dist/modules/crm/index.js + style.css, a separately deployable module
 * A host lists remote modules in dist/modules.remote.json: [{ "id": "crm", "url": "./modules/crm/index.js" }].
 */

// bare imports the shell and modules must share (one React instance)
const SHARED = {
  react: 'react.js',
  'react-dom': 'react-dom.js',
  'react-dom/client': 'react-dom-client.js',
  'react/jsx-runtime': 'react-jsx-runtime.js',
  'framer-motion': 'framer-motion.js',
  'lucide-react': 'lucide-react.js',
};
const CJS = ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime'];

// The platform (store, router, i18n, registry…) and the UI kit are shared too: a module must use the shell's
// instances, not copies. The host emits each of their files as its own ES module; modules import them as @vvs/…
const SRC = resolve('src');
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(resolve(d, f)).isDirectory() ? walk(resolve(d, f)) : [resolve(d, f)]));
const PLATFORM_FILES = ['platform', 'ui'].flatMap((d) => walk(resolve(SRC, d))).filter((f) => /\.(jsx?|tsx?)$/.test(f) && !/\.d\.ts$/.test(f) && !f.includes('/locales/') && !f.endsWith('contracts.ts'));
const vvsName = (abs) => relative(SRC, abs).replace(/\.(jsx?|tsx?)$/, ''); // platform/store, ui/ui, platform/i18n/index

/** In a module build, imports that land in src/platform or src/ui become external @vvs/… imports */
function externalPlatform() {
  return {
    name: 'vvs-external-platform',
    enforce: 'pre',
    async resolveId(source, importer, opts) {
      if (!importer || !source.startsWith('.')) return null;
      const r = await this.resolve(source, importer, { ...opts, skipSelf: true });
      if (!r || r.external) return r;
      const rel = relative(SRC, r.id);
      // locale dictionaries are plain data: bundled with the module rather than shared
      if ((rel.startsWith('platform/') || rel.startsWith('ui/')) && !rel.includes('/locales/') && !/\.css$/.test(rel)) return { id: `@vvs/${vvsName(r.id)}`, external: true };
      return r;
    },
  };
}

/** Writes an ESM facade per shared package (CommonJS ones get their export names listed) and returns entry paths */
function sharedEntries() {
  const dir = resolve('node_modules/.vvs-shared');
  mkdirSync(dir, { recursive: true });
  return Object.fromEntries(
    Object.entries(SHARED).map(([pkg, file]) => {
      let code = `export * from '${pkg}';\n`;
      if (CJS.includes(pkg)) {
        const names = Object.keys(require(pkg)).filter((k) => k !== 'default' && /^[A-Za-z_$][\w$]*$/.test(k));
        code = `import * as M from '${pkg}';\nconst D = M.default || M;\nexport default D;\n${names.map((n) => `export const ${n} = D.${n};`).join('\n')}\n`;
      }
      const path = resolve(dir, file);
      writeFileSync(path, code);
      return [file.replace('.js', ''), path];
    }),
  );
}

/** Production host: point the shared bare imports at dist/shared through an import map */
function importMap() {
  return {
    name: 'vvs-import-map',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'script',
        attrs: { type: 'importmap' },
        children: JSON.stringify({ imports: { ...Object.fromEntries(Object.entries(SHARED).map(([k, f]) => [k, `./shared/${f}`])), ...Object.fromEntries(PLATFORM_FILES.map((f) => [`@vvs/${vvsName(f)}`, `./${vvsName(f)}.js`])) } }),
        injectTo: 'head-prepend',
      },
    ],
  };
}

/** Module build entry: the manifest plus that module's own utility CSS */
function moduleEntry(id) {
  const dir = resolve('node_modules/.vvs-module');
  mkdirSync(dir, { recursive: true });
  const path = resolve(dir, `${id}.js`);
  writeFileSync(path, `import '${resolve('src/modules/remote.css')}';\nexport { default } from '${resolve(`src/modules/${id}/manifest.jsx`)}';\n`);
  return path;
}

export default defineConfig(({ mode }) => {
  if (mode === 'single') return { plugins: [react(), viteSingleFile()], build: { outDir: 'dist-single', assetsInlineLimit: 100000000 } };

  if (mode === 'shared')
    return {
      define: { 'process.env.NODE_ENV': '"production"' },
      build: {
        outDir: 'dist/shared',
        emptyOutDir: true,
        lib: { entry: sharedEntries(), formats: ['es'], fileName: (_, name) => `${name}.js` },
      },
    };

  if (mode === 'module') {
    const id = process.env.MODULE;
    if (!id) throw new Error('Set MODULE=<module id>, e.g. MODULE=crm npm run build:module');
    return {
      plugins: [externalPlatform(), react()],
      define: { 'process.env.NODE_ENV': '"production"' },
      build: {
        outDir: `dist/modules/${id}`,
        emptyOutDir: true,
        assetsInlineLimit: 100000000,
        lib: { entry: moduleEntry(id), formats: ['es'], fileName: () => 'index.js' },
        rollupOptions: { external: Object.keys(SHARED) },
      },
    };
  }

  // micro-frontend host: the shell plus every platform/ui file as a named entry (shared with remote modules)
  return {
    plugins: [react(), importMap()],
    build: {
      outDir: 'dist',
      emptyOutDir: false,
      rollupOptions: {
        external: Object.keys(SHARED),
        input: { index: resolve('index.html'), ...Object.fromEntries(PLATFORM_FILES.map((f) => [vvsName(f), f])) },
        preserveEntrySignatures: 'strict',
        output: { entryFileNames: (c) => (c.name === 'index' ? 'assets/[name]-[hash].js' : '[name].js') },
      },
    },
  };
});
