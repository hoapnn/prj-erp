import { describe, expect, it } from 'vitest';
import { SKU_PATTERN, checkNew, mdmReport, similarity, squash, taxChecksumOk, taxFormatOk } from '../../src/modules/admin/mdm';
import { SOD_RULES } from '../../src/modules/admin/accessReview';

describe('codes and tax ids', () => {
  it('squash makes spelling variants one code', () => expect(['sp 0001', 'SP-0001', 'Sp.0001'].map(squash)).toEqual(['SP0001', 'SP0001', 'SP0001']));
  it('naming rule', () => { expect(SKU_PATTERN.test('GW-G2')).toBe(true); expect(SKU_PATTERN.test('gw g2')).toBe(false); expect(SKU_PATTERN.test('G-1')).toBe(false); });
  it('tax id format: 10 digits or 10 plus a 3 digit branch', () => { expect(taxFormatOk('0104831030')).toBe(true); expect(taxFormatOk('0104831030-001')).toBe(true); expect(taxFormatOk('12345')).toBe(false); expect(taxFormatOk('01048310AB')).toBe(false); });
  it('check digit', () => {
    // 010483103 + check digit: weights 31 29 23 19 17 13 7 5 3 -> sum mod 11
    const w = [31, 29, 23, 19, 17, 13, 7, 5, 3];
    const body = '010483103';
    const c = 10 - (w.reduce((n, x, i) => n + x * Number(body[i]), 0) % 11);
    if (c < 10) { expect(taxChecksumOk(`${body}${c}`)).toBe(true); expect(taxChecksumOk(`${body}${(c + 1) % 10}`)).toBe(false); }
    expect(taxChecksumOk('123')).toBe(false);
  });
  it('word similarity', () => { expect(similarity('Dried mango 1 kg', 'dried mango 1kg pack')).toBeGreaterThan(0.3); expect(similarity('Oak table', 'Steel bolt')).toBe(0); expect(similarity('', 'x')).toBe(0); });
});

describe('report and creation check', () => {
  const partners = [{ id: 'a', code: 'KH-1', name: 'An Phu Foods', taxCode: '0312345678' }, { id: 'b', code: 'KH-2', name: 'An Phú Foods Co', taxCode: '0312345678-001' }, { id: 'c', code: 'NCC-1', name: 'Tan Tien', taxCode: '' }];
  const products = [{ id: 'p1', code: 'SP-0001', name: 'Green tea 500 g' }, { id: 'p2', code: 'sp 0001', name: 'Tea (green) 500g' }, { id: 'p3', code: 'GW-G2', name: 'Gateway G2' }];
  it('finds duplicate Tax IDs, missing ones and duplicate codes', () => {
    const types = mdmReport({ partners, products }).map((i) => i.type);
    expect(types).toContain('taxDup');
    expect(types).toContain('taxMissing');
    expect(types).toContain('codeDup');
  });
  it('blocks a duplicate Tax ID or code, warns on a loose name or code', () => {
    expect(checkNew({ kind: 'partner', name: 'New Co', taxCode: '0312345678', partners, products }).block.map((b) => b.rule)).toContain('taxDup');
    expect(checkNew({ kind: 'partner', name: 'New Co', taxCode: '', partners, products }).block.map((b) => b.rule)).toEqual(['taxMissing']);
    expect(checkNew({ kind: 'partner', name: 'New Co', taxCode: '12', partners, products }).ok).toBe(false);
    const i = checkNew({ kind: 'item', code: 'sp-0001', name: 'Brand new thing', partners, products });
    expect(i.ok).toBe(false);
    expect(checkNew({ kind: 'item', code: 'ab', name: 'Brand new thing', partners, products })).toMatchObject({ ok: true, warn: [{ rule: 'naming' }] });
    expect(checkNew({ kind: 'item', code: 'NEW-01', name: 'Fresh item', partners, products })).toMatchObject({ ok: true, warn: [] });
  });
});

describe('blueprint SoD pairs', () => {
  it('has the five pairs of the blueprint', () => ['vendor', 'po', 'grn', 'price', 'hrghost'].forEach((id) => expect(SOD_RULES.map((r) => r.id)).toContain(id)));
});
