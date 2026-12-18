// Printable quote (browser print → "Save as PDF"). Rendered into a hidden frame so the app itself isn't printed.
import { fmtDay, fmtMoney } from '../../../platform/format';
import { vatRate } from '../../../platform/data/vn';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function quoteHtml({ quote, deal, contact, partner, org, author }) {
  const cur = quote.currency;
  const rows = quote.lines
    .map((l, i) => {
      const amount = l.qty * l.price * (1 - (l.discount || 0) / 100);
      return `<tr><td>${i + 1}</td><td><b>${esc(l.name)}</b><br><span class="muted">per ${esc(l.unit)}</span></td><td class="r">${Number(l.qty).toLocaleString('en-US')}</td><td class="r">${fmtMoney(l.price, cur)}</td><td class="r">${l.discount ? `${l.discount}%` : '—'}</td><td class="r">${l.vat === 'exempt' ? 'Exempt' : `${l.vat}%`}</td><td class="r">${fmtMoney(amount, cur)}</td></tr>`;
    })
    .join('');
  const vat = quote.lines.reduce((s, l) => s + l.qty * l.price * (1 - (l.discount || 0) / 100) * vatRate(l.vat), 0);
  const net = quote.lines.reduce((s, l) => s + l.qty * l.price * (1 - (l.discount || 0) / 100), 0);
  const addr = partner?.address ? [partner.address.street, partner.address.ward, partner.address.province].filter(Boolean).join(', ') : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(quote.number)} · ${esc(deal.company)}</title><style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font: 12px/1.5 "Plus Jakarta Sans", system-ui, sans-serif; color: #121614; margin: 0; }
  h1 { font-size: 22px; margin: 0 0 2px; letter-spacing: -.02em; } .muted { color: #6f7572; font-size: 11px; }
  .top { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #121614; padding-bottom: 12px; margin-bottom: 16px; }
  .cols { display: flex; gap: 32px; margin-bottom: 16px; } .cols div { flex: 1; } .label { font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: #6f7572; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; } th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; color: #6f7572; border-bottom: 1px solid #ccc; padding: 6px 4px; }
  td { padding: 7px 4px; border-bottom: 1px solid #eee; vertical-align: top; } .r { text-align: right; white-space: nowrap; }
  .totals { margin-left: auto; width: 280px; margin-top: 12px; } .totals div { display: flex; justify-content: space-between; padding: 3px 0; } .totals .grand { border-top: 2px solid #121614; margin-top: 4px; padding-top: 6px; font-size: 15px; font-weight: 700; }
  .notes { margin-top: 20px; padding: 10px 12px; background: #f4f6f5; border-radius: 8px; white-space: pre-wrap; } .sign { margin-top: 40px; display: flex; justify-content: space-between; } .sign div { width: 45%; text-align: center; }
  </style></head><body>
  <div class="top"><div><h1>Quotation</h1><div class="muted">${esc(quote.number)} · issued ${fmtDay(quote.sentAt || quote.createdAt)}${quote.validUntil ? ` · valid until ${fmtDay(quote.validUntil)}` : ''}</div></div>
  <div style="text-align:right"><b>${esc(org.name)}</b><br><span class="muted">${esc(org.domain || '')}</span></div></div>
  <div class="cols"><div><div class="label">Customer</div><b>${esc(deal.company)}</b>${partner ? ` <span class="muted">(${esc(partner.code)})</span>` : ''}<br>${partner?.taxCode ? `Tax code ${esc(partner.taxCode)}<br>` : ''}${esc(addr)}</div>
  <div><div class="label">Attention</div>${esc(contact?.name || '')}<br><span class="muted">${esc(contact?.title || '')}${contact?.email ? ` · ${esc(contact.email)}` : ''}</span></div>
  <div><div class="label">Prepared by</div>${esc(author?.name || '')}<br><span class="muted">${esc(deal.name)}</span></div></div>
  <table><thead><tr><th>#</th><th>Item</th><th class="r">Qty</th><th class="r">Unit price</th><th class="r">Disc.</th><th class="r">VAT</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="totals"><div><span>Subtotal</span><span>${fmtMoney(net, cur)}</span></div><div><span>VAT</span><span>${fmtMoney(vat, cur)}</span></div><div class="grand"><span>Total (${esc(cur)})</span><span>${fmtMoney(net + vat, cur)}</span></div></div>
  ${quote.notes ? `<div class="notes">${esc(quote.notes)}</div>` : ''}
  <div class="sign"><div><div class="label">For ${esc(deal.company)}</div><br><br><br>Signature &amp; stamp</div><div><div class="label">For ${esc(org.name)}</div><br><br><br>${esc(author?.name || '')}</div></div>
  </body></html>`;
}

/** Opens the browser's print dialog for the quote (choose "Save as PDF" to get a file) */
export function printQuote(args) {
  const html = quoteHtml(args);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      // printing blocked in this frame: show the quote in a new tab instead
      const w = window.open('', '_blank');
      if (w) {
        w.document.write(html);
        w.document.close();
      }
    }
    setTimeout(() => frame.remove(), 60000);
  }, 250);
}
