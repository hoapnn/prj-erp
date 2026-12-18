// IoT: sensors, live readings with their limits, the trend (predictive maintenance) and threshold rules.
import { Plus, Radio } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useUi } from '../../../platform/store';
import { DataTable, RecordModal, Screen, Tabs } from '../../../ui/modkit';
import { Sparkline } from '../../../ui/ui';
import { Btn, Card, PageHeader, Pill } from '../../../ui/ui';
import { breaches, stepsToLimit } from '../logic';
import { useMt, useMtActions } from '../store';

export default function Iot() {
  const { t } = useI18n();
  const access = useAccess();
  const { toast } = useUi();
  const act = useMtActions();
  const devices = useMt((s) => s.devices);
  const rules = useMt((s) => s.rules);
  const series = useMt((s) => s.series);
  const equipment = useMt((s) => s.equipment);
  const alerts = useMt((s) => s.alerts);
  const [tab, setTab] = useState('live');
  const [rule, setRule] = useState(null);
  const [man, setMan] = useState(null);
  const can = access.can('maintenance', 'iot', 'edit');
  const nm = (id) => equipment.find((e) => e.id === id)?.name;
  const ruleOf = (d) => rules.find((r) => r.asset === d.asset && r.metric === d.metric && r.active);
  /** a reading with a little noise around the last value, leaning to the rule's limit when `push` */
  const tick = (d, push) => {
    const s = series[`${d.asset}|${d.metric}`] || [0];
    const last = s[s.length - 1];
    const r = ruleOf(d);
    const step = push && r ? (Number(r.value) + (String(r.op).startsWith('<') ? -1 : 1) * Math.max(1, Math.abs(Number(r.value)) * 0.02) - last) : (Math.random() - 0.5) * Math.abs(last) * 0.02;
    const v = Math.round((last + step) * 100) / 100;
    const hits = act.ingest(d.asset, d.metric, v);
    toast(hits.length ? `${d.metric} ${v}: ${hits[0].number}` : `${d.metric} ${v} ${d.unit}`);
  };
  return (
    <Screen>
      <PageHeader eyebrow={t('maintenance.name')} title={t('maintenance.iot.title')} subtitle={t('maintenance.iot.subtitle')} actions={can && <Btn icon={Plus} onClick={() => setRule({ op: '>', severity: 'medium', asset: equipment[0]?.id })}>{t('maintenance.iot.newRule')}</Btn>} />
      <div className="mt-4"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'live', label: t('maintenance.iot.live') }, { value: 'rules', label: t('maintenance.iot.rules') }, { value: 'alerts', label: t('maintenance.iot.alerts') }]} /></div>
      {tab === 'live' && (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {devices.map((d) => {
            const s = series[`${d.asset}|${d.metric}`] || [];
            const r = ruleOf(d);
            const last = s[s.length - 1];
            const bad = r && last !== undefined && breaches(r, last);
            const steps = r && s.length ? stepsToLimit(s.slice(-12), Number(r.value), r.op) : null;
            return (
              <Card key={d.id} className="p-4" data-device={d.id}>
                <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-[13.5px] font-bold text-ink">{d.name}</p><p className="truncate text-[11.5px] text-ink-4">{nm(d.asset)} · {d.protocol}</p></div><Pill tone={d.status === 'online' ? 'green' : 'red'}>{d.status}</Pill></div>
                <div className="mt-3 flex items-end justify-between gap-3"><p className={`text-[26px] font-bold tabular-nums ${bad ? 'text-[#a94e27]' : 'text-ink'}`}>{last ?? '—'}<span className="ml-1 text-[12px] font-medium text-ink-4">{d.unit}</span></p>{s.length > 1 && <Sparkline data={s.slice(-24)} width={110} height={36} />}</div>
                <p className="mt-1 text-[11.5px] text-ink-4">{r ? `${t('maintenance.iot.limit')} ${r.op} ${r.value} ${r.unit || ''}` : t('maintenance.iot.noRule')}</p>
                {steps !== null && steps > 0 && steps <= 12 && <p className="mt-1 rounded-lg bg-[#fbf1ea] px-2 py-1 text-[11.5px] font-semibold text-[#8a3f1a]">{t('maintenance.iot.predict', { n: steps })}</p>}
                {can && d.status === 'online' && <div className="mt-3 flex gap-2"><Btn variant="soft" icon={Radio} onClick={() => tick(d, false)}>{t('maintenance.iot.read')}</Btn>{r && <Btn variant="ghost" onClick={() => tick(d, true)}>{t('maintenance.iot.spike')}</Btn>}<Btn variant="ghost" onClick={() => setMan({ asset: d.asset, metric: d.metric })}>{t('maintenance.iot.manual')}</Btn></div>}
              </Card>
            );
          })}
        </div>
      )}
      {tab === 'rules' && <div className="mt-4"><DataTable exportName="iot-rules.csv" rows={rules} onRow={can ? (r) => setRule(r) : undefined} columns={[{ key: 'asset', label: t('maintenance.col.asset'), get: (r) => nm(r.asset) }, { key: 'metric', label: t('maintenance.iot.metric') }, { key: 'cond', label: t('maintenance.iot.condition'), get: (r) => `${r.op} ${r.value} ${r.unit || ''}` }, { key: 'severity', label: t('maintenance.col.priority'), render: (r) => <Pill tone={r.severity === 'high' ? 'red' : 'amber'}>{r.severity}</Pill> }, { key: 'active', label: t('maintenance.col.status'), get: (r) => (r.active ? 1 : 0), render: (r) => (can ? <Btn variant={r.active ? 'soft' : 'ghost'} onClick={(e) => (e.stopPropagation(), act.toggleRule(r.id, !r.active))}>{r.active ? t('maintenance.iot.on') : t('maintenance.iot.off')}</Btn> : r.active ? t('maintenance.iot.on') : t('maintenance.iot.off')) }]} /></div>}
      {tab === 'alerts' && <div className="mt-4"><DataTable rows={alerts} empty={t('maintenance.iot.noAlerts')} columns={[{ key: 'at', label: t('maintenance.col.reported'), get: (a) => a.at.replace('T', ' ') }, { key: 'asset', label: t('maintenance.col.asset'), get: (a) => nm(a.asset) }, { key: 'metric', label: t('maintenance.iot.metric') }, { key: 'value', label: t('maintenance.iot.value'), right: true }]} /></div>}
      <RecordModal open={!!rule} onClose={() => setRule(null)} title={t('maintenance.iot.newRule')} value={rule || {}} onSave={act.saveRule} fields={[{ key: 'asset', label: t('maintenance.col.asset'), type: 'select', required: true, options: equipment.map((e) => ({ value: e.id, label: e.name })) }, { key: 'metric', label: t('maintenance.iot.metric'), required: true }, { key: 'op', label: t('maintenance.iot.operator'), type: 'select', required: true, options: [{ value: '>', label: '>' }, { value: '<', label: '<' }] }, { key: 'value', label: t('maintenance.iot.value'), type: 'number', required: true, step: 'any' }, { key: 'unit', label: t('maintenance.iot.unit') }, { key: 'severity', label: t('maintenance.col.priority'), type: 'select', required: true, options: [{ value: 'high', label: t('maintenance.priority.high') }, { value: 'medium', label: t('maintenance.priority.medium') }] }]} />
      <RecordModal open={!!man} onClose={() => setMan(null)} title={t('maintenance.iot.manual')} value={man || {}} saveLabel={t('maintenance.iot.send')} onSave={(f) => { const hits = act.ingest(f.asset, f.metric, Number(f.value)); toast(hits.length ? hits[0].number : t('maintenance.iot.recorded')); }} fields={[{ key: 'value', label: t('maintenance.iot.value'), type: 'number', required: true, step: 'any' }]} />
    </Screen>
  );
}
