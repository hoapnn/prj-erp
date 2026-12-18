// Hoá đơn điện tử: số tiền bằng chữ, mô hình chuẩn, kiểm tra, adapter giả lập, việc nền có thử lại
import { describe, expect, it } from 'vitest';
import {
  EInvoiceError, MAX_ATTEMPTS, PROVIDERS, amountInWords, createMockAdapter, draftFromInvoice, idempotencyKey, isTaxCode, numberToWords,
  parseSeries, retryDelay, runEInvoiceJob, validateDraft,
} from '../../src/platform/einvoice';

describe('số tiền bằng chữ', () => {
  it.each([
    [0, 'không'],
    [5, 'năm'],
    [10, 'mười'],
    [11, 'mười một'],
    [14, 'mười bốn'],
    [15, 'mười lăm'],
    [21, 'hai mươi mốt'],
    [24, 'hai mươi tư'],
    [25, 'hai mươi lăm'],
    [105, 'một trăm linh năm'],
    [110, 'một trăm mười'],
    [1005, 'một nghìn không trăm linh năm'],
    [1250000, 'một triệu hai trăm năm mươi nghìn'],
    [1000005, 'một triệu không trăm linh năm'],
    [2000000000, 'hai tỷ'],
    [1234567890, 'một tỷ hai trăm ba mươi tư triệu năm trăm sáu mươi bảy nghìn tám trăm chín mươi'],
    [5000000000001, 'năm nghìn tỷ không trăm linh một'],
  ])('%i', (n, words) => expect(numberToWords(n)).toBe(words));
  it('kèm đơn vị tiền, viết hoa chữ đầu', () => {
    expect(amountInWords(11000000)).toBe('Mười một triệu đồng');
    expect(amountInWords(1250.5, 'USD')).toBe('Một nghìn hai trăm năm mươi đô la Mỹ năm mươi xu');
    expect(() => numberToWords(-1)).toThrow();
  });
});

describe('ký hiệu và mã số thuế', () => {
  it('ký hiệu hoá đơn theo Thông tư 78', () => {
    expect(parseSeries('C26TAA')).toEqual({ withCode: true, year: 2026, kind: 'T', suffix: 'AA' });
    expect(parseSeries('K26MBC').withCode).toBe(false);
    expect(parseSeries('C26XAA')).toBe(null);
    expect(parseSeries('1C26TAA')).toBe(null);
  });
  it('mã số thuế', () => {
    expect(isTaxCode('0312345678')).toBe(true);
    expect(isTaxCode('0312345678-001')).toBe(true);
    expect(isTaxCode('001090012345')).toBe(true);
    expect(isTaxCode('031234567')).toBe(false);
  });
});

const SELLER = { name: 'Công ty TNHH Vạn Vật Số', taxCode: '0312345678', address: '12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh' };
const BUYER = { name: 'Công ty CP An Phú', taxCode: '0109876543', address: 'Hà Nội', email: 'ketoan@anphu.vn' };
const INV = {
  id: 'inv1',
  number: 'HD-2026-0007',
  currency: 'VND',
  lines: [
    { product: 'p1', name: 'Bản quyền phần mềm', unit: 'Gói', qty: 1, price: 30000000, discount: 0, vat: 'exempt' },
    { product: 'p2', name: 'Triển khai', unit: 'Giờ', qty: 40, price: 650000, discount: 10, vat: '8' },
    { product: 'p3', name: 'Máy chủ', unit: 'Chiếc', qty: 3, price: 33333333, discount: 0, vat: '10' },
  ],
};
const draft = (over = {}) => draftFromInvoice({ ...INV, ...over }, { seller: SELLER, buyer: BUYER, config: { templateCode: '1', series: 'C26TAA' }, issueDate: '2026-11-23' });

