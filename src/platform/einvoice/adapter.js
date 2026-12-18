// Giao diện chung cho mọi nhà cung cấp hoá đơn điện tử, mã lỗi chung, lịch thử lại và một adapter giả lập (mock).
// Adapter thật (Viettel, VNPT, MISA, BKAV…) chạy ở backend và cài đúng các hàm dưới đây; module Tài chính chỉ gọi giao diện này.
import { parseSeries, validateDraft } from './model';

/**
 * @typedef {object} EInvoiceAdapter
 * @property {string} id                                     mã nhà cung cấp
 * @property {(config) => Promise<{ ok: true }>} testConnection  kiểm tra thông tin kết nối khi quản trị cấu hình
 * @property {(draft, opts: { idempotencyKey: string }) => Promise<Issued>} issue   phát hành hoá đơn gốc
 * @property {(ref, draft, opts: { idempotencyKey: string, reason: string }) => Promise<Issued>} replace  hoá đơn thay thế
 * @property {(ref, draft, opts: { idempotencyKey: string, reason: string }) => Promise<Issued>} adjust   hoá đơn điều chỉnh
 * @property {(ref, reason: string) => Promise<Issued>} cancel   huỷ (chỉ khi quy định và nhà cung cấp cho phép)
 * @property {(ref) => Promise<Issued>} status                  trạng thái hiện tại
 * @property {(ref, format: 'pdf'|'xml') => Promise<{ contentType: string, body: string }>} download
 *
 * @typedef {object} Issued
 * @property {string} ref           khoá của nhà cung cấp cho hoá đơn này
 * @property {'issued'|'sent'|'accepted'|'rejected'|'replaced'|'adjusted'|'cancelled'} status
 * @property {string} templateCode  ký hiệu mẫu số
 * @property {string} series        ký hiệu hoá đơn
 * @property {string} number        số hoá đơn (số hợp pháp; số HD- của ERP chỉ là số nội bộ)
 * @property {string} lookupCode    mã tra cứu cho người mua
 * @property {string|null} taxAuthorityCode  mã của cơ quan thuế (hoá đơn có mã)
 * @property {string} issuedAt
 * @property {'original'|'replace'|'adjust'} kind
 * @property {string|null} related  ref của hoá đơn bị thay thế hoặc điều chỉnh
 */

/** Mã lỗi chung; adapter đổi lỗi riêng của nhà cung cấp về các mã này */
export const ERROR_CODES = {
  invalid: { retry: false, text: 'Dữ liệu hoá đơn không hợp lệ' },
  auth: { retry: false, text: 'Sai thông tin kết nối hoặc chứng thư số' },
  not_found: { retry: false, text: 'Không tìm thấy hoá đơn ở nhà cung cấp' },
  state: { retry: false, text: 'Hoá đơn không ở trạng thái cho phép thao tác này' },
  quota: { retry: false, text: 'Đã hết số hoá đơn đã mua' },
  rate_limited: { retry: true, text: 'Nhà cung cấp giới hạn tần suất gọi' },
  provider_down: { retry: true, text: 'Nhà cung cấp tạm thời không phản hồi' },
  tax_authority_down: { retry: true, text: 'Hệ thống của cơ quan thuế tạm thời không phản hồi' },
  unknown: { retry: true, text: 'Lỗi chưa phân loại' },
};

export class EInvoiceError extends Error {
  constructor(code, message, details) {
    super(message || ERROR_CODES[code]?.text || code);
    this.code = ERROR_CODES[code] ? code : 'unknown';
    this.details = details || null;
  }
  get retryable() {
    return ERROR_CODES[this.code].retry;
  }
}

// Thử lại có giãn cách: 1 phút, 5 phút, 15 phút, 1 giờ, 6 giờ; sau đó dừng và báo người phụ trách
const DELAYS = [60, 300, 900, 3600, 21600];
export const MAX_ATTEMPTS = DELAYS.length + 1;
/** Giây chờ trước lần thử thứ attempt + 1 (attempt tính từ 1), null khi không thử nữa */
export const retryDelay = (attempt, error) => (error && !error.retryable) || attempt >= MAX_ATTEMPTS ? null : DELAYS[attempt - 1];

