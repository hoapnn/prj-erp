import { Building2, Lock } from 'lucide-react';
import { useRef, useState } from 'react';
import { useAdminCan, useDirectory } from '../components/common';
import ModuleCard, { LOCKED } from '../components/modules/ModuleCard';
import { seatTone, useSeats } from '../components/modules/seats';
import { Btn, Card, Modal, PageHeader, Pill, Reveal } from '../../../ui/ui';
import { useI18n } from '../../../platform/i18n';
import { useStore, useUi } from '../../../platform/store';

export default function AdminModules({ onNavigate }) {
  const { t, fmt } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const { modules, org } = useDirectory();
  const seats = useSeats();
  const can = useAdminCan();
  const canManage = can('modules', 'manage');
  const canSeeUsers = can('users', 'view');
  const [confirm, setConfirm] = useState(null); // module waiting for "turn off" confirmation
  const enabled = modules.filter((m) => m.enabled).length;
  const name = (m) => t(`admin.modules.${m.id}`);

  const setEnabled = (m, on) => {
    if (!canManage || LOCKED.has(m.id) || !!m.enabled === on) return;
    dispatch({ type: 'erp/module.update', id: m.id, patch: { enabled: on } });
    toast(t(on ? 'adminModules.toastOn' : 'adminModules.toastOff', { module: name(m) }));
  };
  const onToggle = (m, on) => (on ? setEnabled(m, true) : setConfirm(m));
  const onSeats = (m, n) => {
    if (!canManage) return;
    dispatch({ type: 'erp/module.update', id: m.id, patch: { seats: n } });
    toast(t('adminModules.seats.saved', { module: name(m), n: fmt.number(n) }));
  };

  // keep the last module so the dialog's text doesn't blank out while it animates away
  const lastConfirm = useRef(null);
  if (confirm) lastConfirm.current = confirm;
  const shown = confirm || lastConfirm.current;
  const pendingUsers = shown ? seats.by[shown.id]?.used || 0 : 0;

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('admin.eyebrow')} title={t('adminModules.title')} subtitle={t('adminModules.subtitle', { enabled, total: modules.length })} />

      {!canManage && (
        <Reveal i={1}>
          <p className="flex items-center gap-2 rounded-2xl bg-[#eef0ef] px-4 py-3 text-[12.5px] font-medium text-ink-2">
            <Lock size={14} className="shrink-0 text-ink-3" /> {t('admin.readOnly')}
          </p>
        </Reveal>
      )}

      <Reveal i={1}>
        <Card className="flex flex-wrap items-center gap-x-8 gap-y-4 p-5">
          <div className="flex min-w-0 flex-1 basis-[260px] items-center gap-3.5">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-b from-brand-600 to-brand-800 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.2)]">
              <Building2 size={22} />
            </span>
            <div className="min-w-0">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-4">{t('adminModules.plan.title')}</p>
              <p className="flex flex-wrap items-center gap-2 text-[18px] font-bold tracking-[-0.02em] text-ink">
                {org.name} <Pill tone="green">{t('adminModules.plan.planName', { plan: org.plan })}</Pill>
              </p>
            </div>
          </div>
          <dl className="grid flex-[2] basis-[420px] grid-cols-3 gap-3">
            {[
              [t('adminModules.plan.domain'), org.domain],
              [t('adminModules.plan.modules'), `${enabled}/${modules.length}`],
              [t('adminModules.plan.seats'), t('adminModules.plan.seatsValue', { used: fmt.number(seats.totals.used), total: fmt.number(seats.totals.total) })],
            ].map(([k, v], i) => (
              <div key={k} className="min-w-0 rounded-2xl bg-white/70 px-3.5 py-2.5 ring-1 ring-black/[.04]">
                <dt className="truncate text-[11.5px] font-medium text-ink-4">{k}</dt>
                <dd className="mt-0.5 text-[15px] font-bold tracking-[-0.01em] text-ink tabular-nums">
                  <span className="block truncate" title={v}>{v}</span>
                  {i === 2 && (
                  <div className="mt-1.5 h-[5px] overflow-hidden rounded-full bg-[#e6eae8]">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, seats.totals.pct)}%`, background: seatTone({ near: seats.totals.pct >= 90, over: seats.totals.pct > 100 }) }} />
                  </div>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      </Reveal>

      <Reveal i={2} className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
        {modules.map((m) => (
          <ModuleCard key={m.id} module={m} stats={seats.by[m.id]} canManage={canManage} canSeeUsers={canSeeUsers} onToggle={onToggle} onSeats={onSeats} onPeople={() => onNavigate('admin-users', { module: m.id })} />
        ))}
      </Reveal>

      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={shown ? t('adminModules.confirmOff.title', { module: name(shown) }) : ''}
        width={440}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setConfirm(null)}>
              {t('adminModules.confirmOff.cancel')}
            </Btn>
            <Btn
              onClick={() => {
                setEnabled(confirm, false);
                setConfirm(null);
              }}
            >
              {t('adminModules.confirmOff.confirm')}
            </Btn>
          </>
        }
      >
        <p className="text-[13px] leading-relaxed text-ink-3">{shown ? t('adminModules.confirmOff.text', { count: pendingUsers, module: name(shown) }) : ''}</p>
      </Modal>
    </div>
  );
}
