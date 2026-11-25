import { Check, Clock, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CHANNELS, TEMPLATES } from '../../data/channels';
import { demoNow, fillTemplate } from '../../lib/messaging';
import { ChannelTile } from '../ChannelIcon';
import { Btn, Field, Modal, Pill, cx, inputCls } from '../../../../ui/ui';

const STATUS_TONE = { approved: 'green', pending: 'amber', rejected: 'red' };

/** Zalo ZBS templates can only go out 06:00–22:00 Vietnam time (UTC+7), whatever the agent's own time zone */
export function templateHoursOk(channel, now = demoNow()) {
  const hours = CHANNELS[channel]?.templateHours;
  if (!hours) return true;
  const h = new Date(now + 7 * 3600e3).getUTCHours();
  return h >= hours[0] && h < hours[1];
}

export default function TemplateModal({ open, onClose, conv, onSend, now }) {
  const list = (conv && TEMPLATES[conv.channel]) || [];
  const [sel, setSel] = useState(null);
  const [vals, setVals] = useState([]);
  const [busy, setBusy] = useState(false);
  // `now` ticks in Inbox, so an open modal notices 22:00 passing; sending re-checks against the live clock too
  const hoursOk = conv ? templateHoursOk(conv.channel, Math.max(now || 0, demoNow())) : true;
  const tpl = list.find((t) => t.id === sel);

  const defaults = (t) => (t && conv ? t.vars.map((v, i) => (i === 0 ? (t.lang === 'vi' ? conv.name : conv.name.split(' ')[0]) : '')) : []);

  useEffect(() => {
    if (!open) return;
    const first = list.find((t) => t.status === 'approved');
    setSel(first?.id || null);
    setVals(defaults(first));
    setBusy(false);
  }, [open, conv?.id]); // eslint-disable-line

  const pick = (t) => {
    setSel(t.id);
    setVals(defaults(t));
  };

  if (!conv) return null;
  const ch = CHANNELS[conv.channel];
  const filled = tpl ? fillTemplate(tpl.body, vals) : '';
  const ready = tpl && tpl.status === 'approved' && hoursOk && vals.length === tpl.vars.length && vals.every((v) => v.trim());

  const send = async () => {
    if (!ready) return;
    setBusy(true);
    const ok = await onSend({ text: filled, template: tpl.name });
    setBusy(false);
    if (ok !== false) onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Send a ${ch.templateName || 'template'}`}
      subtitle={conv.channel === 'zalo' ? 'Approved by Zalo before use. Delivered to the customer’s Zalo account by UID or phone.' : 'Approved by Meta before use. A reply from the customer reopens the 24-hour window.'}
      width={640}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
          <Btn onClick={send} disabled={!ready || busy}>
            {busy ? 'Sending…' : 'Send template'}
          </Btn>
        </>
      }
    >
      {!hoursOk && (
        <div className="mb-3 flex items-start gap-2 rounded-xl bg-[#fdf1de] px-3 py-2.5 text-[12px] font-semibold text-[#a66d06]">
          <Clock size={14} className="mt-0.5 shrink-0" />
          ZBS templates can only be sent between 06:00 and 22:00 (UTC+7). Try again in the morning.
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
        <div className="space-y-1.5" role="radiogroup" aria-label="Templates">
          {list.map((t) => {
            const usable = t.status === 'approved';
            return (
              <button
                key={t.id}
                role="radio"
                aria-checked={sel === t.id}
                disabled={!usable}
                onClick={() => pick(t)}
                className={cx(
                  'flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition',
                  sel === t.id ? 'bg-white shadow-chip ring-1 ring-brand-300' : 'hover:bg-white/70',
                  !usable && 'cursor-not-allowed opacity-60 hover:bg-transparent',
                )}
              >
                <FileText size={15} className={cx('mt-0.5 shrink-0', sel === t.id ? 'text-brand-600' : 'text-ink-4')} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-semibold text-ink">{t.name}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1">
                    <Pill tone={STATUS_TONE[t.status]} className="capitalize">
                      {t.status}
                    </Pill>
                    <span className="text-[10.5px] text-ink-4">{t.category}</span>
                  </span>
                </span>
                {sel === t.id && <Check size={14} className="mt-0.5 text-brand-600" />}
              </button>
            );
          })}
        </div>
        <div className="min-w-0">
          {tpl ? (
            <>
              <div className="space-y-2.5">
                {tpl.vars.map((v, i) => (
                  <Field key={`${tpl.id}-${i}`} label={`{{${i + 1}}} ${v}`}>
                    <input className={inputCls} value={vals[i] || ''} onChange={(e) => setVals((s) => s.map((x, j) => (j === i ? e.target.value : x)))} placeholder={v} />
                  </Field>
                ))}
              </div>
              <p className="mb-1.5 mt-4 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-4">Preview</p>
              <div className="rounded-2xl bg-soft p-3">
                <div className="ml-auto max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand-600 px-3.5 py-2.5 text-[13px] leading-relaxed text-white shadow-[0_6px_16px_-10px_rgb(var(--b-700)/.8)] [overflow-wrap:anywhere]">
                  <span className="mb-1 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-white/65">
                    <ChannelTile channel={conv.channel} size={14} rounded="rounded-[4px]" /> Template · {tpl.name}
                  </span>
                  {filled}
                </div>
              </div>
            </>
          ) : (
            <p className="rounded-xl bg-soft px-4 py-8 text-center text-[12.5px] text-ink-3">No approved templates yet. Submit one in {conv.channel === 'zalo' ? 'Zalo Business' : 'WhatsApp Manager'} and sync it from Channels.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
