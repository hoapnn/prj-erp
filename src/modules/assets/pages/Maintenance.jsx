// Maintenance and warranty: scheduled visits, work in progress (the asset is out of use), done with its cost and
// the next visit planned; warranties ending; cost of maintenance this year.
import { Play, Plus, ShieldAlert, Wrench, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Btn, Card, CardTitle, Empty, PageHeader, Reveal, Segmented, cx } from '../../../ui/ui';
import { CompleteMaintModal, MaintModal } from '../components/Modals';
import { MaintPill, emptyCls, useMoney } from '../components/parts';
import { warrantyLeft } from '../logic';
import { useAssetActions, useAssets, useAssetsStore } from '../store';

export default function Maintenance({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const money = useMoney();
  const act = useAssetActions();
  const assets = useAssets();
  const all = useAssetsStore((s) => s.maintenance);
  const [tab, setTab] = useState('open');
  const [edit, setEdit] = useState(null); // {} | { maint }
  const [done, setDone] = useState(null);
  useEffect(() => {
    if (params?.maint) {
      const m = all.find((x) => x.id === params.maint);
      if (m) setTab(['done', 'cancelled'].includes(m.status) ? 'done' : 'open');
    }
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = new Set(assets.map((a) => a.id));
  const list = all.filter((m) => ids.has(m.asset));
  const assetOf = (m) => assets.find((a) => a.id === m.asset);
  const shown = list.filter((m) => (tab === 'open' ? ['scheduled', 'in_progress'].includes(m.status) : ['done', 'cancelled'].includes(m.status))).sort((a, b) => (tab === 'open' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
  const year = list.filter((m) => m.status === 'done' && (m.done || m.date).startsWith('2026')).reduce((n, m) => n + (m.cost || 0), 0);
  const warranty = useMemo(() => assets.filter((a) => a.warranty?.until && !['disposed', 'lost'].includes(a.status) && warrantyLeft(a) >= 0 && warrantyLeft(a) <= 90).sort((a, b) => a.warranty.until.localeCompare(b.warranty.until)), [assets]);
  const can = (x) => access.can('assets', 'maintenance', x);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('assets.name')} title={t('assets.mnt.title')} subtitle={t('assets.mnt.subtitle')} actions={can('create') && <Btn icon={Plus} onClick={() => setEdit({})}>{t('assets.mnt.new')}</Btn>} />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Wrench} label={t('assets.mnt.inProgress')} value={list.filter((m) => m.status === 'in_progress').length} />
        <Kpi icon={Wrench} label={t('assets.mnt.scheduled')} value={list.filter((m) => m.status === 'scheduled').length} />
        <Kpi icon={ShieldAlert} label={t('assets.mnt.warranty90')} value={warranty.length} down={warranty.length > 0} />
        <Kpi icon={Wrench} label={t('assets.mnt.costYear')} value={money.fmt(year)} />
      </Reveal>
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0">
          <Segmented size="sm" value={tab} onChange={setTab} className="bg-[#f1f3f2]" options={[{ value: 'open', label: t('assets.mnt.open') }, { value: 'done', label: t('assets.mnt.history') }]} />
          {shown.length === 0 ? (
            <Empty icon={Wrench} title={t('assets.mnt.empty')} />
          ) : (
            <ul className="mt-3 space-y-2" data-list="maint">
              {shown.map((m) => {
                const a = assetOf(m);
                const late = m.status === 'scheduled' && dayDiff(m.date) < 0;
                return (
                  <li key={m.id}>
                    <Card className={cx('p-4', params?.maint === m.id && 'ring-2 ring-brand-300')} data-maint={m.number}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <button type="button" onClick={() => onNavigate('assets-asset', { asset: a.id, tab: 'maint' })} className="min-w-0 text-left">
                          <b className="block text-[13.5px] text-ink">{a.name}</b>
                          <span className="block text-[11.5px] text-ink-4">{m.number} · {a.code} · {t(`assets.mtype.${m.type}`)} · <span className={late ? 'font-semibold text-[#d24545]' : ''}>{fmtDay(m.date)}</span></span>
                        </button>
                        <span className="flex items-center gap-2">{m.cost > 0 && <b className="text-[12.5px] tabular-nums">{money.fmt(m.cost)}</b>}<MaintPill status={m.status} /></span>
                      </div>
                      {(m.vendorName || m.note) && <p className="mt-1.5 text-[12.5px] text-ink-3">{[m.vendorName, m.note].filter(Boolean).join(' · ')}</p>}
                      {m.next && m.status === 'done' && <p className="mt-1 text-[12px] text-ink-4">{t('assets.mnt.next', { date: fmtDay(m.next) })}</p>}
                      {can('edit') && ['scheduled', 'in_progress'].includes(m.status) && (
                        <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                          {m.status === 'scheduled' && <Btn variant="soft" icon={X} onClick={() => act.cancelMaint(m.id)}>{t('assets.mnt.cancel')}</Btn>}
                          {m.status === 'scheduled' && <Btn variant="soft" onClick={() => setEdit({ maint: m })}>{t('assets.edit')}</Btn>}
                          {m.status === 'scheduled' && <Btn variant="soft" icon={Play} onClick={() => act.startMaint(m.id)}>{t('assets.mnt.start')}</Btn>}
                          <Btn variant="dark" onClick={() => setDone(m)}>{t('assets.mnt.complete')}</Btn>
                        </div>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <Card className="p-5">
          <CardTitle title={t('assets.mnt.warrantyTitle')} subtitle={t('assets.mnt.warrantySub')} />
          {warranty.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.mnt.noWarranty')}</p> : (
            <ul className="mt-2 divide-y divide-black/[.05]" data-card="warranty">
              {warranty.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => onNavigate('assets-asset', { asset: a.id })} className="flex w-full items-center justify-between gap-2 py-2.5 text-left">
                    <span className="min-w-0"><b className="block truncate text-[13px] text-ink">{a.name}</b><span className="block truncate text-[11.5px] text-ink-4">{a.code} · {a.warranty.provider}</span></span>
                    <span className={cx('shrink-0 text-[12px] font-semibold', warrantyLeft(a) <= 30 ? 'text-[#b97c0c]' : 'text-ink-3')}>{fmtDay(a.warranty.until)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>
      <MaintModal open={!!edit} onClose={() => setEdit(null)} maint={edit?.maint} />
      <CompleteMaintModal open={!!done} onClose={() => setDone(null)} maint={done} />
    </div>
  );
}
