// Cycle counts: items due by ABC class, count a bin line, small gaps post at once, big gaps wait for approval.
import { useState } from 'react';
import { TODAY_ISO, fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, Screen } from '../../../ui/modkit';
import { Btn, PageHeader, Pill, inputCls } from '../../../ui/ui';
import { countDue } from '../logic';
import { useLg, useLgActions } from '../store';

export default function Counts() {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useLgActions();
  const items = useLg((s) => s.items);
  const stock = useLg((s) => s.stock);
  const counts = useLg((s) => s.counts);
  const lastCounted = useLg((s) => s.lastCounted);
  const limit = useLg((s) => s.settings.countLimit);
  const [val, setVal] = useState({});
  const can = access.can('logistics', 'counts', 'edit');
  const due = countDue({ items, lastCounted, today: TODAY_ISO });
  const lines = stock.filter((s) => due.some((i) => i.sku === s.sku) && s.qty > 0);
  const money = (n) => fmtMoney(n, md.business.currency);
  return (
    <Screen>
      <PageHeader eyebrow={t('logistics.name')} title={t('logistics.cnt.title')} subtitle={t('logistics.cnt.subtitle', { limit: money(limit) })} />
      <p className="mb-2 mt-5 text-[13px] font-bold text-ink">{t('logistics.cnt.due')}</p>
      <DataTable rows={lines} empty={t('logistics.cnt.none')} columns={[
        { key: 'sku', label: 'SKU' }, { key: 'abc', label: 'ABC', get: (s) => items.find((i) => i.sku === s.sku)?.abc }, { key: 'lot', label: t('logistics.col.lot') }, { key: 'loc', label: t('logistics.col.bin') }, { key: 'qty', label: t('logistics.cnt.system'), right: true },
        { key: 'c', label: t('logistics.cnt.counted'), hide: true, render: (s) => can && <div className="flex gap-2"><input type="number" min={0} className={`${inputCls} w-24`} aria-label={`${t('logistics.cnt.counted')} ${s.lot}`} value={val[s.id] ?? ''} onChange={(e) => setVal({ ...val, [s.id]: e.target.value })} /><Btn variant="soft" disabled={val[s.id] === undefined || val[s.id] === ''} onClick={() => (act.count(s.id, val[s.id]), setVal({ ...val, [s.id]: '' }))}>{t('logistics.cnt.post')}</Btn></div> },
      ]} />
      <p className="mb-2 mt-6 text-[13px] font-bold text-ink">{t('logistics.cnt.history')}</p>
      <DataTable rows={counts} empty={t('logistics.cnt.none')} columns={[
        { key: 'at', label: t('logistics.col.date') }, { key: 'sku', label: 'SKU' }, { key: 'lot', label: t('logistics.col.lot') }, { key: 'system', label: t('logistics.cnt.system'), right: true }, { key: 'counted', label: t('logistics.cnt.counted'), right: true },
        { key: 'diff', label: t('logistics.cnt.diff'), right: true, render: (c) => <span className={c.diff < 0 ? 'text-red-700' : ''}>{c.diff} ({c.pct}%)</span> },
        { key: 'value', label: t('logistics.cnt.value'), right: true, render: (c) => money(c.value) },
        { key: 'status', label: t('logistics.col.status'), render: (c) => (c.status === 'review' ? (access.can('logistics', 'counts', 'approve') ? <Btn variant="soft" onClick={() => act.approveCount(c.id)}>{t('logistics.cnt.approve')}</Btn> : <Pill tone="amber">{t('logistics.cnt.review')}</Pill>) : <Pill tone="green">{t('logistics.cnt.posted')}</Pill>) },
      ]} />
    </Screen>
  );
}
