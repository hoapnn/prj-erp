// Timesheets: my week (hours by project and day, entries, submit the week) and the weeks waiting for my approval.
import { Check, ChevronLeft, ChevronRight, Clock3, Send, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { addDays, dayName, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals } from '../../../platform/store';
import { Avatar, Btn, Card, CardTitle, Empty, PageHeader, Pill, Reveal, cx } from '../../../ui/ui';
import TimeModal from '../components/TimeModal';
import { SHEET_STATUS, THIS_WEEK, useProj, useProjectActions, weekDays, weekOf } from '../store';

export default function Timesheets({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const approvals = useApprovals();
  const act = useProjectActions();
  const time = useProj((s) => s.time);
  const tasks = useProj((s) => s.tasks);
  const projects = useProj((s) => s.projects);
  const sheets = useProj((s) => s.sheets);
  const [week, setWeek] = useState(THIS_WEEK);
  const [log, setLog] = useState(null);
  const [err, setErr] = useState('');
  const me = access.me.id;
  useEffect(() => {
    if (params?.log && access.can('projects', 'timesheets', 'create')) setLog({});
    const sh = params?.sheet && sheets.find((x) => x.id === params.sheet);
    if (sh && sh.user === me) setWeek(sh.week);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = weekDays(week);
  const mine = time.filter((e) => e.user === me && weekOf(e.date) === week).sort((a, b) => a.date.localeCompare(b.date));
  const total = mine.reduce((s, e) => s + Number(e.hours), 0);
  const pj = (id) => projects.find((p) => p.id === id);
  const rows = [...new Set(mine.map((e) => e.project))].map((id) => ({ id, p: pj(id), by: days.map((d) => mine.filter((e) => e.project === id && e.date === d).reduce((s, e) => s + Number(e.hours), 0)), sheet: sheets.find((x) => x.user === me && x.project === id && x.week === week) }));
  const drafts = mine.filter((e) => e.status === 'draft').length;
  const waiting = approvals.waiting.filter((a) => a.module === 'projects');
  const canLog = access.can('projects', 'timesheets', 'create');
  const submit = () => {
    const r = act.submitWeek(week);
    setErr(r.error ? t('projects.time.nothingToSubmit') : '');
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('projects.name')}
        title={t('projects.time.title')}
        subtitle={t('projects.time.subtitle', { week: fmtDay(week), hours: total })}
        actions={
          canLog && (
            <>
              <Btn variant="soft" icon={Send} disabled={!drafts} onClick={submit}>{t('projects.time.submit')}</Btn>
              <Btn icon={Clock3} onClick={() => setLog({})}>{t('projects.time.log')}</Btn>
            </>
          )
        }
      />
      {waiting.length > 0 && (
        <Reveal className="mt-5">
          <Card className="p-5" data-card="to-approve">
            <CardTitle title={t('projects.time.toApprove')} subtitle={t('projects.time.toApproveSub')} />
            <ul className="divide-y divide-black/[.05]">
              {waiting.map((a) => {
                const sh = sheets.find((x) => x.id === a.payload?.sheetId);
                const es = sh ? time.filter((e) => e.sheet === sh.id).sort((x, y) => x.date.localeCompare(y.date)) : [];
                return (
                  <li key={a.id} className={cx('py-3', params?.sheet === sh?.id && 'rounded-xl bg-brand-50/60 px-2')} data-sheet={sh?.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={personById(a.requester)?.name || a.requester} size={28} />
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold text-ink">{a.title}</span>
                          <span className="text-[11.5px] text-ink-4">{a.detail}</span>
                        </span>
                      </span>
                      <span className="flex gap-1.5">
                        <Btn variant="soft" icon={X} onClick={() => approvals.decide(a.id, 'rejected', '')}>{t('projects.reject')}</Btn>
                        <Btn icon={Check} onClick={() => approvals.decide(a.id, 'approved', '')}>{t('projects.approve')}</Btn>
                      </span>
                    </div>
                    {es.length > 0 && <p className="mt-1.5 text-[11.5px] text-ink-4">{es.map((e) => `${dayName(e.date)} ${e.hours} h${e.task ? ` ${tasks.find((x) => x.id === e.task)?.key || ''}` : ''}${e.note ? ` (${e.note})` : ''}`).join(' · ')}</p>}
                  </li>
                );
              })}
            </ul>
          </Card>
        </Reveal>
      )}
      <Reveal i={1} className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setWeek((w) => addDays(w, -7))} className="grid h-9 w-9 place-items-center rounded-full bg-white text-ink shadow-chip" aria-label={t('projects.time.prev')}>
          <ChevronLeft size={16} />
        </button>
        <span className="min-w-[150px] text-center text-[13px] font-bold text-ink" data-week={week}>{t('projects.time.week', { week: fmtDay(week) })}</span>
        <button type="button" onClick={() => setWeek((w) => addDays(w, 7))} className="grid h-9 w-9 place-items-center rounded-full bg-white text-ink shadow-chip" aria-label={t('projects.time.next')}>
          <ChevronRight size={16} />
        </button>
        {week !== THIS_WEEK && <Btn variant="ghost" onClick={() => setWeek(THIS_WEEK)}>{t('projects.time.thisWeek')}</Btn>}
        {err && <p className="text-[12.5px] font-semibold text-red-600">{err}</p>}
      </Reveal>
      <Reveal i={2} className="mt-4 space-y-4">
        {mine.length === 0 ? (
          <Card><Empty icon={Clock3} title={t('projects.time.empty')} text={t('projects.time.emptyText')} /></Card>
        ) : (
          <>
            <div className="overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]" data-card="week">
              <table className="w-full min-w-[680px] text-left text-[12.5px]">
                <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                  <tr>
                    <th className="px-4 py-3">{t('projects.time.project')}</th>
                    {days.map((d) => <th key={d} className="px-2 py-3 text-right">{dayName(d)} {d.slice(8)}</th>)}
                    <th className="px-4 py-3 text-right">{t('projects.time.total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const st = r.sheet?.status || 'draft';
                    return (
                      <tr key={r.id} className="border-t border-black/[.05] bg-white/60">
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-ink">{r.p?.code} · {r.p?.name}</p>
                          <Pill tone={SHEET_STATUS[st][1]} className="mt-1">{t(SHEET_STATUS[st][0])}</Pill>
                        </td>
                        {r.by.map((h, i) => <td key={days[i]} className={cx('px-2 py-2.5 text-right tabular-nums', h ? 'font-semibold text-ink' : 'text-ink-4')}>{h || '·'}</td>)}
                        <td className="px-4 py-2.5 text-right font-bold tabular-nums">{r.by.reduce((s, h) => s + h, 0)}</td>
                      </tr>
                    );
                  })}
                  <tr className="border-t border-black/[.08] bg-white/80">
                    <td className="px-4 py-2.5 font-bold text-ink">{t('projects.time.total')}</td>
                    {days.map((d) => <td key={d} className="px-2 py-2.5 text-right font-semibold tabular-nums">{mine.filter((e) => e.date === d).reduce((s, e) => s + Number(e.hours), 0) || ''}</td>)}
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">{total}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <Card className="p-5">
              <CardTitle title={t('projects.time.entries')} />
              <ul className="divide-y divide-black/[.05]">
                {mine.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2.5" data-entry={e.id}>
                    <span className="min-w-0 text-[12.5px]">
                      <b className="text-ink">{fmtDay(e.date)} · {pj(e.project)?.code}</b> <span className="text-ink-3">{tasks.find((x) => x.id === e.task)?.title || t('projects.time.noTask')}</span>
                      {e.note && <span className="block text-[11.5px] text-ink-4">{e.note}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Pill tone={SHEET_STATUS[e.status][1]}>{t(SHEET_STATUS[e.status][0])}</Pill>
                      <span className="w-10 text-right text-[13px] font-bold tabular-nums">{e.hours}</span>
                      {e.status === 'draft' ? (
                        <button type="button" onClick={() => act.removeTime(e.id)} className="grid h-8 w-8 place-items-center rounded-lg text-ink-4 hover:bg-black/5" aria-label={t('projects.time.remove')}>
                          <Trash2 size={14} />
                        </button>
                      ) : (
                        <span className="w-8" />
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </Reveal>
      <TimeModal open={!!log} onClose={() => setLog(null)} date={week === THIS_WEEK ? undefined : week} />
    </div>
  );
}
