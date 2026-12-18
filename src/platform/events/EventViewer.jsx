// Event viewer: the organization's own events (admin) or every organization's (platform staff, Portal).
// Filters, alerts for unusual activity, before/after of data changes, CSV export. Reads the server directly.
import { AlertTriangle, ChevronDown, Download, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, inputCls } from '../../ui/ui';
import { LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import './messages';

const CATS = ['data', 'access', 'view', 'error', 'system', 'ui'];
const LEVELS = ['debug', 'info', 'warn', 'error'];
const TONE = { debug: 'grey', info: 'blue', warn: 'amber', error: 'red' };
const day = (d, add = 0) => (d ? new Date(new Date(`${d}T00:00:00`).getTime() + add * 864e5).toISOString() : '');

export default function EventViewer({ scope = 'tenant' }) {
  const api = useMasterApi();
  return api ? <Page api={api} platform={scope === 'platform'} /> : <NeedsServer />;
}

function Page({ api, platform }) {
  const { t, fmt } = useI18n();
  const act = useAct();
  const base = platform ? '/platform/events' : '/events';
  const [f, setF] = useState({ q: '', category: '', level: '', tenant: '', from: '', to: '', request: '' });
  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const seq = useRef(0);
  const overview = useLoad(() => api.get(`${base}/overview`), [api, base]);

  const query = useCallback((before) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: f.q, category: f.category, level: f.level, tenant: f.tenant, request: f.request, from: day(f.from), to: day(f.to, 1), before })) if (v) p.set(k, v);
    return p.toString();
  }, [f]);
  const load = useCallback(async (more) => {
    const n = ++seq.current;
    setBusy(true);
    try {
      const r = await api.get(`${base}?${query(more ? next : '')}`);
      if (n !== seq.current) return;
      setItems((cur) => (more ? [...cur, ...r.items] : r.items));
      setNext(r.next);
      setError(null);
    } catch (e) {
      if (n === seq.current) setError(e);
    } finally {
      if (n === seq.current) setBusy(false);
    }
  }, [api, base, query, next]); // eslint-disable-line react-hooks/exhaustive-deps
  // reload when a filter changes (typing in the search box is debounced)
  useEffect(() => {
    const h = setTimeout(() => load(false), f.q || f.request || f.tenant ? 350 : 0);
    return () => clearTimeout(h);
  }, [f]); // eslint-disable-line react-hooks/exhaustive-deps

  const exportCsv = () => act(async () => {
    const text = await api.getText(`${base}/export.csv?${query('')}`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = platform ? 'platform-events.csv' : 'events.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, t('events.exported'));
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const counts = overview.data?.counts || {};
  const total = (c) => Object.values(counts[c] || {}).reduce((a, b) => a + b, 0);
  const alerts = overview.data?.alerts || [];

  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5" data-testid="event-viewer">
      <PageHeader eyebrow={t(platform ? 'events.navPlatform' : 'events.nav')} title={t(platform ? 'events.platformTitle' : 'events.title')} subtitle={t(platform ? 'events.platformSubtitle' : 'events.subtitle')}
        actions={<><Btn icon={RefreshCw} variant="ghost" onClick={() => (overview.reload(), load(false))}>{t('events.refresh')}</Btn><Btn icon={Download} onClick={exportCsv}>{t('events.export')}</Btn></>} />
      <LoadError error={error || overview.error} onRetry={() => (overview.reload(), load(false))} />
      <Reveal i={1} className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {CATS.map((c) => (
          <button key={c} type="button" onClick={() => setF((s) => ({ ...s, category: s.category === c ? '' : c }))} className={`rounded-2xl p-3 text-left shadow-chip transition ${f.category === c ? 'bg-ink text-white' : 'bg-white'}`}>
            <p className="text-[11px] font-semibold opacity-70">{t(`events.cat.${c}`)} · {t('events.last24')}</p>
            <p className="text-[20px] font-extrabold tabular-nums">{total(c).toLocaleString()}</p>
          </button>
        ))}
      </Reveal>
      <Reveal i={2} className="mt-3">
        <Card className={`p-3 ${alerts.length ? 'bg-amber-50' : ''}`}>
          <p className="flex items-center gap-2 text-[13px] font-bold text-ink"><AlertTriangle className="h-4 w-4 text-amber-600" />{t('events.alerts')}</p>
          {alerts.length === 0 && <p className="mt-1 text-[12.5px] text-ink-4">{t('events.noAlerts')}</p>}
          <ul className="mt-1 space-y-1" data-testid="event-alerts">
            {alerts.map((a, i) => <li key={i} className="text-[12.5px] text-ink-2"><b>{t(`events.alert.${a.kind}`)}</b>: {t('events.alertText', { n: a.n, subject: `${a.tenant ? `${a.tenant} · ` : ''}${a.subject || '?'}` })}</li>)}
          </ul>
        </Card>
      </Reveal>
      <Reveal i={3} className="mt-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-4" />
          <input className={`${inputCls} pl-9`} value={f.q} onChange={set('q')} placeholder={t('events.search')} aria-label={t('events.search')} />
        </div>
        <select className={inputCls} style={{ width: 'auto' }} value={f.category} onChange={set('category')} aria-label={t('events.allCategories')}><option value="">{t('events.allCategories')}</option>{CATS.map((c) => <option key={c} value={c}>{t(`events.cat.${c}`)}</option>)}</select>
        <select className={inputCls} style={{ width: 'auto' }} value={f.level} onChange={set('level')} aria-label={t('events.allLevels')}><option value="">{t('events.allLevels')}</option>{LEVELS.map((c) => <option key={c} value={c}>{t(`events.level.${c}`)}</option>)}</select>
        {platform && <input className={inputCls} style={{ width: 150 }} value={f.tenant} onChange={set('tenant')} placeholder={t('events.tenant')} aria-label={t('events.tenant')} />}
        <input type="date" className={inputCls} style={{ width: 'auto' }} value={f.from} onChange={set('from')} aria-label={t('events.from')} />
        <input type="date" className={inputCls} style={{ width: 'auto' }} value={f.to} onChange={set('to')} aria-label={t('events.to')} />
        <input className={inputCls} style={{ width: 170 }} value={f.request} onChange={set('request')} placeholder={t('events.requestId')} aria-label={t('events.requestId')} />
      </Reveal>
      <Reveal i={4} className="mt-3 space-y-1.5">
        {!busy && !error && items.length === 0 && <Empty title={t('events.empty')} text="" />}
        {items.map((e) => {
          const changes = e.meta?.changes || [];
          const isOpen = open === e.id;
          return (
            <Card key={`${e.id}-${e.at}`} className="p-0">
              <button type="button" onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5 text-left">
                <span className="w-[132px] shrink-0 text-[12px] tabular-nums text-ink-4">{fmt.dateTime ? fmt.dateTime(e.at) : String(e.at).slice(0, 19).replace('T', ' ')}</span>
                <Pill tone={TONE[e.level]}>{t(`events.cat.${e.category}`)}</Pill>
                <span className="min-w-[160px] flex-1 text-[13px] font-semibold text-ink">{e.action}<span className="font-normal text-ink-4"> · {e.target}</span></span>
                <span className="text-[12px] text-ink-3">{platform && e.tenant_code ? `${e.tenant_code} · ` : ''}{e.actor_name || t('events.system')}</span>
                {e.status != null && <span className="text-[12px] tabular-nums text-ink-4">{e.status}{e.duration_ms != null ? ` · ${t('events.ms', { n: e.duration_ms })}` : ''}</span>}
                <ChevronDown className={`h-4 w-4 text-ink-4 transition ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <div className="space-y-2 border-t border-black/5 px-3.5 py-3 text-[12px]">
                  <p className="text-ink-4">{t('events.requestId')}: <code>{e.request_id || '—'}</code> · IP {e.ip || '—'}</p>
                  {changes.map((c, i) => (
                    <div key={i} className="rounded-xl bg-soft p-2.5">
                      <p className="font-semibold text-ink">{t('events.changes')}: {c.action}</p>
                      {c.meta?.before && <div className="mt-1 grid gap-2 sm:grid-cols-2"><div><p className="text-ink-4">{t('events.before')}</p><pre className="whitespace-pre-wrap break-all text-ink-2">{JSON.stringify(c.meta.before, null, 1)}</pre></div><div><p className="text-ink-4">{t('events.after')}</p><pre className="whitespace-pre-wrap break-all text-ink-2">{JSON.stringify(c.meta.after, null, 1)}</pre></div></div>}
                    </div>
                  ))}
                  <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-soft p-2.5 text-ink-2">{JSON.stringify(e.meta, null, 1)}</pre>
                </div>
              )}
            </Card>
          );
        })}
        {next && <div className="pt-2 text-center"><Btn variant="ghost" onClick={() => load(true)}>{t('events.more')}</Btn></div>}
      </Reveal>
    </div>
  );
}
