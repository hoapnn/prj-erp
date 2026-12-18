// Plan & billing (tenant side of Vạn Vật Số's billing): the organization's plan, seats and what they cost, the
// invoices VVS sent, paying them (VietQR transfer or the online gateway), and requests for more seats, a module,
// another plan or yearly billing. Data comes from the platform (useBilling): this organization's part only.
import { ArrowRight, CreditCard, FileText, Lock, Rocket, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MODULES } from '../../../platform/data/erp';
import { balanceOf, daysOverdue, invStatus, quote, qrPayload, startPaidActions, transferNote, unitPrice } from '../../../platform/billing';
import { addDays, dayDiff, fmtDay, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useBilling, useStore, useUi } from '../../../platform/store';
import QrCode from '../../../ui/QrCode';
import { Btn, Card, CardTitle, Field, Modal, PageHeader, Pill, Reveal, cx, inputCls } from '../../../ui/ui';

const vnd = (n) => fmtMoney(n || 0, 'VND');
const TONE = { draft: 'grey', issued: 'blue', overdue: 'red', paid: 'green', void: 'grey' };
const SUB_TONE = { trial: 'amber', active: 'green', past_due: 'amber', suspended: 'red', cancelled: 'grey' };
const seatsUsed = (erp, id) => erp.users.filter((u) => u.status !== 'suspended' && u.access?.[id]).length;

function PayModal({ invoice, onClose }) {
  const { t } = useI18n();
  const b = useBilling();
  const { toast } = useUi();
  const [ref, setRef] = useState('');
  const [step, setStep] = useState('choose'); // choose | gateway
  useEffect(() => {
    setRef('');
    setStep('choose');
  }, [invoice]);
  if (!invoice) return <Modal open={false} onClose={onClose} title="" />;
  const bal = balanceOf(b.vvs, invoice);
  const note = transferNote(invoice);
  const bank = b.settings.bank;
  return (
    <Modal open={!!invoice} onClose={onClose} title={t('adminBilling.pay.title', { number: invoice.number })} subtitle={t('adminBilling.pay.sub', { amount: vnd(bal), date: fmtDay(invoice.due) })} width={520}>
      {step === 'choose' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-4 rounded-2xl bg-soft p-4 sm:flex-row">
            <QrCode text={qrPayload(bank, bal, note)} size={140} label={t('adminBilling.pay.qr')} />
            <dl className="min-w-0 space-y-1 text-[12.5px]">
              <div><dt className="text-[11px] text-ink-4">{t('adminBilling.pay.bank')}</dt><dd className="font-semibold text-ink">{bank.name} · {bank.branch}</dd></div>
              <div><dt className="text-[11px] text-ink-4">{t('adminBilling.pay.account')}</dt><dd className="font-semibold tabular-nums text-ink">{bank.account}</dd></div>
              <div><dt className="text-[11px] text-ink-4">{t('adminBilling.pay.holder')}</dt><dd className="font-semibold text-ink">{bank.holder}</dd></div>
              <div><dt className="text-[11px] text-ink-4">{t('adminBilling.pay.content')}</dt><dd className="font-bold text-ink" data-transfer-note>{note}</dd></div>
              <div><dt className="text-[11px] text-ink-4">{t('adminBilling.pay.amount')}</dt><dd className="font-bold tabular-nums text-ink">{vnd(bal)}</dd></div>
            </dl>
          </div>
          <p className="text-[11.5px] text-ink-4">{t('adminBilling.pay.qrNote')}</p>
          {invoice.reported ? (
            <p className="rounded-xl bg-[#fdf3dc] px-3 py-2 text-[12px] text-[#8a560c]">{t('adminBilling.pay.waiting', { date: fmtDay(invoice.reported.at) })}</p>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 basis-[200px]">
                <Field label={t('adminBilling.pay.ref')}>
                  <input value={ref} onChange={(e) => setRef(e.target.value)} className={inputCls} placeholder="FT26327…" />
                </Field>
              </div>
              <Btn variant="soft" icon={Send} onClick={() => (b.reportTransfer(invoice, ref.trim()), toast(t('adminBilling.pay.reportedToast')), onClose())}>{t('adminBilling.pay.report')}</Btn>
            </div>
          )}
          {b.settings.gateways.mock && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[.05] pt-3">
              <p className="text-[12.5px] text-ink-3">{t('adminBilling.pay.online')}</p>
              <Btn icon={CreditCard} onClick={() => setStep('gateway')}>{t('adminBilling.pay.onlineBtn')}</Btn>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3" data-step="gateway">
          <div className="rounded-2xl bg-[#1d2638] p-4 text-white">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-white/60">{t('adminBilling.pay.gateway')}</p>
            <p className="mt-1 text-[22px] font-bold tabular-nums">{vnd(bal)}</p>
            <p className="text-[12px] text-white/70">{t('adminBilling.pay.merchant')} · {invoice.number}</p>
          </div>
          <p className="text-[12px] text-ink-3">{t('adminBilling.pay.gatewayNote')}</p>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" onClick={() => setStep('choose')}>{t('adminBilling.back')}</Btn>
            <Btn icon={CreditCard} onClick={() => {
              const r = b.payOnline(invoice, bal);
              toast(t('adminBilling.pay.paidToast', { number: invoice.number, ref: r }));
              onClose();
            }}>{t('adminBilling.pay.confirm', { amount: vnd(bal) })}</Btn>
          </div>
        </div>
      )}
    </Modal>
  );
}

