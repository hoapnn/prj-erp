// Legal entities and branches: list, add, stop / resume. The default entity and the head office cannot be stopped.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import './kit';

export default function Org() {
  const api = useMasterApi();
  return api ? <OrgPage api={api} /> : <NeedsServer />;
}

const addrText = (a) => [a?.line, a?.district, a?.province].filter(Boolean).join(', ');

function OrgPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const org = useLoad(() => api.get('/finance/org'), [api]);
  const [entityForm, setEntityForm] = useState(false);
  const [branchForm, setBranchForm] = useState(false);
  const entities = org.data?.legalEntities || [];
  const branches = org.data?.branches || [];
  const setActive = (kind, row) => act(async () => (await api.patch(`/finance/${kind}/${row.id}`, { active: !row.active }), org.reload()), t('books.org.saved'));
  const addressFields = [
    { key: 'line', label: t('books.org.line') },
    { key: 'district', label: t('books.org.district') },
    { key: 'province', label: t('books.org.province') },
  ];
  const address = (v) => Object.fromEntries(['line', 'district', 'province'].filter((k) => v[k]).map((k) => [k, v[k]]));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.org.title')} subtitle={t('books.org.subtitle')} />
      <LoadError error={org.error} onRetry={org.reload} />
      <Reveal i={1} className="mt-5">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-[14px] font-bold text-ink">{t('books.org.entities')}</h2><Btn variant="soft" icon={Plus} onClick={() => setEntityForm(true)}>{t('books.org.addEntity')}</Btn></div>
        <div className="space-y-1.5">
          {entities.map((e) => (
            <Card key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 p-3" data-entity={e.code}>
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{e.name} <span className="font-normal text-ink-4">· {e.code}{e.tax_code ? ` · ${e.tax_code}` : ''}</span></p>
                <p className="text-[11.5px] text-ink-4">{addrText(e.address)}</p>
              </div>
              <div className="flex gap-1.5">{e.is_default && <Pill tone="blue">{t('books.org.default')}</Pill>}{!e.active && <Pill tone="grey">{t('books.org.stopped')}</Pill>}</div>
              {!e.is_default && <Btn variant="ghost" onClick={() => setActive('legal-entities', e)}>{e.active ? t('books.org.stop') : t('books.org.resume')}</Btn>}
            </Card>
          ))}
        </div>
      </Reveal>
      <Reveal i={2} className="mt-6">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-[14px] font-bold text-ink">{t('books.org.branches')}</h2><Btn variant="soft" icon={Plus} onClick={() => setBranchForm(true)}>{t('books.org.addBranch')}</Btn></div>
        {!org.loading && !org.error && branches.length === 0 && <Empty title={t('books.org.noBranches')} text="" />}
        <div className="space-y-1.5">
          {branches.map((b) => (
            <Card key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 p-3" data-branch={b.code}>
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{b.name} <span className="font-normal text-ink-4">· {b.code}{b.tax_code ? ` · ${b.tax_code}` : ''}</span></p>
                <p className="text-[11.5px] text-ink-4">{entities.find((e) => e.id === b.legal_entity_id)?.name} · {addrText(b.address)}</p>
              </div>
              <div className="flex gap-1.5">{b.is_head && <Pill tone="blue">{t('books.org.head')}</Pill>}{!b.active && <Pill tone="grey">{t('books.org.stopped')}</Pill>}</div>
              {!b.is_head && <Btn variant="ghost" onClick={() => setActive('branches', b)}>{b.active ? t('books.org.stop') : t('books.org.resume')}</Btn>}
            </Card>
          ))}
        </div>
      </Reveal>
      <FormModal
        open={entityForm}
        onClose={() => setEntityForm(false)}
        title={t('books.org.addEntity')}
        fields={[{ key: 'code', label: t('books.org.code'), required: true }, { key: 'name', label: t('books.org.name'), required: true }, { key: 'taxCode', label: t('books.org.taxCode') }, ...addressFields]}
        onSubmit={(v) => act(async () => (await api.post('/finance/legal-entities', { code: v.code.toUpperCase(), name: v.name, ...(v.taxCode ? { taxCode: v.taxCode } : {}), address: address(v) }, crypto.randomUUID()), org.reload(), true), t('books.org.created'))}
      />
      <FormModal
        open={branchForm}
        onClose={() => setBranchForm(false)}
        title={t('books.org.addBranch')}
        fields={[
          { key: 'legalEntityId', label: t('books.org.entity'), type: 'select', options: entities.filter((e) => e.active).map((e) => ({ value: e.id, label: e.name })), default: entities.find((e) => e.is_default)?.id },
          { key: 'code', label: t('books.org.code'), required: true },
          { key: 'name', label: t('books.org.name'), required: true },
          { key: 'taxCode', label: t('books.org.branchTax') },
          ...addressFields,
        ]}
        onSubmit={(v) => act(async () => (await api.post('/finance/branches', { legalEntityId: v.legalEntityId, code: v.code.toUpperCase(), name: v.name, ...(v.taxCode ? { taxCode: v.taxCode } : {}), address: address(v) }, crypto.randomUUID()), org.reload(), true), t('books.org.created'))}
      />
    </div>
  );
}
