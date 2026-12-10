// Bank statement CSV: guess which column is what from the header (Vietnamese or English bank exports), and sum the amounts.
import { parseAmount } from '../books/importFile.js';

const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
const FIELDS = {
  date: ['date', 'ngay', 'ngaygiaodich', 'ngayhieuluc', 'transactiondate', 'txndate', 'postingdate'],
  description: ['description', 'noidung', 'noidunggiaodich', 'diengiai', 'details', 'narrative', 'memo'],
  credit: ['credit', 'co', 'ghico', 'tienvao', 'deposit', 'sotienco', 'amountcredit'],
  debit: ['debit', 'no', 'ghino', 'tienra', 'withdrawal', 'sotienno', 'amountdebit'],
  amount: ['amount', 'sotien', 'giatri'],
  ref: ['ref', 'reference', 'sothamchieu', 'magiaodich', 'sobut', 'transactionid', 'refno', 'bankref'],
  counterpartyName: ['counterparty', 'tennguoihuongthu', 'tendoituong', 'tennguoigui', 'doituong', 'beneficiary'],
  counterpartyAccount: ['counterpartyaccount', 'sotaikhoandoiung', 'taikhoandoiung', 'sotkdoiung', 'beneficiaryaccount'],
};

/**
 * `keys` are the record keys of the parsed file (see importFile.toRecords: header lower-cased, spaces removed).
 * Returns { mapping, missing }: mapping has the keys the server expects; missing lists what could not be found
 * ('date', 'description', 'amount' = no amount nor credit+debit pair).
 */
export function detectMapping(keys) {
  const byPlain = new Map(keys.filter((k) => k !== 'line').map((k) => [plain(k), k]));
  const find = (names) => names.map((n) => byPlain.get(n)).find(Boolean);
  const mapping = {};
  for (const f of Object.keys(FIELDS)) {
    const k = find(FIELDS[f]);
    if (k) mapping[f] = k;
  }
  const missing = [];
  if (!mapping.date) missing.push('date');
  if (!mapping.description) missing.push('description');
  if (!mapping.amount && !(mapping.credit && mapping.debit)) missing.push('amount');
  if (mapping.amount && mapping.credit && mapping.debit) delete mapping.amount; // a credit/debit pair is the clearer reading
  return { mapping, missing };
}

/** Sum of the statement lines (credit positive, debit negative) so the form can suggest closing = opening + sum */
export function sumLines(records, mapping) {
  let sum = 0;
  for (const r of records) {
    if (mapping.amount) sum += parseAmount(r[mapping.amount]) || 0;
    else sum += (parseAmount(r[mapping.credit]) || 0) - Math.abs(parseAmount(r[mapping.debit]) || 0);
  }
  return Math.round(sum * 100) / 100;
}
