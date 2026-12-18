// Dữ liệu kê khai BHXH / TNCN / VAT từ bảng lương và sổ sách
import { describe, expect, it } from 'vitest';
import { payslip } from '../../src/modules/hr/data/calc';
import { toCsv, vatRows } from '../../src/platform/books/declare';
import { insuranceRows, pitRows } from '../../src/modules/hr/data/declare';

const people = {
  a: { name: 'An', code: 'NV-001', profile: { siBookNo: '7912345678', hiCardNo: 'DN4797912345678', taxCode: '8001234567' } },
  b: { name: 'Bình "Bi"', code: 'NV-002', profile: {} },
  c: { name: 'Chi', code: 'NV-003', profile: {} },
};
const run = {
  month: '2026-11',
  slips: {
    a: payslip({ salary: 30_000_000, allowance: 0, dependents: 1, contract: 'indefinite' }, 0),
    b: payslip({ salary: 20_000_000, siSalary: 10_000_000, allowance: 0, dependents: 0, contract: 'fixed' }, 0),
    c: payslip({ salary: 12_000_000, allowance: 0, dependents: 0, contract: 'probation' }, 0),
  },
};

describe('mức lương đóng BHXH', () => {
  it('hồ sơ có mức đóng riêng thì tính trên mức đó, không phải lương cơ bản', () => {
    expect(run.slips.b.emp).toEqual({ bhxh: 800_000, bhyt: 150_000, bhtn: 100_000 });
    expect(run.slips.b.insuredBase).toBe(10_000_000);
  });
  it('thử việc không đóng', () => {
    expect(run.slips.c.insEmp).toBe(0);
    expect(run.slips.c.insuredBase).toBe(0);
  });
});

describe('kê khai bảo hiểm', () => {
  const rows = insuranceRows(run, people);
  it('bỏ người không đóng, sắp theo mã, có số sổ và thẻ', () => {
    expect(rows).toHaveLength(3); // tiêu đề + 2 người
    expect(rows[1].slice(1, 6)).toEqual(['NV-001', 'An', '7912345678', 'DN4797912345678', 30_000_000]);
    expect(rows[2][2]).toBe('Bình "Bi"');
  });
  it('tổng cột khớp bảng lương', () => {
    expect(rows[1][12]).toBe(run.slips.a.insEmp);
    expect(rows[1][13]).toBe(run.slips.a.insEr);
  });
});

describe('kê khai TNCN', () => {
  const rows = pitRows(run, people);
  it('mỗi người một dòng kèm dòng tổng', () => {
    expect(rows).toHaveLength(5);
    const total = rows[4];
    expect(total[8]).toBe(run.slips.a.tax + run.slips.b.tax + run.slips.c.tax);
    expect(rows[1][3]).toBe('8001234567');
  });
});

describe('CSV', () => {
  it('có BOM, nháy kép được nhân đôi, dòng cách nhau CRLF', () => {
    const csv = toCsv([['a', 'b"c'], [1, 2]]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('"b""c"');
    expect(csv.split('\r\n')).toHaveLength(2);
  });
});

describe('kê khai VAT', () => {
  it('bán ra, mua vào, tổng hợp; số phải nộp ở dòng cuối', () => {
    const data = {
      output: [{ number: 'HD-1', date: '2026-11-03T00:00:00Z', partner_name: 'KH', tax_code: '0301', net: '1000', vat: '100' }],
      input: [{ invoice_no: 'AB-1', date: '2026-11-04', partner_name: 'NCC', tax_code: null, net: '400', vat: '40' }],
      summary: { outputNet: 1000, outputVat: 100, inputNet: 400, inputVat: 40, payable: 60 },
    };
    const rows = vatRows(data);
    expect(rows[1]).toEqual(['', 'HD-1', '2026-11-03', 'KH', '0301', 1000, 100]);
    expect(rows.at(-1)[6]).toBe(60);
  });
});
