// Vạn Vật Số staff with portal access: owner, billing, support. MFA is required for every operator.
import { ShieldAlert, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useState } from 'react';
import { OPERATOR_ROLE_IDS } from '../../../platform/data/vvs';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useUi, useVvs } from '../../../platform/store';
import { Avatar, Btn, Card, CardTitle, PageHeader, Reveal } from '../../../ui/ui';
import { OperatorModal } from '../components/Modals';
import { Tag } from '../components/parts';

export default function Staff() {
  const { t } = useI18n();
  const { vvs, data, dispatch, access } = useVvs();
  const { toast } = useUi();
  const [adding, setAdding] = useState(false);
  const manage = access.can('portal', 'staff', 'manage');
  const owners = vvs.operators.filter((o) => o.role === 'owner').length;
  const user = (id) => data.vvs.users.find((u) => u.id === id);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('portal.eyebrow')} title={t('portal.staff.title')} subtitle={t('portal.staff.subtitle')} actions={manage && <Btn icon={UserPlus} onClick={() => setAdding(true)}>{t('portal.staff.add')}</Btn>} />
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <CardTitle title={t('portal.staff.list')} subtitle={t('portal.staff.listSub', { count: vvs.operators.length })} />
          <ul className="divide-y divide-black/[.05]" data-list="staff">
            {vvs.operators.map((o) => {
              const u = user(o.userId);
              const self = o.userId === access.real.id;
              const lastOwner = o.role === 'owner' && owners === 1;
              return (
                <li key={o.userId} className="flex flex-wrap items-center gap-3 py-3" data-operator={o.userId}>
                  <Avatar name={u?.name || o.userId} size={36} />
                  <span className="min-w-0 flex-1 basis-[160px]">
                    <span className="block truncate text-[13px] font-semibold text-ink">{u?.name || o.userId}{self && <span className="ml-1.5 text-[11px] font-medium text-ink-4">{t('portal.staff.you')}</span>}</span>
                    <span className="block truncate text-[11.5px] text-ink-4">{u?.title} · {t('portal.staff.since', { date: fmtDay(o.since) })}</span>
                  </span>
                  {u?.mfa ? <Tag tone="green"><ShieldCheck size={11} /> MFA</Tag> : <Tag tone="red"><ShieldAlert size={11} /> {t('portal.staff.noMfa')}</Tag>}
                  {manage && !self && !lastOwner ? (
                    <select value={o.role} onChange={(e) => (dispatch({ type: 'vvs/operator.set', userId: o.userId, role: e.target.value }), toast(t('portal.staff.changed', { name: u?.name, role: t(`portal.role.${e.target.value}`) })))} aria-label={`${u?.name} ${t('portal.staff.role')}`} className="h-8 rounded-full bg-white px-3 text-[12px] font-semibold shadow-chip outline-none">
                      {OPERATOR_ROLE_IDS.map((r) => <option key={r} value={r}>{t(`portal.role.${r}`)}</option>)}
                    </select>
                  ) : <Tag tone="blue">{t(`portal.role.${o.role}`)}</Tag>}
                  {manage && !self && !lastOwner && (
                    <button type="button" onClick={() => (dispatch({ type: 'vvs/operator.remove', userId: o.userId }), toast(t('portal.staff.removed', { name: u?.name })))} aria-label={`${t('portal.remove')} ${u?.name}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-soft">
                      <Trash2 size={14} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('portal.staff.roles')} subtitle={t('portal.staff.rolesSub')} />
          <ul className="space-y-3 text-[12.5px]">
            {OPERATOR_ROLE_IDS.map((r) => (
              <li key={r}>
                <p className="font-semibold text-ink">{t(`portal.role.${r}`)}</p>
                <p className="text-ink-3">{t(`portal.roleNote.${r}`)}</p>
              </li>
            ))}
          </ul>
        </Card>
      </Reveal>
      <OperatorModal open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}
