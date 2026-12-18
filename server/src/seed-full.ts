// Dữ liệu demo ĐẦY ĐỦ cho tenant 'anphu' (VND, TT99): chạy sau seedDemo/seedVietnam/... (npm run seed gọi tự động).
// Mọi chứng từ đi qua dịch vụ thật (cùng quy tắc, đánh số, bút toán như người dùng thao tác); ngày nghiệp vụ lùi theo từng bước.
// Phủ: tổ chức (chi nhánh, phòng ban, quy tắc duyệt), tỷ giá, ngân hàng + đối soát, Mua hàng (đơn nháp → chờ duyệt → nhận một phần →
// hoá đơn → trả tiền → trả hàng NCC), trả hàng bán + ghi giảm, hợp đồng định kỳ, phiếu hỗ trợ, bảo trì + thuê bao tài sản, bút toán tay.
import { createHash } from 'node:crypto';
import { CONSUMERS } from './consumers';
import { type Db } from './db';
import * as assets from './modules/assets/service';
import * as maintenance from './modules/assets/maintenance';
import * as subscription from './modules/assets/subscription';
import * as accounting from './modules/finance/accounting';
import * as approvals from './modules/finance/approvals';
import * as bank from './modules/finance/bank';
import * as einvoice from './modules/finance/einvoice';
import * as finance from './modules/finance/service';
import * as treasury from './modules/finance/treasury';
import * as purchaseReturns from './modules/purchasing/returns';
import * as purchasing from './modules/purchasing/service';
import * as contracts from './modules/sales/contracts';
import * as salesReturns from './modules/sales/returns';
import * as tickets from './modules/sales/tickets';
import { createMockAdapter } from '../../src/platform/einvoice/index.js';
import { worker } from './seed-demo';
import { drainOutbox } from './platform/outbox';

