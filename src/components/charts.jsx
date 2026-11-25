import { motion } from 'framer-motion';
import { useId, useMemo, useState } from 'react';
import { EASE, cx, useSize } from './ui';

function smoothPath(pts) {
  if (!pts.length) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

/* Revenue vs target: area line through the last actual month, dotted forecast, dashed plan */
export function RevenueChart({ months, values, target, ticks, fmt, actualCount, height = 300 }) {
  const [ref, { w }] = useSize();
  const [hover, setHover] = useState(null);
  const gid = `rev${useId().replace(/:/g, '')}`;
  const H = height;
  const pad = { l: w < 520 ? 34 : 46, r: 10, t: 14, b: 26 };
  const min = ticks[0] ?? 0;
  const max = ticks[ticks.length - 1] ?? 1;
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = H - pad.t - pad.b;
  // guards: a single month or a flat tick range would divide by zero and put NaN into every path
  const x = (i) => pad.l + (i / Math.max(1, months.length - 1)) * iw;
  const y = (v) => pad.t + ih - (((Number(v) || 0) - min) / (max - min || 1)) * ih;
  const nActual = Math.max(0, Math.min(actualCount, values.length));

  const actual = values.slice(0, nActual).map((v, i) => [x(i), y(v)]);
  const fc = nActual ? values.slice(nActual - 1).map((v, i) => [x(nActual - 1 + i), y(v)]) : [];
  const tgt = target.map((v, i) => [x(i), y(v)]);
  const line = smoothPath(actual);
  const last = actual[actual.length - 1] || [pad.l, pad.t + ih];
  const area = `${line} L${last[0]},${pad.t + ih} L${pad.l},${pad.t + ih} Z`;
  const key = values.join(",");

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    if (!months.length) return;
    const i = Math.round(((px - pad.l) / iw) * (months.length - 1));
    setHover(Math.max(0, Math.min(months.length - 1, i)));
  };

  return (
    <div ref={ref} className="relative w-full" style={{ height: H }}>
      {w > 0 && (
        <svg width={w} height={H} className="absolute inset-0 overflow-visible" onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="rgb(var(--b-300))" stopOpacity=".55" />
              <stop offset="1" stopColor="rgb(var(--b-200))" stopOpacity=".05" />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <text key={t} x={pad.l - 10} y={y(t) + 3.5} textAnchor="end" className="fill-[#a3a9a6] text-[10px] font-medium">
              {fmt(t)}
            </text>
          ))}
          {months.map((m, i) => (
            <text key={`${m}-${i}`} x={x(i)} y={H - 6} textAnchor="middle" className="fill-[#a3a9a6] text-[10px] font-medium">
              {w < 420 ? m[0] : m}
            </text>
          ))}
          <motion.path key={`a${key}`} d={area} fill={`url(#${gid})`} initial={{ opacity: 0, clipPath: 'inset(0 100% 0 0)' }} animate={{ opacity: 1, clipPath: 'inset(0 0% 0 0)' }} transition={{ duration: 1.3, ease: EASE, delay: 0.15 }} />
          <motion.path
            key={`t${key}`}
            d={tgt.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ')}
            fill="none"
            stroke="#a9c4b7"
            strokeWidth="1.5"
            strokeDasharray="3 5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.6 }}
          />
          <motion.path key={`l${key}`} d={line} fill="none" stroke="rgb(var(--b-600))" strokeWidth="2.4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.3, ease: EASE, delay: 0.15 }} />
          <motion.path
            key={`f${key}`}
            d={fc.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ')}
            fill="none"
            stroke="rgb(var(--b-700))"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray="0.5 6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.3, duration: 0.4 }}
          />
          <motion.circle key={`c${key}`} cx={last[0]} cy={last[1]} r="5" fill="#fff" stroke="rgb(var(--b-600))" strokeWidth="2.4" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.35, type: 'spring', stiffness: 400, damping: 18 }} style={{ transformOrigin: `${last[0]}px ${last[1]}px` }} />
          {hover !== null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="rgb(var(--b-700) / .18)" strokeWidth="1" />
              <circle cx={x(hover)} cy={y(values[hover])} r="4.5" fill="rgb(var(--b-600))" stroke="#fff" strokeWidth="2" />
              <circle cx={x(hover)} cy={y(target[hover])} r="3.5" fill="#fff" stroke="#a9c4b7" strokeWidth="2" />
            </g>
          )}
        </svg>
      )}
      {hover !== null && w > 0 && (
        <div
          className="pointer-events-none absolute z-10 min-w-[132px] rounded-xl bg-ink px-3 py-2 text-[11.5px] text-white shadow-pop"
          style={{ left: Math.max(0, Math.min(x(hover) - 66, w - 140)), top: Math.max(0, Math.min(y(values[hover]), y(target[hover])) - 70) }}
        >
          <div className="mb-1 font-semibold text-white/60">
            {months[hover]} {hover >= actualCount ? '· forecast' : ''}
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-white/70">Actual</span>
            <b>{fmt(values[hover])}</b>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-white/70">Target</span>
            <b>{fmt(target[hover])}</b>
          </div>
        </div>
      )}
    </div>
  );
}

