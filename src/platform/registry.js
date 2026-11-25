// Module registry. A module is a manifest (see contracts.ts) registered by the shell at start-up:
// statically imported in the single-file demo, or fetched from a URL when modules are deployed separately.
const modules = new Map();
const listeners = new Set();

/** Normalise a manifest and fill defaults. Used by every module's manifest file. */
export function defineModule(m) {
  if (!m?.id) throw new Error('defineModule: id is required');
  const pages = Object.fromEntries(Object.entries(m.pages || {}).map(([id, p]) => [id, { path: id, ...p }]));
  return { nav: [], navBottom: [], permissions: [], roles: [], slots: {}, color: '#3f4bb8', theme: 'indigo', ...m, pages };
}

export function registerModules(list) {
  for (const m of list) modules.set(m.id, m);
  listeners.forEach((l) => l());
}
export const getModules = () => [...modules.values()];
export const getModule = (id) => modules.get(id);
export const onModulesChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));

/** Page id → { module, page } across every registered module (page ids are unique ERP-wide). */
export function findPage(pageId) {
  for (const m of modules.values()) if (m.pages[pageId]) return { module: m, page: m.pages[pageId], id: pageId };
  return null;
}

/**
 * Micro-frontend loading: fetch a separately deployed module bundle (an ES module whose default export is
 * a manifest built with defineModule) and register it. React is shared through the host's import map.
 */
export async function loadRemoteModule(url) {
  const mod = await import(/* @vite-ignore */ url);
  const manifest = mod.default || mod.manifest;
  registerModules([manifest]);
  return manifest;
}

/** All contributions to a named slot, e.g. useSlot('partner.detail.tabs'), in registration order. */
export const slotItems = (name) => getModules().flatMap((m) => (m.slots?.[name] || []).map((item) => ({ module: m.id, ...item })));
