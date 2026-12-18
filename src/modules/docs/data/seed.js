// Sample folders and documents for each organization. Only file details are kept (name, size, type): there is
// no file storage in the demo. People are users of the organization's directory; links point at the shared partner
// directory (vvs-k6 Northwind Studio …), CRM deals (d16 …), Sales orders (so1 …), projects (vvs-pj1 …) and people
// whose employment contract HR keeps. Today in the demo is Monday 23 Nov 2026.

const KB = 1024;
const MB = 1024 * KB;
const S = (kind, id, level = 'view') => ({ kind, id, level });
const ORG = (level = 'view') => S('org', '*', level);
const V = (v, file, size, by, at, note = '') => ({ v, file, size, mime: mimeOf(file), by, at, note });
export function mimeOf(file) {
  const ext = String(file || '').split('.').pop().toLowerCase();
  return { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', png: 'image/png', jpg: 'image/jpeg', fig: 'application/octet-stream' }[ext] || 'application/octet-stream';
}
const D = (o) => ({ tags: [], description: '', expires: null, links: [], reviews: [], review: null, starred: [], approvedVersion: null, ...o, version: o.versions.length, createdAt: o.versions[0].at, updatedAt: o.versions[o.versions.length - 1].at, activity: o.activity || o.versions.map((x) => ({ at: x.at, by: x.by, action: x.v === 1 ? 'created' : 'version', meta: `v${x.v} · ${x.file}` })).reverse() });

const FOLDERS = {
  vvs: [
    { id: 'vvs-f1', name: 'Company', parent: null, owner: 'u-minh', share: [ORG()] },
    { id: 'vvs-f2', name: 'Policies & handbooks', parent: 'vvs-f1', owner: 'u-han', share: [ORG(), S('dept', 'd-hr', 'edit')] },
    { id: 'vvs-f3', name: 'Sales & contracts', parent: null, owner: 'ava', share: [S('dept', 'd-sales', 'edit'), S('dept', 'd-finance')] },
    { id: 'vvs-f4', name: 'Projects', parent: null, owner: 'u-mai', share: [S('dept', 'd-product', 'edit'), S('dept', 'd-eng', 'edit'), S('dept', 'd-cs')] },
    { id: 'vvs-f5', name: 'Employment contracts', parent: null, owner: 'u-han', share: [S('dept', 'd-hr', 'edit')] },
    { id: 'vvs-f6', name: 'Finance', parent: null, owner: 'u-trang', share: [S('dept', 'd-finance', 'edit')] },
    { id: 'vvs-f7', name: 'Marketing', parent: null, owner: 'u-vy', share: [S('dept', 'd-marketing', 'edit'), ORG()] },
  ],
  anphu: [
    { id: 'anphu-f1', name: 'Company', parent: null, owner: 'ap-thao', share: [ORG()] },
    { id: 'anphu-f2', name: 'Customers & contracts', parent: null, owner: 'ap-quang', share: [S('dept', 'ap-sales', 'edit'), S('dept', 'ap-fin')] },
    { id: 'anphu-f3', name: 'Quality & food safety', parent: 'anphu-f1', owner: 'ap-tai', share: [ORG(), S('dept', 'ap-wh', 'edit')] },
  ],
};

const DOCS = {
  vvs: [
    D({ id: 'vvs-doc1', number: 'TL-2026-0001', name: 'Employee handbook 2026', folder: 'vvs-f2', category: 'policy', owner: 'u-han', dept: 'd-hr', status: 'approved', approvedVersion: 3, tags: ['handbook', 'onboarding'], description: 'Working hours, leave, benefits and the code of conduct. Every new joiner signs the last page.', share: [ORG(), S('dept', 'd-hr', 'edit')],
      versions: [V(1, 'employee-handbook-2026.docx', 840 * KB, 'u-han', '2026-01-05'), V(2, 'employee-handbook-2026.docx', 910 * KB, 'u-thu', '2026-06-12', 'Remote work days'), V(3, 'employee-handbook-2026.pdf', 1.4 * MB, 'u-han', '2026-09-01', 'Leave rules for 2026')],
      reviews: [{ version: 3, status: 'approved', by: 'u-han', requester: 'u-thu', at: '2026-09-02', note: '' }] }),
    D({ id: 'vvs-doc2', number: 'TL-2026-0002', name: 'Information security policy', folder: 'vvs-f2', category: 'policy', owner: 'u-long', dept: 'd-it', status: 'approved', approvedVersion: 2, expires: '2026-12-15', tags: ['security', 'iso27001'], description: 'Passwords, MFA, device rules and incident reporting. Reviewed every year.', share: [ORG(), S('dept', 'd-it', 'edit')],
      versions: [V(1, 'infosec-policy.docx', 260 * KB, 'u-long', '2025-12-10'), V(2, 'infosec-policy-v2.pdf', 620 * KB, 'u-long', '2026-03-18', 'MFA for every admin')],
      reviews: [{ version: 2, status: 'approved', by: 'u-bao', requester: 'u-long', at: '2026-03-19', note: '' }] }),
    D({ id: 'vvs-doc3', number: 'TL-2026-0003', name: 'Northwind Studio · master service agreement', folder: 'vvs-f3', category: 'contract', owner: 'ava', dept: 'd-sales', status: 'approved', approvedVersion: 2, expires: '2027-10-14', tags: ['msa', 'signed'], description: 'Signed by both parties on 14 Oct 2026. Twelve months, renews unless cancelled 60 days before.',
      share: [S('dept', 'd-sales', 'edit'), S('dept', 'd-finance'), S('user', 'u-mai')],
      links: [{ type: 'partner', id: 'vvs-k6', label: 'Northwind Studio' }, { type: 'deal', id: 'd16', label: 'Northwind Studio · Studio workspace' }, { type: 'project', id: 'vvs-pj1', label: 'NWS · Northwind Studio rollout' }, { type: 'order', id: 'so1', label: 'DH-2026-0001 · Northwind Studio' }],
      versions: [V(1, 'northwind-msa-draft.docx', 180 * KB, 'ava', '2026-10-02'), V(2, 'northwind-msa-signed.pdf', 2.3 * MB, 'ava', '2026-10-14', 'Signed copy')],
      reviews: [{ version: 2, status: 'approved', by: 'u-minh', requester: 'ava', at: '2026-10-14', note: '' }] }),
    D({ id: 'vvs-doc4', number: 'TL-2026-0004', name: 'Atlas Retail · statement of work', folder: 'vvs-f3', category: 'contract', owner: 'marcus', dept: 'd-sales-hcm', status: 'in_review', tags: ['sow'], description: 'Scope for 80 stores: CRM add-on, Zalo OA and Messenger, migration from the POS CRM.',
      share: [S('dept', 'd-sales', 'edit'), S('dept', 'd-finance')],
      links: [{ type: 'partner', id: 'vvs-k7', label: 'Atlas Retail' }, { type: 'deal', id: 'd18', label: 'Atlas Retail · Store ops rollout' }, { type: 'project', id: 'vvs-pj2', label: 'ATL · Atlas Retail store ops' }],
      versions: [V(1, 'atlas-sow.docx', 120 * KB, 'marcus', '2026-11-12'), V(2, 'atlas-sow.docx', 134 * KB, 'marcus', '2026-11-18', 'Pilot in five stores first'), V(3, 'atlas-sow-v3.pdf', 410 * KB, 'marcus', '2026-11-21', 'Payment terms 30 days')],
      review: { version: 3, approvers: ['u-trang'], requester: 'marcus', at: '2026-11-21', note: 'Please check the payment terms before Atlas signs.' } }),
    D({ id: 'vvs-doc5', number: 'TL-2026-0005', name: 'Vertex Labs · product analytics proposal', folder: 'vvs-f3', category: 'proposal', owner: 'lena', dept: 'd-sales-hn', status: 'draft', tags: ['proposal'], share: [S('dept', 'd-sales')],
      links: [{ type: 'partner', id: 'vvs-k8', label: 'Vertex Labs' }, { type: 'deal', id: 'd19', label: 'Vertex Labs · Product analytics' }],
      versions: [V(1, 'vertex-proposal.pptx', 5.6 * MB, 'lena', '2026-11-19')] }),
    D({ id: 'vvs-doc6', number: 'TL-2026-0006', name: 'NWS data migration plan', folder: 'vvs-f4', category: 'report', owner: 'u-nam', dept: 'd-eng', status: 'approved', approvedVersion: 2, tags: ['migration', 'plan'], description: 'Order of imports, duplicate checks by tax code, rollback plan.',
      share: [S('dept', 'd-eng', 'edit'), S('user', 'u-mai', 'edit'), S('user', 'u-khoa')],
      links: [{ type: 'project', id: 'vvs-pj1', label: 'NWS · Northwind Studio rollout' }, { type: 'partner', id: 'vvs-k6', label: 'Northwind Studio' }],
      versions: [V(1, 'nws-migration-plan.docx', 96 * KB, 'u-nam', '2026-11-02'), V(2, 'nws-migration-plan.xlsx', 220 * KB, 'u-nam', '2026-11-16', 'Import batches')],
      reviews: [{ version: 2, status: 'approved', by: 'u-mai', requester: 'u-nam', at: '2026-11-17', note: '' }] }),
    D({ id: 'vvs-doc7', number: 'TL-2026-0007', name: 'Website relaunch · page designs', folder: 'vvs-f7', category: 'design', owner: 'u-ngoc', dept: 'd-marketing', status: 'rejected', tags: ['website', 'design'], share: [S('dept', 'd-marketing', 'edit'), S('dept', 'd-product')],
      links: [{ type: 'project', id: 'vvs-pj3', label: 'WEB · Website relaunch 2027' }],
      versions: [V(1, 'web-designs-desktop.pdf', 8.4 * MB, 'u-ngoc', '2026-11-20')],
      reviews: [{ version: 1, status: 'rejected', by: 'u-vy', requester: 'u-ngoc', at: '2026-11-20', note: 'Add the phone layouts.' }] }),
    D({ id: 'vvs-doc8', number: 'TL-2026-0008', name: 'Employment contract · Hoàng Phúc Nam', folder: 'vvs-f5', category: 'hr', owner: 'u-han', dept: 'd-hr', status: 'approved', approvedVersion: 1, expires: '2027-01-07', tags: ['contract', 'fixed-term'], share: [S('dept', 'd-hr', 'edit'), S('user', 'u-nam')],
      links: [{ type: 'employee', id: 'u-nam', label: 'Hoàng Phúc Nam' }],
      versions: [V(1, 'hd-lao-dong-hoang-phuc-nam.pdf', 760 * KB, 'u-han', '2026-01-08', 'Signed')],
      reviews: [{ version: 1, status: 'approved', by: 'u-minh', requester: 'u-han', at: '2026-01-08', note: '' }] }),
    D({ id: 'vvs-doc9', number: 'TL-2026-0009', name: 'Employment contract · Võ Hoài Thu', folder: 'vvs-f5', category: 'hr', owner: 'u-han', dept: 'd-hr', status: 'approved', approvedVersion: 1, expires: '2026-12-31', tags: ['contract', 'fixed-term', 'renewal'], share: [S('dept', 'd-hr', 'edit'), S('user', 'u-thu')],
      links: [{ type: 'employee', id: 'u-thu', label: 'Võ Hoài Thu' }],
      versions: [V(1, 'hd-lao-dong-vo-hoai-thu.pdf', 720 * KB, 'u-han', '2025-12-28', 'Signed')],
      reviews: [{ version: 1, status: 'approved', by: 'u-minh', requester: 'u-han', at: '2025-12-29', note: '' }] }),
    D({ id: 'vvs-doc10', number: 'TL-2026-0010', name: 'Remote work policy', folder: 'vvs-f2', category: 'policy', owner: 'u-thu', dept: 'd-hr', status: 'in_review', tags: ['policy', 'remote'], description: 'Two remote days a week, core hours 10:00–16:00, equipment allowance.', share: [S('dept', 'd-hr', 'edit')],
      versions: [V(1, 'remote-work-policy.docx', 64 * KB, 'u-thu', '2026-11-10'), V(2, 'remote-work-policy.docx', 71 * KB, 'u-thu', '2026-11-20', 'Equipment allowance')],
      review: { version: 2, approvers: ['u-han'], requester: 'u-thu', at: '2026-11-20', note: '' } }),
    D({ id: 'vvs-doc11', number: 'TL-2026-0011', name: 'Q4 2026 management accounts', folder: 'vvs-f6', category: 'finance', owner: 'u-trang', dept: 'd-finance', status: 'draft', tags: ['monthly-close'], share: [S('dept', 'd-finance', 'edit'), S('user', 'u-minh')],
      versions: [V(1, 'q4-management-accounts.xlsx', 1.1 * MB, 'u-trang', '2026-11-21')] }),
    D({ id: 'vvs-doc12', number: 'TL-2026-0012', name: 'Office lease · Saigon Centre', folder: 'vvs-f6', category: 'contract', owner: 'u-thinh', dept: 'd-ops', status: 'approved', approvedVersion: 1, expires: '2026-12-20', tags: ['lease', 'renewal'], description: 'Floor 14, 420 m². Renewal notice due 30 days before the end date.', share: [S('dept', 'd-finance', 'edit'), S('dept', 'd-ops', 'edit')],
      versions: [V(1, 'saigon-centre-lease.pdf', 3.2 * MB, 'u-thinh', '2025-12-20', 'Signed')],
      reviews: [{ version: 1, status: 'approved', by: 'u-minh', requester: 'u-thinh', at: '2025-12-20', note: '' }] }),
    D({ id: 'vvs-doc13', number: 'TL-2026-0013', name: 'Brand guidelines 2026', folder: 'vvs-f7', category: 'design', owner: 'u-vy', dept: 'd-marketing', status: 'approved', approvedVersion: 2, tags: ['brand', 'logo'], share: [ORG(), S('dept', 'd-marketing', 'edit')],
      versions: [V(1, 'brand-guidelines.pdf', 12.5 * MB, 'u-vy', '2026-02-03'), V(2, 'brand-guidelines-2026.pdf', 14.1 * MB, 'u-ngoc', '2026-08-20', 'New logo glass effect')],
      reviews: [{ version: 2, status: 'approved', by: 'u-vy', requester: 'u-ngoc', at: '2026-08-21', note: '' }] }),
    D({ id: 'vvs-doc14', number: 'TL-2026-0014', name: 'Summit Partners · sign-off minutes', folder: 'vvs-f4', category: 'report', owner: 'u-mai', dept: 'd-product', status: 'approved', approvedVersion: 1, tags: ['sign-off'], share: [S('dept', 'd-product', 'edit'), S('dept', 'd-cs'), S('dept', 'd-sales')],
      links: [{ type: 'project', id: 'vvs-pj4', label: 'SUM · Summit Partners onboarding' }, { type: 'partner', id: 'vvs-k11', label: 'Summit Partners' }],
      versions: [V(1, 'summit-signoff-minutes.pdf', 310 * KB, 'u-mai', '2026-11-20')],
      reviews: [{ version: 1, status: 'approved', by: 'u-minh', requester: 'u-mai', at: '2026-11-20', note: '' }] }),
  ],
  anphu: [
    D({ id: 'anphu-doc1', number: 'TL-2026-0001', name: 'Co.opmart supply contract 2027', folder: 'anphu-f2', category: 'contract', owner: 'ap-quang', dept: 'ap-sales', status: 'in_review', tags: ['contract', 'tet'], share: [S('dept', 'ap-sales', 'edit'), S('dept', 'ap-fin')],
      links: [{ type: 'partner', id: 'anphu-k2', label: 'Co.opmart' }, { type: 'project', id: 'anphu-pj1', label: 'TET · Tết 2027 gift boxes for Co.opmart' }],
      versions: [V(1, 'hop-dong-coopmart-2027.docx', 210 * KB, 'ap-quang', '2026-11-18'), V(2, 'hop-dong-coopmart-2027.pdf', 540 * KB, 'ap-quang', '2026-11-20', 'Prices from the 2027 list')],
      review: { version: 2, approvers: ['ap-thao'], requester: 'ap-quang', at: '2026-11-20', note: '' } }),
    D({ id: 'anphu-doc2', number: 'TL-2026-0002', name: 'HACCP plan · dried mango line', folder: 'anphu-f3', category: 'policy', owner: 'ap-tai', dept: 'ap-wh', status: 'approved', approvedVersion: 1, expires: '2026-12-10', tags: ['haccp', 'food-safety'], share: [ORG(), S('dept', 'ap-wh', 'edit')],
      versions: [V(1, 'haccp-xoai-say.pdf', 1.9 * MB, 'ap-tai', '2025-12-10')],
      reviews: [{ version: 1, status: 'approved', by: 'ap-thao', requester: 'ap-tai', at: '2025-12-11', note: '' }] }),
    D({ id: 'anphu-doc3', number: 'TL-2026-0003', name: 'Tết gift box artwork', folder: 'anphu-f2', category: 'design', owner: 'ap-dung', dept: 'ap-sales', status: 'draft', tags: ['tet', 'artwork'], share: [S('dept', 'ap-sales', 'edit')],
      links: [{ type: 'project', id: 'anphu-pj1', label: 'TET · Tết 2027 gift boxes for Co.opmart' }],
      versions: [V(1, 'hop-qua-tet-2027.png', 6.2 * MB, 'ap-dung', '2026-11-17')] }),
  ],
};

/** Storage included in the plan (bytes) */
export const QUOTA = { vvs: 50 * 1024 * MB, anphu: 10 * 1024 * MB };

const clone = (x) => JSON.parse(JSON.stringify(x));
/** Everything a fresh organization starts with */
export function seedDocs(tenantId) {
  return {
    folders: clone(FOLDERS[tenantId] || []),
    docs: clone(DOCS[tenantId] || []).map((d) => ({ ...d, versions: d.versions.map((v) => ({ ...v, size: Math.round(v.size) })) })),
    links: { deals: [], orders: [], projects: [], contracts: [], at: 0 },
    handled: [],
    last: null,
  };
}

/** Next document numbers for a fresh organization */
export const COUNTERS = { vvs: { document: 15 }, anphu: { document: 4 } };
