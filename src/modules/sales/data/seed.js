// Sample sales orders. Orders point at partners by company name (the ERP partner directory) and at
// products by id (the shared catalogue).
const L = (id, product, name, unit, qty, price, vat, delivered = 0) => ({ id, product, name, unit, qty, price, discount: 0, vat, delivered });

const VVS = [
  {
    id: 'so1', number: 'DH-2026-0001', company: 'Northwind Studio', contactName: 'Hannah Brooks', currency: 'USD', owner: 'ava', status: 'delivered', orderDate: '2026-10-14', deliveryDate: '2026-10-20', deal: 'd16',
    lines: [L('l1', 'vvs-p1', 'ERP platform licence', 'user · month', 600, 20, 'exempt', 600), L('l2', 'vvs-p3', 'Implementation package', 'package', 1, 4000, '10', 1)],
    deliveries: [{ id: 'dv1', number: 'GH-2026-0001', date: '2026-10-20', status: 'delivered', lines: [{ line: 'l1', qty: 600 }, { line: 'l2', qty: 1 }] }],
  },
  {
    id: 'so2', number: 'DH-2026-0002', company: 'Summit Partners', contactName: 'Noah Fischer', currency: 'USD', owner: 'ava', status: 'delivered', orderDate: '2026-11-03', deliveryDate: '2026-11-06', deal: 'd17',
    lines: [L('l1', 'vvs-p1', 'ERP platform licence', 'user · month', 1200, 20, 'exempt', 1200), L('l2', 'vvs-p5', 'On-site training', 'day', 3, 600, '10', 3)],
    deliveries: [{ id: 'dv2', number: 'GH-2026-0002', date: '2026-11-06', status: 'delivered', lines: [{ line: 'l1', qty: 1200 }, { line: 'l2', qty: 3 }] }],
  },
  {
    id: 'so3', number: 'DH-2026-0003', company: 'Atlas Retail', contactName: 'Kenji Watanabe', currency: 'USD', owner: 'marcus', status: 'confirmed', orderDate: '2026-11-18', deliveryDate: '2026-11-26', deal: 'd18',
    lines: [L('l1', 'vvs-p2', 'CRM add-on licence', 'user · month', 960, 12, 'exempt'), L('l2', 'vvs-p7', 'Zalo OA & Messenger integration', 'setup', 1, 800, '10'), L('l3', 'vvs-p4', 'Data migration', 'project', 1, 2500, '10')],
    deliveries: [],
  },
  {
    id: 'so4', number: 'DH-2026-0004', company: 'Vertex Labs', contactName: 'Sofia Rossi', currency: 'USD', owner: 'marcus', status: 'draft', orderDate: '2026-11-21', deliveryDate: '2026-12-01', deal: 'd19',
    lines: [L('l1', 'vvs-p1', 'ERP platform licence', 'user · month', 480, 20, 'exempt'), L('l2', 'vvs-p6', 'Premium support', 'year', 1, 3000, '10')],
    deliveries: [],
  },
];

const ANPHU = [
  {
    id: 'so1', number: 'DH-2026-0001', company: 'GS25 Vietnam', contactName: 'Hà Minh Triết', currency: 'VND', owner: 'ap-dung', status: 'confirmed', orderDate: '2026-11-15', deliveryDate: '2026-11-25',
    lines: [L('l1', 'anphu-p1', 'Dried mango 1 kg', 'carton (10 kg)', 5, 1650000, '8'), L('l2', 'anphu-p3', 'Coconut candy gift box', 'carton (24 boxes)', 4, 1440000, '8')],
    deliveries: [],
  },
];

export const seedOrders = (tenantId) => JSON.parse(JSON.stringify(tenantId === 'vvs' ? VVS : tenantId === 'anphu' ? ANPHU : []));
export const COUNTERS = { vvs: { order: 5, delivery: 3 }, anphu: { order: 2 } };
