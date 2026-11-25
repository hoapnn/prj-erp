import { Download, Globe, ScrollText, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import ExportModal from '../../components/admin/audit/ExportModal';
import { AUDIT_CATEGORIES, ActorAvatar, AuditSentence, categoryOf, useAuditFormat } from '../../components/admin/audit/format';
import { ModuleTile, useAdminCan, useDirectory } from '../../components/admin/common';
import { Btn, Card, Empty, PageHeader, Reveal, Segmented, cx } from '../../components/ui';
import { useI18n } from '../../i18n';
import { demoNow, stripAccents } from '../../lib/messaging';

const PAGE = 60;
const RANGES = ['today', 'week', 'month', 'all'];
const norm = (s) => stripAccents(String(s || '').toLowerCase());
const selectCls = 'h-10 w-full min-w-0 rounded-full bg-white pl-3.5 pr-8 text-[16px] font-semibold text-ink-2 shadow-chip outline-none focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] sm:w-auto sm:text-[13px]';
const startOfDay = (ms) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

function Row({ e, onNavigate }) {
  const { fmt } = useI18n();
  const f = useAuditFormat();
  const u = f.userOf(e.actor);
  const meta = f.meta(e);
  const time = fmt.time(e.at);
  const moduleLabel = f.moduleName(e.module);
  return (
    <li className="px-3 py-3 transition-colors hover:bg-white/70 md:px-4">
      {/* phones and small tablets: avatar + sentence, details underneath */}
      <div className="flex gap-3 md:hidden">
        <ActorAvatar id={e.actor} size={32} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] leading-snug">
            <AuditSentence entry={e} onNavigate={onNavigate} />
          </p>
          {meta && <p className="mt-0.5 break-words text-[12px] text-ink-3">{meta}</p>}
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-ink-4">
            <span className="font-semibold tabular-nums text-ink-3">{time}</span>
            <span className="flex items-center gap-1">
              <ModuleTile module={e.module} size={15} className="!rounded-[4px]" />
              {moduleLabel}
            </span>
            <span className="tabular-nums">{e.ip}</span>
          </p>
        </div>
      </div>
      {/* md+: time · actor · event · module/IP */}
      <div className="hidden grid-cols-[62px_minmax(150px,200px)_minmax(0,1fr)_minmax(110px,auto)] items-start gap-4 md:grid">
        <span className="pt-[7px] text-[12px] font-semibold tabular-nums text-ink-3">{time}</span>
        <span className="flex min-w-0 items-center gap-2.5">
          <ActorAvatar id={e.actor} size={30} />
          <span className="min-w-0">
            <span className="block truncate text-[12.5px] font-semibold text-ink">{f.actorName(e.actor)}</span>
            <span className="block truncate text-[11.5px] text-ink-4">{u?.title || (e.actor === 'system' ? '—' : '')}</span>
          </span>
        </span>
        <span className="min-w-0 pt-[3px]">
          <span className="block text-[13px] leading-snug">
            <AuditSentence entry={e} onNavigate={onNavigate} />
          </span>
          {meta && <span className="mt-0.5 block break-words text-[12px] text-ink-3">{meta}</span>}
        </span>
        <span className="flex flex-col items-end gap-1 pt-[3px] text-right">
          <span className="flex items-center gap-1.5 whitespace-nowrap text-[11.5px] font-semibold text-ink-3">
            <ModuleTile module={e.module} size={16} className="!rounded-[5px]" />
            {moduleLabel}
          </span>
          <span className="flex items-center gap-1 whitespace-nowrap text-[11.5px] tabular-nums text-ink-4">
            <Globe size={11} />
            {e.ip}
          </span>
        </span>
      </div>
    </li>
  );
}