function RequestModal({ open, onClose }) {
  const { t } = useI18n();
  const b = useBilling();
  const { state } = useStore();
  const { toast } = useUi();
  const mods = state.erp.modules.filter((m) => m.id !== 'admin');
  const unlicensed = mods.filter((m) => !m.licensed);
  const licensed = mods.filter((m) => m.licensed);
  const blank = () => ({ type: unlicensed.length ? 'module' : 'seats', module: (unlicensed[0] || licensed[0])?.id, seats: 5, plan: b.plans.find((p) => p.id !== b.sub?.plan)?.id, period: b.sub?.period === 'year' ? 'month' : 'year', note: '' });
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (open) setF(blank());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = f.type === 'module' ? unlicensed : licensed;
  const price = b.sub && f.module ? unitPrice(b.vvs, b.sub.plan, f.module) : 0;
  const auto = (f.type === 'seats' && b.settings.autoSeats) || (f.type === 'module' && b.settings.autoModules);
  const valid = ['module', 'seats'].includes(f.type) ? f.module && Number(f.seats) > 0 && list.some((m) => m.id === f.module) : f.type === 'plan' ? f.plan && f.plan !== b.sub?.plan : f.period !== b.sub?.period;
  const send = () => {
    if (!valid) return;
    const r = b.request({ type: f.type, module: ['module', 'seats'].includes(f.type) ? f.module : null, seats: ['module', 'seats'].includes(f.type) ? Number(f.seats) : null, plan: f.type === 'plan' ? f.plan : null, period: f.type === 'period' ? f.period : null, note: f.note.trim() });
    toast(t(r.status === 'approved' ? 'adminBilling.req.autoToast' : 'adminBilling.req.sentToast'));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={t('adminBilling.req.title')} subtitle={t('adminBilling.req.sub')} footer={<><Btn variant="ghost" onClick={onClose}>{t('adminBilling.cancel')}</Btn><Btn onClick={send} disabled={!valid}>{auto ? t('adminBilling.req.apply') : t('adminBilling.req.send')}</Btn></>}>
      <div className="space-y-3">
        <Field label={t('adminBilling.req.what')}>
          <select value={f.type} onChange={(e) => setF((s) => ({ ...s, type: e.target.value, module: (e.target.value === 'module' ? unlicensed : licensed)[0]?.id }))} className={inputCls} aria-label={t('adminBilling.req.what')}>
            {['module', 'seats', 'plan', 'period'].filter((x) => x !== 'module' || unlicensed.length).map((x) => <option key={x} value={x}>{t(`adminBilling.req.type.${x}`)}</option>)}
          </select>
        </Field>
        {['module', 'seats'].includes(f.type) && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('adminBilling.req.module')}>
              <select value={f.module} onChange={(e) => setF((s) => ({ ...s, module: e.target.value }))} className={inputCls} aria-label={t('adminBilling.req.module')}>
                {list.map((m) => <option key={m.id} value={m.id}>{t(`admin.modules.${m.id}`)}</option>)}
              </select>
            </Field>
            <Field label={f.type === 'module' ? t('adminBilling.req.seats') : t('adminBilling.req.more')}>
              <input type="number" min={1} value={f.seats} onChange={(e) => setF((s) => ({ ...s, seats: e.target.value }))} className={inputCls} aria-label={t('adminBilling.req.seats')} />
            </Field>
          </div>
        )}
        {f.type === 'plan' && (
          <Field label={t('adminBilling.plan')}>
            <select value={f.plan} onChange={(e) => setF((s) => ({ ...s, plan: e.target.value }))} className={inputCls}>
              {b.plans.filter((p) => p.id !== b.sub?.plan).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        )}
        {f.type === 'period' && <p className="rounded-xl bg-soft px-3 py-2 text-[12.5px] text-ink-2">{t(f.period === 'year' ? 'adminBilling.req.toYear' : 'adminBilling.req.toMonth', { months: b.settings.yearlyMonths })}</p>}
        {['module', 'seats'].includes(f.type) && price > 0 && <p className="text-[12.5px] text-ink-3">{t('adminBilling.req.price', { price: vnd(price), total: vnd(price * (Number(f.seats) || 0)) })}</p>}
        <Field label={t('adminBilling.req.note')}>
          <input value={f.note} onChange={(e) => setF((s) => ({ ...s, note: e.target.value }))} className={inputCls} />
        </Field>
        <p className="text-[11.5px] text-ink-4">{auto ? t('adminBilling.req.autoNote') : t('adminBilling.req.reviewNote')}</p>
      </div>
    </Modal>
  );
}

