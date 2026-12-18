// 0010 einvoice: cấu hình nhiều nhà cung cấp (Q11), lần gửi + khoá chống trùng, hoá đơn thay thế/điều chỉnh (Q12),
// cấn trừ điều chỉnh giảm, thông báo sai sót 04/SS-HĐĐT, ca bán lẻ POS (Q13)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CONSUMERS } from '../src/consumers';
import { type Ctx, type Db, type Tx, inTenant } from '../src/db';
import * as einvoice from '../src/modules/finance/einvoice';
import * as ledger from '../src/modules/finance/ledger';
import * as finance from '../src/modules/finance/service';
import * as sales from '../src/modules/sales/service';
import { drainOutbox } from '../src/platform/outbox';
import { DEMO } from '../src/seed';
import { createMockAdapter } from '../../src/platform/einvoice/index.js';
import { TODAY, freshDb } from './setup';

let db: Db;
let ids: Awaited<ReturnType<typeof freshDb>>['ids'];
const ctxOf = (tenant: string, user = 'u-owner'): Ctx => ({
  tenantId: ids[tenant].id,
  userId: ids[tenant].users[user],
  access: Object.fromEntries(Object.entries(DEMO.users.find((u) => u.code === user)!.access)) as Ctx['access'],
  today: TODAY,
});
const as = <T>(tenant: string, fn: (tx: Tx, ctx: Ctx) => Promise<T>) => inTenant(db, ctxOf(tenant), (tx) => fn(tx, ctxOf(tenant)));
const sql = (tenant: string, text: string, params: unknown[] = []) => as(tenant, (tx) => tx.query(text, params));
const brief = (e: { lines: { account_code: string; debit: number | string; credit: number | string }[] }) => e.lines.map((l) => [l.account_code, Number(l.debit), Number(l.credit)]);
const mock = createMockAdapter({ now: () => `${TODAY}T09:00:00+07:00` });

async function issued(tenant: string, qty = 2) {
  const o = await as(tenant, (tx, c) => sales.createOrder(tx, c, { partnerId: ids[tenant].partners['KH-0001'], lines: [{ name: 'Hàng', qty, unitPrice: 1000000, vatCode: '10' }] }));
  await as(tenant, (tx, c) => sales.confirmOrder(tx, c, o.id, 1));
  await as(tenant, (tx, c) => sales.deliver(tx, c, o.id, { lines: [{ orderLineId: o.lines[0].id, qty }] }));
  await drainOutbox(db, CONSUMERS, { today: TODAY });
  const d = await as(tenant, (tx, c) => finance.invoiceFromOrder(tx, c, o.id));
  const inv = await as(tenant, (tx, c) => finance.issueInvoice(tx, c, d.id, 1));
  const out = await drainOutbox(db, CONSUMERS, { today: TODAY });
  if (out.failed.length) throw new Error(JSON.stringify(out.failed));
  return inv;
}
const submissionOf = async (tenant: string, invoiceId: string) => (await sql(tenant, 'SELECT * FROM einvoice_submission WHERE invoice_id = $1 ORDER BY created_at DESC', [invoiceId])).rows[0];
/** Hoá đơn đã phát hành và đã cấp số HĐĐT (qua adapter giả lập) */
async function sent(tenant: string, qty = 2) {
  const inv = await issued(tenant, qty);
  const s = await submissionOf(tenant, inv.id);
  await as(tenant, (tx, c) => einvoice.processSubmission(tx, c, s.id, mock));
  return as(tenant, (tx, c) => finance.getInvoice(tx, c, inv.id));
}
const addConfig = (tenant: string, series: string, purpose = 'sale', isDefault = true) =>
  sql(tenant, 'INSERT INTO einvoice_config (tenant_id, provider_id, template_code, series, purpose, is_default) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *', [ids[tenant].id, 'mock', '1', series, purpose, isDefault]);

