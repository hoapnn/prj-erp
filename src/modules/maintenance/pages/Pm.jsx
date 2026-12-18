// Preventive maintenance: plans by calendar interval or running hours, what is due, and generating the orders
// (with spare parts reserved).
import { CalendarCheck, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TODAY_ISO, fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { DataTable, RecordModal, Screen, useCreateFlag } from '../../../ui/modkit';
import { Btn, PageHeader, Pill } from '../../../ui/ui';
import { pmDue } from '../logic';
import { useMt, useMtActions } from '../store';

export default function Pm({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useMtActions();
  const plans = useMt((s) => s.pmPlans);
  const equipment = useMt((s) => s.equipment);
  const parts = useMt((s) => s.parts);
  const [edit, setEdit] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const can = access.can('maintenance', 'pm', 'edit');
  const rows = useMemo(() => plans.map((p) => ({ ...p, d: pmDue(p, equipment.find((e) => e.id === p.asset), TODAY_ISO) })).sort((a, b) => (a.d.due || '9').localeCompare(b.d.due || '9')), [plans, equipment]);
  const tone = { overdue: 'red', soon: 'amber', ok: 'green', none: 'grey' };
  const nm = (id) => equipment.find((e) => e.id === id)?.name;
  const flat = (p) => ({ ...p, days: p.every?.days ?? '', hours: p.every?.hours ?? '', part1: p.parts?.[0]?.partId || '', qty1: p.parts?.[0]?.qty || '' });
  const unflat = (f) => ({ id: f.id, asset: f.asset, title: f.title, lastDone: f.lastDone, lastHours: Number(f.lastHours) || 0, lead: Number(f.lead) || 7, every: { ...(f.days ? { days: Number(f.days) } : {}), ...(f.hours ? { hours: Number(f.hours) } : {}) }, parts: f.part1 ? [{ partId: f.part1, qty: Number(f.qty1) || 1 }] : [] });
  return (
    <Screen>
      <PageHeader eyebrow={t('maintenance.name')} title={t('maintenance.pm.title')} subtitle={t('maintenance.pm.subtitle')} actions={<div className="flex gap-2">{access.can('maintenance', 'workorders', 'create') && <Btn variant="soft" icon={CalendarCheck} onClick={act.generatePm}>{t('maintenance.pm.generate')}</Btn>}{can && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('maintenance.pm.new')}</Btn>}</div>} />
      <div className="mt-5">
        <DataTable exportName="pm-plans.csv" rows={rows} onRow={can ? (p) => setEdit(flat(p)) : undefined} columns={[{ key: 'asset', label: t('maintenance.col.asset'), get: (p) => nm(p.asset) }, { key: 'title', label: t('maintenance.col.title') }, { key: 'every', label: t('maintenance.pm.every'), get: (p) => [p.every?.days && `${p.every.days} d`, p.every?.hours && `${p.every.hours} h`].filter(Boolean).join(' / ') }, { key: 'lastDone', label: t('maintenance.pm.last'), render: (p) => fmtShort(p.lastDone) }, { key: 'due', label: t('maintenance.pm.due'), get: (p) => p.d.due || '', render: (p) => (p.d.due ? fmtShort(p.d.due) : '—') }, { key: 'status', label: t('maintenance.col.status'), get: (p) => p.d.status, render: (p) => <Pill tone={tone[p.d.status]}>{t(`maintenance.pm.${p.d.status}`, { n: Math.abs(p.d.days ?? 0) })}</Pill> }]} />
      </div>
      <RecordModal open={create || !!edit} onClose={() => (setCreate(false), setEdit(null))} title={edit ? t('maintenance.pm.edit') : t('maintenance.pm.new')} value={edit || { lastDone: TODAY_ISO, lead: 7, asset: equipment[0]?.id }} onSave={(f) => act.savePlan(unflat(f))} fields={[{ key: 'asset', label: t('maintenance.col.asset'), type: 'select', required: true, options: equipment.map((e) => ({ value: e.id, label: `${e.code} · ${e.name}` })) }, { key: 'title', label: t('maintenance.col.title'), required: true, span: 2 }, { key: 'days', label: t('maintenance.pm.everyDays'), type: 'number', hint: t('maintenance.pm.ruleHint') }, { key: 'hours', label: t('maintenance.pm.everyHours'), type: 'number' }, { key: 'lastDone', label: t('maintenance.pm.last'), type: 'date', required: true }, { key: 'lastHours', label: t('maintenance.pm.lastHours'), type: 'number' }, { key: 'lead', label: t('maintenance.pm.lead'), type: 'number' }, { key: 'part1', label: t('maintenance.pm.part'), type: 'select', options: parts.map((p) => ({ value: p.id, label: `${p.sku} · ${p.name}` })) }, { key: 'qty1', label: t('maintenance.wo.qty'), type: 'number', show: (f) => !!f.part1 }]} />
    </Screen>
  );
}
