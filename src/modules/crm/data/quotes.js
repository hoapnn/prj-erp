// Sample quotes for the host tenant (numbers BG-2026-0001/0002; the CRM manifest moves the counter past them)
const line = (id, product, name, unit, qty, price, discount, vat) => ({ id, product, name, unit, qty, price, discount, vat });
const totals = (lines) => {
  const net = lines.reduce((s, l) => s + l.qty * l.price * (1 - l.discount / 100), 0);
  const vat = lines.reduce((s, l) => s + (l.vat === 'exempt' ? 0 : l.qty * l.price * (1 - l.discount / 100) * (Number(l.vat) / 100)), 0);
  return { net, vat, total: net + vat };
};
const q = (fields, lines) => ({ ...fields, lines, ...totals(lines) });

export const SEED_QUOTES = [
  q(
    { id: 'q1', number: 'BG-2026-0001', deal: 'd1', company: 'Pinecrest Bank', contact: 'c1', currency: 'USD', status: 'sent', createdBy: 'ava', createdAt: '2026-11-16', sentAt: '2026-11-16', validUntil: '2026-12-16', notes: 'Annual subscription, billed quarterly in advance. Implementation starts within 10 working days of signature.' },
    [line('l1', 'vvs-p1', 'ERP platform licence', 'user · month', 2400, 20, 0, 'exempt'), line('l2', 'vvs-p3', 'Implementation package', 'package', 1, 4000, 0, '10')],
  ),
  q(
    { id: 'q2', number: 'BG-2026-0002', deal: 'd2', company: 'Helios Energy', contact: 'c5', currency: 'USD', status: 'sent', createdBy: 'marcus', createdAt: '2026-11-20', sentAt: '2026-11-20', validUntil: '2026-12-20', notes: 'Renewal for 12 months with the analytics add-on.' },
    [line('l1', 'vvs-p1', 'ERP platform licence', 'user · month', 1800, 20, 10, 'exempt'), line('l2', 'vvs-p2', 'CRM add-on licence', 'user · month', 600, 12, 10, 'exempt')],
  ),
];
