// Documents store: one zustand store per organization, persisted as vvs-docs-v1:<tenant>.
// Folders hold documents; a document keeps its versions (file details only, no file storage in the demo), tags,
// links to records of other modules, who it is shared with, and its reviews. Reviews go through the platform
// approvals. Records of other modules (deals, orders, projects, employment contracts) arrive as events; nothing
// here imports another module.
import { createContext, useContext, useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { canRole, deptPath, deptSubtree, roleFor } from '../../platform/access';
import { demoNow } from '../../platform/clock';
import { publish, useEvent } from '../../platform/events';
import { TODAY_ISO, dayDiff } from '../../platform/format';
import { useServerSync } from '../../platform/sync/useServerSync';
import { errText } from '../../platform/master/kit';
import { useAccess, useAudit, useMasterData, useNotifications, useStore as usePlatform, useUi } from '../../platform/store';
import { mimeOf, seedDocs } from './data/seed';

const EMPTY = { folders: [], docs: [], links: { deals: [], orders: [], projects: [], contracts: [], assets: [], at: 0 }, handled: [], last: null };
const stores = {};
const upsert = (list, x) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? { ...y, ...x } : y)) : [x, ...list]);
const patchIn = (list, id, p) => list.map((x) => (x.id === id ? { ...x, ...p } : x));
const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/** The store of one organization (created on first use) */
export function docsStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        ...seedDocs(tenantId),
        upsertDoc: (d) => set((s) => ({ docs: upsert(s.docs, d) })),
        patchDoc: (id, p) => set((s) => ({ docs: patchIn(s.docs, id, typeof p === 'function' ? p(s.docs.find((x) => x.id === id)) : p) })),
        removeDoc: (id) => set((s) => ({ docs: s.docs.filter((x) => x.id !== id) })),
        upsertFolder: (f) => set((s) => ({ folders: upsert(s.folders, f) })),
        removeFolder: (id) => set((s) => ({ folders: s.folders.filter((x) => x.id !== id) })),
        setLinks: (p) => set((s) => ({ links: { ...s.links, ...p, at: Date.now() } })),
        markHandled: (id) => set((s) => ({ handled: [...s.handled, id].slice(-300) })),
        setLast: (id) => set({ last: id }),
        reset: () => set(seedDocs(tenantId)),
      }),
      { name: `vvs-docs-v1:${tenantId}`, partialize: (s) => ({ folders: s.folders, docs: s.docs, links: s.links, handled: s.handled, last: s.last }) },
    ),
  );
  stores[tenantId].setState({}); // write the sample data out now, so it survives a reload before any change
  return stores[tenantId];
}

