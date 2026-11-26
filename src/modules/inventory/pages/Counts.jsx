// Stock counts: count a warehouse, post the differences. Big differences wait for a warehouse manager.
import { Check, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useApprovals } from '../../../platform/store';
import { Btn, Card, CardTitle, Field, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../../ui/ui';
import { COUNT_APPROVAL_UNITS, qtyOf, useInv, useInvActions, useStock } from '../store';

export default function Counts() {
  const { t } = useI18n();
  const access = useAccess();
  const act = useInvActions();
  const approvals = useApprovals();
  const items = useInv((s) => s.items).filter((i) => i.active);
  const warehouses = useInv((s) => s.warehouses).filter((w) => w.active);
  const moves = useInv((s) => s.moves);
  const stock = useStock();
  const [wh, setWh] = useState(() => warehouses.find((w) => w.isDefault)?.id || warehouses[0]?.id);
  const [counted, setCounted] = useState({});
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const diffs = useMemo(() => items.filter((i) => counted[i.id] !== '' && counted[i.id] != null).map((i) => ({ item: i, system: qtyOf(stock, i.id, wh), diff: Number(counted[i.id]) - qtyOf(stock, i.id, wh) })).filter((d) => d.diff !== 0), [items, counted, stock, wh]);
  const needsApproval = diffs.some((d) => Math.abs(d.diff) >= COUNT_APPROVAL_UNITS);
  const history = moves.filter((m) => m.type === 'adjust').slice(0, 12);
  const canCount = access.can('inventory', 'stock', 'create');
  const submit = () => {
    const r = act.count(wh, counted, note.trim());
    if (r.none) return setMsg(t('inventory.counts.noDiff'));
    setCounted({});
    setNote('');
    setMsg('');
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('inventory.name')} title={t('inventory.counts.title')} subtitle={t('inventory.counts.subtitle', { limit: COUNT_APPROVAL_UNITS })} />
      <Reveal className="mt-5">
        <Segmented value={wh} onChange={(v) => { setWh(v); setCounted({}); }} size="sm" className="bg-[#f1f3f2]" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
      </Reveal>
      <Reveal i={1} className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          <div className="hidden grid-cols-[1fr_100px_120px_100px] gap-3 border-b border-black/[.06] px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-ink-4 md:grid">
            <span>{t('inventory.items.name')}</span><span className="text-right">{t('inventory.counts.system')}</span><span className="text-right">{t('inventory.counts.counted')}</span><span className="text-right">{t('inventory.counts.diff')}</span>
          </div>
          <ul className="divide-y divide-black/[.05]">
            {items.map((i) => {
              const system = qtyOf(stock, i.id, wh);
              const d = counted[i.id] !== '' && counted[i.id] != null ? Number(counted[i.id]) - system : 0;
              return (
                <li key={i.id} className="grid grid-cols-2 items-center gap-3 px-4 py-2.5 text-[12.5px] md:grid-cols-[1fr_100px_120px_100px]">
                  <span className="min-w-0"><b className="block truncate text-ink">{i.name}</b><span className="text-[11.5px] text-ink-4">{i.code} · {i.unit}</span></span>
                  <span className="text-right tabular-nums text-ink-3">{system}</span>
                  <input type="number" min="0" disabled={!canCount} value={counted[i.id] ?? ''} onChange={(e) => setCounted((s) => ({ ...s, [i.id]: e.target.value }))} aria-label={`${t('inventory.counts.counted')} ${i.name}`} className={`${inputCls} text-right`} />
                  <span className={`text-right font-semibold tabular-nums ${d < 0 ? 'text-red-600' : d > 0 ? 'text-emerald-700' : 'text-ink-4'}`}>{counted[i.id] !== '' && counted[i.id] != null ? (d > 0 ? `+${d}` : d) : '—'}</span>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="h-fit p-5">
          <CardTitle title={t('inventory.counts.summary')} subtitle={t('inventory.counts.summarySub', { n: diffs.length })} />
          <div className="mt-4 space-y-3">
            <Field label={t('inventory.counts.note')}>
              <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
            </Field>
            {diffs.length > 0 && needsApproval && <p className="rounded-xl bg-amber-50 p-3 text-[12px] text-amber-800">{t('inventory.counts.needsApproval', { limit: COUNT_APPROVAL_UNITS })}</p>}
            {msg && <p className="text-[12px] font-semibold text-ink-3">{msg}</p>}
            <Btn disabled={!canCount || diffs.length === 0} onClick={submit} className="w-full justify-center">
              {needsApproval ? t('inventory.counts.submitApproval') : t('inventory.counts.submit')}
            </Btn>
          </div>
        </Card>
      </Reveal>
      <Reveal i={2} className="mt-5">
        <Card className="p-5">
          <CardTitle title={t('inventory.counts.history')} subtitle={t('inventory.counts.historySub')} />
          <ul className="mt-2 divide-y divide-black/[.05]">
            {history.length === 0 && <li className="py-6 text-center text-[12.5px] text-ink-4">{t('inventory.moves.empty')}</li>}
            {history.map((m) => {
              const ap = approvals.list.find((a) => a.id === `ap-inv-${m.id}`);
              const canDecide = m.status === 'pending' && ap && approvals.canDecide(ap);
              return (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[12.5px]">
                  <span className="min-w-0">
                    <b className="text-ink">{m.number}</b> <span className="text-ink-4">{fmtDay(m.date)} · {m.lines.length} {t('inventory.counts.lines')}</span>
                    {m.note && <span className="block text-[11.5px] text-ink-4">{m.note}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    <Pill tone={m.status === 'posted' ? 'green' : m.status === 'pending' ? 'amber' : 'red'}>{t(`inventory.status.${m.status}`)}</Pill>
                    {canDecide && (
                      <>
                        <Btn variant="soft" icon={X} onClick={() => approvals.decide(ap.id, 'rejected', '')}>{t('inventory.reject')}</Btn>
                        <Btn icon={Check} onClick={() => approvals.decide(ap.id, 'approved', '')}>{t('inventory.approve')}</Btn>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </Reveal>
    </div>
  );
}