export default function AdminBilling({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const b = useBilling();
  const [paying, setPaying] = useState(null);
  const [asking, setAsking] = useState(false);
  const erp = state.erp;
  const sub = b.sub;
  const canManage = access.can('admin', 'modules', 'manage');
  if (!sub) {
    return (
      <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
        <PageHeader eyebrow={t('admin.eyebrow')} title={t('adminBilling.title')} subtitle={t('adminBilling.host')} />
      </div>
    );
  }
  const q = quote(b.vvs, sub, erp.modules);
  const plan = b.plans.find((p) => p.id === sub.plan);
  const open = b.invoices.filter((i) => i.status === 'issued');
  const owed = open.reduce((s, i) => s + balanceOf(b.vvs, i), 0);
  const late = open.filter((i) => invStatus(i, b.asOf) === 'overdue');
  const lines = erp.modules.filter((m) => m.licensed);
  const trialLeft = sub.status === 'trial' ? dayDiff(sub.trialEnds, b.asOf) : null;
  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5" data-page="admin-billing">
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={t('adminBilling.title')}
        subtitle={t('adminBilling.subtitle')}
        actions={canManage && <Btn icon={Send} onClick={() => setAsking(true)}>{t('adminBilling.req.title')}</Btn>}
      />
      {!canManage && (
        <Reveal i={1}>
          <p className="flex items-center gap-2 rounded-2xl bg-[#eef0ef] px-4 py-3 text-[12.5px] font-medium text-ink-2">
            <Lock size={14} className="shrink-0 text-ink-3" /> {access.readOnly ? t('adminBilling.readOnlySuspended') : t('admin.readOnly')}
          </p>
        </Reveal>
      )}
      {sub.status === 'trial' && (
        <Reveal i={1}>
          <Card className="flex flex-wrap items-center justify-between gap-3 bg-[#fdf6e6] p-4" data-card="trial">
            <p className="text-[13px] text-[#8a560c]"><b>{t('adminBilling.trial.title', { count: Math.max(0, trialLeft), date: fmtDay(sub.trialEnds) })}</b> {t('adminBilling.trial.text', { amount: vnd(q.total) })}</p>
            {canManage && <Btn icon={Rocket} onClick={() => (startPaidActions(b.vvs, sub, erp.modules).forEach(dispatch), toast(t('adminBilling.trial.started')))}>{t('adminBilling.trial.start')}</Btn>}
          </Card>
        </Reveal>
      )}
      {late.length > 0 && (
        <Reveal i={1}>
          <Card className="flex flex-wrap items-center justify-between gap-3 bg-[#fdecea] p-4" data-card="late">
            <p className="text-[13px] text-[#a2322a]"><b>{t('adminBilling.late.title', { count: late.length, amount: vnd(late.reduce((s, i) => s + balanceOf(b.vvs, i), 0)) })}</b> {t('adminBilling.late.text', { days: b.settings.suspendAfter })}</p>
            <Btn onClick={() => setPaying(late[0])}>{t('adminBilling.late.pay')}</Btn>
          </Card>
        </Reveal>
      )}

      <Reveal i={2}>
        <Card className="flex flex-wrap items-center gap-x-8 gap-y-4 p-5" data-card="plan">
          <div className="min-w-0 flex-1 basis-[240px]">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-4">{t('adminBilling.plan')}</p>
            <p className="flex flex-wrap items-center gap-2 text-[18px] font-bold tracking-[-0.02em] text-ink">
              {plan?.name} <Pill tone={SUB_TONE[sub.status]}>{t(`adminBilling.status.${sub.status}`)}</Pill>
            </p>
            <p className="text-[12px] text-ink-4">{t(`adminBilling.period.${sub.period}`)}{sub.coupon ? ` · ${t('adminBilling.coupon', { code: sub.coupon })}` : ''}</p>
          </div>
          <dl className="grid flex-[2] basis-[420px] grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              [t('adminBilling.perPeriod', { period: t(`adminBilling.period.${sub.period}`) }), vnd(q.total)],
              [t('adminBilling.next'), sub.status === 'trial' ? fmtDay(addDays(sub.trialEnds, 1)) : fmtDay(addDays(sub.periodEnd, 1))],
              [t('adminBilling.owed'), vnd(owed)],
            ].map(([k, v], i) => (
              <div key={k} className="min-w-0 rounded-2xl bg-white/70 px-3.5 py-2.5 ring-1 ring-black/[.04]">
                <dt className="truncate text-[11.5px] font-medium text-ink-4">{k}</dt>
                <dd className={cx('mt-0.5 truncate text-[15px] font-bold tracking-[-0.01em] tabular-nums', i === 2 && late.length ? 'text-[#c83e3e]' : 'text-ink')} title={v}>{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </Reveal>

      <Reveal i={3} className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <CardTitle title={t('adminBilling.cost')} subtitle={t('adminBilling.costSub', { plan: plan?.name })} right={<Btn variant="soft" onClick={() => onNavigate('admin-modules')}>{t('adminBilling.toModules')} <ArrowRight size={13} /></Btn>} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-[12.5px]" data-table="cost">
              <thead>
                <tr className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                  <th className="py-2 pr-2">{t('adminBilling.col.module')}</th>
                  <th className="py-2 pr-2">{t('adminBilling.col.seats')}</th>
                  <th className="py-2 pr-2 text-right">{t('adminBilling.col.unit')}</th>
                  <th className="py-2 text-right">{t('adminBilling.col.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((m) => {
                  const unit = unitPrice(b.vvs, sub.plan, m.id) * (sub.period === 'year' ? b.settings.yearlyMonths : 1);
                  return (
                    <tr key={m.id} className="border-t border-black/[.05]">
                      <td className="py-2 pr-2 font-semibold text-ink">{t(`admin.modules.${m.id}`)}</td>
                      <td className="py-2 pr-2 tabular-nums">{seatsUsed(erp, m.id)}/{m.seats}</td>
                      <td className="py-2 pr-2 text-right tabular-nums text-ink-3">{unit ? vnd(unit) : t('adminBilling.included')}</td>
                      <td className="py-2 text-right font-semibold tabular-nums">{unit ? vnd(unit * m.seats) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="text-[12.5px]">
                {q.discount > 0 && <tr><td colSpan={3} className="pt-2 text-ink-3">{t('adminBilling.coupon', { code: sub.coupon })}</td><td className="pt-2 text-right tabular-nums">−{vnd(q.discount)}</td></tr>}
                <tr><td colSpan={3} className="pt-2 text-ink-3">{t('adminBilling.vat', { pct: b.settings.vatPct })}</td><td className="pt-2 text-right tabular-nums">{vnd(q.vat)}</td></tr>
                <tr><td colSpan={3} className="font-bold text-ink">{t('adminBilling.total')}</td><td className="text-right font-bold tabular-nums text-ink" data-total={q.total}>{vnd(q.total)}</td></tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-3 text-[11.5px] text-ink-4">{t('adminBilling.costNote')}</p>
        </Card>

        <Card className="p-5">
          <CardTitle title={t('adminBilling.invoices')} subtitle={t('adminBilling.invoicesSub')} />
          {b.invoices.length === 0 ? <p className="rounded-xl bg-white/70 p-4 text-center text-[12.5px] text-ink-4">{t('adminBilling.noInvoices')}</p> : (
            <ul className="divide-y divide-black/[.05]" data-list="billing-invoices">
              {b.invoices.map((i) => {
                const st = invStatus(i, b.asOf);
                return (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2.5" data-invoice={i.number}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><FileText size={15} /></span>
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-ink">{i.number}</span>
                        <span className="block truncate text-[11.5px] text-ink-4">{i.oneOff ? i.lines[0]?.label : `${fmtDay(i.period.start)} – ${fmtDay(i.period.end)}`} · {st === 'overdue' ? t('adminBilling.daysLate', { count: daysOverdue(i, b.asOf) }) : t('adminBilling.due', { date: fmtDay(i.due) })}</span>
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="text-right">
                        <span className="block text-[13px] font-bold tabular-nums text-ink">{vnd(i.status === 'issued' ? balanceOf(b.vvs, i) : i.total)}</span>
                        <Pill tone={TONE[st]}>{t(`adminBilling.inv.${st}`)}</Pill>
                      </span>
                      {i.status === 'issued' && access.can('admin', 'modules', 'view') && <Btn variant={st === 'overdue' ? 'primary' : 'soft'} className={st === 'overdue' ? '!h-9' : ''} onClick={() => setPaying(i)}>{t('adminBilling.payBtn')}</Btn>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </Reveal>

      <Reveal i={4} className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('adminBilling.requests')} subtitle={t('adminBilling.requestsSub')} />
          {b.requests.length === 0 ? <p className="rounded-xl bg-white/70 p-4 text-center text-[12.5px] text-ink-4">{t('adminBilling.noRequests')}</p> : (
            <ul className="divide-y divide-black/[.05] text-[12.5px]" data-list="billing-requests">
              {b.requests.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-2 py-2.5">
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{t(`adminBilling.req.label.${r.type}`, { module: r.module ? t(`admin.modules.${r.module}`) : '', n: r.seats, plan: b.plans.find((p) => p.id === r.plan)?.name || r.plan, period: t(`adminBilling.period.${r.period || 'month'}`) })}</span>
                    <span className="block text-[11.5px] text-ink-4">{fmtDay(r.at)}{r.reply ? ` · “${r.reply}”` : ''}</span>
                  </span>
                  <Pill tone={r.status === 'approved' ? 'green' : r.status === 'declined' ? 'red' : 'amber'}>{t(`adminBilling.reqStatus.${r.status}`)}</Pill>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <CardTitle title={t('adminBilling.history')} subtitle={t('adminBilling.historySub')} />
          {b.changes.length === 0 ? <p className="rounded-xl bg-white/70 p-4 text-center text-[12.5px] text-ink-4">{t('adminBilling.noHistory')}</p> : (
            <ul className="divide-y divide-black/[.05] text-[12.5px]" data-list="billing-changes">
              {b.changes.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-2 py-2.5">
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{t('adminBilling.change', { module: MODULES.find((m) => m.id === c.module) ? t(`admin.modules.${c.module}`) : c.module, from: c.from, to: c.to })}</span>
                    <span className="block text-[11.5px] text-ink-4">{fmtDay(c.at)}{c.note ? ` · ${c.note}` : ''}</span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">{c.amount ? vnd(c.amount) : '—'}{c.amount > 0 && <span className="block text-[11px] text-ink-4">{t(c.billed ? 'adminBilling.billed' : 'adminBilling.nextInvoice')}</span>}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>

      <PayModal invoice={paying} onClose={() => setPaying(null)} />
      <RequestModal open={asking} onClose={() => setAsking(false)} />
    </div>
  );
}
