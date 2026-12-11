#!/usr/bin/env node
// One command for the full-stack demo on a laptop: npm run dev:full
//   embedded PostgreSQL 16 (no install, data in .devdb/) → migrate → seed (first run) → API on :3000 → web on :5173
// With the API on, every server-backed screen shows in the menus (books, returns, contracts, tickets, bank, e-invoices …).
// Flags: --reseed (wipe and seed again), --no-web (API and database only), --port-web 5173, --port-api 3000, --port-db 54329
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const flag = (k) => args.includes(`--${k}`);
const opt = (k, d) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : d);
const PORT_DB = Number(opt('port-db', 54329));
const PORT_API = Number(opt('port-api', 3000));
const PORT_WEB = Number(opt('port-web', 5173));
const HOME = process.env.DEVDB_DIR || join(ROOT, '.devdb'); // DEVDB_DIR: keep the database elsewhere
const TOOLS = join(HOME, 'tools');
const DATA = join(HOME, 'data');
const DB = 'erp_dev';
const EMBEDDED = 'embedded-postgres@16.16.0-beta.19'; // PostgreSQL 16, same major as the server's CI
const isWin = process.platform === 'win32';
const log = (m) => console.log(`\x1b[36m[dev:full]\x1b[0m ${m}`);
const die = (m) => (console.error(`\x1b[31m[dev:full]\x1b[0m ${m}`), process.exit(1));

function run(cmd, cmdArgs, opts = {}) {
  const r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', shell: isWin, ...opts });
  if (r.status !== 0) die(`"${cmd} ${cmdArgs.join(' ')}" failed (exit ${r.status}).`);
}

// 1. tools: the embedded database lives in .devdb/tools so the project's own dependencies stay untouched
if (!existsSync(join(TOOLS, 'node_modules', 'embedded-postgres'))) {
  log('first run: installing the embedded PostgreSQL (about 60 MB, once)…');
  mkdirSync(TOOLS, { recursive: true });
  writeFileSync(join(TOOLS, 'package.json'), '{"name":"devdb-tools","private":true,"type":"module"}');
  run('npm', ['install', '--no-audit', '--no-fund', EMBEDDED], { cwd: TOOLS });
}
if (!existsSync(join(ROOT, 'node_modules'))) run('npm', ['ci'], { cwd: ROOT });
if (!existsSync(join(ROOT, 'server', 'node_modules'))) run('npm', ['ci'], { cwd: join(ROOT, 'server') });

// 2. database
if (flag('reseed')) rmSync(join(HOME, 'seeded'), { force: true });
const { default: EmbeddedPostgres } = await import(pathToFileURL(join(TOOLS, 'node_modules', 'embedded-postgres', 'dist', 'index.js')).href);
const pg = new EmbeddedPostgres({ databaseDir: DATA, user: 'erp', password: 'erp', port: PORT_DB, persistent: true, onLog: () => {}, onError: (e) => /FATAL|PANIC/.test(String(e)) && console.error(String(e)) });
if (!existsSync(join(DATA, 'PG_VERSION'))) {
  log('creating the database cluster…');
  await pg.initialise();
}
await pg.start();
const probe = pg.getPgClient('postgres');
await probe.connect();
const has = await probe.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB]);
await probe.end();
if (!has.rowCount) await pg.createDatabase(DB);
const DATABASE_URL = `postgres://erp:erp@127.0.0.1:${PORT_DB}/${DB}`;
log(`PostgreSQL ready on port ${PORT_DB}`);

const children = [];
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  log('stopping…');
  for (const c of children) {
    try {
      if (isWin) spawnSync('taskkill', ['/pid', String(c.pid), '/T', '/F'], { stdio: 'ignore' });
      else c.kill('SIGTERM');
    } catch {
      /* already gone */
    }
  }
  try {
    await pg.stop();
  } catch {
    /* already stopped */
  }
  process.exit(code);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

// 3. schema and demo data
const serverEnv = { ...process.env, DATABASE_URL, PORT: String(PORT_API), ERP_TODAY: '2026-11-23', ERP_CORS: `null,http://localhost:${PORT_WEB},http://127.0.0.1:${PORT_WEB}` };
const server = join(ROOT, 'server');
run('npm', ['run', '-s', 'migrate'], { cwd: server, env: serverEnv });
if (!existsSync(join(HOME, 'seeded'))) {
  log('loading the demo data…');
  run('npm', ['run', '-s', 'seed'], { cwd: server, env: serverEnv });
  writeFileSync(join(HOME, 'seeded'), new Date().toISOString());
}

// 4. API, then the web app pointed at it
const spawnLong = (name, cmd, cmdArgs, opts) => {
  const c = spawn(cmd, cmdArgs, { stdio: 'inherit', shell: isWin, ...opts });
  c.on('exit', (code) => !stopping && (log(`${name} stopped (exit ${code})`), stop(code || 1)));
  children.push(c);
  return c;
};
spawnLong('api', 'npx', ['tsx', 'src/server.ts'], { cwd: server, env: serverEnv });
for (let i = 0; i < 40; i += 1) {
  try {
    if ((await fetch(`http://127.0.0.1:${PORT_API}/api/v1/health`)).ok) break;
  } catch {
    /* not up yet */
  }
  await new Promise((r) => setTimeout(r, 500));
}
log(`API ready on http://127.0.0.1:${PORT_API}/api/v1`);
if (flag('no-web')) log('web app not started (--no-web). Ctrl+C stops the database and the API.');
else {
  log(`web app: http://localhost:${PORT_WEB}  (sign in as Ava Patel · Ctrl+C stops everything)`);
  spawnLong('web', 'npx', ['vite', '--port', String(PORT_WEB), '--strictPort'], { cwd: ROOT, env: { ...process.env, VITE_ERP_API: `http://127.0.0.1:${PORT_API}`, VITE_ERP_API_TENANTS: 'vvs' } });
}
