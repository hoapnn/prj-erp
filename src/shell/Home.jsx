// ERP home: search across modules, the person's apps, and what needs their attention.
import { ArrowRight, Bell, Lock, Search, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MODULES } from '../platform/data/erp';
import { TODAY_ISO, fmtDay } from '../platform/format';
import { useI18n } from '../platform/i18n';
import { givenName } from '../platform/people';
import { getModule, getModules } from '../platform/registry';
import { useAccess, useNotifications, useStore } from '../platform/store';
import { Card, CardTitle, PageHeader, cx } from '../ui/ui';

const ICON = Object.fromEntries(MODULES.map((m) => [m.id, m.icon]));
const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
};

/** Runs one module's search hook; keyed by module so hooks never change order */
function ModuleSearch({ module, q, onResults }) {
  const res = module.useSearch(q); // eslint-disable-line react-hooks/rules-of-hooks
  const sig = JSON.stringify(res.map((r) => r.label + r.page));
  useEffect(() => onResults(module.id, res), [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function Home({ onNavigate }) {
  const { t } = useI18n();
  const { state } = useStore();
  const access = useAccess();
  const notes = useNotifications();
  const [q, setQ] = useState('');
  const [found, setFound] = useState({});
  const me = access.me;

  const usable = state.erp.modules.filter((m) => m.enabled && access.role(m.id) && getModule(m.id));
  const others = state.erp.modules.filter((m) => !usable.includes(m));
  const searchers = getModules().filter((m) => m.useSearch && usable.some((u) => u.id === m.id));
  const results = useMemo(() => Object.values(found).flat(), [found]);
  const onResults = (id, res) => setFound((f) => ({ ...f, [id]: res }));
  const unread = notes.list.filter((n) => !n.read).slice(0, 6);
  const name = (m) => (t(`shell.appNames.${m.id}`) !== `shell.appNames.${m.id}` ? t(`shell.appNames.${m.id}`) : m.name);

  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-14 pt-2 sm:px-6">
      <PageHeader eyebrow={`${state.tenant.name} · ${fmtDay(TODAY_ISO)}`} title={t(`home.greeting.${greeting()}`, { name: givenName(me) })} subtitle={t('home.subtitle')} />

      {/* search everything the person may see */}
      <div className="relative mt-5">
        <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('home.search')}
          aria-label={t('home.search')}
          className="h-12 w-full rounded-full bg-white pl-11 pr-4 text-[14px] text-ink shadow-chip outline-none ring-1 ring-black/[.04] placeholder:text-ink-4 focus:ring-2 focus:ring-brand-300"
        />
        {searchers.map((m) => (
          <ModuleSearch key={m.id} module={m} q={q} onResults={onResults} />
        ))}
        {q.trim().length >= 2 && (
          <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 max-h-[360px] overflow-y-auto rounded-2xl bg-white p-1.5 shadow-pop">
            {results.length === 0 && <p className="px-3 py-5 text-center text-[12.5px] text-ink-3">{t('home.noResults', { q: q.trim() })}</p>}
            {results.map((r, i) => (
              <div key={`${r.group}-${r.label}-${i}`}>
                {(i === 0 || results[i - 1].group !== r.group) && <p className="px-3 pb-1 pt-2 text-[10.5px] font-bold uppercase tracking-wide text-ink-4">{r.group}</p>}
                <button type="button" onClick={() => onNavigate(r.page, r.params)} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-soft">
                  <span className="min-w-0 truncate text-[13px] font-semibold text-ink">{r.label}</span>
                  {r.meta && <span className="shrink-0 text-[11.5px] text-ink-4">{r.meta}</span>}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_340px]">
        <div>
          <p className="mb-2.5 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('home.yourApps')}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {usable.map((m) => {
              const Icon = ICON[m.id];
              const role = access.role(m.id);
              return (
                <button key={m.id} type="button" onClick={() => onNavigate(getModule(m.id).home)} className="group flex flex-col rounded-[var(--radius)] bg-white p-4 text-left shadow-card ring-1 ring-black/[.03] transition hover:-translate-y-0.5 hover:shadow-pop">
                  <span className="grid h-11 w-11 place-items-center rounded-[13px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_8px_18px_-10px_rgba(0,0,0,.6)]" style={{ background: `linear-gradient(160deg, ${m.color}, color-mix(in srgb, ${m.color} 72%, black))` }}>
                    {Icon && <Icon size={20} strokeWidth={2.1} />}
                  </span>
                  <span className="mt-3 text-[15px] font-bold text-ink">{name(m)}</span>
                  <span className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-3">{m.description}</span>
                  <span className="mt-3 flex items-center justify-between text-[11.5px] font-semibold text-ink-4">
                    {role?.name}
                    <ArrowRight size={14} className="text-ink-4 transition group-hover:translate-x-0.5 group-hover:text-ink" />
                  </span>
                </button>
              );
            })}
          </div>
          {others.length > 0 && (
            <>
              <p className="mb-2.5 mt-6 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('home.moreApps')}</p>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {others.map((m) => {
                  const Icon = ICON[m.id];
                  const why = !m.licensed ? t('shell.apps.notLicensed') : !m.enabled ? t('shell.apps.disabled') : !access.role(m.id) ? t('shell.apps.noAccess') : t('shell.apps.soon');
                  return (
                    <div key={m.id} className="flex items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5 ring-1 ring-black/[.04]">
                      <span className="grid h-8 w-8 place-items-center rounded-[10px] text-white opacity-60" style={{ background: m.color }}>
                        {Icon && <Icon size={15} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] font-semibold text-ink-2">{name(m)}</span>
                        <span className="flex items-center gap-1 text-[11px] text-ink-4">
                          <Lock size={10} /> {why}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <Card className="h-fit p-5">
          <CardTitle title={t('home.attention')} subtitle={unread.length ? t('home.attentionSub', { count: notes.unread }) : t('home.allClear')} />
          <div className="mt-2 space-y-1">
            {unread.length === 0 && (
              <p className="flex items-center gap-2 rounded-xl bg-soft px-3 py-3 text-[12.5px] text-ink-3">
                <Sparkles size={14} className="text-brand-600" /> {t('shell.notifications.empty')}
              </p>
            )}
            {unread.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  notes.read(n.id);
                  if (n.page) onNavigate(n.page, n.conversation ? { conversation: n.conversation } : n.params || null);
                }}
                className="flex w-full gap-2.5 rounded-xl px-2 py-2 text-left hover:bg-soft"
              >
                <span className={cx('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-white')} style={{ background: MODULES.find((x) => x.id === n.module)?.color || '#555' }}>
                  <Bell size={13} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-semibold leading-snug text-ink">{n.title}</span>
                  <span className="block text-[11px] text-ink-4">
                    {MODULES.find((x) => x.id === n.module)?.name} · {n.meta}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
