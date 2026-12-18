import { describe, expect, it } from 'vitest';
import { docHtml } from '../../src/ui/printKit';

describe('docHtml', () => {
  const doc = {
    title: 'Phiếu giao hàng', number: 'GH-2026-0001', date: '20/10/2026', org: { name: 'Vạn Vật Số', sub: 'vanvatso.vn' },
    parties: [{ label: 'Khách hàng', lines: ['A & B <Co>', 'Hà Nội'] }],
    columns: [{ label: '#' }, { label: 'Mặt hàng' }, { label: 'SL', right: true }],
    rows: [['1', 'Giấy <A4>', '10']],
    totals: [{ label: 'Tổng', value: '10', grand: true }],
    notes: 'Giao trong giờ hành chính', signatures: ['Người giao', 'Người nhận'],
  };
  it('lays out header, boxes, table, totals and signatures', () => {
    const h = docHtml(doc);
    expect(h).toContain('<h1>Phiếu giao hàng</h1>GH-2026-0001 · 20/10/2026');
    expect(h).toContain('<th class=r>SL</th>');
    expect(h).toContain('<td class=r>10</td>');
    expect(h).toContain('class=g');
    expect(h.match(/class=sig>/g)).toHaveLength(2);
    expect(h).toContain('Giao trong giờ hành chính');
  });
  it('escapes everything that comes from data', () => {
    const h = docHtml(doc);
    expect(h).toContain('A &amp; B &lt;Co&gt;');
    expect(h).toContain('Giấy &lt;A4&gt;');
    expect(h).not.toContain('<Co>');
  });
  it('leaves out empty sections', () => {
    const h = docHtml({ title: 'X', columns: [{ label: 'a' }], rows: [] });
    expect(h).not.toContain('class=bx');
    expect(h).not.toContain('class=sigs');
    expect(h).not.toContain('class=t>');
  });
});
