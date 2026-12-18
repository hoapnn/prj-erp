// Printable documents (A4): invoice, receipt and journal entry, in the Vietnamese layout accountants file:
// seller block, numbered lines, amount in words, signature boxes. Pure: data in, HTML string out.
// Labels come from `t` (books.print.*); money from `fmt(amount)`; the caller prints the string with ui/print.
import { amountInWords } from '../einvoice/words';

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const CSS = '@page{size:A4;margin:16mm}body{font:12.5px/1.5 system-ui,"Segoe UI",sans-serif;color:#121614}h1{font-size:21px;margin:0;letter-spacing:.04em;text-align:center}.c{text-align:center}.sub{color:#555;text-align:center;margin:2px 0 10px}.box{border:1px solid #bbb;border-radius:4px;padding:8px 10px;margin:8px 0}table{width:100%;border-collapse:collapse;margin-top:10px}th{font-size:11px;text-align:left;border:1px solid #999;padding:5px 6px;background:#f3f4f3}td{border:1px solid #ccc;padding:5px 6px;vertical-align:top}.r{text-align:right}.t{margin-left:auto;width:300px;margin-top:10px}.t div{display:flex;justify-content:space-between;padding:2px 0}.g{font-weight:700;font-size:14px;border-top:2px solid #121614;margin-top:4px;padding-top:4px}.sig{display:flex;justify-content:space-around;margin-top:34px;text-align:center}.sig div{min-width:150px}.sig small{color:#666}.note{margin-top:22px;color:#777;font-size:10.5px}.draft:before{content:"NHÁP";position:fixed;top:40%;left:28%;font-size:110px;color:rgba(0,0,0,.06);transform:rotate(-20deg)}';

