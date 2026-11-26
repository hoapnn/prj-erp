// One invoice of Vạn Vật Số to a tenant: lines, totals, e-invoice, payments, reminders, the transfer QR, and what
// staff can do with it (issue a draft, record a payment, send a reminder, void).
import { Ban, BellRing, Building2, FileCheck2, Wallet } from 'lucide-react';
import { useState } from 'react';
import { balanceOf, daysOverdue, invStatus, paidOf, qrPayload, transferNote } from '../../../platform/billing';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useUi, useVvs } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import QrCode from '../../../ui/QrCode';
import { Btn, Modal } from '../../../ui/ui';
import { PaymentModal } from './Modals';
import { InvStatus, MOD, useNames, vnd } from './parts';

export function lineLabel(l, t) {
  if (l.kind === 'seat') return t('portal.line.seat', { module: MOD[l.module]?.name || l.module, n: l.seats });
  if (l.kind === 'proration') return t('portal.line.proration', { module: MOD[l.module]?.name || l.module, n: l.seats, date: l.label });
  if (l.kind === 'discount') return t('portal.line.discount', { code: l.label });
  return l.label;
}

export default function InvoiceDrawer({ id, onClose, onNavigate }) {
  const { t } = useI18n();
  const { vvs, dispatch, access } = useVvs();
  const { toast } = useUi();
  const names = useNames();
  const [paying, setPaying] = useState(null);
  const [voiding, setVoiding] = useState(false);
  const inv = vvs.invoices.find((i) => i.id === id);
  const st = inv ? invStatus(inv, vvs.asOf) : null;
  const can = (a) => access.can('portal', 'invoices', a);
  const pays = inv ? vvs.payments.filter((p) => p.invoiceId === inv.id) : [];
  const duns = inv ? vvs.dunning.filter((d) => d.invoiceId === inv.id).sort((a, b) => a.step - b.step) : [];
  const bal = inv ? balanceOf(vvs, inv) : 0;
  const note = inv ? transferNote(inv) : '';
  return (
    <Drawer open={!!inv} onClose={onClose} width={520} label={inv?.number || t('portal.inv.draft')}>
      {inv && (
        <div className="p-5" data-drawer="invoice">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-4">{t('portal.inv.eyebrow')}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 pr-8">
            <h2 className="text-[20px] font-bold tracking-[-0.02em] text-ink">{inv.number || t('portal.inv.draft')}</h2>
            <InvStatus status={st} />
          </div>
          <button type="button" onClick={() => onNavigate('portal-tenant', { tenant: inv.tenantId })} className="mt-1 flex items-center gap-1.5 text-[12.5px] font-semibold text-brand-700 hover:underline">
            <Building2 size={13} /> {names.tenantName(inv.tenantId)}
          </button>
          <dl className="mt-4 grid grid-cols-2 gap-2 text-[12.5px] sm:grid-cols-3">
            {[
              [t('portal.inv.period'), inv.oneOff ? t('portal.inv.oneOff') : `${fmtDay(inv.period.start)} – ${fmtDay(inv.period.end)}`],
              [t('portal.inv.issued'), inv.status === 'draft' ? '—' : fmtDay(inv.issueDate)],
              [t('portal.inv.due'), inv.status === 'draft' ? '—' : `${fmtDay(inv.due)}${st === 'overdue' ? ` · ${t('portal.inv.daysLate', { count: daysOverdue(inv, vvs.asOf) })}` : ''}`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white/70 px-3 py-2 ring-1 ring-black/[.04]">
                <dt className="text-[11px] text-ink-4">{k}</dt>
                <dd className="font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>

          <table className="mt-4 w-full text-[12.5px]">
            <tbody>
              {inv.lines.map((l, i) => (
                <tr key={i} className="border-b border-black/[.05]">
                  <td className="py-2 pr-2 text-ink-2">
                    {lineLabel(l, t)}
                    {l.kind === 'seat' && <span className="block text-[11px] text-ink-4">{t('portal.line.unit', { price: vnd(l.unit) })}</span>}
                  </td>
                  <td className="py-2 text-right font-semibold tabular-nums text-ink">{vnd(l.amount)}</td>
                </tr>
              ))}
              <tr><td className="pt-2 text-ink-3">{t('portal.inv.net')}</td><td className="pt-2 text-right tabular-nums">{vnd(inv.net)}</td></tr>
              <tr><td className="text-ink-3">{t('portal.inv.vat', { pct: vvs.settings.vatPct })}</td><td className="text-right tabular-nums">{vnd(inv.vat)}</td></tr>
              <tr><td className="pt-1 text-[14px] font-bold text-ink">{t('portal.inv.total')}</td><td className="pt-1 text-right text-[14px] font-bold tabular-nums text-ink">{vnd(inv.total)}</td></tr>
              {paidOf(vvs, inv) > 0 && <tr><td className="text-ink-3">{t('portal.inv.paidSoFar')}</td><td className="text-right tabular-nums text-[#1d7a4c]">−{vnd(paidOf(vvs, inv))}</td></tr>}
              {inv.status === 'issued' && <tr><td className="font-semibold text-ink">{t('portal.inv.balance')}</td><td className="text-right font-bold tabular-nums text-ink" data-balance={bal}>{vnd(bal)}</td></tr>}
            </tbody>
          </table>

          {inv.einvoice && <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-ink-4"><FileCheck2 size={13} /> {t('portal.inv.einvoice', { provider: inv.einvoice.provider, code: inv.einvoice.code })}</p>}
          {inv.reported && inv.status === 'issued' && <p className="mt-2 rounded-xl bg-[#fdf3dc] px-3 py-2 text-[12px] text-[#8a560c]" data-reported>{t('portal.inv.reported', { who: names.person(inv.reported.by, inv.tenantId), date: inv.reported.at, ref: inv.reported.ref || '—' })}</p>}

          {inv.status === 'issued' && (
            <div className="mt-4 flex gap-3 rounded-2xl bg-soft p-3">
              <QrCode text={qrPayload(vvs.settings.bank, bal, note)} size={112} label={t('portal.inv.qr')} />
              <div className="min-w-0 text-[12px] text-ink-3">
                <p className="font-semibold text-ink">{t('portal.inv.transfer')}</p>
                <p>{vvs.settings.bank.name} · {vvs.settings.bank.account}</p>
                <p className="truncate">{vvs.settings.bank.holder}</p>
                <p className="mt-1">{t('portal.inv.content')}: <b className="text-ink">{note}</b></p>
                <p className="mt-1 text-[11px] text-ink-4">{t('portal.inv.qrNote')}</p>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {inv.status === 'draft' && can('create') && <Btn icon={FileCheck2} onClick={() => (dispatch({ type: 'vvs/invoice.issue', id: inv.id }), toast(t('portal.inv.issuedToast')))}>{t('portal.inv.issue')}</Btn>}
            {inv.status === 'issued' && can('collect') && <Btn icon={Wallet} onClick={() => setPaying(inv)}>{t('portal.inv.record')}</Btn>}
            {inv.status === 'issued' && can('collect') && (
              <Btn variant="soft" icon={BellRing} onClick={() => {
                dispatch({ type: 'vvs/dunning.add', entry: { id: `bd-${inv.id}-m${Date.now().toString(36)}`, invoiceId: inv.id, step: daysOverdue(inv, vvs.asOf), sentAt: vvs.asOf, manual: true } });
                dispatch({ type: 'notif/add', tenantId: inv.tenantId, n: { module: 'admin', kind: 'billing', title: t('portal.inv.reminderText', { number: inv.number, amount: vnd(bal) }), page: 'admin-billing' } });
                toast(t('portal.inv.reminded', { name: names.tenantName(inv.tenantId) }));
              }}>{t('portal.inv.remind')}</Btn>
            )}
            {['draft', 'issued'].includes(inv.status) && !pays.length && can('void') && <Btn variant="ghost" icon={Ban} onClick={() => setVoiding(true)}>{t('portal.inv.void')}</Btn>}
          </div>

          <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('portal.inv.payments')}</p>
          {pays.length === 0 ? <p className="text-[12.5px] text-ink-4">{t('portal.inv.noPayments')}</p> : (
            <ul className="divide-y divide-black/[.05] text-[12.5px]" data-list="payments">
              {pays.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{fmtDay(p.paidAt)} · {t(`portal.method.${p.method}`)}</span>
                    <span className="block truncate text-[11.5px] text-ink-4">{p.ref || '—'} · {names.person(p.by)}</span>
                  </span>
                  <span className="font-semibold tabular-nums text-[#1d7a4c]">{vnd(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mb-1 mt-4 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('portal.inv.reminders')}</p>
          {duns.length === 0 ? <p className="text-[12.5px] text-ink-4">{t('portal.inv.noReminders')}</p> : (
            <ul className="space-y-1 text-[12.5px] text-ink-2" data-list="reminders">
              {duns.map((d) => <li key={d.id}>{d.manual ? t('portal.inv.manualReminder', { date: fmtDay(d.sentAt) }) : t('portal.inv.autoReminder', { step: d.step, date: fmtDay(d.sentAt) })}</li>)}
            </ul>
          )}
        </div>
      )}
      <PaymentModal invoice={paying} onClose={() => setPaying(null)} />
      <Modal
        open={voiding}
        onClose={() => setVoiding(false)}
        title={t('portal.inv.voidTitle', { number: inv?.number || t('portal.inv.draft') })}
        width={420}
        footer={<><Btn variant="ghost" onClick={() => setVoiding(false)}>{t('portal.cancel')}</Btn><Btn onClick={() => { dispatch({ type: 'vvs/invoice.update', id: inv.id, patch: { status: 'void' } }); setVoiding(false); toast(t('portal.inv.voided')); }}>{t('portal.inv.void')}</Btn></>}
      >
        <p className="text-[13px] text-ink-3">{t('portal.inv.voidText')}</p>
      </Modal>
    </Drawer>
  );
}
