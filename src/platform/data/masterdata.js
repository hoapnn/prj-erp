// Shared master data seeds per tenant: business settings, document numbering, products, suppliers.
// Customers come from the modules (the CRM contributes its qualified companies through manifest.seed.partners).

export const BUSINESS = {
  vvs: { currency: 'USD', currencies: ['USD', 'VND'], fx: { USD: 25400 }, vat: '10', discountApproval: 15, quoteValidDays: 30 },
  anphu: { currency: 'VND', currencies: ['VND'], fx: {}, vat: '8', discountApproval: 10, quoteValidDays: 15 },
  minhlong: { currency: 'VND', currencies: ['VND', 'USD'], fx: { USD: 25400 }, vat: '8', discountApproval: 10, quoteValidDays: 15 },
  hoabinh: { currency: 'VND', currencies: ['VND'], fx: {}, vat: '10', discountApproval: 20, quoteValidDays: 30 },
};
export const DEFAULT_BUSINESS = { currency: 'VND', currencies: ['VND'], fx: {}, vat: '10', discountApproval: 15, quoteValidDays: 30 };

/** Document numbering: prefix + zero-padded counter. {YYYY} is replaced by the year. */
export const SEQUENCES = {
  partner: { prefix: 'KH-', pad: 4, next: 1 },
  supplier: { prefix: 'NCC-', pad: 4, next: 1 },
  product: { prefix: 'SP-', pad: 4, next: 1 },
  quote: { prefix: 'BG-{YYYY}-', pad: 4, next: 1 },
};
export const formatNumber = (seq, n, year = 2026) => `${seq.prefix.replace('{YYYY}', String(year))}${String(n).padStart(seq.pad, '0')}`;

// [name, unit, price, vat]
const PRODUCTS = {
  vvs: [
    ['ERP platform licence', 'user · month', 20, 'exempt'],
    ['CRM add-on licence', 'user · month', 12, 'exempt'],
    ['Implementation package', 'package', 4000, '10'],
    ['Data migration', 'project', 2500, '10'],
    ['On-site training', 'day', 600, '10'],
    ['Premium support', 'year', 3000, '10'],
    ['Zalo OA & Messenger integration', 'setup', 800, '10'],
  ],
  anphu: [
    ['Dried mango 1 kg', 'carton (10 kg)', 1650000, '8'],
    ['Cashew nuts roasted 500 g', 'carton (20 bags)', 3200000, '8'],
    ['Coconut candy gift box', 'carton (24 boxes)', 1440000, '8'],
    ['Private label packing', 'batch', 12000000, '8'],
  ],
  minhlong: [
    ['FTL trucking HCMC → Hai Phong', 'trip', 18500000, '8'],
    ['LTL consolidation', 'm³', 450000, '8'],
    ['Customs brokerage', 'shipment', 2500000, '8'],
  ],
  hoabinh: [
    ['Oak dining table 6 seats', 'piece', 14500000, '10'],
    ['Showroom sofa set', 'set', 22000000, '10'],
  ],
};

// suppliers already in each directory (customers are added by the CRM)
const SUPPLIERS = {
  vvs: [
    ['Viettel IDC', '0104831030', 'Hà Nội', 'Cloud hosting'],
    ['FPT Telecom', '0101778163', 'Hà Nội', 'Internet & office network'],
    ['Phong Vũ Computer', '0304998358', 'TP. Hồ Chí Minh', 'Laptops & hardware'],
  ],
  anphu: [['Đồng Tháp Fruit Co-op', '1400123456', 'Đồng Tháp', 'Raw mango'], ['Tân Tiến Packaging', '3600123987', 'Đồng Nai', 'Cartons & bags']],
  minhlong: [['Petrolimex Hải Phòng', '0200102340', 'Hải Phòng', 'Fuel']],
  hoabinh: [['Bình Dương Timber', '3700456123', 'TP. Hồ Chí Minh', 'Oak & ash timber']],
};

/** Products, suppliers and counters for a tenant directory (codes assigned in order) */
export function seedMasterData(tenantId, customers = [], counters = {}, extra = {}) {
  const seq = JSON.parse(JSON.stringify({ ...SEQUENCES, ...extra }));
  for (const [k, n] of Object.entries(counters)) if (seq[k]) seq[k].next = Math.max(seq[k].next, n);
  const code = (kind) => formatNumber(seq[kind], seq[kind].next++);
  const products = (PRODUCTS[tenantId] || []).map(([name, unit, price, vat]) => ({ id: `${tenantId}-p${seq.product.next}`, code: code('product'), name, unit, price, vat, currency: (BUSINESS[tenantId] || DEFAULT_BUSINESS).currency, active: true }));
  const suppliers = (SUPPLIERS[tenantId] || []).map(([name, taxCode, province, note]) => ({ id: `${tenantId}-s${seq.supplier.next}`, code: code('supplier'), name, taxCode, roles: ['supplier'], address: { street: '', ward: '', province }, note, createdAt: '2026-01-10', source: 'purchasing' }));
  const partners = [...customers.map((c) => ({ ...c, id: `${tenantId}-k${seq.partner.next}`, code: code('partner'), roles: c.roles || ['customer'] })), ...suppliers];
  return { partners, products, sequences: seq, business: { ...(BUSINESS[tenantId] || DEFAULT_BUSINESS) } };
}
