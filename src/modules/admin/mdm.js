// Master data quality (pure): naming convention, duplicate codes, duplicate Tax IDs, near-duplicate names and a
// check to run before a new customer, supplier or item is created.

export const SKU_PATTERN = /^[A-Z]{2,4}-[A-Z0-9]{2,10}$/;
/** the code without case, spaces and punctuation: "sp 0001", "SP-0001" and "Sp.0001" are one code */
export const squash = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** a Tax ID is 10 digits, or 10 digits + "-" + 3 digits for a branch */
export const taxDigits = (s) => String(s || '').replace(/[^0-9]/g, '');
export const taxFormatOk = (s) => /^\d{10}(-?\d{3})?$/.test(String(s || '').trim());

/** check digit of the 10-digit Tax ID (weights 31 29 23 19 17 13 7 5 3, 10 minus the sum modulo 11) */
export function taxChecksumOk(s) {
  const d = taxDigits(s).slice(0, 10);
  if (d.length !== 10) return false;
  const w = [31, 29, 23, 19, 17, 13, 7, 5, 3];
  const sum = w.reduce((n, x, i) => n + x * Number(d[i]), 0);
  const c = 10 - (sum % 11);
  return c < 10 && c === Number(d[9]);
}

const tokens = (s) => new Set(String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((x) => x.length > 1));
/** Jaccard similarity of the words of two names, 0 to 1 */
export function similarity(a, b) {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const t of x) if (y.has(t)) both++;
  return both / (x.size + y.size - both);
}

const dupGroups = (rows, keyOf) => {
  const by = {};
  for (const r of rows) { const k = keyOf(r); if (k) (by[k] ||= []).push(r); }
  return Object.entries(by).filter(([, v]) => v.length > 1);
};

/** Every problem in the partner and item masters, each with the records it concerns */
export function mdmReport({ partners, products, similar = 0.8 }) {
  const issues = [];
  for (const [k, rows] of dupGroups(partners, (p) => taxDigits(p.taxCode).slice(0, 10))) issues.push({ type: 'taxDup', key: k, ids: rows.map((r) => r.id), names: rows.map((r) => r.name) });
  for (const p of partners) {
    if (!p.taxCode) issues.push({ type: 'taxMissing', key: p.code, ids: [p.id], names: [p.name] });
    else if (!taxFormatOk(p.taxCode)) issues.push({ type: 'taxFormat', key: p.taxCode, ids: [p.id], names: [p.name] });
    else if (!taxChecksumOk(p.taxCode)) issues.push({ type: 'taxChecksum', key: p.taxCode, ids: [p.id], names: [p.name] });
  }
  for (const [k, rows] of dupGroups(products, (p) => squash(p.code))) issues.push({ type: 'codeDup', key: k, ids: rows.map((r) => r.id), names: rows.map((r) => r.name) });
  for (let i = 0; i < products.length; i++) for (let j = i + 1; j < products.length; j++) {
    if (squash(products[i].code) !== squash(products[j].code) && similarity(products[i].name, products[j].name) >= similar) issues.push({ type: 'nameSimilar', key: `${products[i].code} ~ ${products[j].code}`, ids: [products[i].id, products[j].id], names: [products[i].name, products[j].name] });
  }
  return issues;
}

/** Before creating: what stops it (block) and what only deserves a look (warn) */
export function checkNew({ kind, code, name, taxCode, partners, products, similar = 0.8 }) {
  const block = [];
  const warn = [];
  if (kind === 'partner') {
    if (taxCode) {
      if (!taxFormatOk(taxCode)) block.push({ rule: 'taxFormat' });
      else if (!taxChecksumOk(taxCode)) warn.push({ rule: 'taxChecksum' });
      const same = partners.filter((p) => taxDigits(p.taxCode).slice(0, 10) === taxDigits(taxCode).slice(0, 10) && taxDigits(taxCode).length >= 10);
      for (const p of same) block.push({ rule: 'taxDup', with: p.name });
    } else block.push({ rule: 'taxMissing' });
    for (const p of partners) if (name && similarity(p.name, name) >= similar && !block.some((b) => b.with === p.name)) warn.push({ rule: 'nameSimilar', with: p.name });
  } else {
    if (code && !SKU_PATTERN.test(String(code).trim())) warn.push({ rule: 'naming' });
    for (const p of products) if (code && squash(p.code) === squash(code)) block.push({ rule: 'codeDup', with: p.name });
    for (const p of products) if (name && similarity(p.name, name) >= similar && !block.some((b) => b.with === p.name)) warn.push({ rule: 'nameSimilar', with: p.name });
  }
  return { ok: block.length === 0, block, warn };
}
