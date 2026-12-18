// Tickets: list, open from a serial number (cover is looked up), dispatch by skill and distance, visit report with
// parts taken from the van, price by cover and customer sign-off.
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Status, useCreateFlag } from '../../../ui/modkit';
import { Btn, Field, Modal, PageHeader, Pill, inputCls } from '../../../ui/ui';
import { bill, escalation, rankTechs } from '../logic';
import { COVER, OPEN, PRIO, SKILLS, STATUS, nowIso, useSv, useSvActions } from '../store';

function TicketModal({ id, onClose }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useSvActions();
  const tk = useSv((s) => s.tickets.find((x) => x.id === id));
  const units = useSv((s) => s.units);
  const techs = useSv((s) => s.techs);
  const tickets = useSv((s) => s.tickets);
  const vans = useSv((s) => s.vans);
  const parts = useSv((s) => s.parts);
  const settings = useSv((s) => s.settings);
  const [f, setF] = useState({ hours: 1, travelKm: 10, used: [{ sku: '', qty: 1 }], fixed: true, signed: '', notes: '' });
  const ranked = useMemo(() => (tk ? rankTechs({ ticket: tk, techs, open: tickets.filter((x) => OPEN.includes(x.status)), vans }) : []), [tk, techs, tickets, vans]);
  if (!tk) return null;
  const u = units.find((x) => x.id === tk.unit);
  const can = access.can('service', 'tickets', 'edit');
  const money = (n) => fmtMoney(n, md.business.currency);
  const used = f.used.filter((x) => x.sku && Number(x.qty) > 0).map((x) => ({ sku: x.sku, qty: Number(x.qty), price: parts.find((p) => p.sku === x.sku)?.price || 0 }));
  const preview = bill({ cover: tk.cover, hours: Number(f.hours) || 0, rate: settings.rate, travelKm: Number(f.travelKm) || 0, kmRate: settings.kmRate, parts: used });
  const price = tk.price;
  const esc = escalation(tk, nowIso());
  return (
    <Modal open onClose={onClose} width={680} title={`${tk.number} · ${tk.title}`} subtitle={`${u?.serial} · ${u?.model} · ${u?.customer}`}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {can && tk.status === 'assigned' && <Btn onClick={() => act.arrive(tk.id)}>{t('service.tk.arrive')}</Btn>}
          {can && tk.status === 'on_site' && <Btn disabled={!f.signed.trim()} onClick={() => (act.complete(tk.id, f), onClose())}>{t('service.tk.complete')}</Btn>}
          {access.can('service', 'tickets', 'approve') && tk.status === 'done' && <Btn onClick={() => (act.close(tk.id), onClose())}>{t('service.tk.close')}</Btn>}
          {can && OPEN.includes(tk.status) && <Btn variant="ghost" onClick={() => (act.cancel(tk.id), onClose())}>{t('service.tk.cancel')}</Btn>}
        </div>
      }>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2"><Status map={STATUS} value={tk.status} /><Status map={PRIO} value={tk.priority} /><Status map={COVER} value={tk.cover} />{esc > 0 && <Pill tone={esc === 2 ? 'red' : 'amber'}>{t(`service.sla.${esc === 2 ? 'breached' : 'at_risk'}`)}</Pill>}</div>
        <p className="text-[12.5px] text-ink-3">{t('service.tk.opened', { at: tk.openedAt.replace('T', ' '), due: tk.dueAt.replace('T', ' ') })}{tk.tech ? ` · ${personById(tk.tech)?.name}` : ''}</p>
        {tk.status === 'open' && can && (
          <div className="rounded-xl bg-soft p-3">
            <p className="mb-2 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('service.tk.suggest')}</p>
            {ranked.length === 0 && <p className="text-[13px] text-ink-3">{t('service.tk.noTech')}</p>}
            <div className="space-y-1.5">
              {ranked.map((r, i) => (
                <div key={r.tech.id} className="flex items-center justify-between gap-2 text-[13px]">
                  <span>{i === 0 ? '★ ' : ''}{personById(r.tech.id)?.name} · {r.distance} km · {t('service.tk.jobs', { n: r.load })}{r.hasPart ? ` · ${t('service.tk.hasPart')}` : ''}</span>
                  <Btn variant={i === 0 ? 'soft' : 'ghost'} onClick={() => act.dispatch(tk.id, r.tech.id)}>{t('service.tk.assign')}</Btn>
                </div>
              ))}
            </div>
          </div>
        )}
        {tk.status === 'on_site' && can && (
          <div className="grid gap-3 rounded-xl bg-soft p-3 sm:grid-cols-2">
            <Field label={t('service.tk.hours')}><input type="number" min={0} step="0.25" className={inputCls} value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} aria-label={t('service.tk.hours')} /></Field>
            <Field label={t('service.tk.km')}><input type="number" min={0} className={inputCls} value={f.travelKm} onChange={(e) => setF({ ...f, travelKm: e.target.value })} aria-label={t('service.tk.km')} /></Field>
            <div className="sm:col-span-2 grid grid-cols-[1fr_80px] gap-2">
              <select className={inputCls} value={f.used[0].sku} onChange={(e) => setF({ ...f, used: [{ ...f.used[0], sku: e.target.value }] })} aria-label={t('service.tk.part')}><option value="">{t('service.tk.noPart')}</option>{parts.map((p) => <option key={p.sku} value={p.sku}>{p.sku} · {p.name} ({vans[tk.tech]?.[p.sku] || 0})</option>)}</select>
              <input type="number" min={1} className={inputCls} value={f.used[0].qty} onChange={(e) => setF({ ...f, used: [{ ...f.used[0], qty: e.target.value }] })} aria-label={t('service.tk.qty')} />
            </div>
            <label className="flex items-center gap-2 text-[13px] sm:col-span-2"><input type="checkbox" checked={f.fixed} onChange={(e) => setF({ ...f, fixed: e.target.checked })} />{t('service.tk.fixed')}</label>
            <Field label={t('service.tk.notes')}><input className={inputCls} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} aria-label={t('service.tk.notes')} /></Field>
            <Field label={t('service.tk.signed')}><input className={inputCls} value={f.signed} onChange={(e) => setF({ ...f, signed: e.target.value })} aria-label={t('service.tk.signed')} /></Field>
            <p className="text-[13px] sm:col-span-2" data-testid="preview">{t('service.tk.preview', { cover: t(`service.cover.${tk.cover}`), total: money(preview.total), waived: money(preview.waived) })}</p>
          </div>
        )}
        {price && <p className="rounded-xl bg-soft p-3 text-[13px]">{t('service.tk.billed', { net: money(price.net), vat: money(price.vat), total: money(price.total) })}{tk.signed ? ` · ${t('service.tk.signedBy', { name: tk.signed })}` : ''}</p>}
      </div>
    </Modal>
  );
}

