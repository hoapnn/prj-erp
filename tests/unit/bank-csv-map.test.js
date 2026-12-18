import { describe, expect, it } from 'vitest';
import { detectMapping, sumLines } from '../../src/platform/bank/csvMap.js';
import { parseCsv, toRecords } from '../../src/platform/books/importFile.js';

describe('statement column detection', () => {
  it('reads a Vietnamese bank export', () => {
    const t = toRecords(parseCsv('Ngày giao dịch,Nội dung,Ghi nợ,Ghi có,Số tham chiếu\n02/11/2026,Thu tien HD-2026-0001,,1.000.000,FT1\n03/11/2026,Phi,"11.000",,FT2\n'));
    const { mapping, missing } = detectMapping(Object.keys(t[0]));
    expect(missing).toEqual([]);
    expect(mapping).toMatchObject({ date: 'ngàygiaodịch', description: 'nộidung', debit: 'ghinợ', credit: 'ghicó', ref: 'sốthamchiếu' });
    expect(sumLines(t, mapping)).toBe(989000);
  });
  it('reads a single signed amount column and reports what is missing', () => {
    const t = toRecords(parseCsv('Date,Description,Amount\n2026-11-02,x,500\n2026-11-03,y,-120.5\n'));
    const { mapping, missing } = detectMapping(Object.keys(t[0]));
    expect(missing).toEqual([]);
    expect(sumLines(t, mapping)).toBe(379.5);
    expect(detectMapping(['date', 'foo']).missing).toEqual(['description', 'amount']);
  });
});
