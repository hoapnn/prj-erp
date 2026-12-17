// Equipment register: each machine with its QR label, running hours, health and the "report a breakdown" action.
import { Plus, QrCode as QrIcon, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { fmtMoney } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useMasterData } from '../../../platform/store';
import QrCode from '../../../ui/QrCode';
import { DataTable, RecordModal, Screen, useCreateFlag } from '../../../ui/modkit';
import { Btn, Modal, PageHeader, Pill } from '../../../ui/ui';
import { OPEN, useMt, useMtActions } from '../store';

export default function Equipment({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useMtActions();
  const equipment = useMt((s) => s.equipment);
  const wos = useMt((s) => s.workOrders);
  const [qr, setQr] = useState(params?.asset || null);
  const [edit, setEdit] = useState(null);
  const [brk, setBrk] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const can = access.can('maintenance', 'equipment', 'edit');
  const eq = equipment.find((e) => e.id === qr);
  const fields = [{ key: 'code', label: t('maintenance.col.code'), required: true }, { key: 'name', label: t('maintenance.col.name'), required: true }, { key: 'line', label: t('maintenance.col.line') }, { key: 'value', label: t('maintenance.col.value'), type: 'number' }, { key: 'runHoursPerDay', label: t('maintenance.eq.hoursPerDay'), type: 'number' }, { key: 'meterHours', label: t('maintenance.eq.meter'), type: 'number' }];
  return (
    <Screen>
      <PageHeader eyebrow={t('maintenance.name')} title={t('maintenance.eq.title')} subtitle={t('maintenance.eq.subtitle')} actions={access.can('maintenance', 'equipment', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{t('maintenance.eq.new')}</Btn>} />
      <div className="mt-5">
        <DataTable exportName="equipment.csv" search={(e) => `${e.code} ${e.name} ${e.line}`} rows={equipment} onRow={(e) => setQr(e.id)} columns={[
          { key: 'code', label: t('maintenance.col.code') }, { key: 'name', label: t('maintenance.col.name') }, { key: 'line', label: t('maintenance.col.line') },
          { key: 'meterHours', label: t('maintenance.eq.meter'), right: true }, { key: 'value', label: t('maintenance.col.value'), right: true, render: (e) => fmtMoney(e.value, md.business.currency) },
          { key: 'owner', label: t('maintenance.eq.owner'), get: (e) => personById(e.owner)?.name || '—' },
          { key: 'open', label: t('maintenance.eq.openOrders'), right: true, get: (e) => wos.filter((w) => w.asset === e.id && OPEN.includes(w.status)).length, render: (e) => { const n = wos.filter((w) => w.asset === e.id && OPEN.includes(w.status)).length; return n ? <Pill tone="amber">{n}</Pill> : '—'; } },
        ]} />
      </div>
      <Modal open={!!eq} onClose={() => setQr(null)} width={460} title={`${eq?.code} · ${eq?.name}`} subtitle={eq?.line}
        footer={<div className="flex gap-2">{can && <Btn variant="soft" onClick={() => (setEdit(eq), setQr(null))}>{t('maintenance.eq.edit')}</Btn>}{access.can('maintenance', 'workorders', 'create') && <Btn icon={TriangleAlert} onClick={() => (setBrk({ asset: eq.id, title: '' }), setQr(null))}>{t('maintenance.eq.report')}</Btn>}</div>}>
        {eq && <div className="flex flex-col items-center gap-2"><QrCode text={`vvs:maintenance:${eq.code}`} size={168} /><p className="flex items-center gap-1.5 text-[12px] text-ink-3"><QrIcon size={13} /> {t('maintenance.eq.qrHint', { code: eq.code })}</p></div>}
      </Modal>
      <RecordModal open={!!brk} onClose={() => setBrk(null)} title={t('maintenance.eq.report')} value={brk || {}} saveLabel={t('maintenance.eq.send')} onSave={(f) => act.report(f.asset, f.title, access.me.id, f.priority)} fields={[{ key: 'asset', label: t('maintenance.col.asset'), type: 'select', required: true, options: equipment.map((e) => ({ value: e.id, label: `${e.code} · ${e.name}` })) }, { key: 'title', label: t('maintenance.eq.problem'), type: 'textarea', required: true }, { key: 'priority', label: t('maintenance.col.priority'), type: 'select', required: true, options: ['high', 'medium', 'low'].map((p) => ({ value: p, label: t(`maintenance.priority.${p}`) })) }]} />
      <RecordModal open={create || !!edit} onClose={() => (setCreate(false), setEdit(null))} title={edit ? t('maintenance.eq.edit') : t('maintenance.eq.new')} value={edit || { runHoursPerDay: 8, meterHours: 0, value: 0, owner: access.me.id }} fields={fields} onSave={act.saveEquipment} />
    </Screen>
  );
}