beforeAll(async () => {
  ({ db, ids } = await freshDb());
  for (const t of ['anphu', 'minhlong']) {
    await db.query(`UPDATE legal_entity SET tax_code = '0312345678', address = '{"line": "1 Lê Lợi", "district": "Quận 1", "province": "TP. Hồ Chí Minh"}' WHERE tenant_id = $1`, [ids[t].id]);
  }
  // MST duy nhất theo tenant (0013): KH-0002 nhường MST cho KH-0001, người mua trong các test hoá đơn điện tử
  await db.query(`UPDATE partner SET version = version + 1, tax_code = '0100000001' WHERE tenant_id = $1 AND code = 'KH-0002'`, [ids.anphu.id]);
  await db.query(`UPDATE partner SET version = version + 1, tax_code = '0109876543', address = '{"line": "2 Tràng Tiền", "province": "Hà Nội"}' WHERE tenant_id = $1 AND code = 'KH-0001'`, [ids.anphu.id]);
});
afterAll(() => db.end());

describe('cấu hình nhà cung cấp (Q11 = C)', () => {
  it('chưa cấu hình: hoá đơn phát hành không xếp hàng gửi', async () => {
    const inv = await issued('anphu', 1);
    expect(await submissionOf('anphu', inv.id)).toBeUndefined();
  });
  it('ký hiệu đúng dạng, POS dùng ký hiệu M; một mặc định mỗi phạm vi; không đổi ký hiệu, không xoá', async () => {
    await expect(addConfig('anphu', 'X26TAA')).rejects.toMatchObject({ code: '23514' });
    await expect(addConfig('anphu', 'C26TAA', 'pos')).rejects.toMatchObject({ code: '23514' });
    const c = (await addConfig('anphu', 'C26TAA')).rows[0];
    await expect(addConfig('anphu', 'C26TAB')).rejects.toMatchObject({ code: '23505' });
    await addConfig('anphu', 'C26TAB', 'sale', false); // nhà cung cấp/ký hiệu thứ hai song song, không mặc định
    await expect(sql('anphu', "UPDATE einvoice_config SET active = false, version = version + 1 WHERE id = $1", [c.id]).then(() => sql('anphu', "UPDATE einvoice_config SET active = true, version = version + 1 WHERE id = $1", [c.id]))).resolves.toBeTruthy();
    await expect(db.query("UPDATE einvoice_config SET series = 'C26TAC', version = version + 1 WHERE id = $1", [c.id])).rejects.toMatchObject({ code: 'VV001' });
    await expect(db.query('DELETE FROM einvoice_config WHERE id = $1', [c.id])).rejects.toMatchObject({ code: 'VV005' });
    await expect(sql('anphu', "INSERT INTO einvoice_config (tenant_id, provider_id, template_code, series, environment) VALUES ($1, 'viettel', '1', 'C26TAD', 'production')", [ids.anphu.id])).rejects.toMatchObject({ code: '23514' });
  });
});

