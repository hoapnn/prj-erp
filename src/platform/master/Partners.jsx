// Partners (customers and suppliers) on the server: profile, contacts, addresses, bank accounts. Nothing is deleted:
// a partner or a child record is stopped (inactive) and a stopped partner can't take new orders or invoices.
import { Landmark, MapPin, Plus, Search, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n';
import Drawer from '../../ui/Drawer';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, Row, clean, useAct, useDebounced, useLoad, useMasterApi } from './kit';
import './messages';

const ROLES = ['customer', 'supplier'];

export default function Partners() {
  const api = useMasterApi();
  return api ? <PartnersPage api={api} /> : <NeedsServer />;
}

function PartnersPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [state, setState] = useState('active');
  const dq = useDebounced(q);
  const list = useLoad(() => api.get(`/partners?limit=200${dq ? `&q=${encodeURIComponent(dq)}` : ''}${role ? `&role=${role}` : ''}${state === 'all' ? '' : `&active=${state === 'active'}`}`), [api, dq, role, state]);
  const [openId, setOpenId] = useState(null);
  const [form, setForm] = useState(null); // { partner? }
  const rows = list.data || [];
  const roleLabel = (r) => t(`master.partners.role.${r}`);
  const save = (v) =>
    act(async () => {
      const body = clean({ ...v, taxCode: v.taxCode?.trim() || null });
      const { customer, supplier, ...rest } = body;
      const roles = [customer && 'customer', supplier && 'supplier'].filter(Boolean);
      if (!roles.length) throw new Error(t('master.partners.needRole'));
      const p = form.partner
        ? await api.patch(`/partners/${form.partner.id}`, { ...rest, code: undefined, roles, version: form.partner.version })
        : await api.post('/partners', { ...rest, roles }, crypto.randomUUID());
      list.reload();
      setOpenId(p.id);
      return p;
    }, t('master.saved'));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('master.eyebrow')}
        title={t('master.partners.title')}
        subtitle={t('master.partners.subtitle', { count: rows.length })}
        actions={<Btn icon={Plus} onClick={() => setForm({})}>{t('master.partners.new')}</Btn>}
      />
      <Reveal className="mt-5 space-y-3">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('master.partners.search')} aria-label={t('master.partners.search')} className={`${inputCls} pl-9`} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented value={role} onChange={setRole} options={[{ value: '', label: t('master.all') }, ...ROLES.map((r) => ({ value: r, label: roleLabel(r) }))]} />
          <Segmented value={state} onChange={setState} options={[{ value: 'active', label: t('master.active') }, { value: 'stopped', label: t('master.stopped') }, { value: 'all', label: t('master.all') }]} />
        </div>
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={1} className="mt-4 space-y-2">
        {!list.loading && !list.error && rows.length === 0 && <Empty icon={Search} title={t('master.partners.empty')} text="" />}
        {rows.map((p) => (
          <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="block w-full text-left">
            <Card className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5 transition hover:shadow-card">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{p.name}</p>
                <p className="text-[11.5px] text-ink-4">{p.code}{p.tax_code ? ` · ${t('master.partners.taxCode')} ${p.tax_code}` : ''}</p>
              </div>
              <p className="min-w-0 text-[12.5px] text-ink-3">{[p.phone, p.email].filter(Boolean).join(' · ') || '—'}</p>
              <div className="flex gap-1.5">
                {p.roles.map((r) => <Pill key={r} tone={r === 'customer' ? 'blue' : 'amber'}>{roleLabel(r)}</Pill>)}
                {!p.active && <Pill tone="red">{t('master.stopped')}</Pill>}
              </div>
            </Card>
          </button>
        ))}
      </Reveal>
      <PartnerDrawer api={api} id={openId} onClose={() => setOpenId(null)} onEdit={(partner) => setForm({ partner })} onChanged={list.reload} />
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.partner ? t('master.partners.edit') : t('master.partners.new')}
        initial={form?.partner ? { ...form.partner, customer: form.partner.roles.includes('customer'), supplier: form.partner.roles.includes('supplier'), taxCode: form.partner.tax_code ?? '', paymentTermDays: form.partner.payment_term_days, creditLimit: form.partner.credit_limit ?? '' } : { kind: 'company', paymentTermDays: 30, customer: true }}
        fields={[
          { key: 'code', label: t('master.code'), required: true, disabled: !!form?.partner },
          { key: 'name', label: t('master.name'), required: true },
          { key: 'kind', label: t('master.partners.kindLabel'), type: 'select', options: ['company', 'person'].map((k) => ({ value: k, label: t(`master.partners.kind.${k}`) })) },
          { key: 'taxCode', label: t('master.partners.taxCode'), hint: t('master.partners.taxHint') },
          { key: 'email', label: 'Email' },
          { key: 'phone', label: t('master.phone') },
          { key: 'paymentTermDays', label: t('master.partners.term'), type: 'number' },
          { key: 'creditLimit', label: t('master.partners.credit'), type: 'number' },
          { key: 'customer', label: roleLabel('customer'), type: 'bool' },
          { key: 'supplier', label: roleLabel('supplier'), type: 'bool' },
        ]}
        onSubmit={save}
      />
    </div>
  );
}

