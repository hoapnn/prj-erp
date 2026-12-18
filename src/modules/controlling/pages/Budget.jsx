// Budgets by cost centre and category with actual, committed, available and variance; plus the "can I spend this?" check.
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, RecordModal, Screen, useCreateFlag } from '../../../ui/modkit';
import { Btn, Card, CardTitle, PageHeader, Pill, inputCls } from '../../../ui/ui';
import { variance } from '../logic';
import { CATEGORIES, position, useCo, useCoActions } from '../store';

export default function Budget({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useCoActions();
  const s = useCo((x) => x);
  const [edit, setEdit] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const [q, setQ] = useState({ centre: s.centres[0]?.id, category: 'travel', amount: 50000000 });
  const can = access.can('controlling', 'budget', 'edit');
  const money = (n) => fmtMoney(n, md.business.currency);
  const rows = useMemo(() => s.budgets.map((b) => { const p = position(s, b.centre, b.category); return { ...b, ...p, available: p.budget - p.actual - p.committed, v: variance(p.actual + p.committed, p.budget) }; }), [s.budgets, s.postings, s.settings]); // eslint-disable-line react-hooks/exhaustive-deps
  const res = s.centres.length ? act.check(q.centre, q.category, q.amount) : null;
  const nm = (id) => s.centres.find((c) => c.id === id)?.name;
  const tone = { ok: 'green', warn: 'amber', block: 'red' };
  return (
    <Screen>
      <PageHeader eyebrow={t('controlling.name')} title={t('controlling.bud.title')} subtitle={t('controlling.bud.subtitle')} actions={access.can('controlling', 'budget', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('controlling.bud.new')}</Btn>} />
      <Card className="mt-5 max-w-2xl p-5">
        <CardTitle title={t('controlling.bud.check')} />
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <select className={inputCls} aria-label={t('controlling.col.centre')} value={q.centre} onChange={(e) => setQ({ ...q, centre: e.target.value })}>{s.centres.map((c) => <option key={c.id} value={c.id}>{c.code} {c.name}</option>)}</select>
          <select className={inputCls} aria-label={t('controlling.col.category')} value={q.category} onChange={(e) => setQ({ ...q, category: e.target.value })}>{CATEGORIES.map((k) => <option key={k} value={k}>{t(`controlling.cat.${k}`)}</option>)}</select>
          <input type="number" className={inputCls} aria-label={t('controlling.col.amount')} value={q.amount} onChange={(e) => setQ({ ...q, amount: e.target.value })} />
        </div>
        {res && <p className="mt-3 text-[13px]" data-testid="check"><Pill tone={tone[res.status]}>{t(`controlling.check.${res.status}`)}</Pill> {t('controlling.bud.after', { use: res.use, avail: money(res.available) })}</p>}
      </Card>
      <div className="mt-6">
        <DataTable exportName="budget.csv" rows={rows} onRow={can ? (b) => setEdit(b) : undefined} columns={[
          { key: 'centre', label: t('controlling.col.centre'), get: (b) => nm(b.centre) }, { key: 'category', label: t('controlling.col.category'), get: (b) => t(`controlling.cat.${b.category}`) },
          { key: 'budget', label: t('controlling.col.budget'), right: true, render: (b) => money(b.budget) }, { key: 'actual', label: t('controlling.col.actual'), right: true, render: (b) => money(b.actual) }, { key: 'committed', label: t('controlling.col.committed'), right: true, render: (b) => money(b.committed) },
          { key: 'available', label: t('controlling.col.available'), right: true, render: (b) => <span className={b.available < 0 ? 'font-semibold text-red-600' : ''}>{money(b.available)}</span> },
          { key: 'v', label: t('controlling.col.variance'), right: true, get: (b) => b.v.pct ?? 0, render: (b) => <span className={b.v.favourable ? 'text-green-700' : 'text-red-600'}>{b.v.pct == null ? '—' : `${b.v.pct > 0 ? '+' : ''}${b.v.pct}%`}</span> },
        ]} />
      </div>
      <RecordModal open={create || !!edit} onClose={() => (setCreate(false), setEdit(null))} title={t('controlling.bud.new')} value={edit || { centre: s.centres[0]?.id, category: 'travel' }} onSave={act.saveBudget}
        fields={[{ key: 'centre', label: t('controlling.col.centre'), type: 'select', options: s.centres.map((c) => ({ value: c.id, label: `${c.code} ${c.name}` })) }, { key: 'category', label: t('controlling.col.category'), type: 'select', options: CATEGORIES.map((k) => ({ value: k, label: t(`controlling.cat.${k}`) })) }, { key: 'amount', label: t('controlling.col.budget'), type: 'number', required: true }]} />
    </Screen>
  );
}
