import { Check, Copy, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { CHANNELS, TEMPLATES } from '../../data/channels';
import { API_BASE, messaging } from '../../services/messaging';
import { useUi } from '../../store';
import { Btn, Field, Pill, cx, inputCls } from '../ui';

export const REPLY_RULES = {
  zalo: 'Consultation replies are free for 48 hours after the customer’s last interaction and billed up to 7 days through the OpenAPI. After that, send an approved ZBS template (formerly ZNS), 06:00–22:00.',
  sms: 'No reply window. Your brandname must be registered; advertising SMS can only go out 07:00–22:00.',
  messenger: 'People have to message your Page first. Reply freely inside the 24-hour standard window; manual replies with the Human agent tag are allowed up to 7 days.',
  whatsapp: 'Free-form replies for 24 hours after the customer’s last message, then approved templates only.',
  telegram: 'The customer has to press Start first — bots can’t message anyone first. After that, reply any time.',
};

export const API_ROOT = API_BASE || 'https://api.your-domain.com/api';
export const webhookUrl = (channel) => `${API_ROOT}/webhooks/${channel}`;
export const VERIFY_TOKEN = 'cnpy_vt_7f3a9c21e4b84d06a1f2c9e5';
export const isDemo = messaging.mode !== 'live';

export const ASSIGN_OPTIONS = [
  { value: 'owner', label: 'Contact owner (falls back to round robin)' },
  { value: 'roundrobin', label: 'Round robin across the team' },
  { value: 'me', label: 'Me (Ava Patel)' },
];

/**
 * Copy text to the clipboard. The async Clipboard API is missing or rejected in sandboxed
 * iframes and insecure contexts, so fall back to a hidden textarea + execCommand.
 * Resolves true when the text was copied.
 */
export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none';
    const prev = document.activeElement;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (prev && typeof prev.focus === 'function') prev.focus({ preventScroll: true });
    return ok;
  } catch {
    return false;
  }
}

export function useCopy() {
  const { toast } = useUi();
  return async (text, label = 'Value') => {
    if (await copyText(text)) toast(`${label} copied`);
    else toast('Copy was blocked here — select the text and copy it manually', { tone: 'error' });
  };
}

/*
 * Compact CSS-only switch and radio-style segmented control used inside the connect/manage
 * steps. (They predate the CSS-only rewrite of the shared Toggle/Segmented and are kept
 * because the radiogroup semantics suit single-choice form fields.)
 */
export function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-[24px] w-[42px] shrink-0 rounded-full transition-colors', checked ? 'bg-brand-600' : 'bg-[#d9dddb]')}
    >
      <span className={cx('absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white shadow transition-[left] duration-200', checked ? 'left-[21px]' : 'left-[3px]')} />
    </button>
  );
}

