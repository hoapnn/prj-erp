// System: health of the platform (backups, read replica, outbox, jobs, storage, DB clusters), the billing date
// and scheduled jobs, billing rules (VAT, due days, reminders, suspension), payment adapters, beta feedback.
import { Activity, CalendarClock, Database, HardDrive, Play, Server, Timer } from 'lucide-react';
import { useState } from 'react';
import { planJobs } from '../logic';
import { TODAY_ISO, addDays, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useUi, useVvs } from '../../../platform/store';
import Kpi from '../../../ui/Kpi';
import { Btn, Card, CardTitle, Field, PageHeader, Reveal, Toggle, inputCls } from '../../../ui/ui';
import { Tag, emptyCls, useNames } from '../components/parts';
import { HEALTH } from '../data/seed';
import { usePortal } from '../store';

const NUM = ['vatPct', 'netDays', 'suspendAfter', 'trialDays', 'yearlyMonths'];

export default function System() {
  const { t } = useI18n();
  const { vvs, tenants, data, dispatch, access } = useVvs();
  const { toast } = useUi();
  const names = useNames();
  const feedback = usePortal((s) => s.feedback);
  const patchFeedback = usePortal((s) => s.patchFeedback);
  const [date, setDate] = useState(vvs.asOf);
  const run = access.can('portal', 'system', 'run');
  const editRules = access.can('portal', 'plans', 'edit');
  const s = vvs.settings;
  const preview = planJobs(vvs, tenants, data, date >= vvs.asOf ? date : vvs.asOf);
  const setRule = (k, v) => dispatch({ type: 'vvs/settings.update', patch: { [k]: v } });
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('portal.eyebrow')} title={t('portal.sys.title')} subtitle={t('portal.sys.subtitle')} />
      <Reveal className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={HardDrive} label={t('portal.sys.backup')} value={HEALTH.backup.at.slice(11)} unit={t('portal.sys.backupUnit', { size: HEALTH.backup.size, date: fmtDay(HEALTH.backup.restoreTest) })} />
        <Kpi icon={Database} label={t('portal.sys.replica')} value={`${HEALTH.replica.lagSec}s`} unit={HEALTH.replica.host} />
        <Kpi icon={Timer} label={t('portal.sys.outbox')} value={HEALTH.outbox.pending} unit={t('portal.sys.outboxUnit', { s: HEALTH.outbox.oldestSec })} />
        <Kpi icon={Activity} label={t('portal.sys.jobs')} value={HEALTH.jobs.failed} unit={t('portal.sys.jobsUnit', { n: HEALTH.jobs.last24h, uptime: HEALTH.uptime })} />
      </Reveal>

      <Reveal i={1} className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5" data-card="billing-date">
          <CardTitle title={t('portal.sys.date')} subtitle={t('portal.sys.dateSub')} />
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t('portal.sys.runAsOf')}>
              <input type="date" min={vvs.asOf} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} aria-label={t('portal.sys.runAsOf')} />
            </Field>
            {[7, 14, 30].map((n) => <Btn key={n} variant="soft" onClick={() => setDate(addDays(vvs.asOf, n))}>+{n}d</Btn>)}
          </div>
          <p className="mt-3 text-[12.5px] text-ink-3">{t('portal.sys.current', { date: fmtDay(vvs.asOf) })}</p>
          <p className="mt-1 text-[12.5px] text-ink-3" data-preview={preview.log.length}>{preview.log.length ? t('portal.sys.willDo', { count: preview.log.length }) : t('portal.sys.nothingDue')}</p>
          {preview.log.length > 0 && <ul className="mt-1 list-disc pl-5 text-[12px] text-ink-3">{preview.log.slice(0, 8).map((l) => <li key={l}>{l}</li>)}</ul>}
          {run && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Btn icon={Play} disabled={date < vvs.asOf} onClick={() => {
                if (date !== vvs.asOf) dispatch({ type: 'vvs/asOf', date });
                toast(t('portal.sys.ran', { date: fmtDay(date) }));
              }}>{t('portal.sys.run')}</Btn>
            </div>
          )}
          <p className="mt-3 text-[11.5px] text-ink-4">{t('portal.sys.dateNote', { today: fmtDay(TODAY_ISO) })}</p>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('portal.sys.log')} subtitle={t('portal.sys.logSub')} />
          {vvs.jobs.length === 0 ? <p className={emptyCls}>{t('portal.dash.noJobs')}</p> : (
            <ul className="divide-y divide-black/[.05] text-[12.5px]" data-list="jobs">
              {vvs.jobs.slice(0, 10).map((j) => (
                <li key={j.id} className="py-2">
                  <p className="font-semibold text-ink">{t('portal.dash.jobRun', { date: fmtDay(j.asOf), count: j.lines.length })} <span className="font-normal text-ink-4">· {j.at}</span></p>
                  <ul className="list-disc pl-5 text-[11.5px] text-ink-3">{j.lines.map((l) => <li key={l}>{l}</li>)}</ul>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Reveal>

      <Reveal i={2} className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5" data-card="rules">
          <CardTitle title={t('portal.sys.rules')} subtitle={editRules ? t('portal.sys.rulesSub') : t('portal.plans.bookRead')} />
          <div className="grid gap-3 sm:grid-cols-2">
            {NUM.map((k) => (
              <Field key={k} label={t(`portal.sys.rule.${k}`)}>
                <input key={`${k}-${s[k]}`} type="number" min={0} disabled={!editRules} defaultValue={s[k]} onBlur={(e) => Number(e.target.value) !== s[k] && setRule(k, Math.max(0, Number(e.target.value) || 0))} className={inputCls} aria-label={t(`portal.sys.rule.${k}`)} />
              </Field>
            ))}
            <Field label={t('portal.sys.rule.dunningDays')}>
              <input key={`d-${s.dunningDays.join()}`} disabled={!editRules} defaultValue={s.dunningDays.join(', ')} onBlur={(e) => {
                const days = [...new Set(e.target.value.split(/[ ,;]+/).map(Number).filter((n) => n > 0))].sort((a, b) => a - b);
                if (days.length && days.join() !== s.dunningDays.join()) setRule('dunningDays', days);
              }} className={inputCls} aria-label={t('portal.sys.rule.dunningDays')} />
            </Field>
          </div>
          <div className="mt-3 space-y-2">
            {['autoSeats', 'autoModules'].map((k) => (
              <label key={k} className="flex items-center justify-between gap-3 rounded-xl bg-soft px-3 py-2 text-[12.5px] font-semibold text-ink-2">
                {t(`portal.sys.rule.${k}`)}
                <Toggle checked={!!s[k]} onChange={(v) => editRules && setRule(k, v)} label={t(`portal.sys.rule.${k}`)} />
              </label>
            ))}
          </div>
          <p className="mt-3 text-[11.5px] text-ink-4">{t('portal.sys.vatNote')}</p>
        </Card>
        <Card className="p-5" data-card="gateways">
          <CardTitle title={t('portal.sys.payments')} subtitle={t('portal.sys.paymentsSub')} />
          <ul className="space-y-2">
            {Object.keys(s.gateways).map((g) => (
              <li key={g} className="flex items-center justify-between gap-3 rounded-xl bg-soft px-3 py-2 text-[12.5px]">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{t(`portal.gateway.${g}`)}</span>
                  <span className="block text-[11.5px] text-ink-4">{t(`portal.gatewayNote.${g}`)}</span>
                </span>
                {['vnpay', 'momo'].includes(g) ? <Tag>{t('portal.sys.later')}</Tag> : <Toggle checked={!!s.gateways[g]} onChange={(v) => editRules && setRule('gateways', { ...s.gateways, [g]: v })} label={t(`portal.gateway.${g}`)} />}
              </li>
            ))}
          </ul>
          <p className="mb-1 mt-4 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('portal.sys.bank')}</p>
          <p className="text-[12.5px] text-ink-2">{s.bank.name} · {s.bank.branch}</p>
          <p className="text-[12.5px] text-ink-2">{s.bank.account} · {s.bank.holder}</p>
          <p className="mt-3 text-[11.5px] text-ink-4">{t('portal.sys.einvoice', { provider: s.einvoice })}</p>
        </Card>
      </Reveal>

      <Reveal i={3} className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card className="p-5">
          <CardTitle title={t('portal.sys.clusters')} subtitle={t('portal.sys.clustersSub')} />
          <ul className="divide-y divide-black/[.05] text-[12.5px]">
            {HEALTH.clusters.map((c) => {
              const on = tenants.filter((x) => (x.dbCluster || 'pg-shared-1') === c.id);
              return (
                <li key={c.id} className="flex items-start gap-3 py-2.5">
                  <Server size={16} className="mt-0.5 shrink-0 text-ink-3" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{t(`portal.cluster.${c.id}`)}</span>
                    <span className="block text-[11.5px] text-ink-4">{c.note}</span>
                    {on.length > 0 && <span className="block text-[11.5px] text-ink-3">{on.map((x) => x.name).join(', ')}</span>}
                  </span>
                  <Tag tone={on.length ? 'green' : 'grey'}>{on.length}</Tag>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-ink-4"><CalendarClock size={12} /> {t('portal.sys.storage', { used: HEALTH.storage.usedGb, total: HEALTH.storage.totalGb })}</p>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('portal.sys.feedback')} subtitle={t('portal.sys.feedbackSub')} />
          <ul className="divide-y divide-black/[.05] text-[12.5px]" data-list="feedback">
            {feedback.map((f) => (
              <li key={f.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                <span className="min-w-0 flex-1 basis-[220px]">
                  <span className="block text-ink">{f.text}</span>
                  <span className="block text-[11.5px] text-ink-4">{names.tenantName(f.tenantId)} · {names.person(f.by, f.tenantId)} · {t(`portal.moduleName.${f.module}`)} · {fmtDay(f.at)}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <Tag tone={f.kind === 'bug' ? 'red' : f.kind === 'idea' ? 'blue' : 'green'}>{t(`portal.fbKind.${f.kind}`)}</Tag>
                  <select value={f.status} disabled={!run} onChange={(e) => patchFeedback(f.id, { status: e.target.value })} aria-label={t('portal.sys.fbStatus')} className="h-7 rounded-full bg-white px-2 text-[11.5px] font-semibold shadow-chip outline-none">
                    {['new', 'planned', 'closed'].map((x) => <option key={x} value={x}>{t(`portal.fbStatus.${x}`)}</option>)}
                  </select>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </Reveal>
    </div>
  );
}