describe('mô hình chuẩn', () => {
  it('dựng từ hoá đơn Tài chính, tổng theo thuế suất', () => {
    const d = draft();
    expect(d.lines[1]).toMatchObject({ no: 2, amount: 23400000, discount: 2600000, vat: '8' });
    expect(d.totals.byRate).toEqual([
      { vat: 'exempt', label: 'KCT', net: 30000000, vatAmount: 0 },
      { vat: '8', label: '8%', net: 23400000, vatAmount: 1872000 },
      { vat: '10', label: '10%', net: 99999999, vatAmount: 10000000 },
    ]);
    expect(d.totals).toMatchObject({ net: 153399999, vat: 11872000, total: 165271999, totalVnd: 165271999 });
    expect(d.totals.inWords).toBe('Một trăm sáu mươi lăm triệu hai trăm bảy mươi mốt nghìn chín trăm chín mươi chín đồng');
    expect(validateDraft(d)).toEqual([]);
  });
  it('báo lỗi theo trường', () => {
    const codes = (d) => validateDraft(d).map((e) => `${e.field}:${e.code}`);
    expect(codes({ ...draft(), series: 'C25TAA' })).toContain('series:seriesYear');
    expect(codes({ ...draft(), templateCode: '9' })).toContain('templateCode:template');
    expect(codes({ ...draft(), seller: { ...SELLER, taxCode: '123' } })).toContain('seller.taxCode:taxCode');
    expect(codes({ ...draft(), buyer: { name: 'Anh Long', email: 'sai' } })).toEqual(['buyer.email:email']); // cá nhân không cần mã số thuế
    expect(codes({ ...draft(), buyer: { name: 'Công ty X', taxCode: '0109876543' } })).toContain('buyer.address:required');
    expect(codes({ ...draft(), lines: [] })).toContain('lines:lines');
    expect(codes({ ...draft(), totals: { ...draft().totals, total: 1 } })).toContain('totals:totals');
    expect(codes(draft({ currency: 'USD' }))).toEqual([]);
    expect(codes({ ...draft({ currency: 'USD' }), fxRate: 0 })).toContain('fxRate:fxRate');
  });
});