export default function AdminAudit({ onNavigate }) {
  const { t, fmt } = useI18n();
  const dir = useDirectory();
  const can = useAdminCan();
  const f = useAuditFormat();
  const [q, setQ] = useState('');
  const [mod, setMod] = useState('all');
  const [actor, setActor] = useState('all');
  const [cat, setCat] = useState('all');
  const [range, setRange] = useState('all');
  const [limit, setLimit] = useState(PAGE);
  const [exportOpen, setExportOpen] = useState(false);
  const canExport = can('audit', 'export');

  const entries = useMemo(() => [...dir.audit].sort((a, b) => b.at - a.at), [dir.audit]);
  const actors = useMemo(() => {
    const ids = [...new Set(entries.map((e) => e.actor).filter(Boolean))];
    return ids.sort((a, b) => (a === 'system') - (b === 'system') || f.actorName(a).localeCompare(f.actorName(b)));
  }, [entries, f]);

  const now = demoNow();
  const filtered = useMemo(() => {
    const s = norm(q.trim());
    const from = range === 'today' ? startOfDay(now) : range === 'week' ? now - 7 * 864e5 : range === 'month' ? now - 30 * 864e5 : -Infinity;
    return entries.filter(
      (e) =>
        e.at >= from &&
        (mod === 'all' || e.module === mod) &&
        (actor === 'all' || e.actor === actor) &&
        (cat === 'all' || categoryOf(e.action) === cat) &&
        (!s || norm([f.text(e), f.meta(e), f.actorName(e.actor), e.target, e.ip, e.action].join(' ')).includes(s)),
    );
  }, [entries, q, mod, actor, cat, range, f, Math.floor(now / 60e3)]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setLimit(PAGE), [q, mod, actor, cat, range]);

  const shown = filtered.slice(0, limit);
  const groups = useMemo(() => {
    const out = [];
    for (const e of shown) {
      const key = new Date(e.at).toDateString();
      if (out[out.length - 1]?.key !== key) out.push({ key, at: e.at, items: [] });
      out[out.length - 1].items.push(e);
    }
    return out;
  }, [shown]);
  const perDay = useMemo(() => {
    const m = {};
    for (const e of filtered) {
      const k = new Date(e.at).toDateString();
      m[k] = (m[k] || 0) + 1;
    }
    return m;
  }, [filtered]);

  const todayKey = new Date(now).toDateString();
  const yesterdayKey = new Date(startOfDay(now) - 12 * 3600e3).toDateString();
  const dayLabel = (g) => (g.key === todayKey ? t('adminAudit.today') : g.key === yesterdayKey ? t('adminAudit.yesterday') : fmt.date(g.at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));

  const active = q || mod !== 'all' || actor !== 'all' || cat !== 'all' || range !== 'all';
  const clear = () => {
    setQ('');
    setMod('all');
    setActor('all');
    setCat('all');
    setRange('all');
  };
  const filename = `vanvatso-audit-${new Date(now).toISOString().slice(0, 10)}.csv`;

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={t('adminAudit.title')}
        subtitle={t('adminAudit.subtitle', { count: entries.length })}
        actions={
          canExport && (
            <Btn icon={Download} onClick={() => setExportOpen(true)} disabled={!filtered.length}>
              {t('adminAudit.export.button')}
            </Btn>
          )
        }
      />

      <Reveal i={1} className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:w-auto sm:min-w-[220px] sm:max-w-[320px] sm:flex-1">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('adminAudit.filters.search')}
            aria-label={t('adminAudit.filters.searchLabel')}
            className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-4 text-[16px] text-ink outline-none ring-1 ring-black/[.03] placeholder:text-ink-4 focus:bg-white focus:ring-brand-300 sm:text-[13px]"
          />
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <select value={mod} onChange={(e) => setMod(e.target.value)} aria-label={t('adminAudit.filters.module')} className={selectCls}>
            <option value="all">{t('adminAudit.filters.allModules')}</option>
            {dir.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {t(`admin.modules.${m.id}`)}
              </option>
            ))}
          </select>
          <select value={actor} onChange={(e) => setActor(e.target.value)} aria-label={t('adminAudit.filters.actor')} className={selectCls}>
            <option value="all">{t('adminAudit.filters.allActors')}</option>
            {actors.map((id) => (
              <option key={id} value={id}>
                {f.actorName(id)}
              </option>
            ))}
          </select>
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label={t('adminAudit.filters.category')} className={cx(selectCls, 'col-span-2 sm:col-span-1')}>
            <option value="all">{t('adminAudit.filters.allCategories')}</option>
            {AUDIT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`adminAudit.categories.${c}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="scroll-x -mx-1 -my-1.5 w-[calc(100%+8px)] overflow-x-auto px-1 py-1.5 sm:mx-0 sm:w-auto sm:px-0 xl:ml-auto">
          <Segmented size="sm" value={range} onChange={setRange} className="bg-[#f1f3f2]" options={RANGES.map((r) => ({ value: r, label: t(`adminAudit.ranges.${r}`) }))} />
        </div>
      </Reveal>

      <Reveal i={2} className="flex min-h-[20px] flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-ink-4">
        <span>{t('adminAudit.filters.showing', { count: filtered.length })}</span>
        {active && (
          <button type="button" onClick={clear} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
            <X size={12} strokeWidth={2.6} /> {t('adminAudit.filters.clear')}
          </button>
        )}
      </Reveal>

      <Reveal i={3}>
        <Card className="p-1.5">
          {filtered.length === 0 ? (
            <div className="pb-6">
              <Empty icon={ScrollText} title={t('adminAudit.empty.title')} text={t('adminAudit.empty.text')} />
              {active && (
                <div className="-mt-4 flex justify-center">
                  <Btn variant="soft" icon={X} onClick={clear}>
                    {t('adminAudit.filters.clear')}
                  </Btn>
                </div>
              )}
            </div>
          ) : (
            <div>
              {groups.map((g) => (
                <section key={g.key} aria-label={dayLabel(g)}>
                  <h2 className="sticky top-0 z-[1] flex items-center justify-between gap-3 rounded-xl bg-soft/95 px-3 pb-1.5 pt-3 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-4 backdrop-blur md:px-4">
                    <span>{dayLabel(g)}</span>
                    <span className="font-semibold normal-case tracking-normal">{t('adminAudit.filters.showing', { count: perDay[g.key] || g.items.length })}</span>
                  </h2>
                  <ul className="divide-y divide-black/[.05]">
                    {g.items.map((e) => (
                      <Row key={e.id} e={e} onNavigate={onNavigate} />
                    ))}
                  </ul>
                </section>
              ))}
              {filtered.length > shown.length && (
                <div className="p-2">
                  <Btn variant="soft" className="w-full" onClick={() => setLimit((l) => l + PAGE)}>
                    {t('adminAudit.more', { count: Math.min(PAGE, filtered.length - shown.length) })}
                  </Btn>
                </div>
              )}
            </div>
          )}
        </Card>
      </Reveal>

      {canExport && <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} entries={filtered} filename={filename} />}
    </div>
  );
}