describe('gửi hoá đơn điện tử', () => {
  it('phát hành → xếp hàng → cấp số; hoá đơn mang einvoice_ref, không huỷ được nữa; xếp lại không sinh lần gửi thứ hai', async () => {
    const inv = await issued('anphu');
    const s = await submissionOf('anphu', inv.id);
    expect(s).toMatchObject({ status: 'queued', kind: 'original', series: 'C26TAA', template_code: '1' });
    expect(s.request.totals).toMatchObject({ total: 2200000, net: 2000000 });
    const again = await as('anphu', (tx, c) => einvoice.queueEinvoice(tx, c, inv.id));
    expect(again.id).toBe(s.id);
    const done = await as('anphu', (tx, c) => einvoice.processSubmission(tx, c, s.id, mock));
    expect(done).toMatchObject({ status: 'issued', attempts: 1 });
    expect(done.number).toMatch(/^\d+$/);
    expect(done.tax_authority_code).toMatch(/^M-C26TAA-/);
    const after = await as('anphu', (tx, c) => finance.getInvoice(tx, c, inv.id));
    expect((after as Record<string, unknown>).einvoice_ref).toBe(done.provider_ref);
    await expect(as('anphu', (tx, c) => finance.voidInvoice(tx, c, inv.id, { reason: 'Sai', version: after.version }))).rejects.toMatchObject({ code: 'state' });
  });
  it('nhà cung cấp lỗi tạm: hẹn thử lại, tăng số lần; lỗi dữ liệu: failed', async () => {
    const inv = await issued('anphu', 1);
    const s = await submissionOf('anphu', inv.id);
    const down = createMockAdapter({ fail: ((op: string) => (op === 'issue' ? 'provider_down' : null)) as () => null });
    const q = await as('anphu', (tx, c) => einvoice.processSubmission(tx, c, s.id, down));
    expect(q).toMatchObject({ status: 'queued', attempts: 1 });
    expect(q.last_error).toMatchObject({ code: 'provider_down' });
    const ok = await as('anphu', (tx, c) => einvoice.processSubmission(tx, c, s.id, mock));
    expect(ok).toMatchObject({ status: 'issued', attempts: 2 });
    // minh long: người bán chưa có địa chỉ → dữ liệu không hợp lệ, không thử lại
    await db.query('UPDATE legal_entity SET address = jsonb_build_object() WHERE tenant_id = $1', [ids.minhlong.id]);
    await addConfig('minhlong', 'K26TML');
    const bad = await issued('minhlong', 1);
    const bs = await submissionOf('minhlong', bad.id);
    const f = await as('minhlong', (tx, c) => einvoice.processSubmission(tx, c, bs.id, mock));
    expect(f).toMatchObject({ status: 'failed' });
    expect(f.last_error).toMatchObject({ code: 'invalid' });
    await db.query(`UPDATE legal_entity SET address = '{"line": "1 Lê Lợi"}' WHERE tenant_id = $1`, [ids.minhlong.id]);
  });
  it('CSDL: số đã cấp không đổi; cấp số mà hoá đơn chưa gắn mã bị chặn lúc COMMIT', async () => {
    const inv = await sent('anphu', 1);
    const s = await submissionOf('anphu', inv.id);
    await expect(sql('anphu', "UPDATE einvoice_submission SET number = '999', version = version + 1 WHERE id = $1", [s.id])).rejects.toMatchObject({ code: 'VV001' });
    const other = await issued('anphu', 1);
    const o = await submissionOf('anphu', other.id);
    await expect(sql('anphu', "UPDATE einvoice_submission SET status = 'issued', attempts = 1, provider_ref = 'x-1', number = '77777', issued_at = now(), version = version + 1 WHERE id = $1", [o.id])).rejects.toMatchObject({ code: 'VV019' });
  });
});