/* Quarter forecast gauge: 200° arc, dark = closed won, light = commit */
export function Gauge({ wonPct, commitPct }) {
  const cx0 = 130;
  const cy0 = 128;
  const r = 100;
  const p = (deg) => {
    const a = (deg * Math.PI) / 180;
    return [cx0 + r * Math.cos(a), cy0 - r * Math.sin(a)];
  };
  const s = p(190);
  const e = p(-10);
  const d = `M${s[0].toFixed(2)},${s[1].toFixed(2)} A${r},${r} 0 1 1 ${e[0].toFixed(2)},${e[1].toFixed(2)}`;
  // NaN-safe; an empty arc is hidden, otherwise its round cap would leave a dot at the start
  const frac = (v) => Math.max(0, Math.min(1, (Number(v) || 0) / 100));
  const commit = frac(commitPct);
  const won = frac(wonPct);
  return (
    <svg viewBox="0 0 260 160" className="w-full max-w-[300px]" aria-hidden>
      <path d={d} fill="none" stroke="#e7ece9" strokeWidth="19" strokeLinecap="round" />
      <motion.path d={d} fill="none" stroke="var(--accent-2)" strokeWidth="19" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: commit, opacity: commit > 0 ? 1 : 0 }} transition={{ duration: 1.2, ease: EASE, delay: 0.25 }} />
      <motion.path d={d} fill="none" stroke="rgb(var(--b-700))" strokeWidth="19" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: won, opacity: won > 0 ? 1 : 0 }} transition={{ duration: 1.2, ease: EASE, delay: 0.15 }} />
    </svg>
  );
}

