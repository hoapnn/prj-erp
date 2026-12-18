// CSV text for exports (pure; the browser download lives in ui/download.js).
// Strings that start with = + - @ are prefixed with an apostrophe so a spreadsheet never runs them as a formula.

/** One CSV cell: numbers as they are, text quoted when it holds a comma, quote or line break */
export function csvCell(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** columns: [{ label, key? , get?(row) }] → header + one line per row, CRLF separated */
export function toCsv(columns, rows) {
  const head = columns.map((c) => csvCell(c.label)).join(',');
  const body = rows.map((r) => columns.map((c) => csvCell(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(','));
  return [head, ...body].join('\r\n');
}
