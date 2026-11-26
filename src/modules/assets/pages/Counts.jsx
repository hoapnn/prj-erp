// Stock counts (kiểm kê): pick a place, tick each asset expected there as found (with its condition) or missing,
// close the count; missing assets can be marked lost. Closed counts keep their results.
import { Check, ClipboardCheck, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { Btn, Card, CardTitle, Empty, Modal, PageHeader, Pill, Reveal, Toggle, cx } from '../../../ui/ui';
import { CountModal } from '../components/Modals';
import { KindBadge, useDirectory } from '../components/parts';
import { CONDITIONS } from '../logic';
import { countScope, useAssetActions, useAssetsStore } from '../store';

export default function Counts({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const dir = useDirectory();
  const act = useAssetActions();
  const counts = useAssetsStore((s) => s.counts);
  const assets = useAssetsStore((s) => s.assets);
  const [open, setOpen] = useState(counts.find((c) => c.status === 'open')?.id || counts[0]?.id || null);
  const [create, setCreate] = useState(false);
  const [closing, setClosing] = useState(false);
  const [lost, setLost] = useState(true);
  const c = counts.find((x) => x.id === open);
  useEffect(() => setClosing(false), [open]);
  const expected = c ? (c.status === 'open' ? countScope(assets, c) : c.lines.map((l) => assets.find((a) => a.id === l.asset)).filter(Boolean)) : [];
  const line = (id) => c?.lines.find((l) => l.asset === id);
  const found = c ? c.lines.filter((l) => l.found).length : 0;
  const missing = c ? (c.status === 'open' ? expected.filter((a) => !line(a.id)?.found).length : c.lines.filter((l) => !l.found).length) : 0;
  const can = (x) => access.can('assets', 'counts', x);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('assets.name')} title={t('assets.cnt.title')} subtitle={t('assets.cnt.subtitle')} actions={can('create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('assets.count.new')}</Btn>} />
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[300px_1fr]">
        <Card className="p-2">
          {counts.length === 0 ? <Empty icon={ClipboardCheck} title={t('assets.cnt.none')} /> : (
            <ul className="space-y-1" data-list="counts">
              {counts.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => setOpen(x.id)} className={cx('w-full rounded-xl px-3 py-2.5 text-left', open === x.id ? 'bg-white shadow-chip' : 'hover:bg-white/60')} data-count={x.number}>
                    <span className="flex items-center justify-between gap-2"><b className="truncate text-[13px] text-ink">{x.number}</b><Pill tone={x.status === 'open' ? 'amber' : 'green'}>{t(`assets.cnt.${x.status}`)}</Pill></span>
                    <span className="block truncate text-[11.5px] text-ink-4">{x.title} · {fmtDay(x.date)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {c && (
          <Card className="min-w-0 p-5" data-card="count">
            <CardTitle title={`${c.number} · ${c.title}`} subtitle={t('assets.cnt.summary', { place: c.location, found, missing, total: expected.length })} />
            {c.status === 'open' && can('approve') && <Btn variant="dark" icon={Check} className="mt-3" onClick={() => setClosing(true)}>{t('assets.cnt.close')}</Btn>}
            {c.status === 'closed' && <p className="mt-2 text-[12px] text-ink-4">{t('assets.cnt.closedBy', { who: dir.name(c.closedBy), date: fmtDay(c.closedAt) })}</p>}
            {expected.length === 0 ? <p className="mt-3 rounded-xl bg-white/70 p-4 text-center text-[12.5px] text-ink-4">{t('assets.cnt.nothing')}</p> : (
              <ul className="mt-3 divide-y divide-black/[.05]" data-list="count-lines">
                {expected.map((a) => {
                  const l = line(a.id);
                  return (
                    <li key={a.id} className="flex flex-wrap items-center gap-3 py-2.5" data-line={a.code}>
                      <button type="button" onClick={() => onNavigate('assets-asset', { asset: a.id })} className="flex min-w-0 flex-1 basis-[220px] items-center gap-3 text-left">
                        <KindBadge kind={a.kind} size={30} />
                        <span className="min-w-0"><b className="block truncate text-[13px] text-ink">{a.name}</b><span className="block truncate text-[11.5px] text-ink-4">{a.code}{a.serial ? ` · ${a.serial}` : ''}{a.holder ? ` · ${dir.name(a.holder)}` : ''}</span></span>
                      </button>
                      {c.status === 'open' && can('create') ? (
                        <span className="flex flex-wrap items-center gap-1.5">
                          {l?.found && (
                            <select value={l.condition || 'good'} onChange={(e) => act.mark(c.id, a.id, true, e.target.value)} className="h-9 rounded-full bg-white px-3 text-[12px] font-semibold shadow-chip" aria-label={t('assets.cnt.conditionOf', { code: a.code })}>
                              {CONDITIONS.map((x) => <option key={x} value={x}>{t(`assets.cond.${x}`)}</option>)}
                            </select>
                          )}
                          <Btn variant={l && !l.found ? 'dark' : 'soft'} icon={X} onClick={() => act.mark(c.id, a.id, false)}>{t('assets.cnt.missing')}</Btn>
                          <Btn variant={l?.found ? 'dark' : 'soft'} icon={Check} onClick={() => act.mark(c.id, a.id, true, a.condition)}>{t('assets.cnt.found')}</Btn>
                        </span>
                      ) : (
                        <Pill tone={l?.found ? 'green' : l ? 'red' : 'grey'}>{l?.found ? `${t('assets.cnt.found')} · ${t(`assets.cond.${l.condition || 'good'}`)}` : l ? t('assets.cnt.missing') : t('assets.cnt.notChecked')}</Pill>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </Reveal>
      <CountModal open={create} onClose={() => setCreate(false)} onDone={(x) => setOpen(x.id)} />
      <Modal open={closing} onClose={() => setClosing(false)} width={460} title={t('assets.cnt.closeTitle', { number: c?.number || '' })} footer={<><Btn variant="ghost" onClick={() => setClosing(false)}>{t('assets.cancel')}</Btn><Btn onClick={() => (act.closeCount(c.id, { lostMissing: lost }), setClosing(false))}>{t('assets.cnt.close')}</Btn></>}>
        <p className="text-[13px] text-ink-3">{t('assets.cnt.closeText', { found, missing })}</p>
        {missing > 0 && (
          <label className="mt-3 flex items-center gap-2.5 text-[12.5px] font-semibold text-ink-2">
            <Toggle checked={lost} onChange={setLost} label={t('assets.cnt.markLost')} />
            {t('assets.cnt.markLost')}
          </label>
        )}
      </Modal>
    </div>
  );
}