describe('hoá đơn thay thế, điều chỉnh (Q12)', () => {
  it('chưa gửi CQT thì không điều chỉnh/thay thế (huỷ được)', async () => {
    const inv = await issued('anphu', 1);
    await sql('anphu', "UPDATE einvoice_submission SET status = 'failed', version = version + 1 WHERE invoice_id = $1", [inv.id]);
    await expect(as('anphu', (tx, c) => einvoice.createSuccessor(tx, c, inv.id, { kind: 'replace', reason: 'Sai tên' }))).rejects.toMatchObject({ code: 'VV019' });
  });
  it('thay thế: hoá đơn gốc → replaced, bút toán gốc bị đảo; lần gửi thay thế trỏ lần gửi gốc; chỉ một hoá đơn thay thế', async () => {
    const orig = await sent('anphu');
    const draft = await as('anphu', (tx, c) => einvoice.createSuccessor(tx, c, orig.id, { kind: 'replace', reason: 'Sai địa chỉ người mua' }));
    expect(draft).toMatchObject({ kind: 'replace', status: 'draft', total: 2200000, original_invoice_id: orig.id });
    await expect(as('anphu', (tx, c) => einvoice.createSuccessor(tx, c, orig.id, { kind: 'replace', reason: 'Lần hai' }))).rejects.toMatchObject({ code: '23505' });
    const r = await as('anphu', (tx, c) => finance.issueInvoice(tx, c, draft.id, draft.version));
    expect(r.status).toBe('issued');
    expect((await as('anphu', (tx, c) => finance.getInvoice(tx, c, orig.id))).status).toBe('replaced');
    const es = await as('anphu', (tx) => ledger.entriesFor(tx, 'invoice', orig.id));
    expect(es.map((e) => e.kind)).toEqual(['auto', 'reversal']);
    await drainOutbox(db, CONSUMERS, { today: TODAY });
    const s = await submissionOf('anphu', r.id);
    expect(s).toMatchObject({ kind: 'replace', status: 'queued' });
    expect(s.related_submission_id).toBe((await submissionOf('anphu', orig.id)).id);
    expect(await as('anphu', (tx, c) => einvoice.processSubmission(tx, c, s.id, mock))).toMatchObject({ status: 'issued' });
  });
  it('không thay thế hoá đơn đã thu tiền (đảo phiếu thu trước)', async () => {
    const orig = await sent('anphu', 1);
    await as('anphu', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: orig.id, amount: 100000 }));
    const d = await as('anphu', (tx, c) => einvoice.createSuccessor(tx, c, orig.id, { kind: 'replace', reason: 'Sai MST' }));
    await expect(as('anphu', (tx, c) => finance.issueInvoice(tx, c, d.id, d.version))).rejects.toMatchObject({ code: 'state' });
  });
  it('điều chỉnh giảm: định khoản ngược, cấn trừ ngay vào hoá đơn gốc; không nhận phiếu thu', async () => {
    const orig = await sent('anphu');
    const d = await as('anphu', (tx, c) => einvoice.createSuccessor(tx, c, orig.id, { kind: 'adjust_down', reason: 'Giảm giá hàng lỗi', lines: [{ name: 'Giảm giá', qty: 1, unitPrice: 100000, vatCode: '10' }] }));
    const adj = await as('anphu', (tx, c) => finance.issueInvoice(tx, c, d.id, d.version));
    expect(adj).toMatchObject({ status: 'paid', credited_amount: 110000, balance: 0 });
    const [e] = await as('anphu', (tx) => ledger.entriesFor(tx, 'invoice', adj.id));
    expect(brief(e)).toEqual([['131', 0, 110000], ['511', 100000, 0], ['33311', 10000, 0]]);
    const o = await as('anphu', (tx, c) => finance.getInvoice(tx, c, orig.id));
    expect(o).toMatchObject({ status: 'partial', credited_amount: 110000, balance: 2090000 });
    await expect(as('anphu', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: orig.id, amount: 2200000 }))).rejects.toMatchObject({ code: 'invalid' });
    const paid = await as('anphu', (tx, c) => finance.recordReceipt(tx, c, { invoiceId: orig.id, amount: 2090000 }));
    expect(paid.invoice).toMatchObject({ status: 'paid', balance: 0 });
    await expect(sql('anphu', "INSERT INTO receipt_allocation (tenant_id, receipt_id, invoice_id, amount) VALUES ($1, $2, $3, 1)", [ids.anphu.id, paid.receipt.id, adj.id])).rejects.toMatchObject({ code: 'VV019' });
  });
  it('điều chỉnh tăng: hoá đơn thường cùng khách; điều chỉnh thông tin: không tiền, không bút toán', async () => {
    const orig = await sent('anphu', 1);
    const up = await as('anphu', (tx, c) => einvoice.createSuccessor(tx, c, orig.id, { kind: 'adjust_up', reason: 'Thiếu phí vận chuyển', lines: [{ name: 'Phí vận chuyển', qty: 1, unitPrice: 50000, vatCode: '10' }] }));
    const upI = await as('anphu', (tx, c) => finance.issueInvoice(tx, c, up.id, up.version));
    expect(upI).toMatchObject({ status: 'issued', total: 55000, balance: 55000 });
    const info = await as('anphu', (tx, c) => einvoice.createSuccessor(tx, c, orig.id, { kind: 'adjust_info', reason: 'Sai địa chỉ email người mua' }));
    const infoI = await as('anphu', (tx, c) => finance.issueInvoice(tx, c, info.id, info.version));
    expect(infoI).toMatchObject({ status: 'issued', total: 0, balance: 0, overdue: false });
    expect(await as('anphu', (tx) => ledger.entriesFor(tx, 'invoice', info.id))).toEqual([]);
    await expect(as('anphu', (tx, c) => einvoice.createSuccessor(tx, c, orig.id, { kind: 'adjust_up', reason: 'Đổi khách', partnerId: ids.anphu.partners['KH-0002'], lines: [{ name: 'x', qty: 1, unitPrice: 1, vatCode: '10' }] }))).rejects.toMatchObject({ name: 'ZodError' });
  });
});

