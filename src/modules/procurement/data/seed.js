// Sample purchasing for each organization. Vendors are the suppliers already in the shared partner directory
// (ids <tenant>-s1, -s2 … from platform/data/masterdata.js). Lines may point at an Inventory item (item id), so
// receiving them puts stock on the shelf; lines without an item are services and are only confirmed.

const L = (id, name, unit, qty, price, vat, extra = {}) => ({ id, item: null, product: null, name, unit, qty, price, discount: 0, vat, received: 0, billed: 0, ...extra });

const ORDERS = {
  vvs: [
    {
      id: 'vvs-po1', number: 'PO-2026-0001', vendor: 'vvs-s1', vendorName: 'Viettel IDC', currency: 'USD', orderDate: '2026-10-05', expectedDate: '2026-10-10', warehouse: '', status: 'received', buyer: 'u-thinh', approvedBy: null, request: null, notes: 'Cloud servers for the ERP demo environment, Q4',
      lines: [L('vvs-po1-l1', 'Cloud server 8 vCPU · 3 months', 'server', 2, 900, '10', { received: 2, billed: 2 })],
      receipts: [{ id: 'vvs-rc1', date: '2026-10-10', warehouse: '', lines: [{ line: 'vvs-po1-l1', qty: 2 }], by: 'u-thinh', number: null }],
    },
    {
      id: 'vvs-po2', number: 'PO-2026-0002', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', currency: 'USD', orderDate: '2026-11-16', expectedDate: '2026-11-25', warehouse: 'vvs-w1', status: 'sent', buyer: 'u-thinh', approvedBy: null, request: null, notes: 'Laptops and docks for the December hires',
      lines: [L('vvs-po2-l1', 'Office laptop 14"', 'pc', 4, 950, '10', { item: 'vvs-i1' }), L('vvs-po2-l2', 'USB-C dock', 'pc', 6, 62, '10', { item: 'vvs-i2' })],
      receipts: [], sentAt: '2026-11-16',
    },
    {
      id: 'vvs-po3', number: 'PO-2026-0003', vendor: 'vvs-s2', vendorName: 'FPT Telecom', currency: 'USD', orderDate: '2026-11-21', expectedDate: '2026-12-05', warehouse: '', status: 'pending', buyer: 'u-thinh', approvedBy: null, request: null, notes: 'Office network upgrade: Wi-Fi 7 access points, core switch and installation',
      lines: [L('vvs-po3-l1', 'Office network upgrade (supply & install)', 'project', 1, 6800, '10')],
      receipts: [],
    },
    {
      id: 'vvs-po4', number: 'PO-2026-0004', vendor: 'vvs-s3', vendorName: 'Phong Vũ Computer', currency: 'USD', orderDate: '2026-11-23', expectedDate: '2026-11-30', warehouse: 'vvs-w2', status: 'draft', buyer: 'u-thinh', approvedBy: null, request: null, notes: '',
      lines: [L('vvs-po4-l1', 'Meeting room speaker', 'pc', 2, 215, '10', { item: 'vvs-i3' })],
      receipts: [],
    },
  ],
  anphu: [
    {
      id: 'anphu-po1', number: 'PO-2026-0001', vendor: 'anphu-s2', vendorName: 'Tân Tiến Packaging', currency: 'VND', orderDate: '2026-11-18', expectedDate: '2026-11-26', warehouse: 'anphu-w1', status: 'sent', buyer: 'ap-tai', approvedBy: null, request: null, notes: 'Carton sleeves for the Tết export run',
      lines: [L('anphu-po1-l1', 'Export carton sleeve', 'pc', 3000, 9000, '8', { item: 'anphu-i4' })],
      receipts: [], sentAt: '2026-11-18',
    },
    {
      id: 'anphu-po2', number: 'PO-2026-0002', vendor: 'anphu-s1', vendorName: 'Đồng Tháp Fruit Co-op', currency: 'VND', orderDate: '2026-11-23', expectedDate: '2026-11-28', warehouse: '', status: 'draft', buyer: 'ap-tai', approvedBy: null, request: null, notes: '',
      lines: [L('anphu-po2-l1', 'Fresh mango (Cát Chu), grade A', 'kg', 2000, 18000, '8')],
      receipts: [],
    },
  ],
};

const BILLS = {
  vvs: [
    { id: 'vvs-bill1', number: 'HDM-2026-0001', vendorInvoice: 'VTI-2026-08812', po: 'vvs-po1', poNumber: 'PO-2026-0001', vendor: 'vvs-s1', vendorName: 'Viettel IDC', currency: 'USD', date: '2026-10-20', dueDate: '2026-11-19', lines: [{ line: 'vvs-po1-l1', name: 'Cloud server 8 vCPU · 3 months', unit: 'server', qty: 2, price: 900, discount: 0, vat: '10' }], paid: 0, by: 'u-thinh' },
  ],
};

const REQUESTS = {
  vvs: [
    { id: 'vvs-pr1', number: 'PR-2026-0001', title: 'USB-C docks for new hires', requester: 'u-quan', neededBy: '2026-12-01', status: 'pending', source: 'manual', vendor: 'vvs-s3', note: 'Six docks went missing in the last count; three people start in December.', lines: [{ id: 'vvs-pr1-l1', item: 'vvs-i2', name: 'USB-C dock', unit: 'pc', qty: 8, price: 65 }], po: null, createdAt: '2026-11-22' },
  ],
};

// vendor terms kept by Purchasing: payment days, lead time, contact
const VENDORS = {
  vvs: { 'vvs-s1': { terms: 30, leadDays: 5, contact: 'Trần Thu Hà', email: 'sales@viettelidc.com.vn', phone: '1800 8088', category: 'Cloud & hosting' }, 'vvs-s2': { terms: 30, leadDays: 14, contact: 'Lê Văn Phát', email: 'doanhnghiep@fpt.vn', phone: '1900 6600', category: 'Network & telecom' }, 'vvs-s3': { terms: 15, leadDays: 7, contact: 'Ngô Minh Tâm', email: 'b2b@phongvu.vn', phone: '1800 6865', category: 'IT hardware' } },
  anphu: { 'anphu-s1': { terms: 7, leadDays: 3, contact: 'Huỳnh Văn Lộc', email: '', phone: '0277 385 1234', category: 'Raw fruit' }, 'anphu-s2': { terms: 30, leadDays: 7, contact: 'Phạm Thị Hồng', email: 'sales@tantienpack.vn', phone: '0251 383 6789', category: 'Packing material' } },
};

/** Purchase orders at or above this amount (organization currency, VAT included) wait for a manager */
export const LIMITS = { vvs: 5000, anphu: 50000000 };
export const DEFAULT_LIMIT = 20000000;

const clone = (x) => JSON.parse(JSON.stringify(x));
/** Everything a fresh organization starts with */
export function seedProcurement(tenantId) {
  return {
    orders: clone(ORDERS[tenantId] || []),
    bills: clone(BILLS[tenantId] || []),
    requests: clone(REQUESTS[tenantId] || []),
    vendors: clone(VENDORS[tenantId] || {}),
    settings: { approvalLimit: LIMITS[tenantId] ?? DEFAULT_LIMIT, defaultTerms: 30 },
    catalog: { items: [], warehouses: [], at: 0 },
    handled: [],
  };
}

/** Next document numbers for a fresh organization */
export const COUNTERS = {
  vvs: { po: 5, 'po-request': 2, 'po-bill': 2 },
  anphu: { po: 3, 'po-request': 1, 'po-bill': 1 },
};
