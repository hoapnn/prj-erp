import { Banknote, Check, Download, Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals } from '../../../platform/store';
import { Btn, Card, CardTitle, Empty, Field, PageHeader, Pill, Reveal, cx, inputCls } from '../../../ui/ui';
import PayslipDrawer from '../components/PayslipDrawer';
import { monthRange } from '../data/calc';
import { insuranceRows, pitRows, toCsv } from '../data/declare';
import { runTotals, useHr, useHrActions, useStaff } from '../store';

const vnd = (n) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;
const TONE = { draft: 'grey', pending: 'amber', approved: 'blue', paid: 'green' };
const monthName = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function Payroll({ params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useHrActions();
  const approvals = useApprovals();
  const staff = useStaff();
  const runs = useHr((s) => s.runs);
  const rules = useHr((s) => s.rules);
  const edit = access.can('hr', 'payroll', 'edit');
  const [openRun, setOpenRun] = useState(params?.run || null);
  const [slip, setSlip] = useState(null); // {userId, month}
  useEffect(() => {
    if (params?.run) setOpenRun(params.run);
  }, [params]);
  const run = runs.find((r) => r.id === openRun);
  const sorted = [...runs].sort((a, b) => b.month.localeCompare(a.month));
  const free = ['2026-11', '2026-12'].filter((m) => !runs.some((r) => r.month === m));
  const names = (id) => personById(id)?.name || id;

  // people without HR payroll rights see only their own payslips from approved or paid runs
  if (!edit) {
    const mine = sorted.filter((r) => ['approved', 'paid'].includes(r.status) && r.slips[access.me.id]);
    return (
      <div className="px-4 pb-10 pt-[26px] sm:px-5">
        <PageHeader eyebrow={t('hr.payroll.eyebrow')} title={t('hr.payroll.mine')} subtitle={t('hr.payroll.mineSub')} />
        <Reveal i={1} className="mt-5 space-y-2">
          {mine.length === 0 && <Empty icon={Banknote} title={t('hr.payroll.noSlips')} text="" />}
          {mine.map((r) => (
            <button key={r.id} type="button" onClick={() => setSlip({ userId: access.me.id, month: r.month })} className="flex w-full items-center gap-3 rounded-[var(--radius)] bg-soft px-4 py-3 text-left ring-1 ring-black/[.035] hover:bg-white">
              <span className="flex-1 text-[13px] font-bold text-ink">{monthName(r.month)}</span>
              <span className="text-[13px] font-bold tabular-nums">{vnd(r.slips[access.me.id].net)}</span>
            </button>
          ))}
        </Reveal>
        <PayslipDrawer slip={slip && runs.find((r) => r.month === slip.month)?.slips[slip.userId]} userId={slip?.userId} month={slip?.month} onClose={() => setSlip(null)} />
      </div>
    );
  }

  const totals = run && runTotals(run);
  const ap = run?.approval && approvals.list.find((a) => a.id === run.approval);
  const exportCsv = () => {
    const rows = [['Employee', 'Gross', 'Social insurance', 'Income tax', 'Net pay'], ...Object.entries(run.slips).map(([id, s]) => [names(id), s.gross, s.insEmp, s.tax, s.net])];
    const csv = rows.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv' })), download: `payroll-${run.month}.csv` }).click();
  };
  const download = (name, rows) => Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' })), download: name }).click();
  const people = Object.fromEntries(staff.rows.map((r) => [r.id, { name: r.name, code: r.code, profile: r.profile }]));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('hr.payroll.eyebrow')}
        title={t('hr.payroll.title')}
        subtitle={t('hr.payroll.subtitle')}
        actions={free.length > 0 && <Btn icon={Plus} onClick={() => setOpenRun(act.createRun(free[0]).id)}>{t('hr.payroll.newRun', { month: monthName(free[0]) })}</Btn>}
      />
      {!run && (
        <Reveal i={1} className="mt-5 space-y-2">
          {sorted.length === 0 && <Empty icon={Banknote} title={t('hr.payroll.empty')} text="" />}
          {sorted.map((r) => {
            const x = runTotals(r);
            return (
              <button key={r.id} type="button" onClick={() => setOpenRun(r.id)} className="flex w-full flex-wrap items-center gap-x-5 gap-y-1 rounded-[var(--radius)] bg-soft px-4 py-3.5 text-left ring-1 ring-black/[.035] hover:bg-white">
                <span className="min-w-[150px] flex-1 text-[13.5px] font-bold text-ink">{monthName(r.month)}</span>
                <Pill tone={TONE[r.status]}>{t(`hr.runStatus.${r.status}`)}</Pill>
                <span className="text-[12px] text-ink-3">{t('hr.payroll.people', { count: x.count })}</span>
                <span className="w-[130px] text-right text-[12.5px] tabular-nums text-ink-3">{vnd(x.gross)}</span>
                <span className="w-[130px] text-right text-[13px] font-bold tabular-nums text-ink">{vnd(x.net)}</span>
              </button>
            );
          })}
        </Reveal>
      )}
      {run && (
        <Reveal i={1} className="mt-5">
          <button type="button" onClick={() => setOpenRun(null)} className="mb-3 text-[12.5px] font-semibold text-brand-700 hover:underline">
            ← {t('hr.payroll.allRuns')}
          </button>
          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-[18px] font-bold tracking-[-0.02em] text-ink">{monthName(run.month)}</p>
              <Pill tone={TONE[run.status]}>{t(`hr.runStatus.${run.status}`)}</Pill>
              <span className="ml-auto flex flex-wrap gap-2">
                {run.status === 'draft' && (
                  <>
                    <Btn variant="soft" icon={RefreshCw} onClick={() => act.recalc(run)}>
                      {t('hr.payroll.recalc')}
                    </Btn>
                    <Btn variant="ghost" icon={Trash2} onClick={() => (act.removeRun(run), setOpenRun(null))}>
                      {t('common.actions.delete')}
                    </Btn>
                    <Btn icon={Send} onClick={() => act.submitRun(run)}>
                      {t('hr.payroll.submit')}
                    </Btn>
                  </>
                )}
                {run.status === 'pending' && ap && approvals.canDecide(ap) && (
                  <>
                    <Btn variant="soft" onClick={() => approvals.decide(ap.id, 'rejected', '')}>
                      {t('hr.leave.reject')}
                    </Btn>
                    <Btn icon={Check} onClick={() => approvals.decide(ap.id, 'approved', '')}>
                      {t('hr.leave.approve')}
                    </Btn>
                  </>
                )}
                {run.status === 'approved' && (
                  <Btn icon={Banknote} onClick={() => act.markPaid(run)}>
                    {t('hr.payroll.markPaid')}
                  </Btn>
                )}
                <Btn variant="soft" icon={Download} onClick={exportCsv}>
                  {t('hr.payroll.export')}
                </Btn>
                <Btn variant="soft" icon={Download} onClick={() => download(`insurance-${run.month}.csv`, insuranceRows(run, people))}>
                  {t('hr.payroll.exportInsurance')}
                </Btn>
                <Btn variant="soft" icon={Download} onClick={() => download(`pit-${run.month}.csv`, pitRows(run, people))}>
                  {t('hr.payroll.exportPit')}
                </Btn>
              </span>
            </div>
            {run.status === 'pending' && <p className="mt-2 text-[12px] text-ink-3">{t('hr.payroll.waiting')}</p>}
            {run.status === 'paid' && <p className="mt-2 text-[12px] text-ink-3">{t('hr.payroll.paidOn', { date: fmtDay(run.paidAt) })}</p>}
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                ['hr.payroll.gross', totals.gross],
                ['hr.payroll.deductions', totals.insEmp + totals.tax],
                ['hr.payroll.net', totals.net],
                ['hr.payroll.cost', totals.cost],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-white px-3.5 py-2.5 ring-1 ring-black/[.04]">
                  <p className="text-[11.5px] font-semibold text-ink-4">{t(k)}</p>
                  <p className="mt-0.5 text-[15px] font-bold tabular-nums text-ink">{vnd(v)}</p>
                </div>
              ))}
            </div>
          </Card>
          <div className="mt-4 overflow-x-auto rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <table className="w-full min-w-[760px] text-left text-[12.5px]">
              <thead className="text-[11px] font-bold uppercase tracking-wide text-ink-4">
                <tr>
                  <th className="px-4 py-3">{t('hr.employees.col.name')}</th>
                  <th className="px-3 py-3 text-right">{t('hr.payroll.days')}</th>
                  <th className="px-3 py-3 text-right">{t('hr.payroll.gross')}</th>
                  <th className="px-3 py-3 text-right">{t('hr.payroll.insurance')}</th>
                  <th className="px-3 py-3 text-right">{t('hr.payroll.tax')}</th>
                  <th className="px-4 py-3 text-right">{t('hr.payroll.net')}</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(run.slips).map(([id, s]) => (
                  <tr key={id} onClick={() => setSlip({ userId: id, month: run.month })} className="cursor-pointer border-t border-black/[.05] bg-white/60 hover:bg-white">
                    <td className="px-4 py-2.5 font-semibold text-ink">{names(id)}</td>
                    <td className={cx('px-3 py-2.5 text-right tabular-nums', s.unpaidDays ? 'font-semibold text-[#c2410c]' : 'text-ink-3')}>
                      {s.paidDays}/{s.std}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-3">{vnd(s.gross)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-3">{vnd(s.insEmp)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-ink-3">{vnd(s.tax)}</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">{vnd(s.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
      )}
      {!run && <Rules rules={rules} onSave={act.saveRules} />}
      <PayslipDrawer slip={slip && runs.find((r) => r.month === slip.month)?.slips[slip.userId]} userId={slip?.userId} month={slip?.month} onClose={() => setSlip(null)} />
    </div>
  );
}

/** The statutory numbers payroll uses. Editable, because they change by decree. */
function Rules({ rules, onSave }) {
  const { t } = useI18n();
  const [f, setF] = useState(rules);
  useEffect(() => setF(rules), [rules]);
  const n = (path, v) =>
    setF((s) => {
      const c = JSON.parse(JSON.stringify(s));
      const k = path.split('.');
      let o = c;
      for (const x of k.slice(0, -1)) o = o[x];
      o[k.at(-1)] = v === '' ? 0 : Number(v);
      return c;
    });
  const field = (label, path, step = 1) => (
    <Field label={label} key={path}>
      <input type="number" step={step} min="0" value={path.split('.').reduce((o, k) => o[k], f)} onChange={(e) => n(path, e.target.value)} className={inputCls} aria-label={label} />
    </Field>
  );
  const dirty = JSON.stringify(f) !== JSON.stringify(rules);
  return (
    <Reveal i={2} className="mt-6">
      <Card className="p-5">
        <CardTitle title={t('hr.rules.title')} subtitle={t('hr.rules.hint')} />
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {field(t('hr.rules.stdDays'), 'stdDays')}
          {field(t('hr.rules.self'), 'selfDeduction')}
          {field(t('hr.rules.dependent'), 'dependentDeduction')}
          {field(t('hr.rules.capSi'), 'capSi')}
          {field(t('hr.rules.capUi'), 'capUi')}
          {['bhxh', 'bhyt', 'bhtn'].map((k) => field(`${t('hr.rules.employee')} ${k.toUpperCase()} %`, `employee.${k}`, 0.5))}
          {['bhxh', 'bhyt', 'bhtn'].map((k) => field(`${t('hr.rules.employer')} ${k.toUpperCase()} %`, `employer.${k}`, 0.5))}
        </div>
        <p className="mb-1 mt-4 text-[12px] font-bold uppercase tracking-wide text-ink-4">{t('hr.rules.brackets')}</p>
        <div className="grid gap-2 sm:grid-cols-5">
          {f.brackets.map((b, i) => (
            <div key={i} className="rounded-xl bg-white p-2.5 ring-1 ring-black/[.04]">
              <p className="text-[11px] text-ink-4">{b.upTo ? t('hr.rules.upTo') : t('hr.rules.above')}</p>
              {b.upTo ? <input type="number" value={b.upTo} onChange={(e) => setF((s) => ({ ...s, brackets: s.brackets.map((x, j) => (j === i ? { ...x, upTo: Number(e.target.value) } : x)) }))} className={cx(inputCls, '!h-8 mt-1')} aria-label={`${t('hr.rules.upTo')} ${i + 1}`} /> : <p className="mt-1 h-8 py-1.5 text-[12.5px] text-ink-3">∞</p>}
              <input type="number" value={b.rate} onChange={(e) => setF((s) => ({ ...s, brackets: s.brackets.map((x, j) => (j === i ? { ...x, rate: Number(e.target.value) } : x)) }))} className={cx(inputCls, '!h-8 mt-1')} aria-label={`${t('hr.rules.rate')} ${i + 1}`} />
            </div>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <Btn disabled={!dirty} onClick={() => onSave(f)}>
            {t('common.actions.save')}
          </Btn>
          <Btn variant="ghost" onClick={() => setF(rules)} disabled={!dirty}>
            {t('common.actions.cancel')}
          </Btn>
        </div>
      </Card>
    </Reveal>
  );
}
