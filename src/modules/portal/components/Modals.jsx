// Dialogs of the VVS portal: new organization, support session, payment, one-off invoice, on-premise licence,
// staff member, coupon.
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MODULES } from '../../../platform/data/erp';
import { newTenantData } from '../../../platform/data/tenants';
import { OPERATOR_ROLE_IDS } from '../../../platform/data/vvs';
import { addDays, addMonthsIso } from '../helpers';
import { balanceOf, signLicence } from '../../../platform/billing';
import { useI18n } from '../../../platform/i18n';
import { useUi, useVvs } from '../../../platform/store';
import { demoNow, fmtClock } from '../../../platform/clock';
import { Btn, Field, Modal, inputCls } from '../../../ui/ui';
import { usePortal } from '../store';
import { vnd } from './parts';

const PAID = MODULES.filter((m) => m.id !== 'admin');

export function NewTenantModal({ open, onClose }) {
  const { t } = useI18n();
  const { vvs, tenants, dispatch } = useVvs();
  const { toast } = useUi();
  const blank = { name: '', domain: '', adminName: '', adminEmail: '', plan: 'starter', coupon: '', modules: { crm: 5, admin: 1 } };
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (open) setF(blank);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const id = f.domain.split('.')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
  const taken = !!id && tenants.some((x) => x.id === id || x.domain === f.domain.trim());
  const valid = f.name.trim() && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(f.domain.trim()) && f.adminName.trim() && /^\S+@\S+\.\S+$/.test(f.adminEmail.trim()) && !taken;
  const submit = (e) => {
    e?.preventDefault();
    if (!valid) return;
    const trialEnds = addDays(vvs.asOf, vvs.settings.trialDays);
    const tenant = { id, name: f.name.trim(), domain: f.domain.trim(), plan: f.plan, status: 'trial', trialEnds, region: 'VN-South', createdAt: vvs.asOf, industry: '', contact: f.adminEmail.trim(), channel: 'stable', dbCluster: 'pg-shared-1' };
    dispatch({ type: 'platform/tenant.add', tenant, coupon: f.coupon || null, data: newTenantData({ name: tenant.name, domain: tenant.domain, adminName: f.adminName.trim(), adminEmail: f.adminEmail.trim(), modules: f.modules }) });
    toast(t('portal.tenants.created', { name: tenant.name, date: trialEnds }));
    onClose(tenant.id);
  };
  return (
    <Modal
      open={open}
      onClose={() => onClose()}
      title={t('portal.tenants.new')}
      subtitle={t('portal.tenants.newSub', { days: vvs.settings.trialDays })}
      width={560}
      footer={
        <>
          <Btn variant="ghost" onClick={() => onClose()}>{t('portal.cancel')}</Btn>
          <Btn onClick={submit} disabled={!valid}>{t('portal.tenants.create')}</Btn>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3">
        <Field label={t('portal.tenants.f.name')}>
          <input value={f.name} onChange={set('name')} className={inputCls} placeholder="Công ty TNHH ABC" autoFocus />
        </Field>
        <Field label={t('portal.tenants.f.domain')} hint={taken ? t('portal.tenants.f.taken') : null}>
          <input value={f.domain} onChange={set('domain')} className={inputCls} placeholder="abc.vn" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('portal.tenants.f.adminName')}>
            <input value={f.adminName} onChange={set('adminName')} className={inputCls} />
          </Field>
          <Field label={t('portal.tenants.f.adminEmail')}>
            <input value={f.adminEmail} onChange={set('adminEmail')} className={inputCls} placeholder="admin@abc.vn" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('portal.plan')}>
            <select value={f.plan} onChange={set('plan')} className={inputCls}>
              {vvs.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label={t('portal.coupon')}>
            <select value={f.coupon} onChange={set('coupon')} className={inputCls}>
              <option value="">{t('portal.none')}</option>
              {vvs.coupons.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.pct}%</option>)}
            </select>
          </Field>
        </div>
        <Field label={t('portal.tenants.f.modules')}>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {PAID.map((m) => (
              <label key={m.id} className="flex items-center gap-2 rounded-xl bg-soft px-2.5 py-1.5 text-[12.5px] font-semibold text-ink-2">
                <input type="checkbox" checked={m.id in f.modules} onChange={(e) => setF((s) => {
                  const modules = { ...s.modules };
                  if (e.target.checked) modules[m.id] = 5;
                  else delete modules[m.id];
                  return { ...s, modules };
                })} />
                <span className="min-w-0 flex-1 truncate">{m.name}</span>
                {m.id in f.modules && (
                  <input type="number" min={1} value={f.modules[m.id]} onChange={(e) => setF((s) => ({ ...s, modules: { ...s.modules, [m.id]: Math.max(1, Number(e.target.value) || 1) } }))} aria-label={`${m.name} ${t('portal.seats')}`} className="h-7 w-[58px] rounded-lg bg-white px-2 text-right text-[12px] ring-1 ring-black/[.06]" />
                )}
              </label>
            ))}
          </div>
        </Field>
      </form>
    </Modal>
  );
}