export default function Tickets({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useSvActions();
  const tickets = useSv((s) => s.tickets);
  const units = useSv((s) => s.units);
  const [open, setOpen] = useState(params?.ticket || null);
  const [create, setCreate] = useCreateFlag(params);
  const now = nowIso();
  const serial = (id) => units.find((u) => u.id === id)?.serial;
  return (
    <Screen>
      <PageHeader eyebrow={t('service.name')} title={t('service.tk.title')} subtitle={t('service.tk.subtitle')} actions={access.can('service', 'tickets', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('service.newTicket')}</Btn>} />
      <div className="mt-5">
        <DataTable exportName="tickets.csv" search={(x) => `${x.number} ${x.title} ${serial(x.unit)}`} rows={tickets} onRow={(x) => setOpen(x.id)} columns={[
          { key: 'number', label: t('service.col.number') }, { key: 'serial', label: t('service.col.serial'), get: (x) => serial(x.unit) }, { key: 'title', label: t('service.col.title') },
          { key: 'priority', label: t('service.col.priority'), render: (x) => <Status map={PRIO} value={x.priority} /> }, { key: 'cover', label: t('service.col.cover'), render: (x) => <Status map={COVER} value={x.cover} /> },
          { key: 'dueAt', label: t('service.col.due'), get: (x) => x.dueAt, render: (x) => { const e = escalation(x, now); return <span className={e === 2 ? 'font-semibold text-red-700' : e === 1 ? 'font-semibold text-amber-700' : ''}>{x.dueAt.slice(5, 10)} {x.dueAt.slice(11, 16)}</span>; } },
          { key: 'status', label: t('service.col.status'), render: (x) => <Status map={STATUS} value={x.status} /> },
        ]} />
      </div>
      <RecordModal open={create} onClose={() => setCreate(false)} title={t('service.newTicket')} value={{ priority: 'normal', unit: units[0]?.id, skill: 'gateway' }} onSave={(f) => setOpen(act.open(f).id)} fields={[
        { key: 'unit', label: t('service.col.serial'), type: 'select', required: true, options: units.map((u) => ({ value: u.id, label: `${u.serial} · ${u.customer}` })) },
        { key: 'title', label: t('service.col.title'), required: true, span: 2 },
        { key: 'priority', label: t('service.col.priority'), type: 'select', options: Object.keys(PRIO).map((p) => ({ value: p, label: t(`service.prio.${p}`) })) },
        { key: 'skill', label: t('service.col.skill'), type: 'select', options: SKILLS.map((s) => ({ value: s, label: s })) },
      ]} />
      {open && <TicketModal id={open} onClose={() => setOpen(null)} />}
    </Screen>
  );
}
