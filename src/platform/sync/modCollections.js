// Which lists of the eight operations modules are kept on the server one record at a time (REST /api/v1/<module>/<kebab-name>).
// Everything else in a module's store (settings, series, counters, empty lists) is kept as one "kv" record per key
// (/api/v1/<module>/kv, record { id: key, value }). Shared by the browser (useModSync) and the server (modules/mods, migration 0034).
export const MOD_COLLECTIONS = {
  production: ['items', 'boms', 'ecns', 'workCenters', 'routings', 'demands', 'orders', 'downtime'],
  quality: ['plans', 'lots', 'inspections', 'spc', 'ncrs', 'capas'],
  maintenance: ['equipment', 'devices', 'rules', 'workOrders', 'pmPlans', 'parts'],
  service: ['units', 'contracts', 'techs', 'tickets'],
  logistics: ['locations', 'stock', 'moves', 'orders', 'shipments', 'vehicles'],
  marketing: ['leads', 'segments', 'rules', 'campaigns'],
  insight: ['customers', 'etl'],
  controlling: ['centres', 'budgets', 'postings', 'profit', 'products', 'pools'],
};
export const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export const snake = (s) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
export const modTable = (module, coll) => `m_${module}_${snake(coll)}`;
