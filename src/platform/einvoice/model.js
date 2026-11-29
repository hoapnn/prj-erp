// Mô hình hoá đơn điện tử chuẩn nội bộ (EInvoiceDraft) theo Nghị định 123/2020/NĐ-CP và Thông tư 78/2021/TT-BTC
// (đã sửa đổi bởi Nghị định 70/2025/NĐ-CP; kiểm tra văn bản hiện hành trước khi phát hành thật).
// ERP chỉ biết mô hình này; adapter của từng nhà cung cấp đổi nó sang định dạng riêng. Logic thuần, dùng lại ở backend.
import { amountInWords } from './words';

/** Ký hiệu mẫu số (1 chữ số) */
export const TEMPLATES = {
  1: 'Hoá đơn giá trị gia tăng',
  2: 'Hoá đơn bán hàng',
  3: 'Hoá đơn bán tài sản công',
  4: 'Hoá đơn bán hàng dự trữ quốc gia',
  5: 'Tem, vé, thẻ và các chứng từ khác',
  6: 'Phiếu xuất kho kiêm vận chuyển nội bộ, phiếu xuất kho gửi bán hàng đại lý',
};
/** Chữ thứ tư của ký hiệu hoá đơn: loại hoá đơn */
export const SERIES_KINDS = { T: 'Doanh nghiệp, tổ chức đăng ký sử dụng với cơ quan thuế', D: 'Bán tài sản công, dự trữ quốc gia, đặc thù', L: 'Cơ quan thuế cấp theo từng lần phát sinh', M: 'Khởi tạo từ máy tính tiền', N: 'Phiếu xuất kho kiêm vận chuyển nội bộ', B: 'Phiếu xuất kho gửi bán hàng đại lý', G: 'Tem, vé, thẻ là hoá đơn GTGT', H: 'Tem, vé, thẻ là hoá đơn bán hàng' };

/** Thuế suất trên hoá đơn: mã nội bộ của dòng chứng từ → nhãn in trên hoá đơn */
export const VAT_LABELS = { 0: '0%', 5: '5%', 8: '8%', 10: '10%', exempt: 'KCT', notDeclared: 'KKKNT' };
// phần trăm nguyên: nhân số nguyên rồi chia 100 không dính sai số dấu phẩy động như nhân với 0.1
const VAT_PCT = { 0: 0, 5: 5, 8: 8, 10: 10, exempt: 0, notDeclared: 0 };
export const PAYMENT_METHODS = { TM: 'Tiền mặt', CK: 'Chuyển khoản', 'TM/CK': 'Tiền mặt hoặc chuyển khoản', DTCN: 'Đối trừ công nợ', KHAC: 'Khác' };

/** Ký hiệu hoá đơn 6 ký tự, ví dụ C26TAA: C/K (có mã hay không mã của cơ quan thuế), năm, loại, hai chữ người bán tự đặt */
export function parseSeries(series) {
  const m = /^([CK])(\d{2})([TDLMNBGH])([A-Z]{2})$/.exec(String(series || ''));
  if (!m) return null;
  return { withCode: m[1] === 'C', year: 2000 + Number(m[2]), kind: m[3], suffix: m[4] };
}

/** Mã số thuế: 10 số, 10 số + "-" + 3 số (đơn vị phụ thuộc), hoặc 12 số (số định danh cá nhân dùng làm mã số thuế) */
export const isTaxCode = (s) => /^(\d{10}(-\d{3})?|\d{12})$/.test(String(s || ''));
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || ''));
const precision = (currency) => (currency === 'VND' ? 0 : 2);
// toPrecision(15) bỏ phần lệch nhị phân (1.005 * 100 = 100.49999…) trước khi làm tròn
const roundTo = (n, p) => Math.round(Number((n * 10 ** p).toPrecision(15))) / 10 ** p;

/**
 * Hoá đơn của Tài chính (dòng: name, unit, qty, price, discount %, vat) → EInvoiceDraft.
 * seller: { name, taxCode, address, phone?, bank? }; buyer: { name, taxCode?, address, email?, contactName? }
 * config: { templateCode, series }; issueDate YYYY-MM-DD; fxRate khi tiền tệ khác VND.
 */