const page = (title, body, draft) => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body${draft ? ' class="draft"' : ''}>${body}</body></html>`;

const seller = (s, label) => (s?.name ? `<div class="box"><b>${esc(label)}: ${esc(s.name)}</b>${s.taxCode ? `<br>MST: ${esc(s.taxCode)}` : ''}${s.address ? `<br>${esc(s.address)}` : ''}</div>` : '');
const sign = (pairs, hint) => `<div class="sig">${pairs.map((p) => `<div><b>${esc(p)}</b><br><small>${esc(hint)}</small></div>`).join('')}</div>`;
const words = (t, amount, currency) => `<p><b>${esc(t('books.print.words'))}:</b> <i>${esc(amountInWords(amount, currency))}.</i></p>`;

/** doc: { number, date, dueDate, currency, draft, seller, buyer: { name, taxCode, address, contact }, lines: [{ name, unit, qty, price, discountPct, vat, amount }], net, vat, total, notes } */
export function invoicePrintHtml(doc, t, fmt) {
  const rows = doc.lines.map((l, n) => `<tr><td class="r">${n + 1}</td><td>${esc(l.name)}</td><td>${esc(l.unit)}</td><td class="r">${l.qty}</td><td class="r">${fmt(l.price)}</td><td class="r">${esc(l.vat)}</td><td class="r">${fmt(l.amount)}</td></tr>`).join('');
  const b = doc.buyer || {};
  const body = `<h1>${esc(t('books.print.invoice'))}</h1>
  <p class="sub">${esc(t('books.print.no'))}: <b>${esc(doc.number || t('books.print.draft'))}</b> · ${esc(t('books.print.date'))}: ${esc(doc.date || '')}${doc.dueDate ? ` · ${esc(t('books.print.due'))}: ${esc(doc.dueDate)}` : ''}</p>
  ${seller(doc.seller, t('books.print.seller'))}
  <div class="box"><b>${esc(t('books.print.buyer'))}: ${esc(b.name)}</b>${b.taxCode ? `<br>${esc(t('books.print.taxCode'))}: ${esc(b.taxCode)}` : ''}${b.address ? `<br>${esc(t('books.print.address'))}: ${esc(b.address)}` : ''}${b.contact ? `<br>${esc(b.contact)}` : ''}</div>
  <table><thead><tr><th>#</th><th>${esc(t('books.print.item'))}</th><th>${esc(t('books.print.unit'))}</th><th class="r">${esc(t('books.print.qty'))}</th><th class="r">${esc(t('books.print.price'))}</th><th class="r">${esc(t('books.print.vat'))}</th><th class="r">${esc(t('books.print.amount'))}</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="t"><div><span>${esc(t('books.print.net'))}</span><span>${fmt(doc.net)}</span></div><div><span>${esc(t('books.print.vatTotal'))}</span><span>${fmt(doc.vat)}</span></div><div class="g"><span>${esc(t('books.print.grand'))}</span><span>${fmt(doc.total)}</span></div></div>
  ${words(t, doc.total, doc.currency)}${doc.notes ? `<p>${esc(doc.notes)}</p>` : ''}
  ${sign([t('books.print.signBuyer'), t('books.print.signSeller')], t('books.print.signHint'))}
  <p class="note">${esc(t('books.print.notEinvoice'))}</p>`;
  return page(doc.number || t('books.print.draft'), body, doc.draft);
}

/** doc: { number, date, currency, seller, payer, amount, method, ref, invoiceNumber } */
export function receiptPrintHtml(doc, t, fmt) {
  const body = `<h1>${esc(t('books.print.receipt'))}</h1>
  <p class="sub">${esc(t('books.print.no'))}: <b>${esc(doc.number)}</b> · ${esc(t('books.print.date'))}: ${esc(doc.date)}</p>
  ${seller(doc.seller, t('books.print.seller'))}
  <div class="box"><b>${esc(t('books.print.signPayer'))}: ${esc(doc.payer)}</b>${doc.invoiceNumber ? `<br>${esc(t('books.print.forInvoice'))}: ${esc(doc.invoiceNumber)}` : ''}${doc.method ? `<br>${esc(t('books.print.method'))}: ${esc(doc.method)}` : ''}${doc.ref ? `<br>${esc(t('books.print.ref'))}: ${esc(doc.ref)}` : ''}</div>
  <div class="t"><div class="g"><span>${esc(t('books.print.amount'))}</span><span>${fmt(doc.amount)}</span></div></div>
  ${words(t, doc.amount, doc.currency)}
  ${sign([t('books.print.signPayer'), t('books.print.signCashier'), t('books.print.signChief')], t('books.print.signHint'))}`;
  return page(doc.number, body, false);
}

/** doc: { number, date, memo, seller, lines: [{ account, name, partner, debit, credit }] } (debit/credit are numbers; 0 prints empty) */
export function entryPrintHtml(doc, t, fmt) {
  const sum = (k) => doc.lines.reduce((s, l) => s + (Number(l[k]) || 0), 0);
  const cell = (v) => (v ? fmt(v) : '');
  const rows = doc.lines.map((l) => `<tr><td>${esc(l.account)}</td><td>${esc(l.name)}${l.partner ? `<br><small>${esc(l.partner)}</small>` : ''}</td><td class="r">${cell(l.debit)}</td><td class="r">${cell(l.credit)}</td></tr>`).join('');
  const body = `<h1>${esc(t('books.print.entry'))}</h1>
  <p class="sub">${esc(t('books.print.no'))}: <b>${esc(doc.number)}</b> · ${esc(t('books.print.date'))}: ${esc(doc.date)}</p>
  ${seller(doc.seller, t('books.print.seller'))}
  ${doc.memo ? `<p><b>${esc(t('books.print.memo'))}:</b> ${esc(doc.memo)}</p>` : ''}
  <table><thead><tr><th>${esc(t('books.print.account'))}</th><th></th><th class="r">${esc(t('books.print.debit'))}</th><th class="r">${esc(t('books.print.credit'))}</th></tr></thead><tbody>${rows}<tr><td colspan="2" class="r"><b>${esc(t('books.total'))}</b></td><td class="r"><b>${fmt(sum('debit'))}</b></td><td class="r"><b>${fmt(sum('credit'))}</b></td></tr></tbody></table>
  ${sign([t('books.print.signPrepared'), t('books.print.signChief')], t('books.print.signHint'))}`;
  return page(doc.number, body, false);
}
