// Employee panel: job, contract, leave balance, and (for HR and the person themselves) pay.
import { Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TODAY_ISO, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import Drawer from '../../../ui/Drawer';
import { Avatar, Btn, Field, Pill, inputCls } from '../../../ui/ui';
import { annualEntitlement, yearsOfService } from '../data/calc';
import { useBalance, useHr, useHrActions, useStaff } from '../store';

const vnd = (n) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;
const CONTRACT = { indefinite: 'green', fixed: 'blue', probation: 'amber' };

export default function EmployeeDrawer({ id, onClose }) {
  const { t } = useI18n();
  const access = useAccess();
  const staff = useStaff();
  const act = useHrActions();
  const e = staff.rows.find((x) => x.id === id);
  const bal = useBalance(id || '');
  const leave = useHr((s) => s.leave);
  const [edit, setEdit] = useState(null);
  useEffect(() => setEdit(null), [id]);
  if (!e) return <Drawer open={false} onClose={onClose} />;
  const p = e.profile;
  const canEdit = access.can('hr', 'employees', 'edit');
  const showPay = staff.canPay(e.id);
  const set = (k) => (ev) => setEdit((s) => ({ ...s, [k]: ev.target.value }));
  const row = (label, value) => (
    <div className="flex justify-between gap-3 border-b border-black/[.05] py-2 text-[12.5px] last:border-0">
      <span className="text-ink-4">{label}</span>
      <span className="text-right font-semibold text-ink">{value || '—'}</span>
    </div>
  );
  const recent = leave.filter((l) => l.user === e.id).slice(0, 4);
  return (
    <Drawer open onClose={onClose} width={520} label={e.name}>
      <div className="p-5 pr-12">
        <div className="flex items-center gap-3">
          <Avatar name={e.name} size={46} />
          <div className="min-w-0">
            <p className="truncate text-[18px] font-bold tracking-[-0.02em] text-ink">{e.name}</p>
            <p className="text-[12.5px] text-ink-3">
              {e.title} · {e.code}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Pill tone={CONTRACT[p.contract]}>{t(`hr.contract.${p.contract}`)}</Pill>
          {e.status !== 'active' && <Pill tone="grey">{e.status}</Pill>}
          {canEdit && !edit && (
            <Btn variant="soft" icon={Pencil} onClick={() => setEdit({ ...p })}>
              {t('common.actions.edit')}
            </Btn>
          )}
        </div>
      </div>
      <div className="space-y-4 px-5 pb-6">
        <div className="rounded-xl bg-white px-3.5 py-1.5 ring-1 ring-black/[.04]">
          {row(t('hr.emp.department'), state(e))}
          {row(t('hr.emp.manager'), e.manager ? personById(e.manager)?.name : '')}
          {row(t('hr.emp.email'), e.email)}
          {row(t('hr.emp.location'), e.location)}
          {row(t('hr.emp.joined'), `${fmtDay(e.joined)} · ${t('hr.emp.years', { n: yearsOfService(e.joined, TODAY_ISO) })}`)}
          {p.contractEnd && row(t('hr.emp.contractEnd'), fmtDay(p.contractEnd))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            ['hr.emp.annualLeft', `${bal.left} / ${annualEntitlement(e.joined, TODAY_ISO)}`],
            ['hr.emp.annualUsed', bal.used],
            ['hr.emp.sickUsed', bal.sick],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]">
              <p className="text-[11px] font-semibold text-ink-4">{t(k)}</p>
              <p className="mt-0.5 text-[14px] font-bold tabular-nums text-ink">{v}</p>
            </div>
          ))}
        </div>
        {recent.length > 0 && (
          <div className="space-y-1">
            {recent.map((l) => (
              <p key={l.id} className="flex justify-between rounded-lg bg-soft px-3 py-1.5 text-[12px] text-ink-2">
                <span>
                  {t(`hr.leaveType.${l.type}`)} · {fmtDay(l.from)}
                  {l.to !== l.from && ` → ${fmtDay(l.to)}`}
                </span>
                <span className="text-ink-4">{t(`hr.leaveStatus.${l.status}`)}</span>
              </p>
            ))}
          </div>
        )}
        {showPay && !edit && (
          <div className="rounded-xl bg-white px-3.5 py-1.5 ring-1 ring-black/[.04]">
            {row(t('hr.emp.salary'), vnd(p.salary))}
            {row(t('hr.emp.allowance'), vnd(p.allowance))}
            {row(t('hr.emp.dependents'), p.dependents)}
            {row(t('hr.emp.bank'), p.bank)}
            {row(t('hr.emp.taxCode'), p.taxCode)}
          </div>
        )}
        {showPay && !edit && (
          <div className="rounded-xl bg-white px-3.5 py-1.5 ring-1 ring-black/[.04]" data-insurance>
            <p className="pt-1.5 text-[11px] font-bold uppercase tracking-wide text-ink-4">{t('hr.emp.insurance')}</p>
            {row(t('hr.emp.siBookNo'), p.siBookNo)}
            {row(t('hr.emp.siSalary'), p.siSalary > 0 ? vnd(p.siSalary) : t('hr.emp.siSameAsBase'))}
            {row(t('hr.emp.siRegisteredAt'), p.siRegisteredAt ? fmtDay(p.siRegisteredAt) : '')}
            {row(t('hr.emp.hiCardNo'), p.hiCardNo)}
            {row(t('hr.emp.siPlace'), p.siPlace)}
          </div>
        )}
        {edit && (
          <div className="space-y-3 rounded-xl bg-white p-3.5 ring-1 ring-black/[.04]">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('hr.emp.salary')}>
                <input type="number" min="0" value={edit.salary} onChange={set('salary')} className={inputCls} aria-label={t('hr.emp.salary')} />
              </Field>
              <Field label={t('hr.emp.allowance')}>
                <input type="number" min="0" value={edit.allowance} onChange={set('allowance')} className={inputCls} aria-label={t('hr.emp.allowance')} />
              </Field>
              <Field label={t('hr.emp.contract')}>
                <select value={edit.contract} onChange={set('contract')} className={inputCls} aria-label={t('hr.emp.contract')}>
                  {Object.keys(CONTRACT).map((k) => (
                    <option key={k} value={k}>
                      {t(`hr.contract.${k}`)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('hr.emp.contractEnd')}>
                <input type="date" value={edit.contractEnd} onChange={set('contractEnd')} className={inputCls} />
              </Field>
              <Field label={t('hr.emp.dependents')}>
                <input type="number" min="0" max="10" value={edit.dependents} onChange={set('dependents')} className={inputCls} aria-label={t('hr.emp.dependents')} />
              </Field>
              <Field label={t('hr.emp.bank')}>
                <input value={edit.bank} onChange={set('bank')} className={inputCls} />
              </Field>
              <Field label={t('hr.emp.taxCode')}>
                <input value={edit.taxCode} onChange={set('taxCode')} className={inputCls} />
              </Field>
              <Field label={t('hr.emp.siBookNo')}>
                <input value={edit.siBookNo || ''} onChange={set('siBookNo')} className={inputCls} />
              </Field>
              <Field label={t('hr.emp.siSalary')}>
                <input type="number" min="0" value={edit.siSalary || 0} onChange={set('siSalary')} className={inputCls} aria-label={t('hr.emp.siSalary')} />
              </Field>
              <Field label={t('hr.emp.siRegisteredAt')}>
                <input type="date" value={edit.siRegisteredAt || ''} onChange={set('siRegisteredAt')} className={inputCls} />
              </Field>
              <Field label={t('hr.emp.hiCardNo')}>
                <input value={edit.hiCardNo || ''} onChange={set('hiCardNo')} className={inputCls} />
              </Field>
              <Field label={t('hr.emp.siPlace')}>
                <input value={edit.siPlace || ''} onChange={set('siPlace')} className={inputCls} />
              </Field>
            </div>
            <div className="flex gap-2">
              <Btn
                onClick={() => {
                  act.saveProfile(e.id, edit);
                  setEdit(null);
                }}
              >
                {t('common.actions.save')}
              </Btn>
              <Btn variant="ghost" onClick={() => setEdit(null)}>
                {t('common.actions.cancel')}
              </Btn>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}

function state(e) {
  return e.deptName || e.dept;
}