function PartnerDrawer({ api, id, onClose, onEdit, onChanged }) {
  const { t } = useI18n();
  const act = useAct();
  const d = useLoad(() => (id ? api.get(`/partners/${id}`) : null), [api, id]);
  const p = id ? d.data : null;
  const [sub, setSub] = useState(null); // { kind: contact|address|bank, row? }
  const refresh = () => (d.reload(), onChanged());
  const toggle = (path, row) => act(() => api.patch(path, { version: row.version, active: !row.active }).then(refresh), t('master.saved'));
  const [stopping, setStopping] = useState(false);
  const setActive = (active, reason) => act(() => api.patch(`/partners/${p.id}`, { version: p.version, active, stoppedReason: reason || null }).then(() => (refresh(), true)), t('master.saved'));
  const stop = () => (p.active ? setStopping(true) : setActive(true));
  const subFields = {
    contact: [
      { key: 'name', label: t('master.name'), required: true },
      { key: 'title', label: t('master.partners.titleField') },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: t('master.phone') },
      { key: 'isPrimary', label: t('master.partners.primary'), type: 'bool' },
    ],
    address: [
      { key: 'kind', label: t('master.partners.kindLabel'), type: 'select', disabled: false, options: ['billing', 'shipping', 'office'].map((k) => ({ value: k, label: t(`master.partners.addr.${k}`) })) },
      { key: 'line', label: t('master.partners.line'), required: true },
      { key: 'ward', label: t('master.partners.ward') },
      { key: 'district', label: t('master.partners.district') },
      { key: 'province', label: t('master.partners.province') },
      { key: 'isDefault', label: t('master.partners.default'), type: 'bool' },
    ],
    bank: [
      { key: 'bankName', label: t('master.partners.bank'), required: true },
      { key: 'accountNo', label: t('master.partners.accountNo'), required: true },
      { key: 'accountName', label: t('master.partners.accountName') },
      { key: 'branch', label: t('master.partners.branch') },
      { key: 'isDefault', label: t('master.partners.default'), type: 'bool' },
    ],
  };
  const PATHS = { contact: 'contacts', address: 'addresses', bank: 'bank-accounts' };
  const saveSub = (v) =>
    act(async () => {
      const row = sub.row;
      const path = `/partners/${p.id}/${PATHS[sub.kind]}`;
      const body = clean(v);
      if (row) await api.patch(`${path}/${row.id}`, { ...body, version: row.version, ...(sub.kind === 'address' ? { kind: undefined } : {}), ...(sub.kind === 'bank' ? { bankName: undefined, accountNo: undefined } : {}) });
      else await api.post(path, body, crypto.randomUUID());
      refresh();
      return true;
    }, t('master.saved'));
  const fromRow = (kind, r) => ({ contact: { name: r.name, title: r.title, email: r.email ?? '', phone: r.phone ?? '', isPrimary: r.is_primary }, address: { kind: r.kind, line: r.line, ward: r.ward, district: r.district, province: r.province, isDefault: r.is_default }, bank: { bankName: r.bank_name, accountNo: r.account_no, accountName: r.account_name, branch: r.branch, isDefault: r.is_default } })[kind];
  const Section = ({ icon: Icon, title, kind, rows, line }) => (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-ink-3"><Icon size={14} />{title}</h3>
        <Btn variant="soft" icon={Plus} onClick={() => setSub({ kind })}>{t('master.add')}</Btn>
      </div>
      {rows.length === 0 && <p className="text-[12.5px] text-ink-4">{t('master.none')}</p>}
      <div className="space-y-2">
        {rows.map((r) => (
          <Card key={r.id} className={`p-3 ${r.active ? '' : 'opacity-60'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 text-[12.5px]">{line(r)}</div>
              <div className="flex shrink-0 gap-1.5">
                <Btn variant="soft" onClick={() => setSub({ kind, row: r })}>{t('master.edit')}</Btn>
                <Btn variant="soft" onClick={() => toggle(`/partners/${p.id}/${PATHS[kind]}/${r.id}`, r)}>{r.active ? t('master.stop') : t('master.resume')}</Btn>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
  return (
    <Drawer open={!!id} onClose={onClose} width={560} label={p?.name}>
      {p && (
        <div className="p-6">
          <p className="text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{p.code}</p>
          <h2 className="mt-1 text-[20px] font-bold text-ink">{p.name}</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.roles.map((r) => <Pill key={r} tone={r === 'customer' ? 'blue' : 'amber'}>{t(`master.partners.role.${r}`)}</Pill>)}
            {!p.active && <Pill tone="red">{t('master.stopped')}</Pill>}
          </div>
          <div className="mt-4">
            <Row label={t('master.partners.taxCode')}>{p.tax_code}</Row>
            <Row label="Email">{p.email}</Row>
            <Row label={t('master.phone')}>{p.phone}</Row>
            <Row label={t('master.partners.term')}>{p.payment_term_days}</Row>
            <Row label={t('master.partners.credit')}>{p.credit_limit}</Row>
            {!p.active && <Row label={t('master.partners.stoppedReason')}>{p.stopped_reason}</Row>}
          </div>
          <div className="mt-4 flex gap-2">
            <Btn variant="soft" onClick={() => onEdit(p)}>{t('master.edit')}</Btn>
            <Btn variant="soft" onClick={stop}>{p.active ? t('master.partners.stop') : t('master.resume')}</Btn>
          </div>
          <Section icon={UserRound} title={t('master.partners.contacts')} kind="contact" rows={p.contacts} line={(r) => (<><p className="font-semibold text-ink">{r.name}{r.is_primary && <Pill tone="green" className="ml-2">{t('master.partners.primary')}</Pill>}</p><p className="text-ink-4">{[r.title, r.email, r.phone].filter(Boolean).join(' · ')}</p></>)} />
          <Section icon={MapPin} title={t('master.partners.addresses')} kind="address" rows={p.addresses} line={(r) => (<><p className="font-semibold text-ink">{t(`master.partners.addr.${r.kind}`)}{r.is_default && <Pill tone="green" className="ml-2">{t('master.partners.default')}</Pill>}</p><p className="text-ink-4">{[r.line, r.ward, r.district, r.province].filter(Boolean).join(', ')}</p></>)} />
          <Section icon={Landmark} title={t('master.partners.banks')} kind="bank" rows={p.bankAccounts} line={(r) => (<><p className="font-semibold text-ink">{r.bank_name} · {r.account_no}{r.is_default && <Pill tone="green" className="ml-2">{t('master.partners.default')}</Pill>}</p><p className="text-ink-4">{[r.account_name, r.branch, r.currency].filter(Boolean).join(' · ')}</p></>)} />
        </div>
      )}
      <FormModal open={stopping} onClose={() => setStopping(false)} title={t('master.partners.stop')} fields={[{ key: 'reason', label: t('master.partners.stopReason'), type: 'textarea', required: true }]} onSubmit={(v) => setActive(false, v.reason)} />
      <FormModal
        open={!!sub}
        onClose={() => setSub(null)}
        title={sub ? `${t(`master.partners.sub.${sub.kind}`)}` : ''}
        initial={sub?.row ? fromRow(sub.kind, sub.row) : { kind: 'billing' }}
        fields={sub ? subFields[sub.kind].map((f) => (sub.row && ((sub.kind === 'address' && f.key === 'kind') || (sub.kind === 'bank' && ['bankName', 'accountNo'].includes(f.key))) ? { ...f, disabled: true } : f)) : []}
        onSubmit={saveSub}
      />
    </Drawer>
  );
}
