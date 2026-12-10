// Pure rules for the new-organization wizard (#/console/new): which fields each step needs and the
// accounting set-up (chart, fiscal year, legal entity, branch) saved on the tenant. Decisions E1/E5:
// new tenants default to the TT99/2025 chart and a fiscal year is mandatory at creation.

export const CHARTS = ['tt99', 'tt200', 'tt133'];
export const STEPS = ['org', 'plan', 'books', 'entity'];

/** @returns {{chart:string, fyYear:number, fyStartMonth:number, currency:string, legalName:string, taxCode:string, branchName:string, branchCode:string}} */
export function defaultSetup(today = '2026-01-01') {
  return { chart: 'tt99', fyYear: Number(today.slice(0, 4)), fyStartMonth: 1, currency: 'VND', legalName: '', taxCode: '', branchName: 'Trụ sở chính', branchCode: 'HQ' };
}

/** Vietnamese tax code: 10 digits, optionally followed by -NNN for a branch */
export const isTaxCode = (s) => /^\d{10}(-\d{3})?$/.test(String(s || '').trim());

/** First and last day of the fiscal year that starts in `fyStartMonth` of `fyYear` */
export function fiscalYearRange(fyYear, fyStartMonth) {
  const m = Math.min(12, Math.max(1, Math.trunc(fyStartMonth) || 1));
  const pad = (n) => String(n).padStart(2, '0');
  const start = `${fyYear}-${pad(m)}-01`;
  const endYear = m === 1 ? fyYear : fyYear + 1;
  const endMonth = m === 1 ? 12 : m - 1;
  const endDay = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate();
  return { start, end: `${endYear}-${pad(endMonth)}-${pad(endDay)}` };
}

/**
 * Error keys for one step ({} when it is fine).
 * @param {'org'|'plan'|'books'|'entity'} step
 * @param {any} f wizard form
 */
export function stepErrors(step, f, { taken = false } = {}) {
  const e = {};
  if (step === 'org') {
    if (!String(f.name || '').trim()) e.name = 'required';
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(String(f.domain || '').trim())) e.domain = 'domain';
    else if (taken) e.domain = 'taken';
    if (!String(f.adminName || '').trim()) e.adminName = 'required';
    if (!/^\S+@\S+\.\S+$/.test(String(f.adminEmail || '').trim())) e.adminEmail = 'email';
  } else if (step === 'plan') {
    if (!f.plan) e.plan = 'required';
    if (!f.modules || !Object.keys(f.modules).length) e.modules = 'required';
  } else if (step === 'books') {
    if (!CHARTS.includes(f.chart)) e.chart = 'chart';
    if (!(f.fyYear >= 2000 && f.fyYear <= 2100)) e.fyYear = 'year';
    if (!(f.fyStartMonth >= 1 && f.fyStartMonth <= 12)) e.fyStartMonth = 'month';
  } else if (step === 'entity') {
    if (!String(f.legalName || '').trim()) e.legalName = 'required';
    if (f.taxCode && !isTaxCode(f.taxCode)) e.taxCode = 'taxCode';
    if (!String(f.branchName || '').trim()) e.branchName = 'required';
  }
  return e;
}

/** Setup block stored on the tenant record */
export function buildSetup(f) {
  const { start, end } = fiscalYearRange(Number(f.fyYear), Number(f.fyStartMonth));
  return {
    chart: f.chart,
    currency: f.currency || 'VND',
    fiscalYear: { start, end },
    legalEntity: { name: f.legalName.trim(), taxCode: (f.taxCode || '').trim() || null },
    branch: { name: f.branchName.trim(), code: (f.branchCode || 'HQ').trim().toUpperCase() },
  };
}
