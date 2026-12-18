// Modules bundled into this build (the single-file demo bundles all of them).
// In a micro-frontend deployment the shell also reads modules.remote.json and loads each URL at start-up.
import admin from './admin/manifest';
import assets from './assets/manifest';
import crm from './crm/manifest';
import docs from './docs/manifest';
import finance from './finance/manifest';
import hr from './hr/manifest';
import inventory from './inventory/manifest';
import procurement from './procurement/manifest';
import projects from './projects/manifest';
import portal from './portal/manifest';
import production from './production/manifest';
import maintenance from './maintenance/manifest';
import service from './service/manifest';
import logistics from './logistics/manifest';
import marketing from './marketing/manifest';
import insight from './insight/manifest';
import controlling from './controlling/manifest';
import quality from './quality/manifest';
import sales from './sales/manifest';

export default [crm, sales, finance, hr, inventory, procurement, projects, docs, assets, production, quality, maintenance, service, logistics, marketing, insight, controlling, admin, portal];
