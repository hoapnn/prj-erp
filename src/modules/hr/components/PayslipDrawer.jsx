import { Printer } from 'lucide-react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useStore as usePlatform } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import { esc, printHtml } from '../../../ui/print';
import { Btn } from '../../../ui/ui';

const vnd = (n) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;

export function slipLines(s, t) {
  return [
    [t('hr.slip.salary', { paid: s.paidDays, std: s.std }), s.salary],
    [t('hr.slip.allowance'), s.allowance],
    [t('hr.slip.gross'), s.gross, 'sum'],
    [t('hr.slip.bhxh'), -s.emp.bhxh],
    [t('hr.slip.bhyt'), -s.emp.bhyt],
    [t('hr.slip.bhtn'), -s.emp.bhtn],
    [t('hr.slip.deduction', { dep: Math.round((s.deduction - 15500000) / 6200000) || 0 }), null, 'note', vnd(s.deduction)],
    [t('hr.slip.taxable'), null, 'note', vnd(s.taxable)],
    [t('hr.slip.tax'), -s.tax],
    [t('hr.slip.net'), s.net, 'total'],
  ];
}

export default function PayslipDrawer({ slip, userId, month, onClose }) {
  const { t } = useI18n();
  const { state } = usePlatform();
  if (!slip) return <Drawer open={false} onClose={onClose} />;
  const u = personById(userId);
  const lines = slipLines(slip, t);
  const print = () => {
    const rows = lines.map(([k, v, kind, text]) => `<tr class="${kind || ''}"><td>${esc(k)}</td><td class=r>${esc(text || (v < 0 ? `− ${vnd(-v)}` : vnd(v)))}</td></tr>`).join('');
    printHtml(`<!doctype html><html><head><meta charset=utf-8><title>Payslip ${esc(month)}</title><style>@page{size:A4;margin:18mm}body{font:12.5px/1.6 system-ui,sans-serif;color:#121614}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:14px}td{padding:6px 4px;border-bottom:1px solid #eee}.r{text-align:right}.sum td,.total td{font-weight:700}.total td{border-top:2px solid #121614;font-size:15px}.note td{color:#6f7572}</style></head><body><h1>Payslip · ${esc(month)}</h1><p><b>${esc(u?.name || userId)}</b> · ${esc(u?.title || '')}<br>${esc(state.erp.org.name)}</p><table>${rows}</table><p style="margin-top:14px;color:#6f7572">Employer social insurance (not deducted): ${esc(vnd(slip.insEr))}.</p></body></html>`);
  };
  return (
    <Drawer open onClose={onClose} width={480} label={`${t('hr.slip.title')} ${month}`}>
      <div className="p-5 pr-12">
        <p className="text-[12px] font-semibold text-ink-4">{t('hr.slip.title')} · {month}</p>
        <p className="mt-0.5 text-[19px] font-bold tracking-[-0.02em] text-ink">{u?.name || userId}</p>
        <p className="text-[12.5px] text-ink-3">{u?.title}</p>
        <Btn className="mt-3" variant="soft" icon={Printer} onClick={print}>
          {t('hr.slip.print')}
        </Btn>
      </div>
      <div className="px-5 pb-6">
        <div className="rounded-xl bg-white px-3.5 py-1 ring-1 ring-black/[.04]">
          {lines.map(([k, v, kind, text], i) => (
            <div key={i} className={`flex justify-between gap-3 border-b border-black/[.05] py-2 text-[12.5px] last:border-0 ${kind === 'total' ? 'text-[15px] font-bold text-ink' : kind === 'sum' ? 'font-bold text-ink' : kind === 'note' ? 'text-ink-4' : 'text-ink-2'}`}>
              <span>{k}</span>
              <span className="tabular-nums">{text || (v < 0 ? `− ${vnd(-v)}` : vnd(v))}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11.5px] text-ink-4">{t('hr.slip.employer', { amount: vnd(slip.insEr) })}</p>
      </div>
    </Drawer>
  );
}
