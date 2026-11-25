// Integrations: every module's connections in one place (the CRM contributes its messaging channels).
import { Plug } from 'lucide-react';
import { useI18n } from '../../../platform/i18n';
import { slotItems } from '../../../platform/registry';
import { useAccess } from '../../../platform/store';
import { Empty, PageHeader } from '../../../ui/ui';

export default function Integrations({ onNavigate }) {
  const { t } = useI18n();
  const access = useAccess();
  const items = slotItems('admin.integrations').filter((i) => !i.perm || access.can(i.module, i.perm[0], i.perm[1] || 'view'));
  return (
    <div>
      {items.length === 0 ? (
        <div className="px-4 pt-[26px] sm:px-6">
          <PageHeader eyebrow={t('adminIntegrations.eyebrow')} title={t('adminIntegrations.title')} subtitle={t('adminIntegrations.subtitle')} />
          <div className="mt-6">
            <Empty icon={Plug} title={t('adminIntegrations.emptyTitle')} text={t('adminIntegrations.emptyText')} />
          </div>
        </div>
      ) : (
        items.map((i) => <i.component key={`${i.module}-${i.id}`} onNavigate={onNavigate} />)
      )}
    </div>
  );
}