/** Danh mục nhà cung cấp; khả năng (capabilities) quyết định nút nào hiện trên giao diện */
export const PROVIDERS = [
  { id: 'mock', name: 'Giả lập (sandbox)', capabilities: ['issue', 'replace', 'adjust', 'cancel', 'pdf', 'xml'], real: false },
  { id: 'viettel', name: 'Viettel S-Invoice', capabilities: ['issue', 'replace', 'adjust', 'pdf', 'xml'], real: true },
  { id: 'vnpt', name: 'VNPT Invoice', capabilities: ['issue', 'replace', 'adjust', 'pdf', 'xml'], real: true },
  { id: 'misa', name: 'MISA meInvoice', capabilities: ['issue', 'replace', 'adjust', 'pdf', 'xml'], real: true },
  { id: 'bkav', name: 'BKAV eHoadon', capabilities: ['issue', 'replace', 'adjust', 'pdf', 'xml'], real: true },
  { id: 'easyinvoice', name: 'EasyInvoice', capabilities: ['issue', 'replace', 'adjust', 'pdf', 'xml'], real: true },
  { id: 'minvoice', name: 'M-Invoice', capabilities: ['issue', 'replace', 'adjust', 'pdf', 'xml'], real: true },
];

const xmlEscape = (s) => String(s ?? '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]);

/**
 * Adapter giả lập: lưu trong bộ nhớ, đánh số tuần tự theo ký hiệu, có mã tra cứu và mã cơ quan thuế giả.
 * Dùng cho bản demo, tenant sandbox và test. fail(op) trả về mã lỗi để mô phỏng sự cố (ví dụ 'provider_down').
 */
export function createMockAdapter({ now = () => new Date().toISOString(), fail = () => null, credentials = { user: 'demo', password: 'demo' } } = {}) {
  const invoices = new Map(); // ref → bản ghi
  const byKey = new Map(); // idempotencyKey → ref
  const counters = new Map(); // templateCode + series → số cuối
  let seq = 0;

  const guard = (op) => {
    const code = fail(op);
    if (code) throw new EInvoiceError(code);
  };
  const get = (ref) => {
    const x = invoices.get(ref);
    if (!x) throw new EInvoiceError('not_found');
    return x;
  };
  const view = (x) => ({ ref: x.ref, status: x.status, templateCode: x.templateCode, series: x.series, number: x.number, lookupCode: x.lookupCode, taxAuthorityCode: x.taxAuthorityCode, issuedAt: x.issuedAt, kind: x.kind, related: x.related });

  function create(draft, kind, related, idempotencyKey) {
    if (!idempotencyKey) throw new EInvoiceError('invalid', 'Thiếu idempotencyKey');
    if (byKey.has(idempotencyKey)) return view(invoices.get(byKey.get(idempotencyKey))); // gửi lại không sinh hoá đơn thứ hai
    const errors = validateDraft(draft);
    if (errors.length) throw new EInvoiceError('invalid', null, errors);
    const counterKey = `${draft.templateCode}${draft.series}`;
    const n = (counters.get(counterKey) || 0) + 1;
    counters.set(counterKey, n);
    seq += 1;
    const ref = `mock-${String(seq).padStart(6, '0')}`;
    const withCode = parseSeries(draft.series).withCode;
    const x = {
      ref,
      kind,
      related,
      status: 'issued',
      templateCode: draft.templateCode,
      series: draft.series,
      number: String(n), // số hoá đơn tối đa 8 chữ số, không bắt buộc số 0 đứng trước
      lookupCode: `TC${String(seq).padStart(8, '0')}`,
      taxAuthorityCode: withCode ? `M-${draft.series}-${String(n).padStart(8, '0')}` : null,
      issuedAt: now(),
      draft,
    };
    invoices.set(ref, x);
    byKey.set(idempotencyKey, ref);
    return view(x);
  }
  function successor(ref, draft, opts, kind, newStatus) {
    // gửi lại sau khi đã thành công (mất phản hồi): trả kết quả cũ, không báo lỗi trạng thái vì hoá đơn gốc đã bị thay
    if (opts?.idempotencyKey && byKey.has(opts.idempotencyKey)) return view(invoices.get(byKey.get(opts.idempotencyKey)));
    const orig = get(ref);
    if (!['issued', 'accepted', 'adjusted'].includes(orig.status)) throw new EInvoiceError('state');
    if (!String(opts?.reason || '').trim()) throw new EInvoiceError('invalid', 'Thiếu lý do');
    const out = create(draft, kind, ref, opts.idempotencyKey);
    orig.status = newStatus;
    return out;
  }

  return {
    id: 'mock',
    async testConnection(config) {
      guard('testConnection');
      if (config?.user !== credentials.user || config?.password !== credentials.password) throw new EInvoiceError('auth');
      return { ok: true };
    },
    async issue(draft, opts = {}) {
      guard('issue');
      return create(draft, 'original', null, opts.idempotencyKey);
    },
    async replace(ref, draft, opts = {}) {
      guard('replace');
      return successor(ref, draft, opts, 'replace', 'replaced');
    },
    async adjust(ref, draft, opts = {}) {
      guard('adjust');
      return successor(ref, draft, opts, 'adjust', 'adjusted');
    },
    async cancel(ref, reason) {
      guard('cancel');
      const x = get(ref);
      if (x.status !== 'issued') throw new EInvoiceError('state');
      if (!String(reason || '').trim()) throw new EInvoiceError('invalid', 'Thiếu lý do');
      x.status = 'cancelled';
      return view(x);
    },
    async status(ref) {
      guard('status');
      return view(get(ref));
    },
    async download(ref, format) {
      guard('download');
      const x = get(ref);
      const d = x.draft;
      if (format === 'xml') {
        const lines = d.lines.map((l) => `<HHDVu><STT>${l.no}</STT><THHDVu>${xmlEscape(l.name)}</THHDVu><DVTinh>${xmlEscape(l.unit)}</DVTinh><SLuong>${l.qty}</SLuong><DGia>${l.price}</DGia><ThTien>${l.amount}</ThTien><TSuat>${xmlEscape(l.vat)}</TSuat></HHDVu>`).join('');
        return { contentType: 'application/xml', body: `<?xml version="1.0" encoding="UTF-8"?><HDon><DLHDon><TTChung><KHMSHDon>${x.templateCode}</KHMSHDon><KHHDon>${x.series}</KHHDon><SHDon>${x.number}</SHDon><NLap>${d.issueDate}</NLap><DVTTe>${d.currency}</DVTTe></TTChung><NDHDon><NBan><Ten>${xmlEscape(d.seller.name)}</Ten><MST>${xmlEscape(d.seller.taxCode)}</MST></NBan><NMua><Ten>${xmlEscape(d.buyer.name)}</Ten><MST>${xmlEscape(d.buyer.taxCode)}</MST></NMua><DSHHDVu>${lines}</DSHHDVu><TToan><TgTCThue>${d.totals.net}</TgTCThue><TgTThue>${d.totals.vat}</TgTThue><TgTTTBSo>${d.totals.total}</TgTTTBSo><TgTTTBChu>${xmlEscape(d.totals.inWords)}</TgTTTBChu></TToan></NDHDon></DLHDon><MCCQT>${x.taxAuthorityCode || ''}</MCCQT></HDon>` };
      }
      if (format === 'pdf') return { contentType: 'application/pdf', body: `%PDF-mock ${x.series} ${x.number}` };
      throw new EInvoiceError('invalid', 'Định dạng không hỗ trợ');
    },
  };
}

/** Khoá chống gửi trùng: một hoá đơn ERP chỉ có một hoá đơn điện tử cho mỗi loại (gốc, thay thế, điều chỉnh) */
export const idempotencyKey = ({ tenantId, invoiceId, kind = 'original', related = '' }) => `${tenantId}:${invoiceId}:${kind}${related ? `:${related}` : ''}`;

/**
 * Một lần chạy của việc nền finance.einvoice cho bản ghi einvoice { tenantId, invoiceId, kind, related, draft, attempts }.
 * Trả về phần cần cập nhật: status 'issued' (kèm result), 'queued' (thử lại lúc nextAt) hoặc 'failed' (lỗi không thử lại, cần người xử lý).
 */
export async function runEInvoiceJob(job, adapter, { now = () => Date.now() } = {}) {
  const attempts = (job.attempts || 0) + 1;
  const opts = { idempotencyKey: idempotencyKey(job), reason: job.reason };
  try {
    const result = job.kind === 'replace' ? await adapter.replace(job.related, job.draft, opts) : job.kind === 'adjust' ? await adapter.adjust(job.related, job.draft, opts) : await adapter.issue(job.draft, opts);
    return { status: 'issued', attempts, result, lastError: null };
  } catch (e) {
    const error = e instanceof EInvoiceError ? e : new EInvoiceError('unknown', String(e?.message || e));
    const delay = retryDelay(attempts, error);
    const lastError = { code: error.code, message: error.message, details: error.details };
    if (delay === null) return { status: 'failed', attempts, lastError };
    return { status: 'queued', attempts, lastError, nextAt: new Date(now() + delay * 1000).toISOString() };
  }
}
