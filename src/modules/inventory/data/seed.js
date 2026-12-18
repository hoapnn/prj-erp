// Sample stock for each organization. Items may point at a shared catalogue product (what Sales sells),
// so a delivered Sales order takes stock out automatically. Opening balances are receipts dated before the demo.
const R = (id, number, date, warehouse, lines, partner = 'Opening balance', note = 'Opening stock') => ({ id, number, type: 'receipt', date, status: 'posted', warehouse, lines, partner, ref: '', note, by: 'u-thinh' });

const ITEMS = {
  vvs: [
    { id: 'vvs-i1', code: 'IT-0001', name: 'Office laptop 14"', category: 'Hardware', unit: 'pc', reorder: 2, product: null, cost: 980, active: true },
    { id: 'vvs-i2', code: 'IT-0002', name: 'USB-C dock', category: 'Hardware', unit: 'pc', reorder: 4, product: null, cost: 65, active: true },
    { id: 'vvs-i3', code: 'IT-0003', name: 'Meeting room speaker', category: 'Hardware', unit: 'pc', reorder: 1, product: null, cost: 220, active: true },
    { id: 'vvs-i4', code: 'GW-G1', name: 'VVS Gateway G1', category: 'Finished goods', unit: 'pcs', reorder: 10, product: null, cost: 1100000, active: true },
    { id: 'vvs-i5', code: 'SN-S2', name: 'Sensor node S2', category: 'Finished goods', unit: 'pcs', reorder: 20, product: null, cost: 420000, active: true },
  ],
  anphu: [
    { id: 'anphu-i1', code: 'IT-0001', name: 'Dried mango 1 kg', category: 'Finished goods', unit: 'carton', reorder: 40, product: 'anphu-p1', cost: 1250000, active: true },
    { id: 'anphu-i2', code: 'IT-0002', name: 'Cashew nuts roasted 500 g', category: 'Finished goods', unit: 'carton', reorder: 20, product: 'anphu-p2', cost: 2400000, active: true },
    { id: 'anphu-i3', code: 'IT-0003', name: 'Coconut candy gift box', category: 'Finished goods', unit: 'carton', reorder: 30, product: 'anphu-p3', cost: 1080000, active: true },
    { id: 'anphu-i4', code: 'IT-0004', name: 'Export carton sleeve', category: 'Packing material', unit: 'pc', reorder: 500, product: null, cost: 9000, active: true },
  ],
  hoabinh: [
    { id: 'hoabinh-i1', code: 'IT-0001', name: 'Oak dining table 6 seats', category: 'Furniture', unit: 'piece', reorder: 2, product: 'hoabinh-p1', cost: 9000000, active: true },
    { id: 'hoabinh-i2', code: 'IT-0002', name: 'Showroom sofa set', category: 'Furniture', unit: 'set', reorder: 1, product: 'hoabinh-p2', cost: 14000000, active: true },
    { id: 'hoabinh-i3', code: 'IT-0003', name: 'Air-dried oak plank', category: 'Raw material', unit: 'm³', reorder: 3, product: null, cost: 6500000, active: true },
  ],
};

const WAREHOUSES = {
  vvs: [
    { id: 'vvs-w1', code: 'HO', name: 'Head office store', address: 'Ho Chi Minh City', isDefault: true, active: true },
    { id: 'vvs-w2', code: 'DEMO', name: 'Demo room', address: 'Ho Chi Minh City', isDefault: false, active: true },
  ],
  anphu: [
    { id: 'anphu-w1', code: 'KHO1', name: 'Factory warehouse', address: 'Đồng Tháp', isDefault: true, active: true },
    { id: 'anphu-w2', code: 'LANH', name: 'Cold room', address: 'Đồng Tháp', isDefault: false, active: true },
  ],
  hoabinh: [
    { id: 'hoabinh-w1', code: 'SHOW', name: 'Showroom', address: 'Bình Dương', isDefault: true, active: true },
    { id: 'hoabinh-w2', code: 'KHO', name: 'Timber store', address: 'Bình Dương', isDefault: false, active: true },
  ],
};

const OPENING = {
  vvs: [
    R('vvs-m1', 'GR-2026-0001', '2026-10-01', 'vvs-w1', [{ item: 'vvs-i1', qty: 6, cost: 980 }, { item: 'vvs-i2', qty: 10, cost: 65 }]),
    R('vvs-m2', 'GR-2026-0002', '2026-10-01', 'vvs-w2', [{ item: 'vvs-i3', qty: 2, cost: 220 }, { item: 'vvs-i1', qty: 1, cost: 980 }]),
  ],
  anphu: [
    R('anphu-m1', 'GR-2026-0001', '2026-10-01', 'anphu-w1', [{ item: 'anphu-i1', qty: 120, cost: 1250000 }, { item: 'anphu-i2', qty: 90, cost: 2400000 }, { item: 'anphu-i3', qty: 60, cost: 1080000 }, { item: 'anphu-i4', qty: 2000, cost: 9000 }]),
    R('anphu-m2', 'GR-2026-0002', '2026-10-01', 'anphu-w2', [{ item: 'anphu-i1', qty: 30, cost: 1250000 }, { item: 'anphu-i2', qty: 25, cost: 2400000 }]),
  ],
  hoabinh: [
    R('hoabinh-m1', 'GR-2026-0001', '2026-10-01', 'hoabinh-w1', [{ item: 'hoabinh-i1', qty: 3, cost: 9000000 }, { item: 'hoabinh-i2', qty: 2, cost: 14000000 }]),
    R('hoabinh-m2', 'GR-2026-0002', '2026-10-01', 'hoabinh-w2', [{ item: 'hoabinh-i3', qty: 12, cost: 6500000 }, { item: 'hoabinh-i1', qty: 1, cost: 9000000 }]),
  ],
};

// A count taken on 22 Nov that found 6 docks missing: 6 units is over the approval threshold, so it waits for a manager
const PENDING_COUNT = {
  vvs: [{ id: 'vvs-m3', number: 'KC-2026-0001', type: 'adjust', date: '2026-11-22', status: 'pending', warehouse: 'vvs-w1', lines: [{ item: 'vvs-i2', qty: -6, cost: 65 }], partner: '', ref: 'Stock count', note: 'Four docks found on the shelf, six expected', by: 'u-quan' }],
};

/** Everything a fresh organization starts with */
export function seedInventory(tenantId) {
  return {
    warehouses: WAREHOUSES[tenantId] || [],
    items: ITEMS[tenantId] || [],
    moves: [...(PENDING_COUNT[tenantId] || []), ...(OPENING[tenantId] || [])],
    issued: [],
    received: [],
  };
}

/** Next document numbers for a fresh organization (the opening receipts already used the first ones) */
export const COUNTERS = {
  vvs: { 'stock-receipt': 3, 'stock-issue': 1, 'stock-transfer': 1, 'stock-count': 2 },
  anphu: { 'stock-receipt': 3, 'stock-issue': 1, 'stock-transfer': 1, 'stock-count': 1 },
  hoabinh: { 'stock-receipt': 3, 'stock-issue': 1, 'stock-transfer': 1, 'stock-count': 1 },
};
