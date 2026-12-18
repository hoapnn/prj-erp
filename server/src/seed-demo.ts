// Dữ liệu demo cho môi trường dev và cho giao diện chạy trên API (adapter http). Mọi chứng từ đi qua dịch vụ thật
// (cùng quy tắc, đánh số, bút toán TT99 như người dùng thao tác), ngày nghiệp vụ lùi về ngày của từng chứng từ.
//   - tenant 'vvs': khớp đúng dữ liệu mẫu của giao diện (src/modules/sales|finance/data/seed.js): cùng số chứng từ,
//     số tiền, người phụ trách; mã client (external_ref) = id của giao diện (so1, inv1, pay1…)
//   - tenant 'anphu', 'minhlong' (đã có từ seedDemo): thêm vài tháng mua bán, giao hàng, hoá đơn, thu tiền tiếng Việt
import { CONSUMERS } from './consumers';
import { type Ctx, type Db, inTenant } from './db';
import { hashPassword } from './modules/auth/service';
import * as finance from './modules/finance/service';
import * as sales from './modules/sales/service';
import { drainOutbox } from './platform/outbox';

type Level = 'viewer' | 'member' | 'manager' | 'admin';
type Access = Partial<Record<'sales' | 'finance' | 'inventory' | 'procurement' | 'assets' | 'admin', Level>>;

// Mật khẩu chung của mọi người dùng demo. Mặc định công khai trong repo: máy chủ có mạng ngoài phải đặt ERP_DEMO_PASSWORD khi seed (≥ 10 ký tự, có chữ và số).
export const DEMO_PASSWORD = process.env.ERP_DEMO_PASSWORD || 'Demo-VVS-2026';
/** Danh bạ tenant vvs như giao diện (src/platform/data/erp.js USERS), cấp quyền Bán hàng/Tài chính theo vai trò ở đó */
const VVS_USERS: [string, string, Access][] = [
  ['u-minh', 'Nguyễn Hoàng Minh', { sales: 'viewer', finance: 'viewer', inventory: 'viewer', procurement: 'viewer', assets: 'viewer' }],
  ['ava', 'Ava Patel', { admin: 'admin', sales: 'admin', finance: 'viewer', inventory: 'admin', procurement: 'admin', assets: 'admin' }],
  ['marcus', 'Marcus Chen', { sales: 'manager' }],
  ['lena', 'Lena Okafor', { sales: 'member' }],
  ['diego', 'Diego Ruiz', { sales: 'member' }],
  ['u-qanh', 'Phạm Quỳnh Anh', {}],
  ['u-huy', 'Trịnh Gia Huy', {}],
  ['u-khoa', 'Đặng Minh Khoa', {}],
  ['u-linh', 'Ngô Thùy Linh', {}],
  ['u-tuan', 'Đỗ Anh Tuấn', {}],
  ['u-vy', 'Lê Thảo Vy', {}],
  ['u-ngoc', 'Lâm Bảo Ngọc', {}],
  ['u-bao', 'Trần Quốc Bảo', {}],
  ['u-long', 'Vũ Hải Long', {}],
  ['u-nam', 'Hoàng Phúc Nam', {}],
  ['u-mai', 'Lý Tuyết Mai', {}],
  ['u-trang', 'Hoàng Thu Trang', { sales: 'viewer', finance: 'admin', procurement: 'manager', assets: 'manager' }],
  ['u-hieu', 'Phạm Minh Hiếu', { finance: 'member' }],
  ['u-son', 'Mai Hồng Sơn', { finance: 'viewer' }],
  ['u-han', 'Bùi Ngọc Hân', {}],
  ['u-thu', 'Võ Hoài Thu', {}],
  ['u-thinh', 'Phan Đức Thịnh', { sales: 'manager', inventory: 'admin', procurement: 'admin', assets: 'admin' }],
  ['u-quan', 'Đinh Văn Quân', { inventory: 'member', procurement: 'member' }],
];
// [mã client của giao diện, tên, đơn vị, giá USD, thuế]
const VVS_PRODUCTS: [string, string, string, number, string][] = [
  ['vvs-p1', 'ERP platform licence', 'user · month', 20, 'exempt'],
  ['vvs-p2', 'CRM add-on licence', 'user · month', 12, 'exempt'],
  ['vvs-p3', 'Implementation package', 'package', 4000, '10'],
  ['vvs-p4', 'Data migration', 'project', 2500, '10'],
  ['vvs-p5', 'On-site training', 'day', 600, '10'],
  ['vvs-p6', 'Premium support', 'year', 3000, '10'],
  ['vvs-p7', 'Zalo OA & Messenger integration', 'setup', 800, '10'],
];
// khách của vvs: [tên, hạn thanh toán (ngày)]
const VVS_PARTNERS: [string, number][] = [
  ['Northwind Studio', 30], ['Summit Partners', 30], ['Atlas Retail', 30], ['Vertex Labs', 30], ['Harbor Logistics', 15],
  ['Lumen Health', 30], ['Pinecrest Bank', 30], ['Quantum Dynamics', 30], ['Greenfield Foods', 30], ['Orbit Media', 30],
];

