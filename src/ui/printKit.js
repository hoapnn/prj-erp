// One printable A4 document (delivery note, goods receipt, stock voucher, payslip …) as an HTML string for printHtml().
// Pure: every label and value comes in already translated and formatted; this only lays it out and escapes it.
import { esc } from './print';

/**
 * doc: {
 *   title, number, date, org: { name, sub? },
 *   parties: [{ label, lines: [string] }],          boxes under the header (customer, warehouse …)
 *   columns: [{ label, right? }], rows: [[string]],  the table; a cell is text (escaped)
 *   totals: [{ label, value, grand? }],              right-aligned summary lines
 *   notes, signatures: [string]                      signature boxes at the foot
 * }
 */
export function docHtml(doc) {
  const { title, number, date, org = {}, parties = [], columns = [], rows = [], totals = [], notes, signatures = [] } = doc;
  const th = columns.map((c) => `<th${c.right ? ' class=r' : ''}>${esc(c.label)}</th>`).join('');
  const body = rows.map((r) => `<tr>${r.map((cell, i) => `<td${columns[i]?.right ? ' class=r' : ''}>${esc(cell)}</td>`).join('')}</tr>`).join('');
  const boxes = parties.map((p) => `<div class=box><small>${esc(p.label)}</small>${p.lines.filter(Boolean).map((l, i) => (i === 0 ? `<b>${esc(l)}</b>` : esc(l))).join('<br>')}</div>`).join('');
  const sum = totals.map((x) => `<div${x.grand ? ' class=g' : ''}><span>${esc(x.label)}</span><span>${esc(x.value)}</span></div>`).join('');
  const sig = signatures.map((s) => `<div class=sig>${esc(s)}</div>`).join('');
  return `<!doctype html><html><head><meta charset=utf-8><title>${esc(number || title)}</title><style>@page{size:A4;margin:16mm}body{font:12px/1.5 system-ui,sans-serif;color:#121614}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:16px}th{text-align:left;font-size:10px;text-transform:uppercase;color:#6f7572;border-bottom:1px solid #ccc;padding:6px 4px}td{padding:6px 4px;border-bottom:1px solid #eee;vertical-align:top}.r{text-align:right}.t{margin-left:auto;width:260px;margin-top:10px}.t div{display:flex;justify-content:space-between}.g{font-weight:700;font-size:14px;border-top:2px solid #121614;margin-top:4px;padding-top:4px}.h{display:flex;justify-content:space-between;border-bottom:2px solid #121614;padding-bottom:10px}.bx{display:flex;gap:16px;margin-top:12px}.box{flex:1;border:1px solid #ddd;border-radius:6px;padding:8px 10px}.box small{display:block;font-size:10px;text-transform:uppercase;color:#6f7572}.sigs{display:flex;gap:16px;margin-top:48px}.sig{flex:1;text-align:center;border-top:1px solid #121614;padding-top:6px;font-weight:600}</style></head><body>
<div class=h><div><h1>${esc(title)}</h1>${esc(number || '')}${date ? ` · ${esc(date)}` : ''}</div><div style="text-align:right"><b>${esc(org.name || '')}</b>${org.sub ? `<br>${esc(org.sub)}` : ''}</div></div>
${boxes ? `<div class=bx>${boxes}</div>` : ''}
<table><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table>
${sum ? `<div class=t>${sum}</div>` : ''}${notes ? `<p>${esc(notes)}</p>` : ''}${sig ? `<div class=sigs>${sig}</div>` : ''}</body></html>`;
}
