// Building blocks of the lead record: stage bar, contact card, "More information" panel and list editors.
// Every field saves when it loses focus, like the custom fields form.
import { Check, ChevronLeft, ChevronRight, Globe, Mail, Phone, PhoneOff, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { moneyCurrency } from '../../../../platform/format';
import { Avatar, Card, Ring, cx, inputCls } from '../../../../ui/ui';
import { LEAD_STAGES, RATINGS, leadProgress, leadStageOf } from '../../data/leads';
import { fmtClock } from '../../lib/messaging';
import { repById } from '../../store';

const SOURCES = ['referral', 'outbound', 'organic', 'events', 'paid'];
const cap = (s = '') => (s ? s[0].toUpperCase() + s.slice(1) : '');
export const fieldLabel = 'mb-1 block text-[11.5px] font-semibold text-ink-3';
const smallInput = cx(inputCls, '!h-10');

/** Ring with the progress share, then one chevron per stage. Scrolls sideways on phones. */
export function StageBar({ lead, editable, onStage }) {
  const { t } = useI18n();
  const cur = LEAD_STAGES.indexOf(leadStageOf(lead));
  const pct = leadProgress(lead);
  const scroller = useRef(null);
  const closed = !!lead.converted || !!lead.disqualified;
  const nudge = (d) => scroller.current?.scrollBy({ left: d * 160, behavior: 'smooth' });
  useEffect(() => {
    // keep the current stage in view on narrow screens
    const el = scroller.current?.querySelector('[aria-current="step"]');
    if (el && scroller.current.scrollWidth > scroller.current.clientWidth) scroller.current.scrollLeft = Math.max(0, el.offsetLeft - 40);
  }, [cur]);
  return (
    <Card className="flex items-center gap-3 p-2.5 sm:p-3" data-stagebar>
      <Ring value={pct} size={46} stroke={4} track="rgba(0,0,0,.07)" color="rgb(var(--b-600))" className="shrink-0">
        <span className="text-[11.5px] font-bold tabular-nums text-ink" aria-label={t('crmLeads.rec.progress', { pct })}>
          {pct}%
        </span>
      </Ring>
      <ol ref={scroller} className="scroll-x flex min-w-0 flex-1 overflow-x-auto" aria-label={t('crmLeads.list.col.stage')}>
        {LEAD_STAGES.map((s, i) => {
          const done = i < cur;
          const here = i === cur;
          return (
            <li key={s} className={cx('min-w-[128px] flex-1', i > 0 && '-ml-1.5')}>
              <button
                type="button"
                disabled={!editable || closed || here}
                aria-current={here ? 'step' : undefined}
                title={t('crmLeads.rec.setStage', { stage: t(`crmLeads.stage.${s}`) })}
                onClick={() => onStage(s)}
                style={{ clipPath: i === 0 ? 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%)' : 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 12px 50%)' }}
                className={cx(
                  'flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap px-5 text-[12px] font-semibold transition disabled:cursor-default',
                  here ? 'bg-brand-600 text-white' : done ? 'bg-brand-50 text-brand-700 enabled:hover:bg-brand-100' : 'bg-[#eef0ef] text-ink-3 enabled:hover:bg-[#e4e7e5]',
                  i === 0 && 'rounded-l-xl',
                  closed && !here && 'opacity-70',
                )}
              >
                {done && <Check size={13} strokeWidth={2.6} />}
                {t(`crmLeads.stage.${s}`)}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="hidden shrink-0 gap-1 sm:flex xl:hidden">
        <button type="button" onClick={() => nudge(-1)} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label="Scroll left">
          <ChevronLeft size={16} />
        </button>
        <button type="button" onClick={() => nudge(1)} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label="Scroll right">
          <ChevronRight size={16} />
        </button>
      </div>
    </Card>
  );
}

/** A text field that saves on blur (and on Enter for one-line fields) */
export function BlurField({ label, value, onSave, disabled, type = 'text', multiline, placeholder, suffix, name }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => setV(value ?? ''), [value]);
  const commit = () => {
    const next = type === 'number' ? (v === '' ? null : Number(v)) : String(v).trim();
    if ((next ?? '') !== (value ?? '')) onSave(next);
  };
  const common = {
    value: v,
    disabled,
    placeholder,
    name,
    'aria-label': label,
    onChange: (e) => setV(e.target.value),
    onBlur: commit,
  };
  return (
    <label className="block">
      <span className={fieldLabel}>{label}</span>
      <span className="relative block">
        {multiline ? (
          <textarea {...common} rows={3} className={cx(inputCls, '!h-auto resize-y py-2.5 leading-snug')} />
        ) : (
          <input {...common} type={type} inputMode={type === 'number' ? 'numeric' : undefined} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} className={cx(smallInput, suffix && 'pr-14')} />
        )}
        {suffix && <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11.5px] font-semibold text-ink-4">{suffix}</span>}
      </span>
    </label>
  );
}

/** Several values of one kind (emails, phones, websites): the first is the primary one */
export function MultiValue({ label, values, onSave, disabled, type = 'text', icon: Icon, addLabel, action }) {
  const { t } = useI18n();
  const [list, setList] = useState(values.length ? values : ['']);
  useEffect(() => setList(values.length ? values : ['']), [values.join('\n')]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = (next) => {
    const clean = next.map((x) => x.trim()).filter(Boolean);
    if (clean.join('\n') !== values.join('\n')) onSave(clean);
  };
  return (
    <div>
      <span className={fieldLabel}>{label}</span>
      <div className="space-y-1.5">
        {list.map((x, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="relative min-w-0 flex-1">
              <input
                type={type}
                value={x}
                disabled={disabled}
                aria-label={i === 0 ? label : `${label} ${i + 1}`}
                onChange={(e) => setList((l) => l.map((y, j) => (j === i ? e.target.value : y)))}
                onBlur={() => commit(list)}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                className={cx(smallInput, 'pr-9')}
              />
              {Icon && <Icon size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-4" />}
            </span>
            {action && x.trim() && action(x.trim())}
            {!disabled && (list.length > 1 || x) && (
              <button
                type="button"
                onClick={() => {
                  const next = list.filter((_, j) => j !== i);
                  setList(next.length ? next : ['']);
                  commit(next);
                }}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-4 hover:bg-black/5 hover:text-[#d24545]"
                aria-label={t('crmLeads.rec.remove', { value: x || label })}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
      {!disabled && list[list.length - 1]?.trim() && (
        <button type="button" onClick={() => setList((l) => [...l, ''])} className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-bold text-brand-700">
          <Plus size={13} strokeWidth={2.6} />
          {addLabel}
        </button>
      )}
    </div>
  );
}

/** Left column: who the lead is and how to reach them */
export function ContactCard({ lead, editable, save }) {
  const { t } = useI18n();
  const emails = [lead.email, ...(lead.emails || [])].filter(Boolean);
  const phones = [lead.phone, ...(lead.phones || [])].filter(Boolean);
  const split = (key, primaryKey) => (list) => save({ [primaryKey]: list[0] || '', [key]: list.slice(1) });
  return (
    <Card className="overflow-hidden" data-card="contact">
      <div className="flex items-center gap-3 bg-gradient-to-br from-brand-600 to-brand-800 px-4 py-4 text-white">
        <span className="rounded-full ring-2 ring-white/70">
          <Avatar name={lead.name} size={52} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15.5px] font-bold tracking-[-0.01em]">{lead.name}</p>
          <p className="truncate text-[12px] text-white/75">{lead.email || lead.company}</p>
        </div>
      </div>
      <div className="space-y-3 p-4">
        <BlurField label={t('crmLeads.rec.name')} value={lead.name} disabled={!editable} onSave={(v) => v && save({ name: v })} />
        <BlurField label={t('crmLeads.rec.company')} value={lead.company} disabled={!editable} onSave={(v) => v && save({ company: v })} />
        <BlurField label={t('crmLeads.rec.title')} value={lead.title} disabled={!editable} onSave={(v) => save({ title: v })} />
        <MultiValue label={t('crmLeads.rec.email')} type="email" icon={Mail} values={emails} disabled={!editable} onSave={split('emails', 'email')} addLabel={t('crmLeads.rec.addEmail')} />
        <MultiValue label={t('crmLeads.rec.phone')} type="tel" icon={lead.doNotCall ? PhoneOff : Phone} values={phones} disabled={!editable} onSave={split('phones', 'phone')} addLabel={t('crmLeads.rec.addPhone')} />
        <label className={cx('flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-[12.5px]', lead.doNotCall ? 'bg-[#fdecec] text-[#a63a3a]' : 'bg-white text-ink-2 shadow-chip')}>
          <input type="checkbox" checked={!!lead.doNotCall} disabled={!editable} onChange={(e) => save({ doNotCall: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[rgb(var(--b-600))]" />
          <span>
            <span className="block font-semibold">{t('crmLeads.rec.doNotCall')}</span>
            {lead.doNotCall && <span className="block text-[11.5px]">{t('crmLeads.rec.doNotCallHint')}</span>}
          </span>
        </label>
        <BlurField label={t('crmLeads.rec.address')} value={lead.address} multiline disabled={!editable} onSave={(v) => save({ address: v })} />
        <label className="block">
          <span className={fieldLabel}>{t('crmLeads.rec.source')}</span>
          <select value={lead.source || ''} disabled={!editable} onChange={(e) => save({ source: e.target.value })} className={smallInput} aria-label={t('crmLeads.rec.source')}>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {cap(s)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Card>
  );
}

/** Right column: company profile, owner and record dates */
export function OtherInfo({ lead, editable, save, reps, lastActivity, tf }) {
  const { t, fmt } = useI18n();
  const cur = moneyCurrency();
  const when = (ms) => (ms ? `${fmt.date(ms)} · ${fmtClock(ms, tf)}` : '—');
  const ownerOptions = reps.some((r) => r.id === lead.owner) ? reps : [repById(lead.owner), ...reps];
  return (
    <Card className="space-y-3 p-4" data-card="other">
      <h3 className="text-[14.5px] font-bold tracking-[-0.01em] text-ink">{t('crmLeads.rec.other')}</h3>
      <BlurField label={t('crmLeads.rec.description')} value={lead.description} multiline disabled={!editable} onSave={(v) => save({ description: v })} />
      <label className="block">
        <span className={fieldLabel}>{t('crmLeads.rec.owner')}</span>
        <select value={lead.owner || ''} disabled={!editable} onChange={(e) => save({ owner: e.target.value })} className={smallInput} aria-label={t('crmLeads.rec.owner')}>
          {ownerOptions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-1">
        <BlurField label={t('crmLeads.rec.industry')} value={lead.industry} disabled={!editable} onSave={(v) => save({ industry: v })} />
        <BlurField label={t('crmLeads.rec.employees')} type="number" value={lead.employees ?? ''} disabled={!editable} onSave={(v) => save({ employees: v == null ? null : Math.max(0, Math.round(v)) })} />
      </div>
      <BlurField label={t('crmLeads.rec.revenue', { currency: cur })} type="number" value={lead.revenue ?? ''} suffix={cur} disabled={!editable} onSave={(v) => save({ revenue: v == null ? null : Math.max(0, v) })} />
      <MultiValue label={t('crmLeads.rec.companyPhone')} type="tel" icon={Phone} values={lead.companyPhones || []} disabled={!editable} onSave={(l) => save({ companyPhones: l })} addLabel={t('crmLeads.rec.addCompanyPhone')} />
      <MultiValue
        label={t('crmLeads.rec.website')}
        type="url"
        values={lead.websites || []}
        disabled={!editable}
        onSave={(l) => save({ websites: l })}
        addLabel={t('crmLeads.rec.addWebsite')}
        action={(url) => (
          <a href={/^https?:\/\//.test(url) ? url : `https://${url}`} target="_blank" rel="noreferrer" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label={`${t('crmLeads.rec.website')}: ${url}`}>
            <Globe size={14} />
          </a>
        )}
      />
      <dl className="space-y-1.5 border-t border-black/[.05] pt-3 text-[12px]">
        {[
          [t('crmLeads.rec.lastActivity'), lastActivity ? when(lastActivity) : t('crmLeads.rec.never')],
          [t('crmLeads.rec.created'), lead.created ? fmt.date(`${lead.created}T00:00:00`) : '—'],
          [t('crmLeads.rec.updated'), when(lead.updated)],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="shrink-0 text-ink-4">{k}</dt>
            <dd className="text-right font-semibold text-ink-2">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export const RATING_TONE = { cold: 'blue', warm: 'amber', hot: 'red' };
export { RATINGS };
