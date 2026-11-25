import { Copy, DollarSign, Download, Filter, Gauge as GaugeIcon, Timer, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarsChart, Donut, MeterRow } from '../../../ui/charts';
import Kpi from '../../../ui/Kpi';
import { Locked, useCrm } from '../components/Modals';
import { Avatar, Btn, Card, CardTitle, Empty, Modal, PageHeader, Reveal, Segmented, cx } from '../../../ui/ui';
import { REPORT_SERIES, SPARKS } from '../data/seed';
import { STAGES, STAGE_META, repById, useMetrics, useStore, useUi } from '../store';
import { fmtK } from '../../../platform/format';

const SOURCES = [
  { key: 'referral', label: 'Referral', color: 'rgb(var(--b-500))' },
  { key: 'outbound', label: 'Outbound', color: 'rgb(var(--b-700))' },
  { key: 'organic', label: 'Organic', color: 'var(--accent-3)' },
  { key: 'events', label: 'Events', color: '#e3a13b' },
  { key: 'paid', label: 'Paid', color: '#e25a4b' },
];
const REP_QUOTA = 60;

export default function Reports() {
  const { state } = useStore();
  const { toast } = useUi();
  const { me, can, deny, scopedReps, byPerson } = useCrm();
  const canExport = can('reports', 'export');
  const m = useMetrics();
  const [range, setRange] = useState('6 months');
  const [hoverSrc, setHoverSrc] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);
  const six = range === '6 months';

  const sources = useMemo(() => SOURCES.map((s) => ({ ...s, value: state.contacts.filter((c) => c.source === s.key).length })), [state.contacts]);
  const totalContacts = state.contacts.length;
  // shares are of contacts with a known source, so the legend adds up to 100% like the donut
  const sourced = sources.reduce((n, s) => n + s.value, 0);

  // sellers in this user's scope who have deals, plus anyone who closed a deal this quarter (even if no longer an active rep)
  const leaders = useMemo(() => {
    const withDeals = new Set(state.deals.map((d) => d.owner));
    const ids = new Set([...scopedReps.filter((r) => withDeals.has(r.id)).map((r) => r.id), ...m.won.map((d) => d.owner).filter(Boolean)]);
    return [...ids]
      .sort(byPerson)
      .map((id) => {
        const r = repById(id);
        const won = m.won.filter((d) => d.owner === id);
        const open = m.open.filter((d) => d.owner === id);
        const closed = won.reduce((s, d) => s + d.value, 0);
        return { ...r, closed, wonCount: won.length, open: open.reduce((s, d) => s + d.value, 0), pct: Math.round((closed / REP_QUOTA) * 100) };
      })
      .sort((a, b) => b.closed - a.closed);
  }, [state.deals, scopedReps, byPerson, m.won, m.open]);

  const funnel = STAGES.map((s) => ({ stage: s, n: m.reached(s) }));
  const top = funnel[0].n || 1;

  const csv = useMemo(() => {
    const head = 'Deal,Company,Stage,Owner,Value ($K),Close date';
    const rows = state.deals.map((d) => [d.name, d.company, STAGE_META[d.stage]?.label || d.stage, repById(d.owner).name, d.value, d.close].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    return [head, ...rows].join('\n');
  }, [state.deals]);

  const copy = async () => {
    if (!canExport) return;
    try {
      await navigator.clipboard.writeText(csv);
      toast('CSV copied — paste it into any spreadsheet');
    } catch {
      toast('Copy was blocked here — select the text and copy it manually');
    }
  };
  const download = async () => {
    if (!canExport) return;
    // Inside a Claude artifact, files go through the platform's downloads capability.
    // use() may return the capability directly or a promise, and may throw synchronously: normalise all three.
    let host = null;
    if (typeof window !== 'undefined' && typeof window.claude?.use === 'function') {
      try {
        host = await window.claude.use('downloads');
      } catch {
        host = null;
      }
    }
    if (host && typeof host.save === 'function') {
      try {
        await host.save({ filename: 'vanvatso-pipeline.csv', data: csv });
        toast('Saved vanvatso-pipeline.csv');
      } catch (e) {
        if (e?.code !== 'declined') toast('Download isn’t available here — use Copy CSV instead');
      }
      return;
    }
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vanvatso-pipeline.csv';
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a); // Firefox ignores clicks on detached links
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Downloading vanvatso-pipeline.csv');
    } catch {
      copy();
    }
  };

  let i = 1;
  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow="Performance"
        title="Reports"
        subtitle="Quarter to date, calculated live from your pipeline. Move a deal and these numbers follow."
        actions={
          <>
            <Segmented value={range} onChange={setRange} options={['6 months', '12 months']} className="bg-transparent" />
            <Locked ok={canExport} why={deny('reports', 'export')}>
              <Btn icon={Download} onClick={() => setExportOpen(true)}>
                Export
              </Btn>
            </Locked>
          </>
        }
      />

      <Reveal i={i++} className="grid grid-cols-2 gap-2.5 min-[480px]:gap-3.5 xl:grid-cols-4">
        <Kpi icon={DollarSign} label="Revenue won" value={fmtK(m.revenueWon)} unit={`of ${fmtK(m.quota)}`} delta="+18.6%" spark={SPARKS.revenue} />
        <Kpi icon={Trophy} label="Deals won" value={m.won.length} unit="this quarter" delta="+3" spark={SPARKS.deals} />
        <Kpi icon={Timer} label="Avg. sales cycle" value="34" unit="days" delta="-4 days" down spark={SPARKS.cycle} />
        {/* once quota is met there's no remaining quota to cover: say so instead of flagging the pipeline as thin */}
        <Kpi icon={GaugeIcon} label="Pipeline coverage" value={`${m.coverage.toFixed(1)}×`} unit={m.gap > 0 ? 'of remaining quota' : 'of full quota'} delta={m.gap > 0 ? (m.coverage >= 3 ? 'healthy' : 'thin') : 'quota met'} down={m.gap > 0 && m.coverage < 3} spark={SPARKS.coverage} />
      </Reveal>

      <Reveal i={i++} className="grid gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Card className="p-5">
          <CardTitle
            title="Deals created vs won"
            subtitle={six ? 'Last 6 months' : 'Last 12 months'}
            right={
              <div className="flex items-center gap-3.5 text-[11.5px] font-medium text-ink-4">
                <span className="flex items-center gap-1.5">
                  <span className="h-[3px] w-3 rounded-full bg-[var(--accent-3)]" />
                  Created
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-[3px] w-3 rounded-full bg-brand-500" />
                  Won
                </span>
              </div>
            }
          />
          <div className="mt-4">
            <BarsChart key={range} labels={six ? REPORT_SERIES.months6 : REPORT_SERIES.months12} a={six ? REPORT_SERIES.created6 : REPORT_SERIES.created12} b={six ? REPORT_SERIES.won6 : REPORT_SERIES.won12} height={232} />
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title="Lead sources" subtitle={`${totalContacts} contacts by origin`} />
          <div className="mt-4 flex flex-col items-center gap-7 min-[440px]:flex-row min-[440px]:items-center lg:flex-col xl:flex-row">
            <Donut segments={sources} size={182} stroke={23} active={hoverSrc} onHover={setHoverSrc}>
              <div>
                <div className="text-[28px] font-bold leading-none tracking-[-0.03em] text-ink">{hoverSrc === null ? totalContacts : sources[hoverSrc].value}</div>
                <div className="mt-1 text-[11px] font-medium text-ink-4">{hoverSrc === null ? 'contacts' : sources[hoverSrc].label.toLowerCase()}</div>
              </div>
            </Donut>
            <div className="w-full flex-1 space-y-[11px]">
              {sources.map((s, idx) => (
                <div key={s.key} onPointerEnter={() => setHoverSrc(idx)} onPointerLeave={() => setHoverSrc(null)} className={cx('flex cursor-default items-center justify-between text-[12.5px] transition-opacity', hoverSrc !== null && hoverSrc !== idx && 'opacity-40')}>
                  <span className="flex items-center gap-2.5 font-semibold text-ink-2">
                    <span className="h-[10px] w-[10px] rounded-[3px]" style={{ background: s.color }} />
                    {s.label}
                  </span>
                  <span className="font-bold tabular-nums text-ink">{Math.round((s.value / (sourced || 1)) * 100)}%</span>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </Reveal>

      <Reveal i={i++} className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title="Leaderboard" subtitle={`Closed-won against a ${fmtK(REP_QUOTA)} quota each.`} />
          <div className="mt-3 space-y-1">
            {leaders.length === 0 && <Empty icon={Trophy} title="No sales activity in your view yet" text="Reps show up here once they own deals you can see." />}
            {leaders.map((r, idx) => (
              <div key={r.id} className="flex items-center gap-3 rounded-xl py-2">
                <span className={cx('grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg text-[11px] font-bold', idx === 0 ? 'bg-[#fdf1d6] text-[#c88a12]' : 'bg-[#eef0ef] text-ink-3')}>{idx === 0 ? <Trophy size={13} strokeWidth={2.4} /> : idx + 1}</span>
                <Avatar name={r.name} size={34} me={r.id === me.id} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-ink">{r.name}</p>
                  <p className="truncate text-[11.5px] text-ink-4">
                    {[r.role, `${r.wonCount} won`, `${fmtK(r.open)} open`].filter(Boolean).join(' · ')}
                  </p>
                  <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-[#e6eae8]">
                    <div className="h-full rounded-full bg-brand-500 transition-[width] duration-700" style={{ width: `${Math.min(100, r.pct)}%` }} />
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[13px] font-bold tabular-nums text-ink">{fmtK(r.closed, 1)}</p>
                  <p className={cx('text-[11.5px] font-semibold tabular-nums', r.pct >= 100 ? 'text-brand-700' : 'text-ink-4')}>{r.pct}%</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title="Conversion funnel" subtitle="Share of deals reaching each stage" />
          {funnel[0].n === 0 ? (
            <Empty icon={Filter} title="No deals in your view yet" text="The funnel fills in as deals you can see move through the stages." />
          ) : (
          <>
          <div className="mt-3 space-y-1.5">
            {funnel.map((f, idx) => (
              <MeterRow
                key={f.stage}
                label={STAGE_META[f.stage].label}
                value={f.n}
                max={top}
                right={
                  <>
                    {f.n} <span className="ml-1 text-[11px] font-semibold text-ink-4">{Math.round((f.n / top) * 100)}%</span>
                  </>
                }
                color={`rgb(var(--b-${[300, 400, 500, 600, 700][idx]}))`}
              />
            ))}
          </div>
          <p className="mt-3 text-[11.5px] text-ink-4">
            Lead → Won conversion is <b className="text-ink-2">{Math.round((funnel[4].n / top) * 100)}%</b> this quarter.
          </p>
          </>
          )}
        </Card>
      </Reveal>

      <Modal
        open={exportOpen && canExport}
        onClose={() => setExportOpen(false)}
        title="Export pipeline"
        subtitle={`${state.deals.length} deals as CSV`}
        width={620}
        footer={
          <>
            <Btn variant="soft" icon={Copy} onClick={copy}>
              Copy CSV
            </Btn>
            <Btn icon={Download} onClick={download}>
              Download
            </Btn>
          </>
        }
      >
        <pre className="max-h-[300px] overflow-auto rounded-xl bg-soft p-3 text-[11.5px] leading-relaxed text-ink-2">{csv}</pre>
      </Modal>
    </div>
  );
}
