import { describe, expect, it } from 'vitest';
import { entryPrintHtml, invoicePrintHtml, receiptPrintHtml } from '../../src/platform/books/printDocs';

const t = (k) => k.split('.').pop();
const fmt = (n) => `#${n}`;
const seller = { name: 'Công ty <An Phú>', taxCode: '0312345678', address: 'Q1, TP.HCM' };

describe('printed documents', () => {
  it('invoice: escapes text, numbers lines, writes the total in words, marks a draft', () => {
    const html = invoicePrintHtml({ number: 'HD-0001', date: '2026-11-23', currency: 'VND', seller, buyer: { name: 'A & B', taxCode: '0109876543' }, lines: [{ name: 'Máy <chủ>', unit: 'cái', qty: 2, price: 500000, vat: '10%', amount: 1000000 }], net: 1000000, vat: 100000, total: 1100000 }, t, fmt);
    expect(html).toContain('Công ty &lt;An Phú&gt;');
    expect(html).toContain('A &amp; B');
    expect(html).toContain('Máy &lt;chủ&gt;');
    expect(html).toContain('Một triệu một trăm nghìn đồng');
    expect(html).toContain('HD-0001');
    expect(html).not.toContain('class="draft"');
    expect(invoicePrintHtml({ date: 'x', currency: 'VND', buyer: { name: 'B' }, lines: [], net: 0, vat: 0, total: 0, draft: true }, t, fmt)).toContain('class="draft"');
  });
  it('receipt: amount in words, three signatures', () => {
    const html = receiptPrintHtml({ number: 'PT-0001', date: '2026-11-23', currency: 'VND', seller, payer: 'Hưng Thịnh', amount: 250000, method: 'Chuyển khoản', invoiceNumber: 'HD-0001' }, t, fmt);
    expect(html).toContain('Hai trăm năm mươi nghìn đồng');
    expect(html.match(/<div><b>/g)).toHaveLength(3);
  });
  it('entry: totals of debit and credit, empty cell for zero', () => {
    const html = entryPrintHtml({ number: 'BT-0001', date: '2026-11-10', memo: 'Góp vốn', seller, lines: [{ account: '112', name: 'Tiền gửi', debit: 5000000, credit: 0 }, { account: '4112', name: 'Vốn', debit: 0, credit: 5000000 }] }, t, fmt);
    expect(html).toContain('<b>#5000000</b></td><td class="r"><b>#5000000</b>');
    expect(html).toContain('<td class="r"></td><td class="r">#5000000</td>');
  });
});