describe('thông báo sai sót 04/SS-HĐĐT', () => {
  it('lập nháp với hoá đơn đã cấp số → gửi cấp số TB-SS-, chốt nội dung', async () => {
    const inv = await sent('anphu', 1);
    const s = await submissionOf('anphu', inv.id);
    const n = await as('anphu', (tx, c) => einvoice.createErrorNotice(tx, c, { lines: [{ submissionId: s.id, action: 'explain', reason: 'Sai địa chỉ, đã lập hoá đơn điều chỉnh' }] }));
    const done = await as('anphu', (tx, c) => einvoice.sendErrorNotice(tx, c, n.id, 1));
    expect(done).toMatchObject({ status: 'sent' });
    expect(done.number).toMatch(/^TB-SS-2026-\d{4}$/);
    await expect(sql('anphu', "INSERT INTO einvoice_error_notice_line (tenant_id, notice_id, line_no, submission_id, action, reason) VALUES ($1, $2, 2, $3, 'cancel', 'Thêm sau')", [ids.anphu.id, n.id, s.id])).rejects.toMatchObject({ code: 'VV001' });
    await expect(sql('anphu', "UPDATE einvoice_error_notice SET notice_date = '2026-11-01', version = version + 1 WHERE id = $1", [n.id])).rejects.toMatchObject({ code: '42501' });
  });
  it('dòng phải là hoá đơn đã cấp số; thông báo rỗng không gửi được', async () => {
    const inv = await issued('anphu', 1);
    const s = await submissionOf('anphu', inv.id);
    await expect(as('anphu', (tx, c) => einvoice.createErrorNotice(tx, c, { lines: [{ submissionId: s.id, action: 'cancel', reason: 'Sai' + ' sót' }] }))).rejects.toMatchObject({ code: 'VV019' });
    const empty = (await sql('anphu', 'INSERT INTO einvoice_error_notice (tenant_id, notice_date, created_by) VALUES ($1, $2, $3) RETURNING *', [ids.anphu.id, TODAY, ids.anphu.users['u-owner']])).rows[0];
    await expect(as('anphu', (tx, c) => einvoice.sendErrorNotice(tx, c, empty.id, 1))).rejects.toMatchObject({ code: 'VV019' });
  });
});

describe('ca bán lẻ POS (Q13)', () => {
  let branchId: string;
  let sessionId: string;
  it('chưa bật chế độ pos: không mở ca', async () => {
    branchId = (await sql('anphu', "SELECT id FROM branch WHERE code = 'HO'")).rows[0].id;
    await expect(as('anphu', (tx, c) => einvoice.openPosSession(tx, c, { branchId, registerCode: 'Q1' }))).rejects.toMatchObject({ code: 'VV020' });
  });
  it('bật pos: mở ca, một quầy một ca mở; bán lẻ thu đủ ngay, gửi HĐĐT bằng ký hiệu máy tính tiền', async () => {
    await sql('anphu', "UPDATE business_settings SET invoice_order_mode = 'pos', version = version + 1");
    await addConfig('anphu', 'C26MAA', 'pos');
    const s = await as('anphu', (tx, c) => einvoice.openPosSession(tx, c, { branchId, registerCode: 'Q1', openingCash: 500000 }));
    sessionId = s.id;
    await expect(as('anphu', (tx, c) => einvoice.openPosSession(tx, c, { branchId, registerCode: 'Q1' }))).rejects.toMatchObject({ code: '23505' });
    const inv = await as('anphu', (tx, c) => einvoice.posSale(tx, c, sessionId, { partnerId: ids.anphu.partners['KH-0001'], lines: [{ name: 'Cà phê', qty: 2, unitPrice: 30000, vatCode: '8' }] }));
    expect(inv).toMatchObject({ status: 'paid', total: 64800, pos_session_id: sessionId });
    await drainOutbox(db, CONSUMERS, { today: TODAY });
    expect(await submissionOf('anphu', inv.id)).toMatchObject({ series: 'C26MAA', status: 'queued' });
  });
  it('đóng ca: tiền mặt kỳ vọng và chênh lệch; ca đóng không bán thêm, không sửa', async () => {
    const closed = await as('anphu', (tx, c) => einvoice.closePosSession(tx, c, sessionId, { closingCash: 564000, version: 1 }));
    expect(closed).toMatchObject({ status: 'closed', expectedCash: 564800, difference: -800 });
    await expect(as('anphu', (tx, c) => einvoice.posSale(tx, c, sessionId, { partnerId: ids.anphu.partners['KH-0001'], lines: [{ name: 'Trà', qty: 1, unitPrice: 20000, vatCode: '8' }] }))).rejects.toMatchObject({ code: 'VV020' });
    await expect(sql('anphu', "UPDATE pos_session SET note = 'x', version = version + 1 WHERE id = $1", [sessionId])).rejects.toMatchObject({ code: 'VV020' });
  });
});