export function Choice({ options, value, onChange, className, ariaLabelledby }) {
  return (
    <div className={cx('inline-flex flex-wrap items-center rounded-full bg-[#eef0ef] p-[3px]', className)} role="radiogroup" aria-labelledby={ariaLabelledby}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx('h-[30px] whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold transition', on ? 'bg-white text-ink shadow-[0_1px_2px_rgba(0,0,0,.08),0_2px_8px_-2px_rgba(0,0,0,.08)]' : 'text-ink-3 hover:text-ink-2')}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Spinner({ size = 15, className }) {
  return <Loader2 size={size} className={cx('animate-spin', className)} />;
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-3 rounded-xl bg-[#fdecec] px-3 py-2.5 text-[12.5px] font-medium leading-snug text-[#c43d3d]">
      {children}
    </p>
  );
}

export function Note({ tone = 'grey', children, className }) {
  const tones = {
    grey: 'bg-soft text-ink-3',
    amber: 'bg-[#fdf3dc] text-[#8a5a06]',
    green: 'bg-brand-50 text-brand-800',
  };
  return <div className={cx('rounded-xl px-3 py-2.5 text-[12px] leading-relaxed', tones[tone], className)}>{children}</div>;
}

/** Read-only value with a Copy button (and optional reveal for secrets) */
export function CopyField({ label, value, secret = false, mono = true }) {
  const copy = useCopy();
  const [shown, setShown] = useState(!secret);
  const display = shown ? value : `${'•'.repeat(Math.max(8, value.length - 4))}${value.slice(-4)}`;
  return (
    <div className="min-w-0">
      {label && <p className="mb-1 text-[11.5px] font-semibold text-ink-3">{label}</p>}
      <div className="flex items-center gap-1.5 rounded-xl bg-white py-1 pl-3 pr-1 shadow-chip">
        <code className={cx('min-w-0 flex-1 truncate text-[12px] text-ink-2', mono && 'font-mono')} title={shown ? value : undefined}>
          {display}
        </code>
        {secret && (
          <button type="button" onClick={() => setShown((v) => !v)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-soft" aria-label={shown ? 'Hide' : 'Reveal'}>
            {shown ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        )}
        <button type="button" onClick={() => copy(value, label || 'Value')} className="flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold text-brand-700 hover:bg-brand-50" aria-label={`Copy ${label || 'value'}`}>
          <Copy size={13} /> Copy
        </button>
      </div>
    </div>
  );
}

export function SecretInput({ value, onChange, placeholder, autoFocus, id, ariaLabel }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        autoFocus={autoFocus}
        type={show ? 'text' : 'password'}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={cx(inputCls, 'pr-11 font-mono')}
      />
      <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-ink-3 hover:bg-soft" aria-label={show ? 'Hide' : 'Show'}>
        {show ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </div>
  );
}

export function Stepper({ steps, current, done }) {
  return (
    <ol className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-2">
      {steps.map((s, i) => {
        const complete = done || i < current;
        const active = !done && i === current;
        return (
          <li key={s} className="flex items-center gap-2">
            <span
              className={cx(
                'grid h-[22px] w-[22px] place-items-center rounded-full text-[11px] font-bold transition-colors',
                complete ? 'bg-brand-600 text-white' : active ? 'bg-white text-brand-700 ring-2 ring-brand-500' : 'bg-[#eceeed] text-ink-4',
              )}
            >
              {complete ? <Check size={12} strokeWidth={3} /> : i + 1}
            </span>
            <span className={cx('text-[12.5px] font-semibold', active ? 'text-ink' : complete ? 'text-ink-2' : 'text-ink-4')}>{s}</span>
            {i < steps.length - 1 && <span className="mx-1 h-px w-5 bg-black/10" />}
          </li>
        );
      })}
    </ol>
  );
}

/** Radio (single) or checkbox (multi) list of accounts returned by OAuth */
export function AccountPicker({ accounts, value, onChange, multi = false }) {
  return (
    <div className="space-y-2" role={multi ? 'group' : 'radiogroup'}>
      {accounts.map((a) => {
        const on = multi ? value.includes(a.id) : value === a.id;
        return (
          <button
            key={a.id}
            type="button"
            role={multi ? 'checkbox' : 'radio'}
            aria-checked={on}
            onClick={() => (multi ? onChange(on ? value.filter((v) => v !== a.id) : [...value, a.id]) : onChange(a.id))}
            className={cx('flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition', on ? 'bg-white shadow-card ring-2 ring-brand-500' : 'bg-white/70 ring-1 ring-black/[.06] hover:bg-white')}
          >
            <span className={cx('grid h-5 w-5 shrink-0 place-items-center border-2 transition', multi ? 'rounded-[6px]' : 'rounded-full', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-black/15 bg-white text-transparent')}>
              <Check size={11} strokeWidth={3.4} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold text-ink">{a.name}</span>
              <span className="block truncate text-[11.5px] text-ink-4">{a.meta}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function OAuthButton({ channel, label, busy, onClick }) {
  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className="flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl bg-white text-[14px] font-semibold text-ink shadow-card ring-1 ring-black/[.06] transition hover:bg-soft disabled:cursor-wait disabled:opacity-80"
      >
        {busy ? <Spinner /> : null}
        {busy ? `Waiting for ${CHANNELS[channel].short}…` : label}
      </button>
      <p className="mt-2 text-center text-[11.5px] text-ink-4">{isDemo ? 'Demo: the consent screen is simulated and no real account is touched.' : 'A pop-up opens so you can approve access. Allow pop-ups for this site.'}</p>
    </div>
  );
}

export function RoutingFields({ value, onChange }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-semibold text-ink">Link to existing contacts</p>
          <p className="mt-0.5 text-[12px] text-ink-4">Match new conversations by phone number or email.</p>
        </div>
        <Switch checked={!!value.autoLink} onChange={(v) => set('autoLink', v)} label="Link to existing contacts" />
      </div>
      <Field label="Assign new conversations to">
        <select className={inputCls} value={value.assign || 'owner'} onChange={(e) => set('assign', e.target.value)}>
          {ASSIGN_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

const T_TONE = { approved: ['Approved', 'green'], pending: ['In review', 'amber'], rejected: ['Rejected', 'red'] };
export function TemplateList({ channel }) {
  const list = TEMPLATES[channel] || [];
  if (!list.length) return null;
  return (
    <div className="space-y-2">
      {list.map((t) => (
        <div key={t.id} className="rounded-xl bg-white p-3 shadow-chip">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] font-bold text-ink">{t.name}</span>
            <Pill tone={T_TONE[t.status][1]}>{T_TONE[t.status][0]}</Pill>
            <span className="text-[11px] font-medium text-ink-4">
              {t.category} · {t.lang.toUpperCase()}
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-ink-3">{t.body}</p>
        </div>
      ))}
    </div>
  );
}

export function TestSms() {
  const { toast } = useUi();
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (e) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await messaging.test('sms', { to });
      toast(`${r.detail} · ${to}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={send}>
      <Field label="Send a test SMS">
        <div className="flex gap-2">
          <input type="tel" inputMode="tel" className={inputCls} placeholder="+84 90 000 0000" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Test phone number" />
          <Btn type="submit" variant="soft" className="h-11 shrink-0" disabled={!to.trim() || busy}>
            {busy ? <Spinner size={14} /> : null}
            Send test
          </Btn>
        </div>
      </Field>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}
