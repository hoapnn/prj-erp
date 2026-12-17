// Cost allocation: shared pools (rent, IT) split over cost centres by a driver (floor area, headcount).
import { Split } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, Screen } from '../../../ui/modkit';
import { Btn, PageHeader, Pill } from '../../../ui/ui';
import { allocate } from '../logic';
import { useCo, useCoActions } from '../store';

export default function Allocation() {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useCoActions();
  const pools = useCo((s) => s.pools);
  const centres = useCo((s) => s.centres);
  const done = useCo((s) => s.allocations);
  const year = useCo((s) => s.settings.year);
  const [msg, setMsg] = useState('');
  const can = access.can('controlling', 'allocation', 'edit');
  const money = (n) => fmtMoney(n, md.business.currency);
  const preview = (p) => allocate(p.amount, Object.fromEntries(p.receivers.map((id) => [id, centres.find((c) => c.id === id)?.[p.driver] || 0])));
  return (
    <Screen>
      <PageHeader eyebrow={t('controlling.name')} title={t('controlling.alloc.title')} subtitle={t('controlling.alloc.subtitle')} />
      {msg && <p className="mt-3 text-[13px] text-ink-3" role="status">{msg}</p>}
      <div className="mt-5 space-y-6">
        {pools.map((p) => {
          const ran = done.some((a) => a.pool === p.id && a.year === year);
          const shares = preview(p);
          return (
            <div key={p.id}>
              <div className="mb-2 flex flex-wrap items-center gap-3"><p className="text-[13px] font-bold text-ink">{p.name} · {money(p.amount)} · {t('controlling.alloc.by', { driver: t(`controlling.driver.${p.driver}`) })}</p>
                {ran ? <Pill tone="green">{t('controlling.alloc.done')}</Pill> : can && <Btn variant="soft" icon={Split} onClick={() => { act.runAllocation(p.id); setMsg(t('controlling.alloc.ok', { name: p.name })); }}>{t('controlling.alloc.run')}</Btn>}</div>
              <DataTable rows={p.receivers.map((id) => ({ id, c: centres.find((c) => c.id === id), amount: shares[id] }))} columns={[{ key: 'c', label: t('controlling.col.centre'), get: (r) => r.c?.name }, { key: 'd', label: t(`controlling.driver.${p.driver}`), right: true, get: (r) => r.c?.[p.driver] }, { key: 'amount', label: t('controlling.col.amount'), right: true, render: (r) => money(r.amount) }]} />
            </div>
          );
        })}
      </div>
    </Screen>
  );
}
