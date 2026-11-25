import { Lock } from 'lucide-react';
import { useAdminCan, useDirectory } from '../components/common';
import { IpSection, MfaSection, PasswordSection, SessionSection, SsoSection } from '../components/security/sections';
import { PageHeader, Reveal } from '../../../ui/ui';
import { useI18n } from '../../../platform/i18n';
import { useStore } from '../../../platform/store';

export default function AdminSecurity({ onNavigate }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { security, org } = useDirectory();
  const can = useAdminCan();
  const ro = !can('security', 'manage');
  // one top-level key per call, always the whole sub-object (the reducer merges at the top level only)
  const save = (key, value) => {
    if (ro) return;
    dispatch({ type: 'erp/security.update', patch: { [key]: value } });
  };

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('admin.eyebrow')} title={t('adminSecurity.title')} subtitle={t('adminSecurity.subtitle', { org: org.name })} />
      {ro && (
        <Reveal i={1}>
          <p className="flex items-center gap-2 rounded-2xl bg-[#eef0ef] px-4 py-3 text-[12.5px] font-medium text-ink-2">
            <Lock size={14} className="shrink-0 text-ink-3" /> {t('admin.readOnly')}
          </p>
        </Reveal>
      )}
      <Reveal i={1}>
        <SsoSection sso={security.sso || {}} ro={ro} save={save} />
      </Reveal>
      <Reveal i={2}>
        <MfaSection mfa={security.mfa || {}} ro={ro} save={save} onNavigate={onNavigate} />
      </Reveal>
      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal i={3} className="min-w-0">
          <PasswordSection password={security.password || {}} ro={ro} save={save} />
        </Reveal>
        <Reveal i={4} className="min-w-0">
          <SessionSection session={security.session || {}} ro={ro} save={save} />
        </Reveal>
      </div>
      <Reveal i={5}>
        <IpSection ip={security.ip || { enabled: false, ranges: [] }} ro={ro} save={save} />
      </Reveal>
    </div>
  );
}
