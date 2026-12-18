// One organization as Vạn Vật Số staff see it: profile, release channel and database cluster, subscription,
// module licences and seats with their price, invoices, history (seat changes, requests, support sessions).
import { ArrowLeft, ExternalLink, FilePlus2, Pause, Play, Rocket, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { HOST, balanceOf, invStatus, quote, startPaidActions, subOf, unitPrice } from '../logic';
import { addDays, dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useUi, useVvs } from '../../../platform/store';
import { Btn, Card, CardTitle, Field, Modal, PageHeader, Reveal, Toggle, cx, inputCls } from '../../../ui/ui';
import InvoiceDrawer from '../components/InvoiceDrawer';
import { InvoiceModal, SupportModal } from '../components/Modals';
import { InvStatus, ModuleChip, Stat, SubStatus, Tag, TenantStatus, emptyCls, requestLabel, useNames, vnd, vndShort } from '../components/parts';
import { CHANNELS, CLUSTERS } from '../data/seed';

const seatsUsed = (erp, id) => erp.users.filter((u) => u.status !== 'suspended' && u.access?.[id]).length;

export default function Tenant({ onNavigate, params, recordId }) {
  const { t } = useI18n();
  const { vvs, tenants, data, dispatch, access } = useVvs();
  const { toast } = useUi();
  const names = useNames();
  const id = params?.tenant || recordId || tenants.find((x) => x.id !== HOST)?.id;
  const tenant = tenants.find((x) => x.id === id);
  const erp = tenant && data[tenant.id];
  const sub = tenant ? subOf(vvs, tenant.id) : null;
  const [support, setSupport] = useState(null);
  const [invoice, setInvoice] = useState(null);
  const [newInv, setNewInv] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const can = (r, a) => access.can('portal', r, a);
  const q = useMemo(() => (sub && erp ? quote(vvs, sub, erp.modules) : null), [vvs, sub, erp]);
  if (!tenant || !erp) return <p className={cx(emptyCls, 'm-6')}>{t('portal.tenants.none')}</p>;
  const host = tenant.id === HOST;
  const invoices = vvs.invoices.filter((i) => i.tenantId === tenant.id).sort((a, b) => b.issueDate.localeCompare(a.issueDate) || String(b.number).localeCompare(String(a.number)));
  const owed = invoices.filter((i) => i.status === 'issued').reduce((s, i) => s + balanceOf(vvs, i), 0);
  const history = [
    ...vvs.changes.filter((c) => c.tenantId === tenant.id).map((c) => ({ at: c.at, key: c.id, text: t('portal.tenant.change', { module: t(`portal.moduleName.${c.module}`), from: c.from, to: c.to }), meta: [c.amount ? t('portal.tenant.prorated', { amount: vnd(c.amount) }) : '', c.billed ? t('portal.tenant.billed') : c.amount ? t('portal.tenant.unbilled') : '', names.person(c.by)].filter(Boolean).join(' · ') })),
    ...vvs.requests.filter((r) => r.tenantId === tenant.id).map((r) => ({ at: r.at, key: r.id, text: t('portal.tenant.request', { what: requestLabel(r, t) }), meta: `${t(`portal.reqStatus.${r.status}`)} · ${names.person(r.by, tenant.id)}` })),
    ...vvs.impersonations.filter((m) => m.tenantId === tenant.id).map((m) => ({ at: m.startedAt.slice(0, 10), key: m.id, text: t('portal.tenant.session', { name: names.person(m.operator, HOST) }), meta: `${m.reason} · ${t('portal.support.min', { n: m.minutes })}` })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const patchTenant = (patch) => dispatch({ type: 'platform/tenant.update', id: tenant.id, patch });
  const patchSub = (patch) => dispatch({ type: 'vvs/sub.update', tenantId: tenant.id, patch });
  const setSeats = (m, v) => {
    const n = Math.max(seatsUsed(erp, m.id), Math.min(9999, Number(v) || 0));
    if (n !== m.seats) dispatch({ type: 'platform/license.update', tenantId: tenant.id, module: m.id, patch: { seats: n } });
  };
  const reactivate = () => {
    patchTenant({ status: sub?.status === 'trial' ? 'trial' : 'active', suspendedReason: null });
    toast(t('portal.tenant.reactivated', { name: tenant.name }));
  };

  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5" data-page="tenant" data-tenant={tenant.id}>
      <button type="button" onClick={() => onNavigate('portal-tenants')} className="mb-2 flex items-center gap-1 text-[12.5px] font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft size={14} /> {t('portal.nav.tenants')}
      </button>
      <PageHeader
        eyebrow={`${tenant.domain} · ${t('portal.tenant.since', { date: fmtDay(tenant.createdAt) })}`}
        title={tenant.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-1.5">
            <TenantStatus status={tenant.status} /> {sub ? <SubStatus status={sub.status} /> : <SubStatus status="internal" />}
            <Tag tone="blue">{vvs.plans.find((p) => p.id === tenant.plan)?.name}</Tag>
            {tenant.status === 'suspended' && <span className="text-[12px] text-[#a2322a]">{tenant.suspendedReason}</span>}
          </span>
        }
        actions={
          <>
            {can('tenants', 'operate') && !host && <Btn variant="soft" icon={ExternalLink} onClick={() => setSupport(tenant)}>{t('portal.tenant.openSupport')}</Btn>}
            {can('tenants', 'edit') && !host && tenant.status !== 'suspended' && <Btn variant="soft" icon={Pause} onClick={() => setSuspending(true)}>{t('portal.tenant.suspend')}</Btn>}
            {can('tenants', 'edit') && tenant.status === 'suspended' && <Btn icon={Play} onClick={reactivate}>{t('portal.tenant.reactivate')}</Btn>}
          </>
        }
      />

      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('portal.tenant.perPeriod', { period: t(`portal.period.${sub?.period || 'month'}`) })} value={q ? vnd(q.total) : '—'} sub={q ? t('portal.tenant.mrr', { amount: vndShort(q.mrr) }) : t('portal.subStatus.internal')} />
        <Stat label={t('portal.tenant.owed')} value={vnd(owed)} tone={invoices.some((i) => invStatus(i, vvs.asOf) === 'overdue') ? 'red' : null} sub={t('portal.tenant.openCount', { count: invoices.filter((i) => i.status === 'issued').length })} />
        <Stat label={t('portal.tenant.renewal')} value={sub?.status === 'trial' ? fmtDay(sub.trialEnds) : sub?.periodEnd ? fmtDay(addDays(sub.periodEnd, 1)) : '—'} sub={sub?.status === 'trial' ? t('portal.tenant.trialLeft', { count: Math.max(0, dayDiff(sub.trialEnds, vvs.asOf)) }) : sub?.periodStart ? `${fmtDay(sub.periodStart)} – ${fmtDay(sub.periodEnd)}` : ''} />
        <Stat label={t('portal.tenant.people')} value={erp.users.filter((u) => u.status !== 'suspended').length} sub={tenant.contact} />
      </Reveal>

      <Reveal i={2} className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="space-y-4">
          <Card className="p-5">
            <CardTitle title={t('portal.tenant.profile')} subtitle={t('portal.tenant.profileSub')} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('portal.plan')}>
                <select disabled={!can('tenants', 'edit')} value={tenant.plan} onChange={(e) => (patchTenant({ plan: e.target.value }), sub && patchSub({ plan: e.target.value }))} className={inputCls} aria-label={t('portal.plan')}>
                  {vvs.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field>
              <Field label={t('portal.tenant.channel')}>
                <select disabled={!can('tenants', 'edit')} value={tenant.channel || 'stable'} onChange={(e) => patchTenant({ channel: e.target.value })} className={inputCls} aria-label={t('portal.tenant.channel')}>
                  {CHANNELS.map((c) => <option key={c} value={c}>{t(`portal.channel.${c}`)}</option>)}
                </select>
              </Field>
              <Field label={t('portal.tenant.cluster')}>
                <select disabled={!can('tenants', 'edit')} value={tenant.dbCluster || 'pg-shared-1'} onChange={(e) => patchTenant({ dbCluster: e.target.value })} className={inputCls} aria-label={t('portal.tenant.cluster')}>
                  {CLUSTERS.map((c) => <option key={c} value={c}>{t(`portal.cluster.${c}`)}</option>)}
                </select>
              </Field>
              <Field label={t('portal.tenant.region')}>
                <input disabled value={tenant.region || ''} className={inputCls} readOnly />
              </Field>
            </div>
            <p className="mt-3 text-[11.5px] text-ink-4">{t(`portal.channelNote.${tenant.channel || 'stable'}`)}</p>
          </Card>

          {sub && (
            <Card className="p-5" data-card="subscription">
              <CardTitle title={t('portal.tenant.subscription')} subtitle={t('portal.tenant.subscriptionSub')} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t('portal.tenant.period')}>
                  <select disabled={!can('subscriptions', 'edit')} value={sub.period} onChange={(e) => patchSub({ period: e.target.value })} className={inputCls} aria-label={t('portal.tenant.period')}>
                    {['month', 'year'].map((p) => <option key={p} value={p}>{t(`portal.period.${p}`)}</option>)}
                  </select>
                </Field>
                <Field label={t('portal.coupon')}>
                  <select disabled={!can('subscriptions', 'edit')} value={sub.coupon || ''} onChange={(e) => patchSub({ coupon: e.target.value || null })} className={inputCls} aria-label={t('portal.coupon')}>
                    <option value="">{t('portal.none')}</option>
                    {vvs.coupons.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.pct}%</option>)}
                  </select>
                </Field>
              </div>
              {sub.period === 'year' && <p className="mt-2 text-[11.5px] text-ink-4">{t('portal.tenant.yearNote', { months: vvs.settings.yearlyMonths })}</p>}
              {sub.graceUntil && sub.graceUntil >= vvs.asOf && <p className="mt-2 rounded-xl bg-[#fdf3dc] px-3 py-2 text-[12px] text-[#8a560c]">{t('portal.tenant.grace', { date: fmtDay(sub.graceUntil) })}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {sub.status === 'trial' && can('subscriptions', 'edit') && (
                  <Btn icon={Rocket} onClick={() => (startPaidActions(vvs, sub, erp.modules).forEach(dispatch), toast(t('portal.tenant.converted', { name: tenant.name })))}>{t('portal.tenant.convert')}</Btn>
                )}
                {sub.status === 'trial' && can('subscriptions', 'edit') && <Btn variant="soft" onClick={() => patchSub({ trialEnds: addDays(sub.trialEnds, 14) })}>{t('portal.tenant.extendTrial')}</Btn>}
                {['past_due', 'suspended'].includes(sub.status) && can('subscriptions', 'edit') && <Btn variant="soft" icon={ShieldCheck} onClick={() => (patchSub({ graceUntil: addDays(vvs.asOf, 7) }), toast(t('portal.tenant.graceToast', { date: fmtDay(addDays(vvs.asOf, 7)) })))}>{t('portal.tenant.giveGrace')}</Btn>}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <CardTitle title={t('portal.tenant.history')} subtitle={t('portal.tenant.historySub')} />
            {history.length === 0 ? <p className={emptyCls}>{t('portal.tenant.noHistory')}</p> : (
              <ul className="divide-y divide-black/[.05] text-[12.5px]" data-list="history">
                {history.map((h) => (
                  <li key={h.key} className="py-2">
                    <p className="font-semibold text-ink">{h.text}</p>
                    <p className="text-[11.5px] text-ink-4">{fmtDay(h.at)} · {h.meta}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <CardTitle title={t('portal.tenant.licences')} subtitle={sub ? t('portal.tenant.licencesSub', { plan: vvs.plans.find((p) => p.id === sub.plan)?.name }) : t('portal.tenant.licencesHost')} />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[12.5px]" data-table="licences">
                <thead>
                  <tr className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                    <th className="py-2 pr-2">{t('portal.module')}</th>
                    <th className="py-2 pr-2">{t('portal.tenant.licensed')}</th>
                    <th className="py-2 pr-2">{t('portal.seats')}</th>
                    <th className="py-2 pr-2">{t('portal.tenant.used')}</th>
                    <th className="py-2 pr-2 text-right">{t('portal.tenant.unit')}</th>
                    <th className="py-2 text-right">{t('portal.tenant.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {erp.modules.map((m) => {
                    const used = seatsUsed(erp, m.id);
                    const unit = sub ? unitPrice(vvs, sub.plan, m.id) : 0;
                    return (
                      <tr key={m.id} className="border-t border-black/[.05]" data-module={m.id}>
                        <td className="py-2 pr-2">
                          <span className="flex items-center gap-2 font-semibold text-ink"><ModuleChip id={m.id} size={26} /> {t(`portal.moduleName.${m.id}`)}</span>
                        </td>
                        <td className="py-2 pr-2">
                          <Toggle checked={!!m.licensed} onChange={(v) => can('tenants', 'edit') && m.id !== 'admin' && dispatch({ type: 'platform/license.update', tenantId: tenant.id, module: m.id, patch: { licensed: v, seats: v ? Math.max(m.seats || 0, used, 5) : m.seats } })} label={`${m.name} ${t('portal.tenant.licensed')}`} />
                        </td>
                        <td className="py-2 pr-2">
                          {m.licensed ? <input key={`${m.id}-${m.seats}`} type="number" min={used} disabled={!can('tenants', 'edit')} defaultValue={m.seats} onBlur={(e) => setSeats(m, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} aria-label={`${m.name} ${t('portal.seats')}`} className={cx(inputCls, '!h-8 !w-[80px]')} /> : '—'}
                        </td>
                        <td className={cx('py-2 pr-2 tabular-nums', m.licensed && used >= m.seats * 0.9 && 'font-semibold text-[#b3541e]')}>{m.licensed ? `${used}/${m.seats}` : used ? t('portal.tenant.unlicensedUsers', { n: used }) : '—'}</td>
                        <td className="py-2 pr-2 text-right tabular-nums text-ink-3">{m.licensed && sub ? (unit ? vnd(unit) : t('portal.included')) : '—'}</td>
                        <td className="py-2 text-right font-semibold tabular-nums">{m.licensed && sub && unit ? vnd(unit * m.seats) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {q && (
              <div className="mt-3 flex flex-wrap justify-end gap-x-5 gap-y-1 text-[12.5px] text-ink-3">
                {q.discount > 0 && <span>{t('portal.tenant.discount', { code: sub.coupon, amount: vnd(q.discount) })}</span>}
                <span>{t('portal.inv.net')}: <b className="text-ink">{vnd(q.net)}</b></span>
                <span>{t('portal.inv.total')}: <b className="text-ink" data-total={q.total}>{vnd(q.total)}</b></span>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <CardTitle title={t('portal.tenant.invoices')} subtitle={t('portal.tenant.invoicesSub')} right={!host && can('invoices', 'create') && <Btn variant="soft" icon={FilePlus2} onClick={() => setNewInv(true)}>{t('portal.inv.new')}</Btn>} />
            {invoices.length === 0 ? <p className={emptyCls}>{t('portal.tenant.noInvoices')}</p> : (
              <ul className="divide-y divide-black/[.05]" data-list="tenant-invoices">
                {invoices.map((i) => (
                  <li key={i.id}>
                    <button type="button" onClick={() => setInvoice(i.id)} className="flex w-full items-center justify-between gap-3 py-2.5 text-left">
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-ink">{i.number || t('portal.inv.draft')}</span>
                        <span className="block truncate text-[11.5px] text-ink-4">{i.oneOff ? i.lines[0]?.label : `${fmtDay(i.period.start)} – ${fmtDay(i.period.end)}`} · {t('portal.inv.dueOn', { date: fmtDay(i.due) })}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="text-[13px] font-bold tabular-nums text-ink">{vnd(i.total)}</span>
                        <InvStatus status={invStatus(i, vvs.asOf)} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </Reveal>

      <SupportModal tenant={support} onClose={() => setSupport(null)} onNavigate={onNavigate} />
      <InvoiceModal open={newInv} onClose={() => setNewInv(false)} tenantId={tenant.id} />
      <InvoiceDrawer id={invoice} onClose={() => setInvoice(null)} onNavigate={(p, x) => (setInvoice(null), onNavigate(p, x))} />
      <Modal
        open={suspending}
        onClose={() => setSuspending(false)}
        title={t('portal.tenant.suspendTitle', { name: tenant.name })}
        width={440}
        footer={<><Btn variant="ghost" onClick={() => setSuspending(false)}>{t('portal.cancel')}</Btn><Btn onClick={() => { patchTenant({ status: 'suspended', suspendedReason: t('portal.tenant.suspendReason'), suspendedBy: 'operator' }); setSuspending(false); toast(t('portal.tenant.suspended', { name: tenant.name })); }}>{t('portal.tenant.suspend')}</Btn></>}
      >
        <p className="text-[13px] text-ink-3">{t('portal.tenant.suspendText')}</p>
      </Modal>
    </div>
  );
}