/** Open a customer's organization as its admin, for a reason and a limited time (operator impersonation) */
export function SupportModal({ tenant, onClose, onNavigate }) {
  const { t } = useI18n();
  const { vvs, dispatch, access } = useVvs();
  const { toast } = useUi();
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState(30);
  useEffect(() => setReason(''), [tenant]);
  const go = () => {
    if (!reason.trim() || !tenant) return;
    dispatch({ type: 'vvs/impersonation.add', entry: { operator: access.real.id, tenantId: tenant.id, reason: reason.trim(), startedAt: `${vvs.asOf} ${fmtClock(demoNow(), '24h')}`, minutes } });
    dispatch({ type: 'session/operate', tenantId: tenant.id, reason: reason.trim(), minutes });
    toast(t('portal.support.opened', { name: tenant.name }));
    onClose();
    onNavigate('admin');
  };
  return (
    <Modal
      open={!!tenant}
      onClose={onClose}
      title={t('portal.support.title', { name: tenant?.name || '' })}
      subtitle={t('portal.support.sub')}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>{t('portal.cancel')}</Btn>
          <Btn onClick={go} disabled={!reason.trim()}>{t('portal.support.open')}</Btn>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t('portal.support.reason')}>
          <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder={t('portal.support.reasonPh')} autoFocus />
        </Field>
        <Field label={t('portal.support.minutes')}>
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={inputCls}>
            {[15, 30, 60, 120].map((m) => <option key={m} value={m}>{t('portal.support.min', { n: m })}</option>)}
          </select>
        </Field>
        <p className="rounded-xl bg-soft px-3 py-2 text-[12px] text-ink-3">{t('portal.support.note')}</p>
      </div>
    </Modal>
  );
}

/** Record money received for an invoice (bank transfer matched by hand in the demo) */
export function PaymentModal({ invoice, onClose }) {
  const { t } = useI18n();
  const { vvs, dispatch, access } = useVvs();
  const { toast } = useUi();
  const bal = invoice ? balanceOf(vvs, invoice) : 0;
  const [f, setF] = useState({ amount: 0, method: 'bank_transfer', ref: '', paidAt: vvs.asOf });
  useEffect(() => {
    if (invoice) setF({ amount: balanceOf(vvs, invoice), method: 'bank_transfer', ref: invoice.reported?.ref || '', paidAt: vvs.asOf });
  }, [invoice]); // eslint-disable-line react-hooks/exhaustive-deps
  const valid = Number(f.amount) > 0 && Number(f.amount) <= bal && f.paidAt;
  const save = () => {
    if (!valid) return;
    dispatch({ type: 'vvs/payment.add', payment: { id: `bp-${Date.now().toString(36)}`, invoiceId: invoice.id, amount: Math.round(Number(f.amount)), method: f.method, ref: f.ref.trim(), paidAt: f.paidAt, by: access.real.id } });
    toast(t(Number(f.amount) >= bal ? 'portal.pay.paid' : 'portal.pay.partial', { number: invoice.number }));
    onClose();
  };
  return (
    <Modal
      open={!!invoice}
      onClose={onClose}
      title={t('portal.pay.title', { number: invoice?.number || '' })}
      subtitle={t('portal.pay.sub', { balance: vnd(bal) })}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>{t('portal.cancel')}</Btn>
          <Btn onClick={save} disabled={!valid}>{t('portal.pay.save')}</Btn>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('portal.pay.amount')}>
          <input type="number" min={1} max={bal} value={f.amount} onChange={(e) => setF((s) => ({ ...s, amount: e.target.value }))} className={inputCls} />
        </Field>
        <Field label={t('portal.pay.date')}>
          <input type="date" value={f.paidAt} onChange={(e) => setF((s) => ({ ...s, paidAt: e.target.value }))} className={inputCls} />
        </Field>
        <Field label={t('portal.pay.method')}>
          <select value={f.method} onChange={(e) => setF((s) => ({ ...s, method: e.target.value }))} className={inputCls}>
            {['bank_transfer', 'gateway', 'cash'].map((m) => <option key={m} value={m}>{t(`portal.method.${m}`)}</option>)}
          </select>
        </Field>
        <Field label={t('portal.pay.ref')}>
          <input value={f.ref} onChange={(e) => setF((s) => ({ ...s, ref: e.target.value }))} className={inputCls} placeholder="FT26327…" />
        </Field>
      </div>
      {invoice?.reported && <p className="mt-3 rounded-xl bg-[#fdf3dc] px-3 py-2 text-[12px] text-[#8a560c]">{t('portal.pay.reported', { date: invoice.reported.at, ref: invoice.reported.ref || '—' })}</p>}
    </Modal>
  );
}

