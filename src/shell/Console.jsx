// Vạn Vật Số console (platform operators only): customer organizations, their plan and status, and which
// modules each one is licensed for with how many seats. Operators can open an organization as its admin.
import { Armchair, Building, Building2, ExternalLink, PauseCircle, Plus, Wallet } from 'lucide-react';
import { portfolio } from '../platform/billing';
import { TODAY_ISO, addDays } from '../platform/format';
import { getModule } from '../platform/registry';
import { useEffect, useMemo, useState } from 'react';
import { MODULES } from '../platform/data/erp';
import { PLANS, newTenantData } from '../platform/data/tenants';
import { useI18n } from '../platform/i18n';
import { CHARTS, STEPS, buildSetup, defaultSetup, fiscalYearRange, stepErrors } from '../platform/tenant/setup';
import { parseHash } from '../platform/router';
import { useAccess, useStore, useUi } from '../platform/store';
import Kpi from '../ui/Kpi';
import { Btn, Card, CardTitle, Field, Modal, PageHeader, Pill, Toggle, cx, inputCls } from '../ui/ui';

const ICON = Object.fromEntries(MODULES.map((m) => [m.id, m.icon]));
const STATUS_TONE = { active: 'green', trial: 'amber', suspended: 'red' };
const vnd = (n) => `${Math.round(n / 1e6).toLocaleString('en-US')}M ₫`;

/** People in a tenant who hold a role in a module (active or invited) = seats in use */
const seatsUsed = (erp, moduleId) => erp.users.filter((u) => u.status !== 'suspended' && u.access?.[moduleId]).length;

const CHART_NAMES = { tt99: 'TT99/2025/TT-BTC', tt200: 'TT200/2014/TT-BTC', tt133: 'TT133/2016/TT-BTC' };