/* Grouped bars: created (light) vs won (solid) */
export function BarsChart({ labels, a, b, max: maxProp = 40, height = 290 }) {
  const [ref, { w }] = useSize();
  const [hover, setHover] = useState(null);
  const H = height;
  const pad = { l: 30, r: 6, t: 10, b: 26 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = H - pad.t - pad.b;
  const n = Math.max(1, labels.length);
  const slot = iw / n;
  const bw = Math.max(6, Math.min(15, slot / 4.2));
  // the scale grows (in steps of 10) when the data outgrows it, instead of bars poking out of the top
  const peak = Math.max(0, ...a.map(Number).filter(Number.isFinite), ...b.map(Number).filter(Number.isFinite));
  const max = Math.max(maxProp, Math.ceil(peak / 10) * 10) || 10;
  const y = (v) => pad.t + ih - (Math.max(0, Number(v) || 0) / max) * ih;
  const bar = (x0, v) => {
    const top = y(v);
    const h = pad.t + ih - top;
    const rr = Math.min(bw / 2, h);
    return `M${x0},${pad.t + ih} V${top + rr} Q${x0},${top} ${x0 + rr},${top} H${x0 + bw - rr} Q${x0 + bw},${top} ${x0 + bw},${top + rr} V${pad.t + ih} Z`;
  };
  const step = max <= 40 ? 10 : Math.ceil(max / 40) * 10;
  const ticks = Array.from({ length: Math.floor(max / step) + 1 }, (_, k) => k * step);
  return (
    <div ref={ref} className="relative w-full" style={{ height: H }}>
      {w > 0 && (
        <svg width={w} height={H} className="absolute inset-0">
          {ticks.map((t) => (
            <text key={t} x={pad.l - 12} y={y(t) + 3.5} textAnchor="end" className="fill-[#a3a9a6] text-[10px] font-medium">
              {t}
            </text>
          ))}
          {labels.map((l, i) => {
            const cxm = pad.l + slot * i + slot / 2;
            const x1 = cxm - bw - 1.5;
            const x2 = cxm + 1.5;
            return (
              <g key={`${l}-${i}`} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
                <rect x={pad.l + slot * i} y={pad.t} width={slot} height={ih} fill={hover === i ? 'rgb(var(--b-700) / .04)' : 'transparent'} rx="10" />
                <motion.path d={bar(x1, a[i])} fill="var(--accent-3)" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} style={{ originY: 1, transformBox: 'fill-box' }} transition={{ duration: 0.8, ease: EASE, delay: 0.1 + i * 0.05 }} />
                <motion.path d={bar(x2, b[i])} fill="rgb(var(--b-500))" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} style={{ originY: 1, transformBox: 'fill-box' }} transition={{ duration: 0.8, ease: EASE, delay: 0.2 + i * 0.05 }} />
                <text x={cxm} y={H - 6} textAnchor="middle" className="fill-[#a3a9a6] text-[10px] font-medium">
                  {l}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && w > 0 && (
        <div className="pointer-events-none absolute z-10 rounded-xl bg-ink px-3 py-2 text-[11.5px] text-white shadow-pop" style={{ left: Math.max(0, Math.min(pad.l + slot * hover + slot / 2 - 55, w - 120)), top: Math.max(0, Math.min(y(a[hover]), y(b[hover])) - 62) }}>
          <div className="mb-0.5 font-semibold text-white/60">{labels[hover]}</div>
          <div>
            Created <b>{a[hover]}</b> · Won <b>{b[hover]}</b>
          </div>
        </div>
      )}
    </div>
  );
}

/* Donut with gaps between segments */
export function Donut({ segments, size = 190, stroke = 24, children, active, onHover }) {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const sum = segments.reduce((s, x) => s + (Number(x.value) || 0), 0);
  const total = sum || 1;
  const gap = 4;
  const arcs = useMemo(() => {
    let acc = 0;
    return segments.map((sgm) => {
      const len = ((Number(sgm.value) || 0) / total) * C;
      const out = { ...sgm, len: Math.max(0, len - gap), off: acc };
      acc += len;
      return out;
    });
  }, [segments, total, C]);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        {/* nothing to show (e.g. no contacts in this user's view): an empty track instead of a blank space */}
        {sum === 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e7ece9" strokeWidth={stroke} />}
        {arcs.map((a, i) => (
          <motion.circle
            key={a.label}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={a.color}
            strokeWidth={active === i ? stroke + 4 : stroke}
            strokeDasharray={`${a.len} ${C}`}
            strokeDashoffset={-a.off}
            initial={{ opacity: 0, rotate: -30 }}
            animate={{ opacity: active === null || active === undefined || active === i ? 1 : 0.35, rotate: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.1 + i * 0.06 }}
            style={{ transformOrigin: 'center' }}
            onPointerEnter={() => onHover?.(i)}
            onPointerLeave={() => onHover?.(null)}
            className="cursor-pointer transition-[stroke-width]"
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function MeterRow({ label, value, max, right, color = 'rgb(var(--b-500))', className }) {
  return (
    <div className={cx('py-1.5', className)}>
      <div className="mb-1.5 flex items-center justify-between text-[12.5px]">
        <span className="font-semibold text-ink-2">{label}</span>
        <span className="font-bold tabular-nums text-ink">{right ?? value}</span>
      </div>
      <div className="h-[9px] overflow-hidden rounded-full bg-[#e6eae8]">
        <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0}%` }} transition={{ duration: 0.9, ease: EASE, delay: 0.2 }} />
      </div>
    </div>
  );
}
