// Licence files for on-premise installations (DB plan 1.2.1): customer, modules and seats, expiry, the server it
// is bound to. Issue, renew, revoke, download the signed file the installation reads at start-up.
import { Download, FileKey2, RefreshCw, XCircle } from 'lucide-react';
import { useState } from 'react';
import { dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useUi, useVvs } from '../../../platform/store';
import { Btn, Card, PageHeader, Reveal } from '../../../ui/ui';
import { LicenceModal } from '../components/Modals';
import { ModuleChip, Tag, download, emptyCls } from '../components/parts';
import { usePortal } from '../store';

export default function Licences() {
  const { t } = useI18n();
  const { vvs, dispatch, access } = useVvs();
  const { toast } = useUi();
  const licences = usePortal((s) => s.licences);
  const patchLicence = usePortal((s) => s.patchLicence);
  const [modal, setModal] = useState(null); // { renew? }
  const can = access.can('portal', 'licences', 'create');
  const file = (l) => JSON.stringify({ format: 'vvs-licence/1', number: l.number, customer: l.customer, modules: l.modules, issuedAt: l.issuedAt, expires: l.expires, hardware: l.hardware || null, signature: l.key }, null, 2);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('portal.eyebrow')} title={t('portal.lic.title')} subtitle={t('portal.lic.subtitle')} actions={can && <Btn icon={FileKey2} onClick={() => setModal({})}>{t('portal.lic.newTitle')}</Btn>} />
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-2">
        {licences.length === 0 && <p className={emptyCls}>{t('portal.lic.none')}</p>}
        {licences.map((l) => {
          const left = dayDiff(l.expires, vvs.asOf);
          const tone = l.status === 'revoked' ? 'grey' : left < 0 ? 'red' : left <= 45 ? 'amber' : 'green';
          return (
            <Card key={l.id} className="p-5" data-licence={l.number}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-ink-4">{l.number}</p>
                  <p className="text-[16px] font-bold text-ink">{l.customer}</p>
                  <p className="text-[12px] text-ink-4">{l.contact || '—'} · {l.hardware || t('portal.lic.anyHost')}</p>
                </div>
                <Tag tone={tone}>{l.status === 'revoked' ? t('portal.lic.revoked') : left < 0 ? t('portal.lic.expired') : t('portal.lic.until', { date: fmtDay(l.expires), count: left })}</Tag>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {Object.entries(l.modules).map(([m, n]) => <span key={m} className="flex items-center gap-1.5 rounded-lg bg-soft px-2 py-1 text-[12px] font-semibold text-ink-2"><ModuleChip id={m} size={18} /> {t(`portal.moduleName.${m}`)} · {n}</span>)}
              </div>
              <p className="mt-3 truncate font-mono text-[11px] text-ink-4" title={l.key}>{l.key}</p>
              {l.renewals?.length > 0 && <p className="mt-1 text-[11.5px] text-ink-4">{t('portal.lic.renewals', { count: l.renewals.length })}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Btn variant="soft" icon={Download} onClick={() => (download(`${l.number}.lic`, file(l), 'application/json'), toast(t('portal.lic.downloaded', { number: l.number })))}>{t('portal.lic.download')}</Btn>
                {can && l.status !== 'revoked' && <Btn variant="soft" icon={RefreshCw} onClick={() => setModal({ renew: l })}>{t('portal.lic.renew')}</Btn>}
                {can && l.status !== 'revoked' && (
                  <Btn variant="ghost" icon={XCircle} onClick={() => {
                    patchLicence(l.id, { status: 'revoked' });
                    dispatch({ type: 'vvs/audit.add', entry: { actor: access.real.id, tenant: 'vvs', action: 'licence.revoked', target: l.number, meta: l.customer } });
                    toast(t('portal.lic.revokedToast', { number: l.number }));
                  }}>{t('portal.lic.revoke')}</Btn>
                )}
              </div>
            </Card>
          );
        })}
      </Reveal>
      <LicenceModal open={!!modal} renew={modal?.renew} onClose={() => setModal(null)} />
    </div>
  );
}