/** Four-step wizard: organization + first admin → plan and modules → books (chart, fiscal year) → legal entity and branch */
function NewTenant({ open, onClose }) {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const blank = { name: '', domain: '', adminName: '', adminEmail: '', plan: 'starter', modules: { crm: 5, admin: 1 }, ...defaultSetup(TODAY_ISO) };
  const [f, setF] = useState(blank);
  const [n, setN] = useState(0);
  const step = STEPS[n];
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const setNum = (k) => (e) => setF((s) => ({ ...s, [k]: Number(e.target.value) }));
  const id = f.domain.split('.')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
  const taken = state.tenants.some((x) => x.id === id || x.domain === f.domain.trim());
  const errs = stepErrors(step, f, { taken });
  const err = (k) => (errs[k] ? t(`console.new.err.${errs[k]}`) : null);
  const close = (tid) => {
    setF(blank);
    setN(0);
    onClose(tid);
  };
  const create = () => {
    if (STEPS.some((s) => Object.keys(stepErrors(s, f, { taken })).length)) return;
    const tenant = { id, name: f.name.trim(), domain: f.domain.trim(), plan: f.plan, status: 'trial', trialEnds: addDays(TODAY_ISO, 30), region: 'VN-South', createdAt: TODAY_ISO, industry: '', contact: f.adminEmail.trim(), setup: buildSetup(f) };
    dispatch({ type: 'platform/tenant.add', tenant, data: newTenantData({ name: tenant.name, domain: tenant.domain, adminName: f.adminName.trim(), adminEmail: f.adminEmail.trim(), modules: f.modules }) });
    toast(t('console.created', { name: tenant.name }));
    close(tenant.id);
  };
  const last = n === STEPS.length - 1;
  const next = () => (last ? create() : setN(n + 1));
  const days = fiscalYearRange(Number(f.fyYear), Number(f.fyStartMonth));
  return (
    <Modal
      open={open}
      onClose={() => close()}
      title={t('console.new.title')}
      subtitle={t('console.new.stepOf', { n: n + 1, total: STEPS.length, name: t(`console.new.steps.${step}`) })}
      footer={
        <>
          <Btn variant="soft" onClick={() => (n ? setN(n - 1) : close())}>
            {n ? t('console.new.back') : t('common.actions.cancel')}
          </Btn>
          <Btn onClick={next} disabled={Object.keys(errs).length > 0}>
            {last ? t('console.new.create') : t('console.new.next')}
          </Btn>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); if (!Object.keys(errs).length) next(); }} className="space-y-3">
        {step === 'org' && (
          <>
            <Field label={t('console.new.name')} hint={f.name && err('name')}>
              <input value={f.name} onChange={set('name')} className={inputCls} placeholder="Công ty TNHH ABC" autoFocus />
            </Field>
            <Field label={t('console.new.domain')} hint={taken ? t('console.new.taken') : null}>
              <input value={f.domain} onChange={set('domain')} className={inputCls} placeholder="abc.vn" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('console.new.adminName')}>
                <input value={f.adminName} onChange={set('adminName')} className={inputCls} />
              </Field>
              <Field label={t('console.new.adminEmail')}>
                <input value={f.adminEmail} onChange={set('adminEmail')} className={inputCls} placeholder="admin@abc.vn" />
              </Field>
            </div>
          </>
        )}
        {step === 'plan' && (
          <>
            <Field label={t('console.plan')}>
              <select value={f.plan} onChange={set('plan')} className={inputCls}>
                {Object.entries(PLANS).map(([k, p]) => (
                  <option key={k} value={k}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('console.new.modules')}>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {MODULES.map((m) => (
                  <label key={m.id} className="flex items-center gap-2 rounded-xl bg-soft px-2.5 py-1.5 text-[12.5px] font-semibold text-ink-2">
                    <input
                      type="checkbox"
                      checked={m.id in f.modules}
                      disabled={m.id === 'admin'}
                      onChange={(e) => setF((s) => {
                        const modules = { ...s.modules };
                        if (e.target.checked) modules[m.id] = 5;
                        else delete modules[m.id];
                        return { ...s, modules };
                      })}
                    />
                    {m.name}
                  </label>
                ))}
              </div>
            </Field>
          </>
        )}
        {step === 'books' && (
          <>
            <Field label={t('console.new.chart')} hint={t('console.new.chartHint')}>
              <select value={f.chart} onChange={set('chart')} className={inputCls}>
                {CHARTS.map((c) => (
                  <option key={c} value={c}>
                    {CHART_NAMES[c]}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('console.new.fyYear')}>
                <input type="number" value={f.fyYear} onChange={setNum('fyYear')} className={inputCls} />
              </Field>
              <Field label={t('console.new.fyMonth')}>
                <select value={f.fyStartMonth} onChange={setNum('fyStartMonth')} className={inputCls}>
                  {Array.from({ length: 12 }, (_, i) => (
                    <option key={i} value={i + 1}>
                      {t('console.new.month', { n: i + 1 })}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <p className="text-[12px] text-ink-3">{t('console.new.fyRange', { start: days.start, end: days.end })}</p>
          </>
        )}
        {step === 'entity' && (
          <>
            <Field label={t('console.new.legalName')}>
              <input value={f.legalName} onChange={set('legalName')} className={inputCls} placeholder={f.name || 'Công ty TNHH ABC'} autoFocus />
            </Field>
            <Field label={t('console.new.taxCode')} hint={f.taxCode && err('taxCode')}>
              <input value={f.taxCode} onChange={set('taxCode')} className={inputCls} placeholder="0312345678" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('console.new.branchName')}>
                <input value={f.branchName} onChange={set('branchName')} className={inputCls} />
              </Field>
              <Field label={t('console.new.branchCode')}>
                <input value={f.branchCode} onChange={set('branchCode')} className={inputCls} />
              </Field>
            </div>
            <p className="text-[12px] text-ink-3">{t('console.new.inviteNote', { email: f.adminEmail })}</p>
          </>
        )}
      </form>
    </Modal>
  );
}

function TenantDetail({ tenant, onNavigate }) {
  const { t } = useI18n();
  const { state, dispatch } = useStore();
  const access = useAccess();
  const { toast } = useUi();
  const erp = state.data[tenant.id];
  const canEdit = access.operator === 'owner';
  const people = erp.users.filter((u) => u.status !== 'suspended');
  const setSeats = (m, v) => {
    const n = Math.max(seatsUsed(erp, m.id), Math.min(9999, Number(v) || 0));
    if (n !== m.seats) dispatch({ type: 'platform/license.update', tenantId: tenant.id, module: m.id, patch: { seats: n } });
  };
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Building2 size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold text-ink">{tenant.name}</p>
          <p className="text-[12px] text-ink-3">
            {tenant.domain} · {t('console.since', { date: tenant.createdAt })} · {tenant.contact}
          </p>
        </div>
        <Btn
          icon={ExternalLink}
          disabled={tenant.status === 'suspended' && !canEdit}
          onClick={() => {
            dispatch({ type: 'session/operate', tenantId: tenant.id });
            toast(t('console.opened', { name: tenant.name }));
            onNavigate('admin');
          }}
        >
          {t('console.openAsAdmin')}
        </Btn>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label={t('console.plan')}>
          <select disabled={!canEdit} value={tenant.plan} onChange={(e) => dispatch({ type: 'platform/tenant.update', id: tenant.id, patch: { plan: e.target.value } })} className={inputCls}>
            {Object.entries(PLANS).map(([k, p]) => (
              <option key={k} value={k}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('console.status')}>
          <select disabled={!canEdit || tenant.id === 'vvs'} value={tenant.status} onChange={(e) => dispatch({ type: 'platform/tenant.update', id: tenant.id, patch: { status: e.target.value, ...(e.target.value === 'suspended' ? { suspendedReason: 'Suspended from the console' } : {}) } })} className={inputCls}>
            {['active', 'trial', 'suspended'].map((s) => (
              <option key={s} value={s}>
                {t(`login.status.${s}`)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {tenant.status === 'suspended' && <p className="mt-2 rounded-xl bg-[#fdecea] px-3 py-2 text-[12px] text-[#a2322a]">{t('console.suspendedNote', { reason: tenant.suspendedReason || '' })}</p>}

      <p className="mb-1 mt-5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('console.licences')}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-[12.5px]">
          <thead>
            <tr className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
              <th className="py-2 pr-2">{t('console.module')}</th>
              <th className="py-2 pr-2">{t('console.licensed')}</th>
              <th className="py-2 pr-2">{t('console.seats')}</th>
              <th className="py-2 pr-2">{t('console.used')}</th>
              <th className="py-2">{t('console.tenantSwitch')}</th>
            </tr>
          </thead>
          <tbody>
            {erp.modules.map((m) => {
              const Icon = ICON[m.id];
              const used = seatsUsed(erp, m.id);
              return (
                <tr key={m.id} className="border-t border-black/[.05]">
                  <td className="py-2 pr-2">
                    <span className="flex items-center gap-2 font-semibold text-ink">
                      <span className="grid h-7 w-7 place-items-center rounded-lg text-white" style={{ background: m.color }}>
                        {Icon && <Icon size={13} />}
                      </span>
                      {m.name}
                    </span>
                  </td>
                  <td className="py-2 pr-2">
                    <Toggle checked={!!m.licensed} onChange={(v) => canEdit && m.id !== 'admin' && dispatch({ type: 'platform/license.update', tenantId: tenant.id, module: m.id, patch: { licensed: v, seats: v ? Math.max(m.seats || 0, used, 5) : m.seats } })} label={`${m.name} ${t('console.licensed')}`} />
                  </td>
                  <td className="py-2 pr-2">
                    {m.licensed ? (
                      <input key={`${m.id}-${m.seats}`} type="number" min={used} disabled={!canEdit} defaultValue={m.seats} onBlur={(e) => setSeats(m, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} aria-label={`${m.name} ${t('console.seats')}`} className={cx(inputCls, '!h-8 !w-[84px]')} />
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={cx('py-2 pr-2', m.licensed && used >= m.seats * 0.9 && 'font-semibold text-[#b3541e]')}>{m.licensed ? `${used}/${m.seats}` : used ? t('console.unlicensedUsers', { n: used }) : '—'}</td>
                  <td className="py-2 text-ink-3">{m.licensed ? (m.enabled ? t('console.on') : t('console.offByTenant')) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11.5px] text-ink-4">{t('console.peopleNote', { n: people.length })}</p>
    </Card>
  );
}

export default function Console({ onNavigate }) {
  const { t } = useI18n();
  const { state } = useStore();
  const access = useAccess();
  const [sel, setSel] = useState(state.tenants.find((x) => x.id !== 'vvs')?.id || state.tenants[0].id);
  // #/console/new opens the wizard directly
  const [adding, setAdding] = useState(() => parseHash().id === 'new');
  useEffect(() => {
    const on = () => setAdding((a) => a || parseHash().id === 'new');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const tenant = state.tenants.find((x) => x.id === sel) || state.tenants[0];

  const stats = useMemo(() => {
    let seats = 0;
    let used = 0;
    for (const x of state.tenants) {
      const erp = state.data[x.id];
      const lic = erp.modules.filter((m) => m.licensed && m.id !== 'admin');
      seats += lic.reduce((a, m) => a + (m.seats || 0), 0);
      used += lic.reduce((a, m) => a + seatsUsed(erp, m.id), 0);
    }
    // monthly revenue from the subscriptions (price book × seats, discounts), as the VVS portal counts it
    const { mrr } = portfolio(state.vvs, state.tenants, state.data);
    return { seats, used, mrr, active: state.tenants.filter((x) => x.status === 'active').length, trial: state.tenants.filter((x) => x.status === 'trial').length, suspended: state.tenants.filter((x) => x.status === 'suspended').length };
  }, [state.tenants, state.data, state.vvs]);

  return (
    <div className="mx-auto max-w-[1280px] px-4 pb-14 pt-2 sm:px-6">
      <PageHeader
        eyebrow={t('console.eyebrow', { role: t(`console.roles.${access.operator}`) })}
        title={t('console.title')}
        subtitle={t('console.subtitle')}
        actions={
          <>
            {access.role('portal') && getModule('portal') && (
              <Btn variant="soft" icon={Building} onClick={() => onNavigate('portal')}>
                {t('console.portal')}
              </Btn>
            )}
            {access.operator === 'owner' && <Btn icon={Plus} onClick={() => setAdding(true)}>{t('console.new.title')}</Btn>}
          </>
        }
      />
      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Building2} label={t('console.kpi.orgs')} value={state.tenants.length} unit={t('console.kpi.orgsUnit', { active: stats.active, trial: stats.trial })} />
        <Kpi icon={PauseCircle} label={t('console.kpi.suspended')} value={stats.suspended} />
        <Kpi icon={Armchair} label={t('console.kpi.seats')} value={`${stats.used}/${stats.seats}`} />
        <Kpi icon={Wallet} label={t('console.kpi.mrr')} value={vnd(stats.mrr)} unit={t('console.kpi.mrrUnit')} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <Card className="h-fit p-3">
          <CardTitle title={t('console.orgs')} />
          <div className="mt-1 space-y-1">
            {state.tenants.map((x) => {
              const erp = state.data[x.id];
              const lic = erp.modules.filter((m) => m.licensed);
              return (
                <button key={x.id} type="button" onClick={() => setSel(x.id)} aria-pressed={x.id === sel} className={cx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition', x.id === sel ? 'bg-brand-50 ring-1 ring-brand-200' : 'hover:bg-soft')}>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[13px] font-semibold text-ink">{x.name}</span>
                      {x.id === 'vvs' && <Pill>{t('console.host')}</Pill>}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1">
                      {lic.map((m) => {
                        const Icon = ICON[m.id];
                        return (
                          <span key={m.id} title={m.name} className="grid h-5 w-5 place-items-center rounded-md text-white" style={{ background: m.color }}>
                            {Icon && <Icon size={10} />}
                          </span>
                        );
                      })}
                      <span className="ml-1 text-[11px] text-ink-4">
                        {PLANS[x.plan]?.name} · {t('console.peopleCount', { n: erp.users.filter((u) => u.status !== 'suspended').length })}
                      </span>
                    </span>
                  </span>
                  <Pill tone={STATUS_TONE[x.status]}>{t(`login.status.${x.status}`)}</Pill>
                </button>
              );
            })}
          </div>
        </Card>
        <TenantDetail key={tenant.id} tenant={tenant} onNavigate={onNavigate} />
      </div>
      <NewTenant
        open={adding}
        onClose={(id) => {
          setAdding(false);
          if (id) setSel(id);
        }}
      />
    </div>
  );
}
