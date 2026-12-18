import { AnimatePresence, motion } from 'framer-motion';
import { TrendingDown, TrendingUp, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { initials as toInitials, toneFor } from '../platform/format';

export const cx = (...a) => a.filter(Boolean).join(' ');

export const EASE = [0.22, 1, 0.36, 1];

/* Blur-in reveal used for every page section (matches the soft focus-in of the original) */
export function Reveal({ i = 0, className, children, as = 'div' }) {
  const M = motion[as];
  return (
    <M
      className={className}
      initial={{ opacity: 0, filter: 'blur(12px)', y: 6 }}
      animate={{ opacity: 1, filter: 'blur(0px)', y: 0, transitionEnd: { filter: 'none', transform: 'none' } }}
      transition={{ duration: 0.6, delay: 0.05 + i * 0.08, ease: EASE }}
    >
      {children}
    </M>
  );
}

export function Eyebrow({ children }) {
  return (
    <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-brand-700">
      <span className="h-[5px] w-[5px] rounded-full bg-brand-500" />
      {children}
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <Reveal i={0} className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-[7px] text-[29px] font-bold leading-[1.15] tracking-[-0.035em] text-ink sm:text-[34px]">{title}</h1>
        <p className="mt-[4px] text-[13.5px] leading-snug text-ink-3 sm:text-[14px]">{subtitle}</p>
      </div>
      {actions && <div className="mb-0.5 flex flex-wrap items-center gap-2">{actions}</div>}
    </Reveal>
  );
}

export function Btn({ variant = 'primary', icon: Icon, children, className, ...p }) {
  const base = 'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full text-[13px] font-semibold transition active:scale-[.98] disabled:pointer-events-none disabled:opacity-50';
  const styles = {
    primary:
      'h-[42px] px-[18px] text-white bg-gradient-to-b from-brand-600 to-brand-700 shadow-[0_10px_22px_-8px_rgb(var(--b-700)/.65),inset_0_1px_0_rgba(255,255,255,.18)] hover:from-brand-500 hover:to-brand-700',
    ghost: 'h-[42px] px-3.5 text-ink hover:bg-black/[.04]',
    soft: 'h-9 px-3.5 bg-white text-ink shadow-chip hover:bg-soft',
    dark: 'h-9 px-3.5 bg-ink text-white hover:bg-ink-2',
  };
  return (
    <button className={cx(base, styles[variant], className)} {...p}>
      {Icon && <Icon size={15} strokeWidth={2.2} />}
      {children}
    </button>
  );
}

// Sliding pill without layout animations (layout/layoutId can leave an exiting Modal stuck on screen)
export function Segmented({ options, value, onChange, size = 'md', className }) {
  const wrap = useRef(null);
  const [pill, setPill] = useState(null);
  const [animated, setAnimated] = useState(false);
  const idx = options.findIndex((o) => (typeof o === 'string' ? o : o.value) === value);
  useLayoutEffect(() => {
    // children[0] is the pill itself, so a value that matches no option (idx -1) must not measure it
    const el = idx >= 0 ? wrap.current?.children[idx + 1] : null;
    if (!el) return setPill(null);
    let alive = true;
    const measure = () => {
      if (!alive) return;
      setPill((p) => (p && p.left === el.offsetLeft && p.width === el.offsetWidth ? p : { left: el.offsetLeft, width: el.offsetWidth }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap.current);
    ro.observe(el);
    document.fonts?.ready.then(measure).catch(() => {});
    const raf = requestAnimationFrame(() => alive && setAnimated(true));
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [idx, options.length]);
  return (
    <div ref={wrap} className={cx('relative inline-flex items-center rounded-full bg-[#eef0ef] p-[3px]', className)}>
      <span
        aria-hidden
        className={cx('absolute bottom-[3px] top-[3px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.08),0_2px_8px_-2px_rgba(0,0,0,.08)]', animated && 'transition-[left,width,opacity] duration-300 ease-[cubic-bezier(.22,1,.36,1)]', !pill && 'opacity-0')}
        style={pill || { left: 0, width: 0 }}
      />
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.value;
        const label = typeof o === 'string' ? o : o.label;
        const active = v === value;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(v)}
            className={cx(
              'relative whitespace-nowrap rounded-full font-semibold transition-colors',
              size === 'sm' ? 'h-[30px] px-3.5 text-[12px]' : 'h-9 px-4 text-[12.5px]',
              active ? 'text-ink' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            {/* phones: the 30px pill gets an invisible 44px-tall tap area (visual size unchanged) */}
            {size === 'sm' && <span aria-hidden className="absolute inset-x-0 top-1/2 h-[max(100%,44px)] -translate-y-1/2 sm:hidden" />}
            <span className="relative">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Card({ className, children, ...p }) {
  return (
    <div className={cx('rounded-card bg-soft ring-1 ring-black/[.035]', className)} {...p}>
      {children}
    </div>
  );
}

export function CardTitle({ title, subtitle, right }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-[14.5px] font-bold tracking-[-0.01em] text-ink">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[12px] text-ink-4">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Delta({ value, down = false, className }) {
  const Icon = down ? TrendingDown : TrendingUp;
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-[3px] text-[11px] font-bold text-brand-700', className)}>
      <Icon size={11} strokeWidth={2.6} />
      {value}
    </span>
  );
}

export function Sparkline({ data: raw, className, width = 104, height = 34 }) {
  const id = useId().replace(/:/g, '');
  const data = raw && raw.length > 1 ? raw : [0, ...(raw || [0])];
  const max = Math.max(...data);
  const min = Math.min(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * width, height - 3 - ((v - min) / (max - min || 1)) * (height - 8)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} aria-hidden>
      <defs>
        <linearGradient id={`sg${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="rgb(var(--b-400))" stopOpacity=".32" />
          <stop offset="1" stopColor="rgb(var(--b-400))" stopOpacity="0" />
        </linearGradient>
      </defs>
      <motion.path d={`${d} L${width},${height} L0,${height} Z`} fill={`url(#sg${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }} />
      <motion.path d={d} fill="none" stroke="rgb(var(--b-600))" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: EASE, delay: 0.25 }} />
    </svg>
  );
}

export function Ring({ value, size = 40, stroke = 3.5, track = 'rgba(255,255,255,.14)', color = 'var(--accent-2)', children, className }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={cx('relative grid place-items-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(1, value / 100)) }}
          transition={{ duration: 1.1, ease: EASE }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

export function Avatar({ name: rawName, size = 32, className, me = false }) {
  const name = String(rawName || '').trim() || '?';
  const [bg, fg] = toneFor(name);
  const style = me
    ? { width: size, height: size, background: 'radial-gradient(circle at 30% 25%, #ffd2ad, #f39a63 55%, #e0703f)', color: '#fff' }
    : { width: size, height: size, background: bg, color: fg };
  return (
    <span className={cx('inline-grid shrink-0 place-items-center rounded-full font-bold after:content-[attr(data-initials)]', className)} style={{ ...style, fontSize: size * 0.34 }} data-initials={toInitials(name)} aria-hidden="true" />
  );
}

const TONES = {
  high: 'bg-[#fdecec] text-[#d24545]',
  medium: 'bg-[#fdf3dc] text-[#c98a12]',
  low: 'bg-[#eef0ef] text-ink-3',
  green: 'bg-brand-50 text-brand-700',
  blue: 'bg-[#eaf0fd] text-[#4361c9]',
  violet: 'bg-[#f2ecfc] text-[#7c4dc9]',
  amber: 'bg-[#fdf3dc] text-[#b97c0c]',
  red: 'bg-[#fdecec] text-[#d24545]',
  grey: 'bg-[#eef0ef] text-ink-3',
};
export function Pill({ tone = 'grey', children, className }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-[3px] text-[11px] font-semibold', TONES[tone], className)}>{children}</span>;
}

export function Skeleton({ className }) {
  return <div className={cx('skeleton rounded-2xl', className)} />;
}

export function PageSkeleton() {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.12 }} className="space-y-4 px-4 pb-8 pt-6 sm:px-5">
      <Skeleton className="h-[34px] w-[250px] rounded-full" />
      <Skeleton className="h-[12px] w-[400px] max-w-full rounded-full" />
      <div className="grid grid-cols-2 gap-3.5 pt-1 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[116px]" />
        ))}
      </div>
      <Skeleton className="h-[310px]" />
    </motion.div>
  );
}

/* Popover anchored under a trigger, closes on outside click / Esc */
export function Popover({ open, onClose, className, children, align = 'right' }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      const el = ref.current;
      if (!el || el.contains(e.target)) return;
      // our own trigger toggles us in its onClick; any other trigger (e.g. the bell while Customize is open) closes us
      const trigger = e.target.closest?.('[data-pop-trigger]');
      if (trigger && el.parentElement?.contains(trigger)) return;
      closeRef.current();
    };
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98 }}
          transition={{ duration: 0.16, ease: EASE }}
          className={cx('absolute top-[calc(100%+8px)] z-50 rounded-2xl bg-white p-1.5 shadow-pop', align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left', className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, width = 480 }) {
  const box = useRef(null);
  const titleId = `modal-title${useId().replace(/:/g, '')}`; // title may be a node, so name the dialog by its heading
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement;
    const focusables = () => [...(box.current?.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])') || [])];
    const t = setTimeout(() => {
      if (box.current && !box.current.contains(document.activeElement)) (focusables().find((el) => el.getAttribute('aria-label') !== 'Close') || box.current).focus();
    }, 30);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === 'Tab' && box.current) {
        const f = focusables();
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      if (prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus)) prevFocus.focus({ preventScroll: true });
    };
  }, [open]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-center p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[#0b1410]/45 backdrop-blur-[3px]" onClick={onClose} />
          <motion.div
            ref={box}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, y: 14, scale: 0.98, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.28, ease: EASE }}
            className="relative max-h-[calc(100dvh-24px)] w-full overflow-y-auto rounded-[22px] bg-panel shadow-pop outline-none"
            style={{ maxWidth: width }}
          >
            <div className="flex items-start justify-between gap-4 px-5 pb-1 pt-5">
              <div>
                <h2 id={titleId} className="text-[17px] font-bold tracking-[-0.02em] text-ink">
                  {title}
                </h2>
                {subtitle && <p className="mt-0.5 text-[12.5px] text-ink-3">{subtitle}</p>}
              </div>
              <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="px-5 py-4">{children}</div>
            {footer && <div className="flex justify-end gap-2 border-t border-black/[.05] px-5 py-3.5">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12px] font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11.5px] text-ink-4">{hint}</span>}
    </label>
  );
}
export const inputCls =
  'h-11 w-full rounded-xl bg-white px-3.5 text-[16px] text-ink shadow-chip outline-none transition placeholder:text-ink-4 focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] sm:text-[13.5px]';

export function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-[24px] w-[42px] shrink-0 rounded-full transition-colors', checked ? 'bg-brand-600' : 'bg-[#d9dddb]')}
    >
      <span className={cx('absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow transition-transform duration-200 ease-out', checked ? 'translate-x-[18px]' : 'translate-x-0')} />
    </button>
  );
}

/* Width/height of an element, kept in sync with ResizeObserver */
export function useSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    let raf = 0;
    // same size → same object, so a re-render that doesn't change the box can't loop back into the observer
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    // deferred a frame: resizing the chart from inside the observer callback is what triggers "ResizeObserver loop" errors
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(read);
    });
    ro.observe(el);
    read();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);
  return [ref, size];
}

export function Empty({ icon: Icon, title, text }) {
  return (
    <div className="grid place-items-center px-6 py-10 text-center">
      {Icon && (
        <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-brand-50 text-brand-600">
          <Icon size={20} />
        </span>
      )}
      <p className="text-[13.5px] font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-[280px] text-[12.5px] text-ink-3">{text}</p>}
    </div>
  );
}
