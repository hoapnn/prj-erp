// Chart of accounts on the server (TT99 by default for new tenants; TT200/TT133 kept for old data).
// Accounts are never deleted: a detail account is added under a parent, an account is stopped (not used any more) or resumed.
import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented, inputCls } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useDebounced, useLoad, useMasterApi } from '../master/kit';
import './messages';

export default function Accounts() {
  const api = useMasterApi();
  return api ? <AccountsPage api={api} /> : <NeedsServer />;
}

function AccountsPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const [q, setQ] = useState('');
  const [show, setShow] = useState('active');
  const [form, setForm] = useState(null); // { parent }
  const dq = useDebounced(q);
  const list = useLoad(() => api.get(`/finance/accounts${dq ? `?q=${encodeURIComponent(dq)}` : ''}`), [api, dq]);
  const all = list.data?.accounts || [];
  const rows = useMemo(() => all.filter((a) => (show === 'all' ? true : show === 'active' ? a.active : !a.active)), [all, show]);
  const map = list.data?.postingMap || {};
  const toggle = (a) => act(async () => (await api.patch(`/finance/accounts/${a.code}`, { active: !a.active }), list.reload()), a.active ? t('books.accounts.stoppedOk') : t('books.accounts.resumedOk'));
  const save = (v) => act(async () => (await api.post('/finance/accounts', { parentCode: form.parent.code, code: String(v.code).trim(), name: v.name, nameEn: v.nameEn || undefined }, crypto.randomUUID()), list.reload(), true), t('books.accounts.created'));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.accounts.title')} subtitle={t('books.accounts.subtitle', { chart: (list.data?.chart || '').toUpperCase() })} />
      <Reveal className="mt-5 space-y-3">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('books.accounts.search')} aria-label={t('books.accounts.search')} className={`${inputCls} pl-9`} />
        </div>
        <Segmented value={show} onChange={setShow} options={[{ value: 'active', label: t('books.accounts.onlyActive') }, { value: 'stopped', label: t('books.accounts.stopped') }, { value: 'all', label: t('books.accounts.all') }]} />
      </Reveal>
      <LoadError error={list.error} onRetry={list.reload} />
      <Reveal i={1} className="mt-4">
        <Card className="p-4">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-ink-4">{t('books.accounts.mapping')}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-ink-3">
            {Object.entries(map).map(([role, code]) => (
              <span key={role}>{t(`books.accounts.role.${role}`)}: <b className="text-ink">{code}</b></span>
            ))}
          </div>
        </Card>
      </Reveal>
      <Reveal i={2} className="mt-4 space-y-1.5">
        {!list.loading && !list.error && rows.length === 0 && <Empty icon={Search} title={t('books.accounts.empty')} text="" />}
        {rows.map((a) => (
          <Card key={a.code} className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5 pr-3.5 ${a.active ? '' : 'opacity-60'}`} style={{ paddingLeft: 14 + (a.level - 1) * 18 }}>
            <span className="w-[64px] shrink-0 text-[13px] font-bold tabular-nums text-ink">{a.code}</span>
            <div className="min-w-[160px] flex-1">
              <p className={`text-[13px] ${a.leaf ? 'text-ink' : 'font-semibold text-ink'}`}>{a.name}</p>
              <p className="text-[11.5px] text-ink-4">{t(`books.accounts.type.${a.type}`)}{a.currency ? ` · ${a.currency}` : ''}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {a.custom && <Pill tone="blue">{t('books.accounts.custom')}</Pill>}
              {a.used && <Pill tone="grey">{t('books.accounts.used')}</Pill>}
              {!a.active && <Pill tone="red">{t('books.accounts.stopped')}</Pill>}
            </div>
            <div className="flex gap-1.5">
              {!a.used && a.type !== 'summary' && <Btn variant="soft" icon={Plus} onClick={() => setForm({ parent: a })} aria-label={t('books.accounts.new')} title={t('books.accounts.new')}>{''}</Btn>}
              <Btn variant="ghost" onClick={() => toggle(a)}>{a.active ? t('books.accounts.stop') : t('books.accounts.resume')}</Btn>
            </div>
          </Card>
        ))}
      </Reveal>
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        title={t('books.accounts.new')}
        subtitle={form ? `${t('books.accounts.parent')}: ${form.parent.code} · ${form.parent.name}` : ''}
        fields={[
          { key: 'code', label: t('books.accounts.code'), required: true, hint: t('books.accounts.codeHint') },
          { key: 'name', label: t('books.accounts.name'), required: true },
          { key: 'nameEn', label: t('books.accounts.nameEn') },
        ]}
        initial={{ code: form?.parent.code }}
        onSubmit={save}
      />
    </div>
  );
}
