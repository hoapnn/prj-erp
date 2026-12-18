// Sample invoices and payments. Invoices made from Sales orders keep the order id and number; the sales
// owner and the CRM deal travel with the invoice so payments can be credited to the rep (CRM commission).
const L = (id, product, name, unit, qty, price, vat) => ({ id, product, name, unit, qty, price, discount: 0, vat });

const VVS = {
  invoices: [
    {
      id: 'inv1', number: 'HD-2026-0001', status: 'issued', company: 'Northwind Studio', contactName: 'Hannah Brooks', currency: 'USD', owner: 'ava', deal: 'd16', order: 'so1', orderNumber: 'DH-2026-0001', issueDate: '2026-10-21', dueDate: '2026-11-20',
      lines: [L('l1', 'vvs-p1', 'ERP platform licence', 'user · month', 600, 20, 'exempt'), L('l2', 'vvs-p3', 'Implementation package', 'package', 1, 4000, '10')],
    },
    {
      id: 'inv2', number: 'HD-2026-0002', status: 'issued', company: 'Summit Partners', contactName: 'Noah Fischer', currency: 'USD', owner: 'ava', deal: 'd17', order: 'so2', orderNumber: 'DH-2026-0002', issueDate: '2026-11-07', dueDate: '2026-12-07',
      lines: [L('l1', 'vvs-p1', 'ERP platform licence', 'user · month', 1200, 20, 'exempt'), L('l2', 'vvs-p5', 'On-site training', 'day', 3, 600, '10')],
    },
    {
      id: 'inv3', number: 'HD-2026-0003', status: 'issued', company: 'Harbor Logistics', contactName: '', currency: 'USD', owner: 'lena', deal: 'd20', issueDate: '2026-10-31', dueDate: '2026-11-15',
      lines: [L('l1', 'vvs-p2', 'CRM add-on licence', 'user · month', 1500, 12, 'exempt'), L('l2', 'vvs-p4', 'Data migration', 'project', 1, 2500, '10')],
    },
    {
      id: 'inv4', number: 'HD-2026-0004', status: 'issued', company: 'Lumen Health', contactName: '', currency: 'USD', owner: 'diego', deal: 'd21', issueDate: '2026-10-10', dueDate: '2026-11-09',
      lines: [L('l1', 'vvs-p1', 'ERP platform licence', 'user · month', 400, 20, 'exempt'), L('l2', 'vvs-p6', 'Premium support', 'year', 1, 3000, '10')],
    },
  ],
  payments: [
    { id: 'pay1', number: 'PT-2026-0001', invoice: 'inv1', company: 'Northwind Studio', date: '2026-11-12', amount: 16400, currency: 'USD', method: 'bank', ref: 'VCB 112-883', by: 'u-hieu' },
    { id: 'pay2', number: 'PT-2026-0002', invoice: 'inv4', company: 'Lumen Health', date: '2026-11-05', amount: 5000, currency: 'USD', method: 'bank', ref: 'TCB 77-4410', by: 'u-hieu' },
    { id: 'pay3', number: 'PT-2026-0003', invoice: 'inv2', company: 'Summit Partners', date: '2026-11-20', amount: 13000, currency: 'USD', method: 'bank', ref: 'ACB 90-1023', by: 'u-trang' },
  ],
};

const ANPHU = {
  invoices: [
    {
      id: 'inv1', number: 'HD-2026-0001', status: 'issued', company: 'Bách Hóa Xanh', contactName: 'Vũ Hoàng Yến', currency: 'VND', owner: 'ap-quang', issueDate: '2026-10-28', dueDate: '2026-11-12',
      lines: [L('l1', 'anphu-p1', 'Dried mango 1 kg', 'carton (10 kg)', 20, 1650000, '8')],
    },
  ],
  payments: [{ id: 'pay1', number: 'PT-2026-0001', invoice: 'inv1', company: 'Bách Hóa Xanh', date: '2026-11-10', amount: 20000000, currency: 'VND', method: 'bank', ref: 'VCB 0071-55', by: 'ap-ha' }],
};

const SETS = { vvs: VVS, anphu: ANPHU };
export const seedFinance = (tenantId) => JSON.parse(JSON.stringify(SETS[tenantId] || { invoices: [], payments: [] }));
/** Payment terms (days) each organization starts with */
export const TERMS = { vvs: 30, anphu: 15 };
export const COUNTERS = { vvs: { invoice: 5, receipt: 4 }, anphu: { invoice: 2, receipt: 2 } };
