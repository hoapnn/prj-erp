// Request leave: type, dates (working days are counted for you), a reason.
import { useEffect, useState } from 'react';
import { TODAY_ISO } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { Btn, Field, Modal, inputCls } from '../../../ui/ui';
import { LEAVE_TYPES, workDays } from '../data/calc';
import { useBalance, useHr, useHrActions } from '../store';

export default function LeaveModal({ open, onClose }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useHrActions();
  const holidays = useHr((s) => s.holidays);
  const leave = useHr((s) => s.leave);
  const bal = useBalance(access.me.id);
  const [f, setF] = useState({ type: 'annual', from: TODAY_ISO, to: TODAY_ISO, half: false, reason: '' });
  useEffect(() => {
    if (open) setF({ type: 'annual', from: TODAY_ISO, to: TODAY_ISO, half: false, reason: '' });
  }, [open]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value, ...(k === 'from' && e.target.value > s.to ? { to: e.target.value } : {}) }));
  const half = f.half && f.from === f.to;
  const days = f.to < f.from ? 0 : half ? 0.5 : workDays(f.from, f.to, holidays);
  const clash = leave.some((l) => l.user === access.me.id && ['pending', 'approved'].includes(l.status) && l.from <= f.to && f.from <= l.to);
  const limit = LEAVE_TYPES[f.type].limit;
  const problem = days <= 0 ? t('hr.leave.noDays') : clash ? t('hr.leave.clash') : f.type === 'annual' && days > bal.left ? t('hr.leave.overBalance', { left: bal.left }) : limit && days > limit ? t('hr.leave.overLimit', { limit }) : null;
  const save = () => {
    if (problem) return;
    act.requestLeave({ type: f.type, from: f.from, to: f.to, half, days, reason: f.reason.trim() });
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={520} title={t('hr.requestLeave')} subtitle={t('hr.leave.balanceLine', { left: bal.left, total: bal.total })} footer={<Btn disabled={!!problem} onClick={save}>{t('hr.leave.send')}</Btn>}>
      <div className="space-y-3">
        <Field label={t('hr.leave.type')}>
          <select value={f.type} onChange={set('type')} className={inputCls} aria-label={t('hr.leave.type')}>
            {Object.keys(LEAVE_TYPES).map((k) => (
              <option key={k} value={k}>
                {t(`hr.leaveType.${k}`)}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('hr.leave.from')}>
            <input type="date" value={f.from} onChange={set('from')} className={inputCls} aria-label={t('hr.leave.from')} />
          </Field>
          <Field label={t('hr.leave.to')}>
            <input type="date" value={f.to} min={f.from} onChange={set('to')} className={inputCls} aria-label={t('hr.leave.to')} />
          </Field>
        </div>
        {f.from === f.to && (
          <label className="flex items-center gap-2 text-[12.5px] text-ink-2">
            <input type="checkbox" checked={f.half} onChange={(e) => setF((s) => ({ ...s, half: e.target.checked }))} />
            {t('hr.leave.half')}
          </label>
        )}
        <Field label={t('hr.leave.reason')}>
          <textarea rows={3} value={f.reason} onChange={set('reason')} className={`${inputCls} !h-auto py-2.5`} aria-label={t('hr.leave.reason')} />
        </Field>
        <p className={`rounded-xl px-3 py-2 text-[12.5px] ${problem ? 'bg-[#fdecea] text-[#b3261e]' : 'bg-soft text-ink-2'}`}>{problem || t('hr.leave.counted', { days })}</p>
      </div>
    </Modal>
  );
}