describe('adapter giả lập', () => {
  const key = (k = 'original') => idempotencyKey({ tenantId: 'vvs', invoiceId: 'inv1', kind: k });
  it('phát hành, đánh số theo ký hiệu, không phát hành hai lần cùng khoá', async () => {
    const a = createMockAdapter({ now: () => '2026-11-23T09:00:00Z' });
    const x = await a.issue(draft(), { idempotencyKey: key() });
    expect(x).toMatchObject({ status: 'issued', number: '1', series: 'C26TAA', templateCode: '1', kind: 'original', taxAuthorityCode: 'M-C26TAA-00000001' });
    expect((await a.issue(draft(), { idempotencyKey: key() })).ref).toBe(x.ref);
    const y = await a.issue(draft(), { idempotencyKey: 'vvs:inv2:original' });
    expect(y.number).toBe('2');
    const xml = await a.download(x.ref, 'xml');
    expect(xml.body).toContain('<KHHDon>C26TAA</KHHDon>');
    expect(xml.body).toContain('Một trăm sáu mươi lăm triệu');
  });
  it('thay thế, điều chỉnh, huỷ theo trạng thái', async () => {
    const a = createMockAdapter();
    const x = await a.issue(draft(), { idempotencyKey: key() });
    await expect(a.replace(x.ref, draft(), { idempotencyKey: key('replace') })).rejects.toMatchObject({ code: 'invalid' }); // thiếu lý do
    const r = await a.replace(x.ref, draft(), { idempotencyKey: key('replace'), reason: 'Sai địa chỉ người mua' });
    expect(r).toMatchObject({ kind: 'replace', related: x.ref });
    expect((await a.status(x.ref)).status).toBe('replaced');
    await expect(a.cancel(x.ref, 'x')).rejects.toMatchObject({ code: 'state' });
    await expect(a.status('nope')).rejects.toMatchObject({ code: 'not_found' });
    await expect(a.issue({ ...draft(), lines: [] }, { idempotencyKey: 'k' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(a.testConnection({ user: 'demo', password: 'sai' })).rejects.toMatchObject({ code: 'auth' });
  });
  it('danh mục nhà cung cấp có mã không trùng', () => {
    expect(new Set(PROVIDERS.map((p) => p.id)).size).toBe(PROVIDERS.length);
  });
});

describe('việc nền phát hành', () => {
  const job = { tenantId: 'vvs', invoiceId: 'inv1', kind: 'original', draft: draft(), attempts: 0 };
  it('lỗi tạm thời thì hẹn thử lại với giãn cách, đến giới hạn thì dừng', async () => {
    const a = createMockAdapter({ fail: (op) => (op === 'issue' ? 'provider_down' : null) });
    const r1 = await runEInvoiceJob(job, a, { now: () => Date.parse('2026-11-23T09:00:00Z') });
    expect(r1).toMatchObject({ status: 'queued', attempts: 1, nextAt: '2026-11-23T09:01:00.000Z', lastError: { code: 'provider_down' } });
    const last = await runEInvoiceJob({ ...job, attempts: MAX_ATTEMPTS - 1 }, a);
    expect(last.status).toBe('failed');
  });
  it('lỗi dữ liệu thì dừng ngay; thành công trả kết quả', async () => {
    const bad = await runEInvoiceJob({ ...job, draft: { ...draft(), lines: [] } }, createMockAdapter());
    expect(bad).toMatchObject({ status: 'failed', lastError: { code: 'invalid' } });
    const ok = await runEInvoiceJob(job, createMockAdapter());
    expect(ok).toMatchObject({ status: 'issued', attempts: 1, result: { number: '1' } });
    expect(retryDelay(1, new EInvoiceError('auth'))).toBe(null);
    expect(retryDelay(2, new EInvoiceError('rate_limited'))).toBe(300);
  });
});

describe('rà soát vòng 2', () => {
  it('bằng chữ: làm tròn xu trước khi tách phần nguyên', () => {
    expect(amountInWords(1.999, 'USD')).toBe('Hai đô la Mỹ');
    expect(amountInWords(0.995, 'USD')).toBe('Một đô la Mỹ');
    expect(amountInWords(10.1, 'USD')).toBe('Mười đô la Mỹ mười xu');
    expect(amountInWords(999999.6)).toBe('Một triệu đồng');
  });
  it('tiền thuế không lệch vì dấu phẩy động', () => {
    // 1.005 × 100 = 100.49999… trong số thực: trước đây tiền hàng thành 1.00 thay vì 1.01
    const d = draftFromInvoice({ id: 'u1', currency: 'USD', lines: [{ name: 'A', qty: 1, price: 1.005, vat: 10 }] }, { seller: SELLER, buyer: BUYER, config: { templateCode: '1', series: 'C26TAA' }, issueDate: '2026-11-23', fxRate: 25000 });
    expect(d.lines[0].amount).toBe(1.01);
    expect(d.totals).toMatchObject({ net: 1.01, vat: 0.1, total: 1.11 });
    const v = draftFromInvoice({ id: 'v1', currency: 'VND', lines: [{ name: 'B', qty: 1, price: 35, vat: 10 }, { name: 'C', qty: 1, price: 1000025, vat: 8 }] }, { seller: SELLER, buyer: BUYER, config: { templateCode: '1', series: 'C26TAA' }, issueDate: '2026-11-23' });
    expect(v.totals.byRate.map((g) => g.vatAmount)).toEqual([4, 80002]);
  });
  it('gửi lại lệnh thay thế đã thành công trả kết quả cũ, không báo lỗi trạng thái', async () => {
    const a = createMockAdapter();
    const x = await a.issue(draft(), { idempotencyKey: idempotencyKey({ tenantId: 'vvs', invoiceId: 'inv9' }) });
    const rk = idempotencyKey({ tenantId: 'vvs', invoiceId: 'inv9', kind: 'replace', related: x.ref });
    const r1 = await a.replace(x.ref, draft(), { idempotencyKey: rk, reason: 'Sai tên' });
    const r2 = await a.replace(x.ref, draft(), { idempotencyKey: rk, reason: 'Sai tên' });
    expect(r2.ref).toBe(r1.ref);
    const job = await runEInvoiceJob({ tenantId: 'vvs', invoiceId: 'inv9', kind: 'replace', related: x.ref, reason: 'Sai tên', draft: draft() }, a);
    expect(job).toMatchObject({ status: 'issued', result: { ref: r1.ref } });
  });
  it('XML thoát ký tự đặc biệt ở mọi trường văn bản', async () => {
    const a = createMockAdapter();
    const x = await a.issue(draft(), { idempotencyKey: 'xml-esc-1' });
    const { body } = await a.download(x.ref, 'xml');
    expect(body).not.toMatch(/<MST>[^<]*[&"'][^<]*<\/MST>/);
  });
});
