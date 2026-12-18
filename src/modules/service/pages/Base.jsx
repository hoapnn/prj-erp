// Installed base: serial numbers with their warranty end and AMC contracts (cover lookup used by every ticket).
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { TODAY_ISO, fmtMoney, fmtShort } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Status, Tabs, useCreateFlag } from '../../../ui/modkit';
import { Btn, PageHeader } from '../../../ui/ui';
import { coverage, warrantyEnd } from '../logic';
import { COVER, useSv, useSvActions } from '../store';

export default function Base({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const md = useMasterData();
  const act = useSvActions();
  const units = useSv((s) => s.units);
  const contracts = useSv((s) => s.contracts);
  const [tab, setTab] = useState('units');
  const [edit, setEdit] = useState(null);
  const [create, setCreate] = useCreateFlag(params);
  const can = access.can('service', 'base', 'edit');
  const serial = (id) => units.find((u) => u.id === id)?.serial;
  return (
    <Screen>
      <PageHeader eyebrow={t('service.name')} title={t('service.base.title')} subtitle={t('service.base.subtitle')} actions={access.can('service', 'base', 'create') && <Btn icon={Plus} onClick={() => setCreate(true)}>{tab === 'units' ? t('service.base.newUnit') : t('service.base.newAmc')}</Btn>} />
      <div className="mt-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'units', label: t('service.base.units') }, { value: 'amc', label: t('service.base.amc') }]} /></div>
      <div className="mt-4">
        {tab === 'units' ? (
          <DataTable exportName="installed-base.csv" search={(u) => `${u.serial} ${u.customer} ${u.model}`} rows={units} onRow={can ? setEdit : undefined} columns={[
            { key: 'serial', label: t('service.col.serial') }, { key: 'model', label: t('service.base.model') }, { key: 'customer', label: t('service.base.customer') }, { key: 'site', label: t('service.base.site') },
            { key: 'soldOn', label: t('service.base.sold'), render: (u) => fmtShort(u.soldOn) }, { key: 'end', label: t('service.base.warrantyEnd'), get: warrantyEnd, render: (u) => fmtShort(warrantyEnd(u)) },
            { key: 'cover', label: t('service.col.cover'), get: (u) => coverage(u, contracts, TODAY_ISO).kind, render: (u) => <Status map={COVER} value={coverage(u, contracts, TODAY_ISO).kind} /> },
          ]} />
        ) : (
          <DataTable exportName="amc.csv" rows={contracts} onRow={can ? (c) => setEdit({ ...c, kind: 'amc' }) : undefined} columns={[
            { key: 'number', label: t('service.col.number') }, { key: 'unit', label: t('service.col.serial'), get: (c) => serial(c.unit) }, { key: 'from', label: t('service.base.from'), render: (c) => fmtShort(c.from) }, { key: 'to', label: t('service.base.to'), render: (c) => fmtShort(c.to) },
            { key: 'fee', label: t('service.base.fee'), right: true, render: (c) => fmtMoney(c.fee, md.business.currency) },
          ]} />
        )}
      </div>
      <RecordModal open={create || !!edit} onClose={() => (setCreate(false), setEdit(null))} title={tab === 'units' ? t('service.base.newUnit') : t('service.base.newAmc')}
        value={edit || (tab === 'units' ? { warrantyMonths: 12, soldOn: TODAY_ISO } : { from: TODAY_ISO, unit: units[0]?.id })} onSave={(f) => (tab === 'units' ? act.saveUnit({ ...f, warrantyMonths: Number(f.warrantyMonths) || 0, geo: f.geo || { lat: 10.8, lng: 106.7 } }) : act.saveContract({ ...f, fee: Number(f.fee) || 0 }))}
        fields={tab === 'units' ? [{ key: 'serial', label: t('service.col.serial'), required: true }, { key: 'model', label: t('service.base.model'), required: true }, { key: 'customer', label: t('service.base.customer'), required: true }, { key: 'site', label: t('service.base.site') }, { key: 'soldOn', label: t('service.base.sold'), type: 'date', required: true }, { key: 'warrantyMonths', label: t('service.base.months'), type: 'number' }]
          : [{ key: 'unit', label: t('service.col.serial'), type: 'select', required: true, options: units.map((u) => ({ value: u.id, label: u.serial })) }, { key: 'from', label: t('service.base.from'), type: 'date', required: true }, { key: 'to', label: t('service.base.to'), type: 'date', required: true }, { key: 'fee', label: t('service.base.fee'), type: 'number' }]} />
    </Screen>
  );
}