export function draftFromInvoice(inv, { seller, buyer, config, issueDate, fxRate = 1, paymentMethod = 'TM/CK' }) {
  const p = precision(inv.currency || 'VND');
  const lines = (inv.lines || []).map((l, i) => {
    const qty = Number(l.qty) || 0;
    const price = Number(l.price) || 0;
    const gross = qty * price;
    const discountRate = Number(l.discount) || 0;
    const amount = roundTo(gross * (1 - discountRate / 100), p);
    const vat = String(l.vat ?? 'exempt');
    return { no: i + 1, kind: 'goods', code: l.product || null, name: String(l.name || '').trim(), unit: l.unit || '', qty, price, discountRate, discount: roundTo(gross - amount, p), amount, vat };
  });
  const draft = {
    templateCode: String(config.templateCode),
    series: config.series,
    issueDate,
    currency: inv.currency || 'VND',
    fxRate: inv.currency && inv.currency !== 'VND' ? fxRate : 1,
    paymentMethod,
    seller,
    buyer,
    lines,
    ref: { invoiceId: inv.id, invoiceNumber: inv.number || null },
  };
  return { ...draft, totals: computeTotals(draft) };
}

/**
 * Tổng theo từng thuế suất: tiền thuế tính trên tổng tiền hàng của nhóm thuế suất rồi làm tròn một lần,
 * để tổng in trên hoá đơn không lệch vì làm tròn từng dòng.
 */
export function computeTotals(draft) {
  const p = precision(draft.currency);
  const groups = new Map();
  for (const l of draft.lines) {
    if (l.kind === 'note') continue;
    const sign = l.kind === 'discount' ? -1 : 1;
    const g = groups.get(l.vat) || { vat: l.vat, label: VAT_LABELS[l.vat] ?? l.vat, net: 0 };
    g.net = roundTo(g.net + sign * l.amount, p);
    groups.set(l.vat, g);
  }
  const byRate = [...groups.values()].map((g) => ({ ...g, vatAmount: roundTo((g.net * (VAT_PCT[g.vat] ?? 0)) / 100, p) }));
  const net = roundTo(byRate.reduce((t, g) => t + g.net, 0), p);
  const vat = roundTo(byRate.reduce((t, g) => t + g.vatAmount, 0), p);
  const total = roundTo(net + vat, p);
  return { byRate, net, vat, total, inWords: amountInWords(total, draft.currency), totalVnd: draft.currency === 'VND' ? total : Math.round(total * (draft.fxRate || 1)) };
}

/**
 * Kiểm tra trước khi gửi nhà cung cấp. Trả về [{ field, code }] (rỗng là hợp lệ).
 * Mã lỗi: required, template, series, seriesYear, taxCode, email, currency, fxRate, lines, qty, price, vat, totals.
 */
export function validateDraft(d) {
  const errs = [];
  const err = (field, code) => errs.push({ field, code });
  if (!TEMPLATES[d.templateCode]) err('templateCode', 'template');
  const s = parseSeries(d.series);
  if (!s) err('series', 'series');
  else if (d.issueDate && s.year !== Number(String(d.issueDate).slice(0, 4))) err('series', 'seriesYear'); // ký hiệu mang năm phát hành
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.issueDate || '')) err('issueDate', 'required');
  for (const f of ['name', 'taxCode', 'address']) if (!String(d.seller?.[f] || '').trim()) err(`seller.${f}`, 'required');
  if (d.seller?.taxCode && !isTaxCode(d.seller.taxCode)) err('seller.taxCode', 'taxCode');
  if (!String(d.buyer?.name || d.buyer?.contactName || '').trim()) err('buyer.name', 'required');
  // người mua là tổ chức có mã số thuế thì phải có địa chỉ; người mua cá nhân không bắt buộc mã số thuế
  if (d.buyer?.taxCode && !isTaxCode(d.buyer.taxCode)) err('buyer.taxCode', 'taxCode');
  if (d.buyer?.taxCode && !String(d.buyer?.address || '').trim()) err('buyer.address', 'required');
  if (d.buyer?.email && !isEmail(d.buyer.email)) err('buyer.email', 'email');
  if (!/^[A-Z]{3}$/.test(d.currency || '')) err('currency', 'currency');
  if (d.currency !== 'VND' && !(d.fxRate > 0)) err('fxRate', 'fxRate');
  const goods = (d.lines || []).filter((l) => l.kind !== 'note');
  if (!goods.length) err('lines', 'lines');
  (d.lines || []).forEach((l, i) => {
    if (l.kind === 'note') return;
    if (!String(l.name || '').trim()) err(`lines.${i}.name`, 'required');
    if (!(l.qty > 0)) err(`lines.${i}.qty`, 'qty');
    if (!(l.price >= 0)) err(`lines.${i}.price`, 'price');
    if (!(l.vat in VAT_LABELS)) err(`lines.${i}.vat`, 'vat');
  });
  if (d.totals) {
    const again = computeTotals(d);
    if (again.total !== d.totals.total || again.vat !== d.totals.vat) err('totals', 'totals');
  }
  return errs;
}
