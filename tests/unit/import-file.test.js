import { describe, expect, it } from 'vitest';
import { API_KIND, buildRows, parseAmount, parseCsv, parseDate, sha256Hex, templateCsv, toRecords } from '../../src/platform/books/importFile';

describe('CSV', () => {
  it('tách ô có ngoặc kép, dấu phẩy trong ô, CRLF, BOM và chấm phẩy', () => {
    expect(parseCsv('﻿a,b\r\n"x, y","có ""trích"""\r\n')).toEqual([['a', 'b'], ['x, y', 'có "trích"']]);
    expect(parseCsv('a;b\n1;2\n\n3;4')).toEqual([['a', 'b'], ['1', '2'], ['3', '4']]);
  });
  it('bản ghi theo tiêu đề, số dòng tính cả dòng tiêu đề', () => {
    expect(toRecords(parseCsv('Mã, Tên Hàng\nA,Xoài\nB,Điều'))).toEqual([{ line: 2, mã: 'A', tênhàng: 'Xoài' }, { line: 3, mã: 'B', tênhàng: 'Điều' }]);
  });
});

describe('số và ngày', () => {
  it.each([['1.234.567', 1234567], ['1.234.567,5', 1234567.5], ['1,234,567.5', 1234567.5], ['1234.5', 1234.5], ['1,5', 1.5], ['150000', 150000], ['', undefined]])('%s → %s', (s, n) => expect(parseAmount(s)).toBe(n));
  it('chữ không phải số', () => expect(parseAmount('abc')).toBeNaN());
  it('ngày dd/mm/yyyy', () => expect([parseDate('5/1/2026'), parseDate('2026-01-05')]).toEqual(['2026-01-05', '2026-01-05']));
});

describe('dựng dòng nhập', () => {
  it('đối tác: vai trò, hạn thanh toán, lỗi thiếu tên', () => {
    const { rows, errors } = buildRows('partner', toRecords(parseCsv('code,name,taxCode,paymentTermDays,roles\nKH1,Cty A,0312345678,30,customer;supplier\nKH2,,,,')));
    expect(rows).toEqual([{ sourceKey: 'KH1', data: { code: 'KH1', name: 'Cty A', taxCode: '0312345678', paymentTermDays: 30, roles: ['customer', 'supplier'] } }]);
    expect(errors).toEqual([{ line: 3, field: 'code', message: 'Thiếu mã hoặc tên' }]);
  });
  it('hàng hoá: giá kiểu Việt, thuế có dấu %', () => {
    const { rows, errors } = buildRows('product', toRecords(parseCsv('code,name,unit,unitPrice,vatCode\nSP1,Xoài,kg,"1.500.000",8%\nSP2,Điều,kg,abc,10')));
    expect(rows[0].data).toMatchObject({ unitPrice: 1500000, vatCode: '8' });
    expect(errors[0]).toMatchObject({ line: 3, field: 'unitPrice' });
  });
  it('số dư đầu kỳ: gom các dòng cùng bút toán, Nợ/Có là số', () => {
    const csv = 'entry,date,account,debit,credit,partnerCode,memo\nOB1,01/01/2026,112,"500.000.000",,,Tiền gửi\nOB1,01/01/2026,411,,500000000,,\nOB2,01/01/2026,131,1000000,,KH1,Nợ KH';
    const { rows, errors } = buildRows('opening', toRecords(parseCsv(csv)));
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ sourceKey: 'OB1', data: { date: '2026-01-01', kind: 'opening', lines: [{ account: '112', debit: 500000000, credit: 0 }, { account: '411', debit: 0, credit: 500000000 }] } });
    expect(rows[1].data.lines[0].partnerCode).toBe('KH1');
    expect(API_KIND.opening).toBe('journal');
  });
  it('tệp mẫu đọc lại được', () => {
    for (const k of ['partner', 'product', 'opening']) expect(buildRows(k, toRecords(parseCsv(templateCsv(k)))).errors).toEqual([]);
  });
});

describe('SHA-256', () => {
  it('khớp giá trị chuẩn', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('a'.repeat(1000))).toBe('41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3');
  });
});
