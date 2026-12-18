// SPC: X-bar / R control charts of in-process readings, capability (Cp, Cpk) and out-of-control signals.
import { useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import Kpi from '../../../ui/Kpi';
import { Screen } from '../../../ui/modkit';
import { Activity, Gauge, Siren } from 'lucide-react';
import { Card, CardTitle, PageHeader, Pill, useSize } from '../../../ui/ui';
import { capability, signals, xbarR } from '../logic';
import { useQa } from '../store';

function ControlChart({ points, center, ucl, lcl, labels, height = 200 }) {
  const [ref, { w }] = useSize();
  const pad = { l: 44, r: 12, t: 12, b: 22 };
  const hi = Math.max(ucl, ...points) + (ucl - lcl) * 0.1;
  const lo = Math.min(lcl, ...points) - (ucl - lcl) * 0.1;
  const x = (i) => pad.l + (points.length < 2 ? 0 : (i / (points.length - 1)) * (w - pad.l - pad.r));
  const y = (v) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (height - pad.t - pad.b);
  const sig = new Set(signals(points, center, ucl, lcl).map((s) => s.i));
  return (
    <div ref={ref} className="w-full" style={{ height }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label="control chart">
          {[[ucl, 'UCL', '#b4532a'], [center, 'CL', '#6b7280'], [lcl, 'LCL', '#b4532a']].map(([v, l, c]) => (
            <g key={l}><line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} stroke={c} strokeDasharray={l === 'CL' ? '' : '4 3'} strokeWidth="1" /><text x={pad.l - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill={c}>{l}</text></g>
          ))}
          <polyline fill="none" stroke="rgb(var(--b-500))" strokeWidth="1.8" points={points.map((p, i) => `${x(i)},${y(p)}`).join(' ')} />
          {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p)} r={sig.has(i) ? 4.5 : 3} fill={sig.has(i) ? '#b4532a' : 'rgb(var(--b-600))'}><title>{`${labels?.[i] || i + 1}: ${p}`}</title></circle>)}
        </svg>
      )}
    </div>
  );
}

export default function Spc() {
  const { t } = useI18n();
  const plans = useQa((s) => s.plans);
  const spc = useQa((s) => s.spc);
  const used = plans.filter((p) => spc.some((r) => r.plan === p.id));
  const [planId, setPlanId] = useState(used[0]?.id || '');
  const plan = plans.find((p) => p.id === planId);
  const ch = plan?.characteristics.find((c) => c.kind === 'var');
  const rows = spc.filter((r) => r.plan === planId && r.char === ch?.id).sort((a, b) => a.date.localeCompare(b.date));
  const size = Math.min(...rows.map((r) => r.values.length));
  const groups = rows.map((r) => r.values.slice(0, size));
  let chart = null;
  try { chart = rows.length >= 2 && size >= 2 ? xbarR(groups) : null; } catch { chart = null; }
  const cap = capability(groups.flat(), ch?.lsl, ch?.usl);
  const sigX = chart ? signals(chart.means, chart.center, chart.ucl, chart.lcl) : [];
  const tone = cap.cpk === null ? 'grey' : cap.cpk >= 1.33 ? 'green' : cap.cpk >= 1 ? 'amber' : 'red';
  return (
    <Screen>
      <PageHeader eyebrow={t('quality.name')} title={t('quality.spc.title')} subtitle={t('quality.spc.subtitle')} actions={used.length > 0 && <select value={planId} onChange={(e) => setPlanId(e.target.value)} aria-label={t('quality.spc.plan')} className="h-10 rounded-full bg-white px-4 text-[13px] font-semibold shadow-chip">{used.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>} />
      {!chart ? <Card className="mt-5 p-6 text-[13px] text-ink-3">{t('quality.spc.none')}</Card> : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi icon={Activity} label={t('quality.spc.mean')} value={chart.center} unit={ch.unit} />
            <Kpi icon={Gauge} label="Cp" value={cap.cp ?? '—'} />
            <Kpi icon={Gauge} label="Cpk" value={cap.cpk ?? '—'} unit={cap.cpk !== null ? (cap.cpk >= 1.33 ? t('quality.spc.capable') : t('quality.spc.notCapable')) : ''} down={cap.cpk !== null && cap.cpk < 1.33} />
            <Kpi icon={Siren} label={t('quality.spc.signals')} value={sigX.length} down={sigX.length > 0} />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Card className="p-5"><CardTitle title={`X̄ · ${ch.name}`} subtitle={`n = ${chart.n} · UCL ${chart.ucl} · LCL ${chart.lcl}`} /><ControlChart points={chart.means} center={chart.center} ucl={chart.ucl} lcl={chart.lcl} labels={rows.map((r) => r.date)} /></Card>
            <Card className="p-5"><CardTitle title={`R · ${ch.name}`} subtitle={`R̄ ${chart.rbar} · UCL ${chart.rUcl}`} /><ControlChart points={chart.ranges} center={chart.rbar} ucl={chart.rUcl} lcl={chart.rLcl} labels={rows.map((r) => r.date)} /></Card>
          </div>
          <Card className="mt-5 p-5">
            <CardTitle title={t('quality.spc.signals')} subtitle={`LSL ${ch.lsl ?? '—'} · USL ${ch.usl ?? '—'}`} right={<Pill tone={tone}>Cpk {cap.cpk ?? '—'}</Pill>} />
            {sigX.length === 0 ? <p className="mt-2 text-[13px] text-ink-3">{t('quality.spc.stable')}</p> : <ul className="mt-2 space-y-1 text-[13px]">{sigX.map((s, k) => <li key={k}><b>{rows[s.i].date}</b> · {t(`quality.spc.rule.${s.rule}`)} ({chart.means[s.i].toFixed(2)})</li>)}</ul>}
          </Card>
        </>
      )}
    </Screen>
  );
}
