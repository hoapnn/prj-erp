// Adapter http (Sales/Finance trên server/): dòng server → dạng giao diện dùng. Thuần, không mạng.
import { describe, expect, it } from 'vitest';
import { fromServerInvoice, fromServerQueue, mergeQueue, paymentsOf } from '../../src/modules/finance/http';
import { withBalance } from '../../src/modules/finance/logic';
import { fromServerOrder } from '../../src/modules/sales/http';

const order = {
  id: 'u-1', external_ref: 'so3', version: 4, number: 'DH-2026-0003', status: 'delivering', partner_name: 'Atlas Retail', partner_ref: 'KH-0003', contact_name: 'Kenji', currency: 'USD',
  owner_code: 'marcus', order_date: '2026-11-18', delivery_date: '2026-11-26', deal_ref: 'd18', quote_ref: null, note: '',
  lines: [
    { id: 'ol-1', line_no: 1, product_ref: 'vvs-p2', name: 'CRM add-on licence', unit: 'user · month', qty: 960, unit_price: '12.00', discount_pct: 0, vat_code: 'exempt', delivered_qty: '960.000' },
    { id: 'ol-2', line_no: 2, product_ref: null, name: 'Setup', unit: 'setup', qty: 1, unit_price: 800, discount_pct: 0, vat_code: '10', delivered_qty: 0 },
  ],
  deliveries: [{ id: 'd-1', external_ref: 'dvx', version: 1, number: 'GH-2026-0003', date: '2026-11-23', status: 'shipped', delivered_at: null, lines: [{ order_line_id: 'ol-1', qty: '960' }] }],
};

describe('adapter http: đơn bán', () => {
  it('id là mã client, dòng l1…ln, số chuỗi thành số, phiếu giao trỏ dòng theo id giao diện', () => {
    const o = fromServerOrder(order, { id: 'so3', address: { province: 'Hà Nội' }, quote: 'q1' });
    expect(o).toMatchObject({ id: 'so3', sid: 'u-1', version: 4, number: 'DH-2026-0003', company: 'Atlas Retail', owner: 'marcus', deal: 'd18', address: { province: 'Hà Nội' }, quote: 'q1' });
    expect(o.lines.map((l) => [l.id, l.price, l.delivered, l.vat])).toEqual([['l1', 12, 960, 'exempt'], ['l2', 800, 0, '10']]);
    expect(o.deliveries[0]).toEqual({ id: 'dvx', sid: 'd-1', version: 1, number: 'GH-2026-0003', date: '2026-11-23', status: 'shipped', lines: [{ line: 'l1', qty: 960 }] });
    expect(o.quoteNumber).toBeUndefined();
  });
  it('đơn nháp chưa số: chuỗi rỗng; không có mã client thì dùng id server', () => {
    expect(fromServerOrder({ ...order, external_ref: null, number: null, status: 'draft', deliveries: [] })).toMatchObject({ id: 'u-1', number: '' });
  });
});

const inv = (o) => ({
  id: 'i-1', external_ref: 'inv3', version: 2, number: 'HD-2026-0003', status: 'partial', partner_name: 'Harbor Logistics', partner_ref: 'KH-0005', contact_name: '', currency: 'USD', owner_code: 'lena', deal_ref: 'd20',
  order_ref: null, order_number: null, issue_date: '2026-10-31', due_date: '2026-11-15', created_at: '2026-10-31T03:00:00Z', payment_term_days: 15, void_reason: null,
  lines: [{ line_no: 1, product_ref: 'vvs-p4', name: 'Data migration', unit: 'project', qty: 1, unit_price: '2500.00', discount_pct: 0, vat_code: '10' }],
  receipts: [],
  ...o,
});

describe('adapter http: hoá đơn và phiếu thu', () => {
  it('trạng thái thu của server gộp về issued (giao diện tính đã thu/quá hạn từ phiếu thu); nháp huỷ bị bỏ', () => {
    expect(fromServerInvoice(inv()).status).toBe('issued');
    expect(fromServerInvoice(inv({ status: 'paid' })).status).toBe('issued');
    expect(fromServerInvoice(inv({ status: 'replaced' })).status).toBe('void');
    expect(fromServerInvoice(inv({ status: 'cancelled' }))).toBeNull();
    expect(fromServerInvoice(inv({ status: 'draft', number: null, issue_date: null, due_date: null }))).toMatchObject({ number: null, issueDate: '2026-10-31', dueDate: '2026-11-15' });
  });
  it('phiếu thu đã đảo và phiếu đảo đều bị bỏ khỏi danh sách; số dư khớp server', () => {
    const r = inv({
      receipts: [
        { id: 'r1', external_ref: 'pay5', number: 'PT-2026-0005', date: '2026-11-23', amount: '10000.00', method: 'bank', ref: '', kind: 'normal', reversal_of: null, created_by_code: 'u-trang' },
        { id: 'r2', external_ref: null, number: 'PT-2026-0006', date: '2026-11-23', amount: '-10000.00', method: 'bank', ref: '', kind: 'reversal', reversal_of: 'r1', created_by_code: 'u-trang' },
        { id: 'r3', external_ref: null, number: 'PT-2026-0007', date: '2026-11-23', amount: '750.50', method: 'cash', ref: 'Q-1', kind: 'normal', reversal_of: null, created_by_code: 'u-hieu' },
      ],
    });
    const i = fromServerInvoice(r);
    const pays = paymentsOf(r, i);
    expect(pays).toEqual([{ id: 'r3', sid: 'r3', number: 'PT-2026-0007', invoice: 'inv3', company: 'Harbor Logistics', date: '2026-11-23', amount: 750.5, currency: 'USD', method: 'cash', ref: 'Q-1', by: 'u-hieu' }]);
    expect(withBalance(i, pays).balance).toBe(2750 - 750.5);
  });
  it('hàng chờ lập hoá đơn: của server + đơn vừa báo giao ở trình duyệt, bỏ đơn đã bỏ qua hoặc đã có hoá đơn', () => {
    const q = fromServerQueue({ order_id: 'u-9', order_ref: 'so9', order_number: 'DH-2026-0009', partner_name: 'X', currency: 'USD', owner_code: 'ava', lines: [{ line_no: 1, name: 'A', unit: '', qty: 2, delivered_qty: 2, unit_price: 5, discount_pct: 0, vat_code: '10' }] });
    expect(q).toMatchObject({ id: 'so9', sid: 'u-9', number: 'DH-2026-0009', owner: 'ava', lines: [{ id: 'l1', delivered: 2, price: 5 }] });
    const merged = mergeQueue({ so3: { id: 'so3' }, so7: { id: 'so7' }, so8: { id: 'so8' } }, [q], [{ order: 'so7', status: 'issued' }, { order: 'so3', status: 'void' }], { so8: true });
    expect(Object.keys(merged).sort()).toEqual(['so3', 'so9']);
  });
});