/** One-off invoice (setup, training, data migration): saved as a draft, numbered when issued */
export function InvoiceModal({ open, onClose, tenantId: fixed }) {
  const { t } = useI18n();
  const { vvs, tenants, dispatch } = useVvs();
  const { toast } = useUi();
  const customers = tenants.filter((x) => x.id !== 'vvs');
  const [tenantId, setTenantId] = useState(fixed || customers[0]?.id);
  const [lines, setLines] = useState([{ label: '', qty: 1, price: 0 }]);
  useEffect(() => {
    if (!open) return;
    setTenantId(fixed || customers[0]?.id);
    setLines([{ label: '', qty: 1, price: 0 }]);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const valid = tenantId && lines.length && lines.every((l) => l.label.trim() && Number(l.qty) > 0 && Number(l.price) >= 0);
  const net = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
  const save = () => {
    if (!valid) return;
    const items = lines.map((l) => ({ kind: 'service', label: l.label.trim(), qty: Number(l.qty), unit: Number(l.price), amount: Math.round(Number(l.qty) * Number(l.price)) }));
    const vat = Math.round((net * vvs.settings.vatPct) / 100);
    dispatch({ type: 'vvs/invoice.add', invoice: { id: `bi-${tenantId}-x${Date.now().toString(36)}`, tenantId, period: { start: vvs.asOf, end: vvs.asOf }, issueDate: vvs.asOf, due: addDays(vvs.asOf, vvs.settings.netDays), lines: items, net, vat, total: net + vat, status: 'draft', oneOff: true } });
    toast(t('portal.inv.draftSaved'));
    onClose();
  };
  const setLine = (i, k, v) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('portal.inv.newTitle')}
      subtitle={t('portal.inv.newSub')}
      width={600}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>{t('portal.cancel')}</Btn>
          <Btn onClick={save} disabled={!valid}>{t('portal.inv.saveDraft')}</Btn>
        </>
      }
    >
      <div className="space-y-3">
        {!fixed && (
          <Field label={t('portal.org')}>
            <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className={inputCls}>
              {customers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </Field>
        )}
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_64px_120px_32px] items-end gap-2">
            <Field label={i === 0 ? t('portal.inv.desc') : null}>
              <input value={l.label} onChange={(e) => setLine(i, 'label', e.target.value)} className={inputCls} placeholder={t('portal.inv.descPh')} aria-label={t('portal.inv.desc')} />
            </Field>
            <Field label={i === 0 ? t('portal.inv.qty') : null}>
              <input type="number" min={1} value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} className={inputCls} aria-label={t('portal.inv.qty')} />
            </Field>
            <Field label={i === 0 ? t('portal.inv.price') : null}>
              <input type="number" min={0} value={l.price} onChange={(e) => setLine(i, 'price', e.target.value)} className={inputCls} aria-label={t('portal.inv.price')} />
            </Field>
            <button type="button" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label={t('portal.remove')} className="mb-1 grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-soft disabled:opacity-30">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Btn variant="soft" icon={Plus} onClick={() => setLines((ls) => [...ls, { label: '', qty: 1, price: 0 }])}>{t('portal.inv.addLine')}</Btn>
          <p className="text-[12.5px] text-ink-3">{t('portal.inv.netVat', { net: vnd(net), vat: vvs.settings.vatPct })}</p>
        </div>
      </div>
    </Modal>
  );
}

