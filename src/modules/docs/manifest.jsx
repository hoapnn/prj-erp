// Documents module manifest: folders and files (file details only in the demo), versions, tags, sharing with people,
// departments, roles or everyone, links to customers, deals, projects, orders and employment contracts, and reviews
// through the platform approvals. Other modules' records arrive through events.
import { BarChart3, FileCheck2, FileText, FolderOpen, LayoutGrid } from 'lucide-react';
import { defineModule } from '../../platform/registry';
import { useAccess, useApprovals } from '../../platform/store';
import Topbar from './components/Topbar';
import { COUNTERS } from './data/seed';
import messages from './messages';
import { useGlance } from './glance';
import './messages.more';
import Dashboard from './pages/Dashboard';
import Document from './pages/Document';
import Library from './pages/Library';
import Reports from './pages/Reports';
import Reviews from './pages/Reviews';
import { searchDocs } from './search';
import { DocsProvider, DocsService, useDocs } from './store';

export default defineModule({
  id: 'docs',
  name: 'Documents',
  description: 'Folders, files, versions, sharing and reviews',
  icon: FileText,
  color: '#4a5563',
  theme: 'graphite',
  home: 'docs',
  messages,
  sequences: { document: { prefix: 'TL-{YYYY}-', pad: 4, next: 1 } },
  pages: {
    docs: { path: '', component: Dashboard, perm: ['dashboard'] },
    'docs-library': { path: 'library', component: Library, perm: ['documents'] },
    'docs-doc': { path: 'doc', component: Document, perm: ['documents'] },
    'docs-reviews': { path: 'reviews', component: Reviews, perm: ['approvals'] },
    'docs-reports': { path: 'reports', component: Reports, perm: ['reports'] },
  },
  nav: [
    { id: 'docs', label: 'docs.nav.dashboard', icon: LayoutGrid, perm: ['dashboard'] },
    { id: 'docs-library', label: 'docs.nav.library', icon: FolderOpen, perm: ['documents'], children: ['docs-doc'] },
    { id: 'docs-reviews', label: 'docs.nav.reviews', icon: FileCheck2, perm: ['approvals'], badge: 'reviews' },
    { id: 'docs-reports', label: 'docs.nav.reports', icon: BarChart3, perm: ['reports'] },
  ],
  Provider: DocsProvider,
  services: [DocsService],
  Topbar,
  useGlance,
  useBadges() {
    const approvals = useApprovals();
    return { reviews: approvals.waiting.filter((a) => a.module === 'docs').length };
  },
  useSearch(q) {
    const docs = useDocs();
    const access = useAccess();
    if (!access.can('docs', 'documents')) return [];
    return searchDocs(docs, q)
      .slice(0, 4)
      .map((d) => ({ group: 'Documents', label: `${d.number} · ${d.name}`, meta: d.tags.length ? `#${d.tags.join(' #')}` : d.versions[d.versions.length - 1].file, page: 'docs-doc', params: { doc: d.id } }));
  },
  seed: { counters: (tenantId) => COUNTERS[tenantId] || {} },
});