type Level = 'viewer' | 'member' | 'manager' | 'admin';
type Access = Partial<Record<'sales' | 'finance' | 'inventory' | 'procurement' | 'assets' | 'admin', Level>>;
const ACCESS: Record<string, Access> = {
  'u-owner': { admin: 'admin', sales: 'admin', finance: 'admin', inventory: 'admin', procurement: 'admin', assets: 'admin' },
  'u-sales': { sales: 'member', finance: 'viewer', inventory: 'member', procurement: 'member', assets: 'member' },
  'u-acct': { sales: 'manager', finance: 'manager', inventory: 'viewer', procurement: 'manager', assets: 'manager' },
  'u-cashier': { finance: 'member' },
  'u-view': { sales: 'viewer', finance: 'viewer', inventory: 'viewer', procurement: 'viewer' },
};
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function seedFull(db: Db, code = 'anphu') {
  const t = (await db.query('SELECT id FROM tenant WHERE code = $1', [code])).rows[0];
  if (!t) return null;
  const tenantId = t.id as string;
  const users = Object.fromEntries((await db.query('SELECT code, id FROM app_user WHERE tenant_id = $1', [tenantId])).rows.map((r) => [r.code, r.id])) as Record<string, string>;
  const w = worker(db, tenantId, users, ACCESS);
  const one = async (sql: string, args: unknown[] = []) => (await db.query(sql, args)).rows[0];
  const partnerBy = async (c: string) => (await one('SELECT id FROM partner WHERE tenant_id = $1 AND code = $2', [tenantId, c])).id as string;
  const productBy = async (c: string) => (await one('SELECT id FROM product WHERE tenant_id = $1 AND code = $2', [tenantId, c])).id as string;
  const out: Record<string, number> = {};
  const count = (k: string, n = 1) => { out[k] = (out[k] ?? 0) + n; };

  // ── 1. Tổ chức: chi nhánh Hà Nội, phòng ban, quy tắc duyệt ──
  const le = await one('SELECT id FROM legal_entity WHERE tenant_id = $1 AND is_default', [tenantId]);
  // hoá đơn điện tử cần MST và địa chỉ người bán
  await db.query('UPDATE legal_entity SET tax_code = $2, address = $3 WHERE id = $1', [le.id, '0312889944', JSON.stringify({ line: '88 Điện Biên Phủ', district: 'Quận Bình Thạnh', province: 'TP. Hồ Chí Minh' })]);
  await w.run('u-owner', '2026-01-05', (tx, c) => treasury.createBranch(tx, c, { legalEntityId: le.id, code: 'HN', name: 'Chi nhánh Hà Nội', address: { line: '25 Láng Hạ', district: 'Quận Đống Đa', province: 'Hà Nội' } }));
  const dept = async (c: string, name: string, head: string) => (await one('INSERT INTO department (tenant_id, code, name, head_id) VALUES ($1, $2, $3, $4) RETURNING id', [tenantId, c, name, users[head]])).id as string;
  const deptIds = { kd: await dept('KD', 'Kinh doanh', 'u-sales'), kt: await dept('KT', 'Kế toán', 'u-acct'), kho: await dept('KHO', 'Kho vận', 'u-owner'), mh: await dept('MH', 'Mua hàng', 'u-acct') };
  for (const [u, d] of [['u-sales', 'kd'], ['u-acct', 'kt'], ['u-cashier', 'kt'], ['u-owner', 'kho'], ['u-view', 'mh']] as const) {
    await db.query('INSERT INTO user_department (tenant_id, user_id, department_id, is_primary) VALUES ($1, $2, $3, true)', [tenantId, users[u], deptIds[d]]);
  }
  await w.run('u-owner', '2026-01-05', (tx, c) => approvals.createRule(tx, c, { docType: 'invoice_void', name: 'Huỷ hoá đơn cần giám đốc duyệt', minAmount: 0, steps: [{ kind: 'user', ref: users['u-owner'] }] }));
  count('org', 6);

  // ── 2. Tỷ giá tham khảo (nhập tay có lý do) ──
  for (const [d, buy, sell] of [['2026-11-20', 25180, 25480], ['2026-11-21', 25190, 25490], ['2026-11-22', 25200, 25500]] as const) {
    await w.run('u-acct', d, (tx, c) => treasury.addManualFxRate(tx, c, { currency: 'USD', date: d, kind: 'buy_transfer', rate: buy, reason: 'Demo: theo bảng giá VCB' }));
    await w.run('u-acct', d, (tx, c) => treasury.addManualFxRate(tx, c, { currency: 'USD', date: d, kind: 'sell', rate: sell, reason: 'Demo: theo bảng giá VCB' }));
    count('fx', 2);
  }

  // ── 3. Hoá đơn điện tử (sandbox mock): các hoá đơn phát hành từ đây được xếp hàng gửi ──
  await db.query("INSERT INTO einvoice_config (tenant_id, provider_id, template_code, series, purpose, is_default) VALUES ($1, 'mock', '1', 'C26TAA', 'sale', true)", [tenantId]);

  // ── 4. Mua hàng ──
  const ncc = await partnerBy('NCC-01');
  const kho = (await one("SELECT id FROM warehouse WHERE tenant_id = $1 AND code = 'KHO-01'", [tenantId])).id as string;
  const [xoai, dieu, keo, server] = await Promise.all([productBy('SP-004'), productBy('SP-005'), productBy('SP-006'), productBy('SP-003')]);
  // (a) đơn mua đầy đủ vòng đời: gửi duyệt → duyệt → gửi NCC → nhận → hoá đơn → trả tiền
  const po1 = await w.run('u-sales', '2026-10-05', (tx, c) => purchasing.createOrder(tx, c, { partnerId: ncc, orderDate: '2026-10-05', expectedDate: '2026-10-10', warehouseId: kho, note: 'Nhập xoài sấy đợt tháng 10', lines: [{ productId: xoai, qty: 40, unitPrice: 1100000, vatCode: '8' }] }));
  let p = await w.run('u-sales', '2026-10-05', (tx, c) => purchasing.submitOrder(tx, c, po1.id, po1.version));
  if (p.status === 'pending') p = await w.run('u-acct', '2026-10-05', (tx, c) => purchasing.decideOrder(tx, c, po1.id, { approve: true, note: 'Đồng ý', version: p.version }));
  p = await w.run('u-sales', '2026-10-06', (tx, c) => purchasing.sendOrder(tx, c, po1.id, p.version));
  await w.run('u-sales', '2026-10-10', (tx, c) => purchasing.receive(tx, c, po1.id, { date: '2026-10-10', warehouseId: kho, lines: [{ lineNo: 1, qty: 40 }] }));
  const bill1 = await w.run('u-acct', '2026-10-12', (tx, c) => purchasing.recordBill(tx, c, po1.id, { vendorInvoice: 'AA/26E-0101', date: '2026-10-12', dueDate: '2026-11-11', lines: [{ lineNo: 1, qty: 40 }] }));
  // trả hàng NCC trước khi trả tiền: 3 thùng lỗi (giảm công nợ), rồi trả phần còn lại
  const ret = await w.run('u-acct', '2026-10-20', (tx, c) => purchaseReturns.createPurchaseReturn(tx, c, { billId: bill1.id, warehouseId: kho, date: '2026-10-20', reason: 'Thùng móp, hàng lỗi bao bì', lines: [{ billLineNo: 1, qty: 3 }] }));
  const left = Number(bill1.total) - Number(ret.total);
  await w.run('u-acct', '2026-11-10', (tx, c) => purchasing.pay(tx, c, bill1.id, { amount: left, method: 'bank', date: '2026-11-10', note: 'Chuyển khoản VCB' }));
  // (b) đơn lớn cần duyệt, nhận một phần, hoá đơn một phần, còn nợ
  const po2 = await w.run('u-sales', '2026-10-20', (tx, c) => purchasing.createOrder(tx, c, { partnerId: ncc, orderDate: '2026-10-20', expectedDate: '2026-11-05', warehouseId: kho, note: 'Hạt điều và kẹo dừa cho mùa Tết', lines: [{ productId: dieu, qty: 60, unitPrice: 2300000, vatCode: '8' }, { productId: keo, qty: 50, unitPrice: 980000, vatCode: '8' }] }));
  p = await w.run('u-sales', '2026-10-20', (tx, c) => purchasing.submitOrder(tx, c, po2.id, po2.version));
  p = await w.run('u-acct', '2026-10-21', (tx, c) => purchasing.decideOrder(tx, c, po2.id, { approve: true, note: 'Duyệt theo kế hoạch Tết', version: p.version }));
  p = await w.run('u-sales', '2026-10-22', (tx, c) => purchasing.sendOrder(tx, c, po2.id, p.version));
  await w.run('u-sales', '2026-11-05', (tx, c) => purchasing.receive(tx, c, po2.id, { date: '2026-11-05', warehouseId: kho, lines: [{ lineNo: 1, qty: 40 }, { lineNo: 2, qty: 50 }] }));
  await w.run('u-acct', '2026-11-08', (tx, c) => purchasing.recordBill(tx, c, po2.id, { vendorInvoice: 'AA/26E-0145', date: '2026-11-08', dueDate: '2026-12-08', lines: [{ lineNo: 1, qty: 40 }, { lineNo: 2, qty: 50 }] }));
  // (c) đơn chờ duyệt (người duyệt thấy trong hộp việc), (d) đơn nháp
  const po3 = await w.run('u-sales', '2026-11-18', (tx, c) => purchasing.createOrder(tx, c, { partnerId: ncc, orderDate: '2026-11-18', expectedDate: '2026-12-02', warehouseId: kho, note: 'Máy chủ cho chi nhánh Hà Nội', lines: [{ productId: server, qty: 2, unitPrice: 78000000, vatCode: '10' }] }));
  await w.run('u-sales', '2026-11-18', (tx, c) => purchasing.submitOrder(tx, c, po3.id, po3.version));
  await w.run('u-sales', '2026-11-22', (tx, c) => purchasing.createOrder(tx, c, { partnerId: ncc, orderDate: '2026-11-22', warehouseId: kho, note: 'Dự kiến nhập thêm xoài', lines: [{ productId: xoai, qty: 25, unitPrice: 1120000, vatCode: '8' }] }));
  count('purchasing', 4);
  await drainOutbox(db, CONSUMERS, { today: '2026-11-23' });

  // ── 5. Bán hàng: trả hàng + ghi giảm, hợp đồng định kỳ, phiếu hỗ trợ ──
  const hungThinh = await partnerBy('KH-0001');
  const dongA = await partnerBy('KH-0002');
  const sp001 = await productBy('SP-001');
  const sp002 = await productBy('SP-002');
  const ct1 = await w.run('u-sales', '2026-09-01', (tx, c) => contracts.createContract(tx, c, { partnerId: hungThinh, title: 'Bản quyền ERP năm 2026', terms: 'Thanh toán đầu kỳ, gia hạn tự động', startDate: '2026-09-01', endDate: '2027-08-31', cycle: 'year', autoRenew: true, lines: [{ productId: sp001, name: 'Phần mềm ERP bản quyền năm', unit: 'Gói', qty: 1, unitPrice: 36000000, vatCode: 'exempt' }] }));
  const act1 = await w.run('u-acct', '2026-09-01', (tx, c) => contracts.activateContract(tx, c, ct1.id, ct1.version));
  void act1;
  const ct2 = await w.run('u-sales', '2026-08-01', (tx, c) => contracts.createContract(tx, c, { partnerId: dongA, title: 'Hỗ trợ kỹ thuật hằng tháng', startDate: '2026-08-01', cycle: 'month', autoRenew: true, lines: [{ productId: sp002, name: 'Triển khai và đào tạo', unit: 'Giờ', qty: 10, unitPrice: 650000, vatCode: '8' }] }));
  await w.run('u-acct', '2026-08-01', (tx, c) => contracts.activateContract(tx, c, ct2.id, ct2.version));
  await w.run('u-acct', '2026-11-23', (tx, c) => contracts.runDueContracts(tx, c));
  count('contracts', 2);
  // hoá đơn nháp do hợp đồng lập → tài chính phát hành (xếp hàng gửi CQT)
  for (const d of (await db.query("SELECT id, version FROM invoice WHERE tenant_id = $1 AND status = 'draft' AND number IS NULL ORDER BY created_at", [tenantId])).rows) {
    await w.run('u-acct', '2026-11-23', (tx, c) => finance.issueInvoice(tx, c, d.id, d.version));
    count('contract_invoices');
  }
  await drainOutbox(db, CONSUMERS, { today: '2026-11-23' });
  // gửi các hoá đơn điện tử đang chờ qua adapter mock (sandbox), để hộp HĐĐT có dữ liệu "đã gửi". Một adapter dùng chung: số hoá đơn mock đếm trong bộ nhớ
  const mock = createMockAdapter();
  for (const sub of (await db.query("SELECT id FROM einvoice_submission WHERE tenant_id = $1 AND status IN ('queued','pending') ORDER BY created_at", [tenantId])).rows) {
    await w.run('u-acct', '2026-11-23', (tx, c) => einvoice.processNow(tx, c, sub.id, () => mock as never));
    count('einvoice');
  }
  // trả hàng bán: chỉ hoá đơn đã gửi CQT mới lập ghi giảm (điều chỉnh) được
  const inv = (await db.query("SELECT id FROM invoice WHERE tenant_id = $1 AND einvoice_ref IS NOT NULL AND status IN ('issued','partial','paid') ORDER BY number LIMIT 1", [tenantId])).rows[0];
  if (inv) {
    const line = (await one('SELECT id FROM invoice_line WHERE invoice_id = $1 ORDER BY line_no LIMIT 1', [inv.id])).id as string;
    const sr = await w.run('u-sales', '2026-11-16', (tx, c) => salesReturns.createReturn(tx, c, { invoiceId: inv.id, warehouseId: kho, date: '2026-11-16', reason: 'Khách trả hàng do giao sai quy cách', lines: [{ invoiceLineId: line, qty: 1 }] }));
    const rcv = await w.run('u-sales', '2026-11-17', (tx, c) => salesReturns.receive(tx, c, sr.id, { warehouseId: kho, version: sr.version }));
    await w.run('u-acct', '2026-11-18', (tx, c) => salesReturns.credit(tx, c, sr.id, rcv.version));
    count('sales_returns');
  }
  type Ref = { id: string; version: number };
  const tk = async (title: string, partner: string, priority: 'urgent' | 'high' | 'normal' | 'low', opened: string, assignee: string) =>
    w.run('u-sales', opened.slice(0, 10), (tx, c) => tickets.createTicket(tx, c, { partnerId: partner, title, description: `${title}. Khách báo qua hotline.`, priority, assigneeId: users[assignee], openedAt: opened })) as unknown as Promise<Ref>;
  const t1 = await tk('Không đăng nhập được phân hệ kế toán', hungThinh, 'urgent', '2026-11-20T02:10:00Z', 'u-sales');
  const t2 = await tk('Cần hướng dẫn xuất báo cáo công nợ', dongA, 'normal', '2026-11-19T03:00:00Z', 'u-acct');
  const t3 = await tk('Đề nghị thêm trường ghi chú trên hoá đơn', hungThinh, 'low', '2026-11-15T07:30:00Z', 'u-sales');
  await tk('Lỗi in phiếu giao hàng bị lệch lề', dongA, 'high', '2026-11-22T08:00:00Z', 'u-sales');
  await w.run('u-sales', '2026-11-20', (tx, c) => tickets.startTicket(tx, c, t1.id, t1.version));
  await w.run('u-sales', '2026-11-20', (tx, c) => tickets.commentTicket(tx, c, t1.id, { body: 'Đã reset mật khẩu, chờ khách xác nhận.', internal: false }));
  await w.run('u-acct', '2026-11-19', (tx, c) => tickets.resolveTicket(tx, c, t2.id, { resolution: 'Đã gửi video hướng dẫn, khách xác nhận xong.', version: t2.version }));
  void t3;
  count('tickets', 4);

  // ── 6. Tài sản: bảo trì, thuê bao, khấu hao ──
  const sv = (await one("SELECT id FROM fixed_asset WHERE tenant_id = $1 AND code = 'TS-0001'", [tenantId])).id as string;
  const m1 = await w.run('u-sales', '2026-11-10', (tx, c) => maintenance.scheduleMaintenance(tx, c, { assetId: sv, type: 'preventive', date: '2026-11-15', partnerId: ncc, note: 'Vệ sinh và kiểm tra ổ cứng định kỳ' }));
  await w.run('u-acct', '2026-11-15', (tx, c) => maintenance.completeMaintenance(tx, c, m1.id, { version: m1.version, date: '2026-11-15', cost: 1500000, vat: 120000, source: 'bank', partnerId: ncc, note: 'Đã thay quạt tản nhiệt', next: '2027-02-15' }));
  await w.run('u-sales', '2026-11-18', (tx, c) => maintenance.scheduleMaintenance(tx, c, { assetId: sv, type: 'inspection', date: '2026-12-05', note: 'Kiểm tra UPS' }));
  await w.run('u-acct', '2026-11-01', (tx, c) => subscription.createSubscription(tx, c, { name: 'Dịch vụ lưu trữ đám mây', partnerId: ncc, termMonths: 12, price: 18000000, vat: 1800000, source: 'bank', startDate: '2026-11-01', autoRenew: true, note: '1 TB, gia hạn hằng năm' }));
  await w.run('u-acct', '2026-12-01', (tx, c) => assets.runPeriod(tx, c, '2026-11'));
  count('assets', 4);

  // ── 7. Ngân hàng: tài khoản VCB, sao kê tháng 11, một dòng đối soát với phiếu thu ──
  const ba = await w.run('u-owner', '2026-11-01', (tx, c) => bank.createBankAccount(tx, c, { bankCode: 'VCB', bankName: 'Vietcombank', accountNo: '0071001234567', accountName: 'CONG TY CP AN PHU', currency: 'VND', glAccountCode: '112', isDefault: true }));
  const open = (await db.query("SELECT i.id, i.number, i.total, i.paid_amount, p.name FROM invoice i JOIN partner p ON p.id = i.partner_id WHERE i.tenant_id = $1 AND i.status IN ('issued','partial') ORDER BY i.number LIMIT 2", [tenantId])).rows;
  const stmtRows = [
    { Ngay: '2026-11-03', Ghi: 'Thu tien hang', Tien: 52000000, Ref: 'FT26307001', Ben: 'KH LE LAN' },
    ...open.map((o, i) => ({ Ngay: `2026-11-${10 + i * 3}`, Ghi: `Thanh toan ${o.number} ${o.name}`, Tien: Math.round(Number(o.total) - Number(o.paid_amount)), Ref: `FT2631${i}002`, Ben: String(o.name).toUpperCase() })),
    { Ngay: '2026-11-15', Ghi: 'Phi duy tri tai khoan', Tien: -55000, Ref: 'FEE1115', Ben: 'VIETCOMBANK' },
    { Ngay: '2026-11-20', Ghi: 'Chuyen tien thue mat bang', Tien: -18000000, Ref: 'FT26324003', Ben: 'CTY BDS SAIGON' },
  ];
  const openingBal = 500000000;
  const closing = openingBal + stmtRows.reduce((s, r) => s + r.Tien, 0);
  const st = await w.run('u-acct', '2026-11-30', (tx, c) => bank.importStatement(tx, c, { bankAccountId: ba.id, periodFrom: '2026-11-01', periodTo: '2026-11-30', openingBalance: openingBal, closingBalance: closing, fileSha256: sha('demo-vcb-2026-11'), mapping: { date: 'Ngay', amount: 'Tien', description: 'Ghi', ref: 'Ref', counterpartyName: 'Ben' }, rows: stmtRows }));
  const first = open[0] ? (await w.run('u-acct', '2026-11-30', (tx, c) => bank.getStatement(tx, c, st.id))) : null;
  const lines = (first?.lines ?? []) as { id: string; description: string; amount: number | string }[];
  const target = lines.find((l) => open[0] && String(l.description).includes(open[0].number));
  if (target && open[0]) await w.run('u-acct', '2026-11-30', (tx, c) => bank.receiptFromLine(tx, c, target.id, open[0].id));
  count('bank', stmtRows.length);

  // ── 8. Bút toán tay: một bút toán đã ghi sổ + một bản nháp ──
  const jd = await w.run('u-acct', '2026-11-30', (tx, c) => accounting.createDraft(tx, c, { date: '2026-11-30', memo: 'Trích lương tháng 11', lines: [{ account: '6421', debit: 85000000, credit: 0, memo: 'Lương bộ phận quản lý' }, { account: '334', debit: 0, credit: 85000000 }] })) as unknown as Ref;
  await w.run('u-acct', '2026-11-30', (tx, c) => accounting.postDraft(tx, c, jd.id, jd.version));
  await w.run('u-acct', '2026-11-30', (tx, c) => accounting.createDraft(tx, c, { date: '2026-11-30', memo: 'Chi phí điện nước tháng 11 (nháp)', lines: [{ account: '6427', debit: 9200000, credit: 0 }, { account: '112', debit: 0, credit: 9200000 }] }));
  count('journal', 2);
  await drainOutbox(db, CONSUMERS, { today: '2026-12-01' });
  return out;
}