/** Dòng đơn/hoá đơn theo mã sản phẩm của giao diện */
type L = [string, number, number?];

/** Một ngữ cảnh làm việc trong tenant: chạy dịch vụ với người dùng và ngày nghiệp vụ cho trước */
export function worker(db: Db, tenantId: string, users: Record<string, string>, access: Record<string, Access>) {
  const ctx = (user: string, today: string): Ctx => ({ tenantId, userId: users[user], access: access[user] as Ctx['access'], today });
  return {
    ctx,
    run: <T>(user: string, today: string, fn: (tx: Parameters<Parameters<typeof inTenant<T>>[2]>[0], c: Ctx) => Promise<T>) => {
      const c = ctx(user, today);
      return inTenant(db, c, (tx) => fn(tx, c));
    },
    drain: (today: string) => drainOutbox(db, CONSUMERS, { today }),
  };
}

/** Tenant 'vvs' khớp dữ liệu mẫu của giao diện (đơn so1–so4, hoá đơn inv1–inv4, phiếu thu pay1–pay3) */
export async function seedVvs(db: Db) {
  const tenantId = (await db.query("SELECT create_tenant('vvs', 'Vạn Vật Số', '2026-01-01', 'USD', '0318765432') AS id")).rows[0].id as string;
  const users: Record<string, string> = {};
  const access: Record<string, Access> = {};
  for (const [code, name, acc] of VVS_USERS) {
    users[code] = (await db.query('INSERT INTO app_user (tenant_id, code, name) VALUES ($1, $2, $3) RETURNING id', [tenantId, code, name])).rows[0].id;
    access[code] = acc;
    for (const [m, role] of Object.entries(acc)) await db.query('SELECT grant_module_level($1, $2, $3, $4)', [tenantId, users[code], m, role]);
  }
  // Đăng nhập thật cho bản demo: mọi người dùng vvs dùng chung một mật khẩu demo (đổi ngay khi dùng thật)
  await db.query('UPDATE app_user SET password_hash = $2, password_changed_at = now() WHERE tenant_id = $1', [tenantId, await hashPassword(DEMO_PASSWORD)]);
  // Hoá đơn điện tử: pháp nhân có địa chỉ và một cấu hình sandbox (mock) để hộp thông báo HĐĐT có dữ liệu
  await db.query('UPDATE legal_entity SET address = $2 WHERE tenant_id = $1', [tenantId, JSON.stringify({ line: '12 Nguyễn Huệ', district: 'Quận 1', province: 'TP. Hồ Chí Minh' })]);
  await db.query("INSERT INTO einvoice_config (tenant_id, provider_id, template_code, series, purpose, is_default) VALUES ($1, 'mock', '1', 'C26TAA', 'sale', true)", [tenantId]);
  const partners: Record<string, string> = {};
  for (const [i, [name, term]] of VVS_PARTNERS.entries()) {
    partners[name] = (await db.query('INSERT INTO partner (tenant_id, code, name, payment_term_days, address) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [tenantId, `KH-${String(i + 1).padStart(4, '0')}`, name, term, JSON.stringify({ province: 'TP. Hồ Chí Minh' })])).rows[0].id;
  }
  const products: Record<string, string> = {};
  for (const [i, [ref, name, unit, price, vat]] of VVS_PRODUCTS.entries()) {
    products[ref] = (await db.query('INSERT INTO product (tenant_id, code, name, unit, unit_price, vat_code, external_ref) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [tenantId, `SP-${String(i + 1).padStart(4, '0')}`, name, unit, price, vat, ref])).rows[0].id;
  }
  for (const [key, prefix] of [['order', 'DH-{YYYY}-'], ['delivery', 'GH-{YYYY}-'], ['stock_move', 'PK-{YYYY}-'], ['purchase_order', 'DM-{YYYY}-'], ['goods_receipt', 'NH-{YYYY}-'], ['vendor_bill', 'HM-{YYYY}-'], ['vendor_payment', 'PC-{YYYY}-'], ['sales_return', 'TH-{YYYY}-'], ['purchase_return', 'TM-{YYYY}-'], ['asset_maintenance', 'BT-{YYYY}-'], ['asset_subscription', 'TB-{YYYY}-'], ['sales_contract', 'HDB-{YYYY}-'], ['service_ticket', 'TK-{YYYY}-'], ['invoice', 'HD-{YYYY}-'], ['receipt', 'PT-{YYYY}-']]) {
    await db.query('INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) VALUES ($1, $2, $3, 4)', [tenantId, key, prefix]);
  }
  const w = worker(db, tenantId, users, access);
  const lines = (ls: L[]) => ls.map(([p, qty, price]) => ({ productId: products[p], qty, ...(price !== undefined ? { unitPrice: price } : {}) }));

  // Đơn bán: [mã client, người phụ trách, khách, liên hệ, cơ hội, ngày đặt, ngày giao dự kiến, dòng, giao ngày (đủ một lần)]
  const orders: [string, string, string, string, string, string, string, L[], string | null, boolean][] = [
    ['so1', 'ava', 'Northwind Studio', 'Hannah Brooks', 'd16', '2026-10-14', '2026-10-20', [['vvs-p1', 600], ['vvs-p3', 1]], '2026-10-20', true],
    ['so2', 'ava', 'Summit Partners', 'Noah Fischer', 'd17', '2026-11-03', '2026-11-06', [['vvs-p1', 1200], ['vvs-p5', 3]], '2026-11-06', true],
    ['so3', 'marcus', 'Atlas Retail', 'Kenji Watanabe', 'd18', '2026-11-18', '2026-11-26', [['vvs-p2', 960], ['vvs-p7', 1], ['vvs-p4', 1]], null, true],
    ['so4', 'marcus', 'Vertex Labs', 'Sofia Rossi', 'd19', '2026-11-21', '2026-12-01', [['vvs-p1', 480], ['vvs-p6', 1]], null, false],
  ];
  const ord: Record<string, { id: string; lines: { id: string; qty: number }[] }> = {};
  for (const [ref, owner, company, contact, deal, date, due, ls, deliveredOn, confirm] of orders) {
    let o = await w.run(owner, date, (tx, c) => sales.createOrder(tx, c, { partnerId: partners[company], externalRef: ref, contactName: contact, dealRef: deal, orderDate: date, deliveryDate: due, lines: lines(ls) }));
    if (confirm) o = await w.run(owner, date, (tx, c) => sales.confirmOrder(tx, c, o.id, o.version));
    ord[ref] = o;
    if (deliveredOn) {
      await w.run(owner, deliveredOn, (tx, c) => sales.deliver(tx, c, o.id, { date: deliveredOn, externalRef: `dv${ref.slice(2)}`, lines: o.lines.map((l: { id: string; qty: number }) => ({ orderLineId: l.id, qty: Number(l.qty) })) }));
      await w.drain(deliveredOn);
    }
  }
  // so4 là nháp nhưng giao diện đã giữ số DH-2026-0004 cho nó (số cấp khi xác nhận sẽ dùng lại số này)
  await db.query("UPDATE sales_order SET number = next_doc_number($1, 'order', 2026), version = version + 1 WHERE id = $2", [tenantId, ord.so4.id]);

  // Hoá đơn: [mã client, từ đơn | khách lập tay, người bán, liên hệ, cơ hội, ngày phát hành, dòng (lập tay)]
  const invoices: [string, string | null, string, string, string, string, string, L[]][] = [
    ['inv1', 'so1', '', '', '', '', '2026-10-21', []],
    ['inv2', 'so2', '', '', '', '', '2026-11-07', []],
    ['inv3', null, 'Harbor Logistics', 'lena', '', 'd20', '2026-10-31', [['vvs-p2', 1500], ['vvs-p4', 1]]],
    ['inv4', null, 'Lumen Health', 'diego', '', 'd21', '2026-10-10', [['vvs-p1', 400], ['vvs-p6', 1]]],
  ];
  const inv: Record<string, string> = {};
  for (const [ref, from, company, owner, contact, deal, issued, ls] of invoices) {
    const draft = await w.run('u-trang', issued, (tx, c) => (from
      ? finance.invoiceFromOrder(tx, c, ord[from].id, { externalRef: ref })
      : finance.createInvoice(tx, c, { partnerId: partners[company], ownerId: users[owner], contactName: contact, dealRef: deal, externalRef: ref, lines: lines(ls) })));
    await w.run('u-trang', issued, (tx, c) => finance.issueInvoice(tx, c, draft.id, draft.version));
    inv[ref] = draft.id;
    await w.drain(issued);
  }
  // Phiếu thu: [mã client, hoá đơn, ngày, số tiền, tham chiếu ngân hàng, người thu]
  const receipts: [string, string, string, number, string, string][] = [
    ['pay1', 'inv1', '2026-11-12', 16400, 'VCB 112-883', 'u-hieu'],
    ['pay2', 'inv4', '2026-11-05', 5000, 'TCB 77-4410', 'u-hieu'],
    ['pay3', 'inv2', '2026-11-20', 13000, 'ACB 90-1023', 'u-trang'],
  ];
  for (const [ref, invRef, date, amount, bankRef, by] of receipts) {
    await w.run(by, date, (tx, c) => finance.recordReceipt(tx, c, { invoiceId: inv[invRef], amount, date, method: 'bank', ref: bankRef, externalRef: ref }));
    await w.drain(date);
  }
  return { id: tenantId, users, partners, products };
}

/** Bộ sinh số giả ngẫu nhiên cố định (cùng dữ liệu mỗi lần nạp) */
function prng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Khách và hàng thêm cho hai tenant tiếng Việt (mã nối tiếp dữ liệu seedDemo)
const VN = {
  anphu: {
    partners: [
      ['Công ty TNHH Bách Hóa Xanh', '0310471746', 'TP. Hồ Chí Minh', 30], ['Công ty CP Thực phẩm Sài Gòn Co.op', '0301175691', 'TP. Hồ Chí Minh', 45],
      ['Công ty TNHH GS25 Việt Nam', '0315284616', 'TP. Hồ Chí Minh', 30], ['Công ty CP Đầu tư Thế Giới Di Động', '0303217354', 'TP. Hồ Chí Minh', 30],
      ['Công ty TNHH Nông sản Mekong', '1801234567', 'Cần Thơ', 15], ['Hộ kinh doanh Trần Văn Lộc', null, 'Bình Dương', 0],
      ['Công ty CP Thương mại Hà Nội Xanh', '0108765432', 'Hà Nội', 30], ['Công ty TNHH Xuất nhập khẩu Phú Gia', '0312223334', 'TP. Hồ Chí Minh', 60],
    ],
    products: [
      ['SP-004', 'Xoài sấy dẻo 1 kg', 'Thùng 10 kg', 1650000, '8'], ['SP-005', 'Hạt điều rang muối 500 g', 'Thùng 20 túi', 3200000, '8'],
      ['SP-006', 'Kẹo dừa hộp quà', 'Thùng 24 hộp', 1440000, '8'], ['SP-007', 'Đóng gói nhãn riêng', 'Lô', 12000000, '10'],
      ['SP-008', 'Vận chuyển nội thành', 'Chuyến', 450000, '8'],
    ],
    sales: ['u-sales', 'u-owner'],
  },
  minhlong: {
    partners: [
      ['Công ty CP Logistics Cảng Hải Phòng', '0200111222', 'Hải Phòng', 30], ['Công ty TNHH Điện tử Samsung HCMC CE Complex', '0313056230', 'TP. Hồ Chí Minh', 45],
      ['Công ty CP May Việt Tiến', '0300401524', 'TP. Hồ Chí Minh', 30], ['Công ty TNHH Gỗ Bình Dương', '3700456123', 'Bình Dương', 15],
      ['Công ty CP Thép Hòa Phát Dung Quất', '4300787980', 'Quảng Ngãi', 30],
    ],
    products: [
      ['SP-004', 'Vận tải nguyên chuyến TP.HCM → Hải Phòng', 'Chuyến', 18500000, '8'], ['SP-005', 'Gom hàng lẻ (LCL)', 'm³', 450000, '8'],
      ['SP-006', 'Khai báo hải quan', 'Lô hàng', 2500000, '8'], ['SP-007', 'Lưu kho', 'Pallet · tháng', 350000, '10'],
    ],
    sales: ['u-sales', 'u-owner'],
  },
} as const;

/**
 * Ba tháng mua bán cho 'anphu' và 'minhlong' (tenant VND của seedDemo): đơn nháp, đang giao, đã giao, hoá đơn đã thu đủ,
 * thu một phần, quá hạn; mỗi phát hành/thu tiền sinh bút toán TT99 (131/511/3331, 112/131).
 */
export async function seedVietnam(db: Db, ids: Record<string, { id: string; users: Record<string, string> }>, today = '2026-11-23') {
  const DEMO_ACCESS: Record<string, Access> = {
    'u-owner': { sales: 'admin', finance: 'admin' }, 'u-sales': { sales: 'member', finance: 'viewer' }, 'u-acct': { sales: 'viewer', finance: 'manager' },
    'u-cashier': { finance: 'member' }, 'u-view': { sales: 'viewer', finance: 'viewer' },
  };
  const out: Record<string, { orders: number; invoices: number; receipts: number }> = {};
  for (const [code, data] of Object.entries(VN)) {
    const t = ids[code];
    if (!t) continue;
    const rnd = prng(code === 'anphu' ? 7 : 11);
    const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
    for (const [name, tax, province, term] of data.partners) {
      await db.query('INSERT INTO partner (tenant_id, code, name, tax_code, address, payment_term_days) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
        [t.id, `KH-${String(100 + data.partners.findIndex((p) => p[0] === name)).padStart(4, '0')}`, name, tax, JSON.stringify({ province }), term]);
    }
    for (const [pc, name, unit, price, vat] of data.products) {
      await db.query('INSERT INTO product (tenant_id, code, name, unit, unit_price, vat_code) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING', [t.id, pc, name, unit, price, vat]);
    }
    const partnerIds = (await db.query("SELECT id FROM partner WHERE tenant_id = $1 AND code LIKE 'KH-01%' ORDER BY code", [t.id])).rows.map((r) => r.id as string);
    const productIds = (await db.query("SELECT id FROM product WHERE tenant_id = $1 AND code >= 'SP-004' ORDER BY code", [t.id])).rows.map((r) => r.id as string);
    const w = worker(db, t.id, t.users, DEMO_ACCESS);
    const n = { orders: 0, invoices: 0, receipts: 0 };
    // 14 đơn trải từ đầu tháng 9 đến gần hôm nay
    for (let i = 0; i < 14; i++) {
      const date = addDays('2026-09-02', i * 6 + Math.floor(rnd() * 4));
      if (date > today) break;
      const owner = pick(data.sales);
      const ls = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => ({ productId: pick(productIds), qty: 1 + Math.floor(rnd() * 12) }));
      const uniq = ls.filter((l, k) => ls.findIndex((x) => x.productId === l.productId) === k);
      let o = await w.run(owner, date, (tx, c) => sales.createOrder(tx, c, { partnerId: pick(partnerIds), orderDate: date, deliveryDate: addDays(date, 5), contactName: pick(['Chị Lan', 'Anh Tuấn', 'Chị Hương', 'Anh Phong', 'Chị Ngọc']), lines: uniq }));
      n.orders++;
      const fate = rnd();
      if (i === 13 || fate < 0.08) continue; // còn nháp
      o = await w.run(owner, date, (tx, c) => sales.confirmOrder(tx, c, o.id, o.version));
      const shipDay = addDays(date, 2 + Math.floor(rnd() * 4));
      if (shipDay > today || fate < 0.16) continue; // đã xác nhận, chưa giao
      if (fate < 0.24 && o.lines.length > 1) {
        // giao một phần, chờ đợt sau
        await w.run(owner, shipDay, (tx, c) => sales.deliver(tx, c, o.id, { date: shipDay, lines: [{ orderLineId: o.lines[0].id, qty: Number(o.lines[0].qty) }] }));
        continue;
      }
      await w.run(owner, shipDay, (tx, c) => sales.deliver(tx, c, o.id, { date: shipDay, lines: o.lines.map((l: { id: string; qty: number }) => ({ orderLineId: l.id, qty: Number(l.qty) })) }));
      await w.drain(shipDay);
      const invDay = addDays(shipDay, 1);
      if (invDay > today || fate > 0.92) continue; // đã giao, chờ lập hoá đơn
      const d = await w.run('u-acct', invDay, (tx, c) => finance.invoiceFromOrder(tx, c, o.id));
      const issued = await w.run('u-acct', invDay, (tx, c) => finance.issueInvoice(tx, c, d.id, d.version));
      n.invoices++;
      await w.drain(invDay);
      // thu tiền: đủ, một phần, hoặc chưa thu (có cái quá hạn)
      const payDay = addDays(invDay, 5 + Math.floor(rnd() * 25));
      if (payDay > today) continue;
      const pay = rnd();
      if (pay < 0.3) continue;
      const amount = pay < 0.5 ? Math.round(Number(issued.total) * 0.4) : Number(issued.total);
      await w.run(pick(['u-cashier', 'u-acct']), payDay, (tx, c) => finance.recordReceipt(tx, c, { invoiceId: issued.id, amount, date: payDay, method: pick(['bank', 'bank', 'cash']), ref: `FT26${String(Math.floor(rnd() * 1e8)).padStart(8, '0')}` }));
      n.receipts++;
      await w.drain(payDay);
    }
    out[code] = n;
  }
  return out;
}

const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi'];
const MID = ['Thị Lan', 'Văn Tuấn', 'Minh Hạnh', 'Quốc Bảo', 'Thu Hà', 'Hoài Nam', 'Ngọc Mai', 'Đức Phong'];
const TITLES = ['Kế toán trưởng', 'Trưởng phòng mua hàng', 'Giám đốc', 'Nhân viên kế toán', 'Thủ kho'];
const BANKS: [string, string][] = [['Vietcombank', 'Chi nhánh TP.HCM'], ['Techcombank', 'Chi nhánh Hà Nội'], ['BIDV', 'Chi nhánh Bình Dương'], ['ACB', 'Chi nhánh Sài Gòn']];
const CITIES: Record<string, [string, string]> = { 'TP. Hồ Chí Minh': ['Quận 1', 'Bến Nghé'], 'Hà Nội': ['Quận Hoàn Kiếm', 'Tràng Tiền'], 'Đà Nẵng': ['Quận Hải Châu', 'Thạch Thang'], 'Bình Dương': ['TP. Thủ Dầu Một', 'Phú Cường'] };

/**
 * Hồ sơ đối tác cho mọi tenant (0013): 1–3 người liên hệ (một người chính), địa chỉ xuất hoá đơn + giao hàng (+ văn phòng),
 * tài khoản ngân hàng cho đối tác có MST. Dữ liệu cố định theo thứ tự mã nên mỗi lần nạp giống nhau.
 */
export async function seedPartnerDetails(db: Db) {
  const rows = (await db.query('SELECT tenant_id, id, code, name, tax_code, address FROM partner ORDER BY tenant_id, code')).rows as { tenant_id: string; id: string; code: string; name: string; tax_code: string | null; address: { province?: string } }[];
  let n = 0;
  for (const [i, p] of rows.entries()) {
    const province = p.address?.province || 'TP. Hồ Chí Minh';
    const [district, ward] = CITIES[province] ?? ['', ''];
    const slug = p.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/(công ty|cong ty|tnhh|cp|co|hộ kinh doanh|ho kinh doanh)\b/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 14) || 'khach';
    const contacts = p.tax_code ? 1 + (i % 3) : 1;
    for (let c = 0; c < contacts; c++) {
      const name = `${LAST[(i + c) % LAST.length]} ${MID[(i * 3 + c) % MID.length]}`;
      await db.query('INSERT INTO partner_contact (tenant_id, partner_id, name, title, email, phone, is_primary) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [p.tenant_id, p.id, name, p.tax_code ? TITLES[(i + c) % TITLES.length] : '', `lienhe${c + 1}@${slug}.vn`, `09${String(10000000 + ((i * 7919 + c * 104729) % 90000000)).slice(0, 8)}`, c === 0]);
    }
    const line = `${10 + ((i * 13) % 190)} ${['Nguyễn Huệ', 'Lê Lợi', 'Trần Hưng Đạo', 'Hai Bà Trưng', 'Điện Biên Phủ'][i % 5]}`;
    await db.query(`INSERT INTO partner_address (tenant_id, partner_id, kind, line, ward, district, province, is_default) VALUES ($1, $2, 'billing', $3, $4, $5, $6, true)`, [p.tenant_id, p.id, line, ward, district, province]);
    await db.query(`INSERT INTO partner_address (tenant_id, partner_id, kind, label, line, district, province, is_default) VALUES ($1, $2, 'shipping', 'Kho giao hàng', $3, $4, $5, true)`, [p.tenant_id, p.id, `Kho ${100 + i}, KCN ${province.replace('TP. ', '')}`, district, province]);
    if (p.tax_code) {
      const [bank, branch] = BANKS[i % BANKS.length];
      await db.query('INSERT INTO partner_bank_account (tenant_id, partner_id, bank_name, account_no, account_name, branch, is_default) VALUES ($1, $2, $3, $4, $5, $6, true)',
        [p.tenant_id, p.id, bank, `00${71000000 + i * 4231}`, p.name.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/Đ/g, 'D'), branch]);
    }
    await db.query('UPDATE partner SET address = $2, phone = $3, version = version + 1 WHERE id = $1', [p.id, JSON.stringify({ line, ward, district, province }), `028 38${String(100000 + i * 137).slice(0, 6)}`]);
    n++;
  }
  return n;
}

/**
 * Danh mục hàng hoá cho mọi tenant (0014): cây nhóm hàng, mã vạch, quy đổi đơn vị, nhóm đối tác và bảng giá theo bậc số lượng.
 * Chạy sau seedPartnerDetails; thứ tự theo mã nên mỗi lần nạp giống nhau. Trả về số hàng đã gắn nhóm.
 */
export async function seedProductCatalog(db: Db) {
  const tenants = (await db.query('SELECT id, currency FROM tenant ORDER BY code')).rows as { id: string; currency: string }[];
  let n = 0;
  for (const t of tenants) {
    const cat = async (code: string, name: string, parent: string | null) =>
      (await db.query('INSERT INTO product_category (tenant_id, code, name, parent_id) VALUES ($1, $2, $3, $4) RETURNING id', [t.id, code, name, parent])).rows[0].id as string;
    // tenant chưa có hàng vật lý nào (vvs bán licence và dịch vụ): thêm vài mặt hàng thiết bị cho phần kho
    if (!(await db.query("SELECT 1 FROM product WHERE tenant_id = $1 AND unit !~* '(month|package|project|setup|day|year|tháng|gói|dự án|ngày|năm|giờ)'", [t.id])).rowCount) {
      for (const [code, name, unit, price] of [['TB-0001', 'Industrial IoT gateway', 'unit', 320], ['TB-0002', 'Wireless sensor kit', 'kit', 145], ['TB-0003', 'Edge router', 'unit', 210]] as const) {
        await db.query("INSERT INTO product (tenant_id, code, name, unit, unit_price, vat_code) VALUES ($1, $2, $3, $4, $5, '10') ON CONFLICT DO NOTHING", [t.id, code, name, unit, price]);
      }
    }
    const goods = await cat('HH', 'Hàng hoá', null);
    const services = await cat('DV', 'Dịch vụ', null);
    const groups = [await cat('HH-TB', 'Thiết bị', goods), await cat('HH-VT', 'Vật tư, phụ kiện', goods), await cat('DV-TK', 'Triển khai, tư vấn', services), await cat('DV-BT', 'Bảo trì, hỗ trợ', services)];
    const products = (await db.query('SELECT id, code, name, unit, unit_price FROM product WHERE tenant_id = $1 ORDER BY code', [t.id])).rows as { id: string; code: string; name: string; unit: string; unit_price: number }[];
    const decimals = t.currency === 'VND' ? 0 : 2;
    const rnd = (x: number) => Number(x.toFixed(decimals));
    for (const [i, p] of products.entries()) {
      const service = /dịch vụ|triển khai|tư vấn|bảo trì|hỗ trợ|cài đặt|đào tạo|service|support|implementation|consult|training|maintenance|licen[cs]e|integration|migration/i.test(p.name) || /(month|package|project|setup|day|year|tháng|gói|dự án|ngày|năm|giờ)/i.test(p.unit);
      const category = service ? groups[2 + (i % 2)] : groups[i % 2];
      const barcode = service ? null : `893${String(1000000000 + i * 7919 + t.id.charCodeAt(0) * 13).slice(0, 10)}`;
      await db.query(`UPDATE product SET kind = $2, category_id = $3, barcode = $4, version = version + 1, updated_at = now(),
        description = $5 WHERE id = $1`, [p.id, service ? 'service' : 'goods', category, barcode, service ? 'Dịch vụ tính theo gói hoặc giờ công' : `Hàng chính hãng, bảo hành theo nhà sản xuất (${p.unit || 'cái'})`]);
      if (!service && p.unit) {
        await db.query('INSERT INTO uom_conversion (tenant_id, product_id, unit, factor) VALUES ($1, $2, $3, $4)', [t.id, p.id, i % 2 ? 'thùng' : 'hộp', i % 2 ? 12 : 6]);
      }
      n++;
    }
    const mk = async (code: string, name: string, def: boolean) =>
      (await db.query('INSERT INTO price_list (tenant_id, code, name, currency, valid_from, is_default) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id', [t.id, code, name, t.currency, '2026-01-01', def])).rows[0].id as string;
    const retail = await mk('BG-LE', 'Bảng giá bán lẻ', true);
    const dealer = await mk('BG-DL', 'Bảng giá đại lý', false);
    for (const p of products) {
      await db.query('INSERT INTO price_list_item (tenant_id, price_list_id, product_id, min_qty, unit_price) VALUES ($1, $2, $3, 1, $4)', [t.id, retail, p.id, rnd(Number(p.unit_price) * 1.05)]);
      for (const [minQty, f] of [[1, 0.92], [10, 0.88], [50, 0.82]] as const) {
        await db.query('INSERT INTO price_list_item (tenant_id, price_list_id, product_id, min_qty, unit_price) VALUES ($1, $2, $3, $4, $5)', [t.id, dealer, p.id, minQty, rnd(Number(p.unit_price) * f)]);
      }
    }
    const gDealer = (await db.query('INSERT INTO partner_group (tenant_id, code, name, price_list_id) VALUES ($1, $2, $3, $4) RETURNING id', [t.id, 'NH-DL', 'Đại lý', dealer])).rows[0].id as string;
    const gCorp = (await db.query('INSERT INTO partner_group (tenant_id, code, name) VALUES ($1, $2, $3) RETURNING id', [t.id, 'NH-DN', 'Doanh nghiệp'])).rows[0].id as string;
    const customers = (await db.query(`SELECT id FROM partner WHERE tenant_id = $1 AND 'customer' = ANY(roles) ORDER BY code`, [t.id])).rows as { id: string }[];
    for (const [i, c] of customers.entries()) {
      // 1/4 khách thuộc nhóm đại lý (giá bậc thang), còn lại thuộc nhóm doanh nghiệp (giá mặc định)
      await db.query('UPDATE partner SET group_id = $2, version = version + 1, updated_at = now() WHERE id = $1', [c.id, i % 4 === 0 ? gDealer : gCorp]);
    }
  }
  return n;
}

/**
 * Kho và tồn đầu kỳ cho mọi tenant (0015): hai kho, phiếu nhập tồn đầu ngày 02/01, một phiếu chuyển kho giữa hai kho.
 * Ghi thẳng bằng SQL (chạy với quyền chủ CSDL); trigger vẫn kiểm và cộng số dư. Giá vốn nhập = 70% giá niêm yết.
 */
export async function seedStock(db: Db) {
  const tenants = (await db.query('SELECT id, currency FROM tenant ORDER BY code')).rows as { id: string; currency: string }[];
  let n = 0;
  for (const t of tenants) {
    const prec = t.currency === 'VND' ? 0 : 2;
    const wh = async (code: string, name: string, address: string, def: boolean) =>
      (await db.query('INSERT INTO warehouse (tenant_id, code, name, address, is_default) VALUES ($1, $2, $3, $4, $5) RETURNING id', [t.id, code, name, address, def])).rows[0].id as string;
    const w1 = await wh('KHO-01', 'Kho trung tâm', 'KCN Tân Bình, TP. Hồ Chí Minh', true);
    const w2 = await wh('KHO-02', 'Kho chi nhánh Hà Nội', 'KCN Thăng Long, Hà Nội', false);
    const goods = (await db.query("SELECT id, unit_price FROM product WHERE tenant_id = $1 AND kind = 'goods' ORDER BY code", [t.id])).rows as { id: string; unit_price: number }[];
    const move = async (kind: string, wid: string, to: string | null, reason: string) => {
      const number = (await db.query("SELECT next_doc_number($1, 'stock_move', 2026, NULL) AS n", [t.id])).rows[0].n as string;
      return (await db.query('INSERT INTO stock_move (tenant_id, number, kind, move_date, warehouse_id, to_warehouse_id, reason) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id', [t.id, number, kind, '2026-01-02', wid, to, reason])).rows[0].id as string;
    };
    const line = (moveId: string, no: number, product: string, qty: number, value: number) =>
      db.query('INSERT INTO stock_move_line (tenant_id, move_id, line_no, product_id, qty, unit_cost, value) VALUES ($1, $2, $3, $4, $5, $6, $7)', [t.id, moveId, no, product, qty, Math.round((value / qty) * 10000) / 10000, value]);
    const led = (moveId: string, no: number, w: string, product: string, qty: number, value: number) =>
      db.query('INSERT INTO stock_ledger (tenant_id, move_id, line_no, warehouse_id, product_id, qty_delta, value_delta) VALUES ($1, $2, $3, $4, $5, $6, $7)', [t.id, moveId, no, w, product, qty, value]);
    const open1 = await move('receipt', w1, null, 'Tồn đầu kỳ');
    const open2 = await move('receipt', w2, null, 'Tồn đầu kỳ');
    let a = 0;
    let b = 0;
    const opening: { id: string; qty: number; value: number }[] = [];
    for (const [i, p] of goods.entries()) {
      const qty = 20 + ((i * 37) % 80);
      const value = Number((qty * Number(p.unit_price) * 0.7).toFixed(prec));
      await line(open1, ++a, p.id, qty, value);
      await led(open1, a, w1, p.id, qty, value);
      opening.push({ id: p.id, qty, value });
      if (i % 2 === 0) {
        const q2 = 5 + ((i * 11) % 25);
        const v2 = Number((q2 * Number(p.unit_price) * 0.72).toFixed(prec));
        await line(open2, ++b, p.id, q2, v2);
        await led(open2, b, w2, p.id, q2, v2);
      }
      n++;
    }
    // chuyển 5 đơn vị của ba hàng đầu từ kho trung tâm sang kho chi nhánh, theo giá bình quân của kho đi
    const tr = await move('transfer', w1, w2, 'Bổ sung hàng cho chi nhánh');
    for (const [k, o] of opening.slice(0, 3).entries()) {
      const v = Number(((o.value * 5) / o.qty).toFixed(prec));
      await line(tr, k + 1, o.id, 5, v);
      await led(tr, k + 1, w1, o.id, -5, -v);
      await led(tr, k + 1, w2, o.id, 5, v);
    }
  }
  return n;
}

/** Mua hàng và tài sản mẫu (0018, 0019): một nhà cung cấp, hạn mức duyệt, nhóm tài sản và vài tài sản đang khấu hao */
export async function seedPurchasingAssets(db: Db) {
  const tenants = (await db.query('SELECT id, currency FROM tenant ORDER BY code')).rows as { id: string; currency: string }[];
  for (const t of tenants) {
    const vnd = t.currency === 'VND';
    await db.query('UPDATE business_settings SET po_approval_limit = $2, version = version + 1 WHERE tenant_id = $1', [t.id, vnd ? 20000000 : 1000]);
    await db.query(
      "INSERT INTO partner (tenant_id, code, name, tax_code, roles, payment_term_days) VALUES ($1, 'NCC-01', 'Công ty TNHH Linh kiện Việt', '0301234567', ARRAY['supplier'], 30)", [t.id]);
    const cat = async (code: string, name: string, kind: string, account: string, months: number) =>
      (await db.query('INSERT INTO asset_category (tenant_id, code, name, kind, asset_account, default_months) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id', [t.id, code, name, kind, account, months])).rows[0].id as string;
    const fixed = await cat('TB', 'Thiết bị văn phòng', 'fixed', '211', 36);
    const tool = await cat('CC', 'Công cụ dụng cụ', 'tool', '242', 12);
    const asset = (code: string, name: string, c: string, kind: string, account: string, cost: number, months: number) =>
      db.query(
        `INSERT INTO fixed_asset (tenant_id, code, name, category_id, kind, asset_account, cost, acquired_on, start_period, months) VALUES ($1, $2, $3, $4, $5, $6, $7, '2026-10-12', '2026-11', $8)`,
        [t.id, code, name, c, kind, account, cost, months]);
    await asset('TS-0001', 'Máy chủ Dell PowerEdge', fixed, 'fixed', '211', vnd ? 72000000 : 3000, 36);
    await asset('TS-0002', 'Laptop lập trình', fixed, 'fixed', '211', vnd ? 36000000 : 1500, 36);
    await asset('CC-0001', 'Bộ dụng cụ lắp đặt', tool, 'tool', '242', vnd ? 12000000 : 500, 12);
  }
}