/** A licence file for an on-premise install: customer, modules and seats, expiry, the server it is bound to */
export function LicenceModal({ open, onClose, renew }) {
  const { t } = useI18n();
  const { vvs, dispatch, access } = useVvs();
  const { toast } = useUi();
  const addLicence = usePortal((s) => s.addLicence);
  const patchLicence = usePortal((s) => s.patchLicence);
  const blank = { customer: '', contact: '', hardware: '', expires: addMonthsIso(vvs.asOf, 12), modules: { crm: 20, admin: 2 } };
  const [f, setF] = useState(blank);
  useEffect(() => {
    if (!open) return;
    setF(renew ? { ...renew, expires: addMonthsIso(renew.expires, 12) } : blank);
  }, [open, renew]); // eslint-disable-line react-hooks/exhaustive-deps
  const valid = f.customer.trim() && f.expires > vvs.asOf && Object.keys(f.modules).length > 0;
  const save = () => {
    if (!valid) return;
    if (renew) {
      const next = { ...renew, ...f, renewals: [...(renew.renewals || []), { at: vvs.asOf, from: renew.expires, to: f.expires }], status: 'active' };
      patchLicence(renew.id, { ...next, key: signLicence(next) });
      dispatch({ type: 'vvs/audit.add', entry: { actor: access.real.id, tenant: 'vvs', action: 'licence.renewed', target: renew.number, meta: `${renew.customer} · until ${f.expires}` } });
      toast(t('portal.lic.renewed', { number: renew.number, date: f.expires }));
    } else {
      const lic = { id: `lic-${Date.now().toString(36)}`, customer: f.customer.trim(), contact: f.contact.trim(), hardware: f.hardware.trim(), modules: f.modules, issuedAt: vvs.asOf, expires: f.expires, status: 'active', renewals: [] };
      addLicence({ ...lic, key: signLicence(lic) });
      dispatch({ type: 'vvs/audit.add', entry: { actor: access.real.id, tenant: 'vvs', action: 'licence.issued', target: lic.customer, meta: `until ${f.expires}` } });
      toast(t('portal.lic.issued', { name: lic.customer }));
    }
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={renew ? t('portal.lic.renewTitle', { number: renew.number }) : t('portal.lic.newTitle')}
      subtitle={t('portal.lic.newSub')}
      width={560}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>{t('portal.cancel')}</Btn>
          <Btn onClick={save} disabled={!valid}>{renew ? t('portal.lic.renew') : t('portal.lic.issue')}</Btn>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('portal.lic.customer')}>
            <input value={f.customer} onChange={(e) => setF((s) => ({ ...s, customer: e.target.value }))} disabled={!!renew} className={inputCls} autoFocus />
          </Field>
          <Field label={t('portal.lic.contact')}>
            <input value={f.contact} onChange={(e) => setF((s) => ({ ...s, contact: e.target.value }))} className={inputCls} placeholder="it@company.vn" />
          </Field>
          <Field label={t('portal.lic.hardware')}>
            <input value={f.hardware} onChange={(e) => setF((s) => ({ ...s, hardware: e.target.value }))} className={inputCls} placeholder="server-01 · MAC" />
          </Field>
          <Field label={t('portal.lic.expires')}>
            <input type="date" value={f.expires} onChange={(e) => setF((s) => ({ ...s, expires: e.target.value }))} className={inputCls} />
          </Field>
        </div>
        <Field label={t('portal.tenants.f.modules')}>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {MODULES.map((m) => (
              <label key={m.id} className="flex items-center gap-2 rounded-xl bg-soft px-2.5 py-1.5 text-[12.5px] font-semibold text-ink-2">
                <input type="checkbox" checked={m.id in f.modules} onChange={(e) => setF((s) => {
                  const modules = { ...s.modules };
                  if (e.target.checked) modules[m.id] = 10;
                  else delete modules[m.id];
                  return { ...s, modules };
                })} />
                <span className="min-w-0 flex-1 truncate">{m.name}</span>
                {m.id in f.modules && <input type="number" min={1} value={f.modules[m.id]} onChange={(e) => setF((s) => ({ ...s, modules: { ...s.modules, [m.id]: Math.max(1, Number(e.target.value) || 1) } }))} aria-label={`${m.name} ${t('portal.seats')}`} className="h-7 w-[64px] rounded-lg bg-white px-2 text-right text-[12px] ring-1 ring-black/[.06]" />}
              </label>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

/** Give a Vạn Vật Số employee a portal role */
export function OperatorModal({ open, onClose }) {
  const { t } = useI18n();
  const { vvs, data, dispatch } = useVvs();
  const { toast } = useUi();
  const free = data.vvs.users.filter((u) => u.status === 'active' && !vvs.operators.some((o) => o.userId === u.id)).sort((a, b) => a.name.localeCompare(b.name));
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState('support');
  useEffect(() => {
    if (open) {
      setUserId(free[0]?.id || '');
      setRole('support');
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    if (!userId) return;
    dispatch({ type: 'vvs/operator.set', userId, role });
    toast(t('portal.staff.added', { name: data.vvs.users.find((u) => u.id === userId)?.name, role: t(`portal.role.${role}`) }));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={t('portal.staff.addTitle')} subtitle={t('portal.staff.addSub')} footer={<><Btn variant="ghost" onClick={onClose}>{t('portal.cancel')}</Btn><Btn onClick={save} disabled={!userId}>{t('portal.staff.add')}</Btn></>}>
      <div className="space-y-3">
        <Field label={t('portal.staff.person')}>
          <select value={userId} onChange={(e) => setUserId(e.target.value)} className={inputCls}>
            {free.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.title}</option>)}
          </select>
        </Field>
        <Field label={t('portal.staff.role')}>
          <select value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
            {OPERATOR_ROLE_IDS.map((r) => <option key={r} value={r}>{t(`portal.role.${r}`)}</option>)}
          </select>
        </Field>
        <p className="rounded-xl bg-soft px-3 py-2 text-[12px] text-ink-3">{t(`portal.roleNote.${role}`)}</p>
      </div>
    </Modal>
  );
}

export function CouponModal({ open, onClose }) {
  const { t } = useI18n();
  const { vvs, dispatch } = useVvs();
  const [f, setF] = useState({ code: '', pct: 10, months: 3, until: addMonthsIso(vvs.asOf, 3), note: '' });
  useEffect(() => {
    if (open) setF({ code: '', pct: 10, months: 3, until: addMonthsIso(vvs.asOf, 3), note: '' });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const code = f.code.trim().toUpperCase();
  const valid = /^[A-Z0-9]{3,20}$/.test(code) && !vvs.coupons.some((c) => c.code === code) && Number(f.pct) > 0 && Number(f.pct) <= 100;
  const save = () => {
    if (!valid) return;
    dispatch({ type: 'vvs/coupon.add', coupon: { code, pct: Number(f.pct), months: Number(f.months) || 1, until: f.until, note: f.note.trim() } });
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={t('portal.plans.couponNew')} footer={<><Btn variant="ghost" onClick={onClose}>{t('portal.cancel')}</Btn><Btn onClick={save} disabled={!valid}>{t('portal.save')}</Btn></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('portal.plans.code')}>
          <input value={f.code} onChange={(e) => setF((s) => ({ ...s, code: e.target.value }))} className={inputCls} placeholder="SPRING15" autoFocus />
        </Field>
        <Field label={t('portal.plans.pct')}>
          <input type="number" min={1} max={100} value={f.pct} onChange={(e) => setF((s) => ({ ...s, pct: e.target.value }))} className={inputCls} />
        </Field>
        <Field label={t('portal.plans.months')}>
          <input type="number" min={1} value={f.months} onChange={(e) => setF((s) => ({ ...s, months: e.target.value }))} className={inputCls} />
        </Field>
        <Field label={t('portal.plans.until')}>
          <input type="date" value={f.until} onChange={(e) => setF((s) => ({ ...s, until: e.target.value }))} className={inputCls} />
        </Field>
        <div className="sm:col-span-2">
          <Field label={t('portal.plans.note')}>
            <input value={f.note} onChange={(e) => setF((s) => ({ ...s, note: e.target.value }))} className={inputCls} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
