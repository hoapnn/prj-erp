// Convert, disqualify and delete dialogs of the lead record
import { useEffect, useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { TODAY_ISO, addDays, moneyCurrency } from '../../../../platform/format';
import { Btn, Field, Modal, Toggle, inputCls } from '../../../../ui/ui';
import { DISQUALIFY_REASONS } from '../../data/leads';

export function ConvertModal({ open, onClose, lead, canDeal, reps, onConvert }) {
  const { t } = useI18n();
  const [f, setF] = useState({ deal: true, name: '', value: '', close: addDays(TODAY_ISO, 30), owner: '' });
  useEffect(() => {
    if (open && lead) setF({ deal: canDeal, name: '', value: '', close: addDays(TODAY_ISO, 30), owner: lead.owner });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lead) return null;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const withDeal = canDeal && f.deal;
  const valid = !withDeal || (f.name.trim() && Number(f.value) > 0 && f.close);
  const submit = (e) => {
    e?.preventDefault();
    if (!valid) return;
    onConvert(withDeal ? { name: f.name.trim(), value: Number(f.value), close: f.close, owner: f.owner || lead.owner } : null);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('crmLeads.rec.convertTitle', { name: lead.name })}
      subtitle={t('crmLeads.rec.convertSub', { company: lead.company })}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('crmLeads.rec.cancel')}
          </Btn>
          <Btn onClick={submit} disabled={!valid}>
            {t('crmLeads.rec.convert')}
          </Btn>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3.5">
        {canDeal ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-3 shadow-chip">
            <span className="text-[13px] font-semibold text-ink">{t('crmLeads.rec.createDeal')}</span>
            <Toggle checked={f.deal} onChange={(v) => setF((s) => ({ ...s, deal: v }))} label={t('crmLeads.rec.createDeal')} />
          </div>
        ) : (
          <p className="rounded-xl bg-[#fdf3dc] px-3.5 py-2.5 text-[12.5px] text-[#8a560c]">{t('crmLeads.rec.noDealPerm')}</p>
        )}
        {withDeal && (
          <>
            <Field label={t('crmLeads.rec.dealName')}>
              <input autoFocus className={inputCls} value={f.name} onChange={set('name')} placeholder={`${lead.company} · …`} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t('crmLeads.rec.dealValue', { unit: moneyCurrency() === 'VND' ? 'M ₫' : '$K' })}>
                <input className={inputCls} inputMode="decimal" type="number" min="0" step="0.1" value={f.value} onChange={set('value')} placeholder="25" />
              </Field>
              <Field label={t('crmLeads.rec.dealClose')}>
                <input className={inputCls} type="date" value={f.close} onChange={set('close')} />
              </Field>
            </div>
            <Field label={t('crmLeads.rec.dealOwner')}>
              <select className={inputCls} value={f.owner} onChange={set('owner')}>
                {reps.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function DisqualifyModal({ open, onClose, lead, onDisqualify }) {
  const { t } = useI18n();
  const [reason, setReason] = useState('budget');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (open) {
      setReason('budget');
      setNote('');
    }
  }, [open]);
  if (!lead) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('crmLeads.rec.disqTitle', { name: lead.name })}
      subtitle={t('crmLeads.rec.disqSub')}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('crmLeads.rec.cancel')}
          </Btn>
          <Btn variant="dark" className="!h-[42px]" onClick={() => onDisqualify({ reason, note: note.trim() })}>
            {t('crmLeads.rec.disqualify')}
          </Btn>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label={t('crmLeads.rec.disqReason')}>
          <select className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}>
            {DISQUALIFY_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(`crmLeads.reason.${r}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('crmLeads.rec.disqNote')}>
          <textarea className={`${inputCls} !h-auto py-2.5`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export function DeleteModal({ open, onClose, lead, blocked, onDelete }) {
  const { t } = useI18n();
  if (!lead) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('crmLeads.rec.deleteTitle', { name: lead.name })}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>
            {t('crmLeads.rec.cancel')}
          </Btn>
          <Btn disabled={blocked} onClick={onDelete} className="!from-[#d64545] !to-[#b93434] !shadow-none">
            {t('crmLeads.rec.delete')}
          </Btn>
        </>
      }
    >
      {blocked ? <p className="rounded-xl bg-[#fdf3dc] px-3.5 py-2.5 text-[12.5px] text-[#8a560c]">{t('crmLeads.rec.deleteBlocked')}</p> : <p className="text-[13px] text-ink-3">{t('crmLeads.rec.deleteSub')}</p>}
    </Modal>
  );
}