// status → [label key, pill tone]
export const DOC_STATUS = {
  draft: ['docs.status.draft', 'grey'],
  in_review: ['docs.status.in_review', 'amber'],
  approved: ['docs.status.approved', 'green'],
  rejected: ['docs.status.rejected', 'red'],
  archived: ['docs.status.archived', 'grey'],
};
export const CATEGORIES = ['contract', 'policy', 'proposal', 'report', 'design', 'hr', 'finance', 'other'];
export const LINK_TYPES = ['partner', 'deal', 'project', 'order', 'employee', 'asset'];
/** Where a link opens, and the permission the person needs there */
export const LINK_TARGET = {
  partner: (id) => ({ page: 'companies', params: { partner: id }, module: 'crm', resource: 'companies' }),
  deal: (id) => ({ page: 'deals', params: { deal: id }, module: 'crm', resource: 'deals' }),
  project: (id) => ({ page: 'projects-project', params: { project: id }, module: 'projects', resource: 'projects' }),
  order: (id) => ({ page: 'sales-orders', params: { order: id }, module: 'sales', resource: 'orders' }),
  employee: (id) => ({ page: 'hr-employees', params: { employee: id }, module: 'hr', resource: 'employees' }),
  asset: (id) => ({ page: 'assets-asset', params: { asset: id }, module: 'assets', resource: 'assets' }),
};
export const LEVELS = ['view', 'edit'];
export const EXPIRING_DAYS = 45; // labour contracts need notice before they end; leases and policies too
export const isExpiring = (d) => !!d.expires && d.status !== 'archived' && dayDiff(d.expires) <= EXPIRING_DAYS;
export const current = (d) => d.versions[d.versions.length - 1];
export const reviewId = (d, v = d.review?.version) => `ap-docs-${d.id}-v${v}`;
export function fmtSize(bytes) {
  const b = Number(bytes) || 0;
  if (!b) return '—';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(1)} GB`;
}
export const extOf = (file) => (String(file || '').includes('.') ? String(file).split('.').pop().toLowerCase() : '');

/** Does a share list let this person in at this level? Entries: everyone, a department (and its sub-departments), a role, a person. */
export function shareAllows(share, user, departments, level = 'view') {
  if (!user) return false;
  return (share || []).some((e) => {
    if (level === 'edit' && e.level !== 'edit') return false;
    if (e.kind === 'org') return true;
    if (e.kind === 'user') return e.id === user.id;
    if (e.kind === 'dept') return deptSubtree(e.id, departments).has(user.dept);
    if (e.kind === 'role') return Object.values(user.access || {}).includes(e.id);
    return false;
  });
}

/** What the person may do with a document: see, change, share, delete. Owners always can; scope adds the department (manager) or everyone (admin). */
export function docRights(d, { me, owners, can, departments }) {
  const own = d.owner === me.id;
  const inScope = !owners || owners.has(d.owner);
  const reviewer = d.status === 'in_review' && d.review?.approvers?.includes(me.id);
  const view = own || inScope || reviewer || shareAllows(d.share, me, departments, 'view');
  const edit = view && can('docs', 'documents', 'edit') && d.status !== 'archived' && (own || inScope || shareAllows(d.share, me, departments, 'edit'));
  return { view, edit, share: view && can('docs', 'documents', 'share') && (own || inScope), remove: view && can('docs', 'documents', 'delete') && (own || inScope), review: edit && can('docs', 'approvals', 'create') && ['draft', 'rejected'].includes(d.status), own };
}

/** People who can approve a document review (have approvals.approve in Documents), the requester excluded */
export function reviewers(state, except) {
  return state.erp.users.filter((u) => u.status === 'active' && u.id !== except && canRole(roleFor(u, 'docs', state.erp.roles), 'approvals', 'approve')).sort((a, b) => a.name.localeCompare(b.name));
}
/** The suggested approver: the nearest head of the document's department who can approve */
export function defaultReviewer(state, d, except) {
  const ok = new Set(reviewers(state, except).map((u) => u.id));
  const path = deptPath(d.dept, state.erp.departments).reverse();
  for (const dep of path) if (dep.head && ok.has(dep.head)) return dep.head;
  return [...ok][0] || null;
}

/** What other modules may keep of a document (events) */
export const docFact = (d) => ({ id: d.id, number: d.number, name: d.name, category: d.category, status: d.status, version: d.version, owner: d.owner, folder: d.folder, links: d.links, expires: d.expires });

/** Background service (runs while Documents is switched on for the organization, whoever is signed in) */
export function DocsService() {
  const { state, dispatch } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = docsStore(tenantId);
  const notes = useNotifications('docs');
  const approvals = state.erp.approvals;
  const docs = useS((s) => s.docs);
  const mine = (e) => e.payload?.tenantId === tenantId;
  // adapter http: folders and documents live on the server when the build and organization say so. The server calls the
  // document's own version number docVersion, because `version` is the record's edit counter there; likewise its own
  // `updatedAt` (a date) travels as editedOn, because the record's updatedAt is the server's time stamp.
  const folders = useS((s) => s.folders);
  const ui = useUi();
  const collections = useMemo(
    () => [
      { name: 'folders', path: '/docs/folders', items: folders, set: (v) => useS.setState({ folders: v }) },
      {
        name: 'docs',
        path: '/docs/documents',
        items: docs,
        set: (v) => useS.setState({ docs: v }),
        fromServer: ({ docVersion, editedOn, version: _v, archivedAt: _a, updatedAt: _u, ...r }) => ({ ...r, version: docVersion, updatedAt: editedOn || r.createdAt }),
        toServer: ({ version, updatedAt, ...r }) => ({ ...r, docVersion: version, editedOn: updatedAt }),
      },
    ],
    [folders, docs], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useServerSync({ tenantId, gate: ['docs', 'documents'], who: state.session.viewAs || state.session.userId, collections, onError: (e) => ui.toast(errText(e), { tone: 'error' }) });
  // a document waiting for review has a request on the approvals inbox (once per version)
  useEffect(() => {
    for (const d of docs.filter((x) => x.status === 'in_review' && x.review)) {
      const id = reviewId(d);
      if (approvals.some((a) => a.id === id)) continue;
      dispatch({ type: 'approval/add', approval: reviewApproval(d, state) });
    }
  }, [docs, approvals]); // eslint-disable-line react-hooks/exhaustive-deps
  // documents that end soon: their owner is told once (handled once the notice is really in the inbox, since the
  // platform may still be loading saved data on the first render)
  useEffect(() => {
    const s = useS.getState();
    for (const d of docs.filter((x) => isExpiring(x) && x.status !== 'archived')) {
      const key = `exp-${d.id}-${d.expires}`;
      if (s.handled.includes(key)) continue;
      const days = dayDiff(d.expires);
      if (notes.list.some((n) => n.key === key)) {
        s.markHandled(key);
        publish('docs.document.expiring', { tenantId, document: docFact(d), days });
      } else notes.add({ key, kind: 'expiring', title: days < 0 ? `${d.name} ended ${-days} days ago` : `${d.name} ends in ${days} days`, page: 'docs-doc', params: { doc: d.id }, to: d.owner });
    }
  }, [docs, notes.list]); // eslint-disable-line react-hooks/exhaustive-deps
  useEvent('platform.approval.decided', (e) => {
    const ap = e.payload.approval;
    if (!mine(e) || ap.module !== 'docs' || !ap.payload?.docId) return;
    const s = useS.getState();
    const d = s.docs.find((x) => x.id === ap.payload.docId);
    if (!d || d.status !== 'in_review' || d.review?.version !== ap.payload.version) return;
    const ok = ap.status === 'approved';
    const entry = { version: d.review.version, status: ok ? 'approved' : 'rejected', by: ap.decidedBy || null, requester: d.review.requester, at: TODAY_ISO, note: ap.note || '' };
    s.patchDoc(d.id, {
      status: ok ? 'approved' : 'rejected',
      approvedVersion: ok ? d.review.version : d.approvedVersion,
      review: null,
      reviews: [entry, ...(d.reviews || [])],
      updatedAt: TODAY_ISO,
      activity: [{ at: TODAY_ISO, by: ap.decidedBy, action: ok ? 'approved' : 'rejected', meta: `v${d.review.version}${ap.note ? ` · “${ap.note}”` : ''}` }, ...d.activity],
    });
    if (d.owner !== d.review.requester) notes.add({ kind: 'review', title: `${ok ? 'Approved' : 'Changes asked'}: ${d.name} v${d.review.version}`, page: 'docs-doc', params: { doc: d.id }, to: d.owner });
    publish(ok ? 'docs.document.approved' : 'docs.document.rejected', { tenantId, document: docFact({ ...d, status: ok ? 'approved' : 'rejected' }), version: d.review.version, by: ap.decidedBy });
  });
  // records documents link to
  const S = () => useS.getState();
  const put = (key, fact) => (x) => x && S().setLinks({ [key]: upsert(S().links[key], fact(x)) });
  const putDeal = put('deals', dealFact);
  const putOrder = put('orders', orderFact);
  const putProject = put('projects', projectFact);
  useEvent('crm.deals.snapshot', (e) => mine(e) && S().setLinks({ deals: (e.payload.deals || []).map(dealFact) }));
  useEvent('crm.deal.created', (e) => mine(e) && putDeal(e.payload.deal));
  useEvent('crm.deal.moved', (e) => mine(e) && putDeal(e.payload.deal));
  useEvent('crm.deal.won', (e) => mine(e) && putDeal(e.payload.deal));
  useEvent('sales.orders.snapshot', (e) => mine(e) && S().setLinks({ orders: (e.payload.orders || []).map(orderFact) }));
  useEvent('sales.order.created', (e) => mine(e) && putOrder(e.payload.order));
  useEvent('projects.projects.snapshot', (e) => mine(e) && S().setLinks({ projects: (e.payload.projects || []).map(projectFact) }));
  useEvent('projects.project.created', (e) => mine(e) && putProject(e.payload.project));
  useEvent('hr.contracts.snapshot', (e) => mine(e) && S().setLinks({ contracts: e.payload.contracts || [] }));
  useEvent('assets.assets.snapshot', (e) => mine(e) && S().setLinks({ assets: (e.payload.assets || []).map(assetFact) }));
  // Assets shows the documents linked to each asset
  const assetDocs = () => publish('docs.assets.snapshot', { tenantId, documents: S().docs.filter((d) => d.links.some((l) => l.type === 'asset')).map((d) => ({ id: d.id, number: d.number, name: d.name, status: d.status, assets: d.links.filter((l) => l.type === 'asset').map((l) => l.id) })) });
  useEvent('docs.assets.request', (e) => mine(e) && assetDocs());
  useEvent('platform.reset', () => useS.getState().reset());
  useEffect(() => requestLinks(tenantId), [tenantId]);
  return null;
}
/** Ask the other modules for the records documents can link to */
export function requestLinks(tenantId) {
  publish('crm.deals.request', { tenantId });
  publish('sales.orders.request', { tenantId });
  publish('projects.projects.request', { tenantId });
  publish('hr.contracts.request', { tenantId });
  publish('assets.assets.request', { tenantId });
}
const dealFact = (d) => ({ id: d.id, name: d.name, company: d.company, stage: d.stage });
const orderFact = (o) => ({ id: o.id, number: o.number, company: o.company, partner: o.partner || null, deal: o.deal || null, status: o.status });
const assetFact = (a) => ({ id: a.id, code: a.code, name: a.name, kind: a.kind, status: a.status });
const projectFact = (p) => ({ id: p.id, code: p.code, name: p.name, client: p.client || null, clientName: p.clientName || '', status: p.status });

function reviewApproval(d, state) {
  const who = state.erp.users.find((u) => u.id === d.review.requester)?.name || d.review.requester;
  return {
    id: reviewId(d), status: 'pending', at: demoNow(), requester: d.review.requester, approvers: d.review.approvers, module: 'docs', resource: 'approvals', kind: 'docs.review',
    title: `${d.name} v${d.review.version}`, detail: `${d.number} · from ${who}${d.review.note ? ` · ${d.review.note}` : ''}`,
    ref: { page: 'docs-doc', params: { doc: d.id } }, payload: { docId: d.id, version: d.review.version },
  };
}

const Ctx = createContext(null);
/** Mounted by the shell while the person can use Documents */
export function DocsProvider({ children }) {
  const { state } = usePlatform();
  return <Ctx.Provider value={docsStore(state.tenant.id)}>{children}</Ctx.Provider>;
}
export const useDocsStore = (selector = (s) => s) => {
  const useS = useContext(Ctx);
  return useS ? useS(selector) : selector(EMPTY); // eslint-disable-line react-hooks/rules-of-hooks -- the provider is there or not for the whole life of a component
};

/** The person's view of access: who they are, the documents scope, departments */
export function useDocsAccess() {
  const access = useAccess();
  const { state } = usePlatform();
  const { owners } = access.scopeFor('docs');
  return useMemo(() => ({ me: access.me, owners, can: access.can, departments: state.erp.departments }), [access, owners, state.erp.departments]);
}
/** Documents the person may see, each with `rights` */
export function useDocs() {
  const ctx = useDocsAccess();
  const docs = useDocsStore((s) => s.docs);
  return useMemo(() => docs.map((d) => ({ ...d, rights: docRights(d, ctx) })).filter((d) => d.rights.view), [docs, ctx]);
}
/** Folders the person may see: shared with them, theirs, in scope, or holding a document they see */
export function useFolders() {
  const ctx = useDocsAccess();
  const folders = useDocsStore((s) => s.folders);
  const docs = useDocs();
  return useMemo(() => {
    const holding = new Set(docs.map((d) => d.folder));
    const visible = new Set(folders.filter((f) => f.owner === ctx.me.id || !ctx.owners || ctx.owners.has(f.owner) || holding.has(f.id) || shareAllows(f.share, ctx.me, ctx.departments)).map((f) => f.id));
    // a visible folder's parents are visible too, so the tree stays whole
    for (const f of folders) if (visible.has(f.id)) for (let p = folders.find((x) => x.id === f.parent); p; p = folders.find((x) => x.id === p.parent)) visible.add(p.id);
    const manage = (f) => ctx.can('docs', 'folders', 'manage') && (f.owner === ctx.me.id || !ctx.owners || ctx.owners.has(f.owner));
    const add = (f) => ctx.can('docs', 'documents', 'create') && (manage(f) || f.owner === ctx.me.id || shareAllows(f.share, ctx.me, ctx.departments, 'edit'));
    return folders.filter((f) => visible.has(f.id)).map((f) => ({ ...f, rights: { manage: manage(f), add: add(f) } })).sort((a, b) => a.name.localeCompare(b.name));
  }, [folders, docs, ctx]);
}
/** Folder path, root first */
export function folderPath(id, folders) {
  const out = [];
  for (let f = folders.find((x) => x.id === id); f; f = folders.find((x) => x.id === f.parent)) out.unshift(f);
  return out;
}
/** A folder and every folder under it */
export function folderTree(id, folders) {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) if (f.parent && out.has(f.parent) && !out.has(f.id)) (out.add(f.id), (grew = true));
  }
  return out;
}

/** Everything that changes documents: numbering, approvals, audit log, events, notifications */
export function useDocActions() {
  const useCtx = useContext(Ctx);
  const { state, dispatch } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = useCtx || docsStore(tenantId);
  const md = useMasterData();
  const access = useAccess();
  const audit = useAudit();
  const notes = useNotifications('docs');
  const { toast } = useUi();
  const me = access.me;
  return useMemo(() => {
    const S = () => useS.getState();
    const doc = (id) => S().docs.find((x) => x.id === id);
    const log = (d, action, meta = '') => [{ at: TODAY_ISO, by: me.id, action, meta }, ...(d?.activity || [])].slice(0, 60);
    const fileOf = (file) => {
      const name = String(file?.name || '').trim();
      return name ? { file: name, size: Math.max(0, Math.round(Number(file.size) || 0)), mime: file.type || mimeOf(name) } : null;
    };
    const cleanTags = (tags) => [...new Set((Array.isArray(tags) ? tags : String(tags || '').split(',')).map((x) => String(x).trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean))].slice(0, 12);
    const withdraw = (d) => d.status === 'in_review' && d.review && dispatch({ type: 'approval/withdraw', id: reviewId(d) });
    const tell = (users, n) => [...new Set(users)].filter((u) => u && u !== me.id).forEach((to) => notes.add({ ...n, to }));
    return {
      /** New document with its first version, filed in a folder; it is shared like its folder */
      create(f) {
        const name = String(f.name || '').trim();
        const file = fileOf(f.file);
        if (!name || !file) return { error: 'incomplete' };
        const folder = S().folders.find((x) => x.id === f.folder);
        if (!folder) return { error: 'folder' };
        const d = {
          id: uid('doc'), number: md.takeCode('document'), name, folder: folder.id, category: CATEGORIES.includes(f.category) ? f.category : 'other', owner: me.id, dept: me.dept, status: 'draft',
          tags: cleanTags(f.tags), description: String(f.description || '').trim(), expires: f.expires || null, links: f.links || [], share: JSON.parse(JSON.stringify(folder.share || [])),
          versions: [{ v: 1, ...file, by: me.id, at: TODAY_ISO, note: String(f.note || '').trim() }], version: 1, approvedVersion: null, review: null, reviews: [], starred: [], createdAt: TODAY_ISO, updatedAt: TODAY_ISO,
        };
        d.activity = [{ at: TODAY_ISO, by: me.id, action: 'created', meta: `v1 · ${file.file}` }];
        S().upsertDoc(d);
        audit('document.created', `${d.number} · ${name}`, 'docs');
        publish('docs.document.created', { tenantId, document: docFact(d) });
        toast(`${d.number} uploaded`);
        return { doc: d };
      },
      /** A new version replaces the current file; a review in progress is withdrawn */
      addVersion(id, f) {
        const d = doc(id);
        const file = fileOf(f.file);
        if (!d || !file) return { error: 'incomplete' };
        withdraw(d);
        const v = d.versions.length + 1;
        S().patchDoc(id, { versions: [...d.versions, { v, ...file, by: me.id, at: TODAY_ISO, note: String(f.note || '').trim() }], version: v, status: d.status === 'archived' ? 'archived' : 'draft', review: null, updatedAt: TODAY_ISO, activity: log(d, 'version', `v${v} · ${file.file}`) });
        audit('document.version', `${d.number} · v${v} · ${file.file}`, 'docs');
        publish('docs.version.added', { tenantId, document: docFact(doc(id)), version: v });
        tell([d.owner], { kind: 'version', title: `${d.name}: v${v} uploaded`, page: 'docs-doc', params: { doc: id } });
        toast(`v${v} uploaded`);
        return { doc: doc(id) };
      },
      /** Bring an older version back as a new version */
      restore(id, v) {
        const d = doc(id);
        const old = d?.versions.find((x) => x.v === v);
        if (!old) return {};
        return this.addVersion(id, { file: { name: old.file, size: old.size, type: old.mime }, note: `Restored from v${v}` });
      },
      update(id, f) {
        const d = doc(id);
        const name = String(f.name || '').trim();
        if (!d || !name) return { error: 'incomplete' };
        const folder = f.folder && S().folders.find((x) => x.id === f.folder);
        const p = { name, folder: folder?.id || d.folder, category: CATEGORIES.includes(f.category) ? f.category : d.category, tags: cleanTags(f.tags), expires: f.expires || null, description: String(f.description || '').trim(), updatedAt: TODAY_ISO };
        const moved = p.folder !== d.folder;
        S().patchDoc(id, { ...p, activity: log(d, moved ? 'moved' : 'edited', moved ? folder.name : '') });
        audit('document.updated', `${d.number} · ${name}`, 'docs');
        toast(`${d.number} saved`);
        return { doc: doc(id) };
      },
      /** Who can see or change the document; people newly added are told */
      setShare(id, share) {
        const d = doc(id);
        const clean = [...new Map(share.filter((e) => e && e.kind && e.id).map((e) => [`${e.kind}:${e.id}`, { kind: e.kind, id: e.id, level: LEVELS.includes(e.level) ? e.level : 'view' }])).values()];
        const before = new Set((d.share || []).filter((e) => e.kind === 'user').map((e) => e.id));
        S().patchDoc(id, { share: clean, activity: log(d, 'shared', clean.map((e) => `${e.kind === 'org' ? 'everyone' : e.id} (${e.level})`).join(', ') || 'restricted') });
        tell(clean.filter((e) => e.kind === 'user' && !before.has(e.id)).map((e) => e.id), { kind: 'share', title: `${me.name} shared ${d.name} with you`, page: 'docs-doc', params: { doc: id } });
        audit('document.shared', `${d.number} · ${clean.length} entr${clean.length === 1 ? 'y' : 'ies'}`, 'docs');
        publish('docs.document.shared', { tenantId, document: docFact(d), share: clean });
        toast('Sharing saved');
      },
      link(id, l) {
        const d = doc(id);
        if (!d || !l?.type || !l?.id) return { error: 'incomplete' };
        if (d.links.some((x) => x.type === l.type && x.id === l.id)) return { error: 'dup' };
        S().patchDoc(id, { links: [...d.links, { type: l.type, id: l.id, label: l.label || l.id }], activity: log(d, 'linked', l.label || l.id) });
        audit('document.linked', `${d.number} · ${l.type} ${l.label || l.id}`, 'docs');
        publish('docs.document.linked', { tenantId, document: docFact(doc(id)), link: l });
        return {};
      },
      unlink(id, type, rid) {
        const d = doc(id);
        const l = d.links.find((x) => x.type === type && x.id === rid);
        S().patchDoc(id, { links: d.links.filter((x) => x !== l), activity: log(d, 'unlinked', l?.label || rid) });
        audit('document.unlinked', `${d.number} · ${type} ${l?.label || rid}`, 'docs');
        publish('docs.document.unlinked', { tenantId, document: docFact(doc(id)), link: l || { type, id: rid } });
      },
      /** Ask for a review of the current version; one of the approvers decides on the platform approvals */
      submitReview(id, approvers, note = '') {
        const d = doc(id);
        const list = [...new Set(approvers || [])].filter((x) => x && x !== me.id);
        if (!d || !list.length) return { error: 'approvers' };
        const review = { version: d.version, approvers: list, requester: me.id, at: TODAY_ISO, note: String(note || '').trim() };
        S().patchDoc(id, { status: 'in_review', review, activity: log(d, 'submitted', `v${d.version}`) });
        const nd = doc(id);
        dispatch({ type: 'approval/add', approval: reviewApproval(nd, state) });
        tell(list, { kind: 'review', title: `Review asked: ${d.name} v${d.version}`, page: 'docs-doc', params: { doc: id } });
        audit('document.review.submitted', `${d.number} · v${d.version}`, 'docs');
        publish('docs.review.submitted', { tenantId, document: docFact(nd), approvers: list });
        toast('Sent for review');
        return {};
      },
      withdrawReview(id) {
        const d = doc(id);
        if (!d || d.status !== 'in_review') return;
        withdraw(d);
        S().patchDoc(id, { status: 'draft', review: null, activity: log(d, 'withdrawn', `v${d.version}`) });
        audit('document.review.withdrawn', `${d.number} · v${d.version}`, 'docs');
        toast('Review withdrawn');
      },
      archive(id, on = true) {
        const d = doc(id);
        withdraw(d);
        const status = on ? 'archived' : d.approvedVersion === d.version ? 'approved' : 'draft';
        S().patchDoc(id, { status, review: null, activity: log(d, on ? 'archived' : 'restored') });
        audit(on ? 'document.archived' : 'document.restored', d.number, 'docs');
        toast(on ? `${d.number} archived` : `${d.number} restored`);
      },
      remove(id) {
        const d = doc(id);
        withdraw(d);
        S().removeDoc(id);
        audit('document.deleted', `${d.number} · ${d.name}`, 'docs');
        publish('docs.document.deleted', { tenantId, document: docFact(d) });
        toast(`${d.number} deleted`);
      },
      star(id) {
        const d = doc(id);
        const on = !(d.starred || []).includes(me.id);
        S().patchDoc(id, { starred: on ? [...(d.starred || []), me.id] : d.starred.filter((x) => x !== me.id) });
      },
      download(id, v) {
        const d = doc(id);
        const x = d.versions.find((y) => y.v === (v || d.version));
        audit('document.downloaded', `${d.number} · v${x.v}`, 'docs');
        toast(`${x.file}: the demo keeps file details only`);
      },
      saveFolder(f, id) {
        const name = String(f.name || '').trim();
        if (!name) return { error: 'incomplete' };
        const parent = f.parent || null;
        if (id && parent && folderTree(id, S().folders).has(parent)) return { error: 'loop' };
        if (S().folders.some((x) => x.id !== id && x.parent === parent && x.name.toLowerCase() === name.toLowerCase())) return { error: 'dup' };
        const old = id && S().folders.find((x) => x.id === id);
        const folder = { id: id || uid('fd'), name, parent, owner: old?.owner || me.id, share: f.share || old?.share || [] };
        S().upsertFolder(folder);
        audit(old ? 'folder.updated' : 'folder.created', name, 'docs');
        toast(old ? 'Folder saved' : `Folder “${name}” created`);
        return { folder };
      },
      removeFolder(id) {
        const s = S();
        if (s.docs.some((d) => d.folder === id) || s.folders.some((f) => f.parent === id)) return { error: 'notEmpty' };
        const f = s.folders.find((x) => x.id === id);
        s.removeFolder(id);
        audit('folder.deleted', f.name, 'docs');
        toast('Folder deleted');
        return {};
      },
      open: (id) => S().setLast(id),
    };
  }, [useS, md, audit, me, toast, tenantId, notes, dispatch, state]);
}
