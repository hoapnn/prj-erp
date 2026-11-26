// Assets settings: capitalisation threshold (fixed asset vs tool), reminder windows (warranty, maintenance, people
// leaving), the asset keeper who receives reminders, locations, selling departments (641x vs 642x), categories.
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '../../../platform/i18n';
import { useAccess } from '../../../platform/store';
import { Btn, Card, CardTitle, Field, PageHeader, Reveal, cx, inputCls } from '../../../ui/ui';
import { CategoryModal } from '../components/Modals';
import { tableWrap, td, th, useDirectory, useMoney } from '../components/parts';
import { useAssetActions, useAssetsStore } from '../store';

export default function Settings() {
  const { t } = useI18n();
  const access = useAccess();
  const money = useMoney();
  const dir = useDirectory();
  const act = useAssetActions();
  const settings = useAssetsStore((s) => s.settings);
  const categories = useAssetsStore((s) => s.categories);
  const assets = useAssetsStore((s) => s.assets);
  const subs = useAssetsStore((s) => s.subs);
  const [f, setF] = useState({});
  const [cat, setCat] = useState(null); // {} | { category }
  const [err, setErr] = useState('');
  useEffect(() => setF({ threshold: settings.threshold, warrantyDays: settings.warrantyDays, maintDays: settings.maintDays, leaverDays: settings.leaverDays, keeper: settings.keeper || '', locations: (settings.locations || []).join('\n'), sellingDepts: settings.sellingDepts || [] }), [settings]);
  const manage = access.can('assets', 'settings', 'manage');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = () => act.saveSettings({ ...f, locations: String(f.locations || '').split('\n'), keeper: f.keeper || null });
  const used = (id) => assets.filter((a) => a.category === id).length + subs.filter((s) => s.category === id).length;
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('assets.name')} title={t('assets.set.title')} subtitle={t('assets.set.subtitle')} actions={manage && <Btn onClick={save}>{t('assets.save')}</Btn>} />
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <CardTitle title={t('assets.set.rules')} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label={t('assets.set.threshold', { cur: money.cur })} hint={t('assets.set.thresholdHint')}><input type="number" min="0" disabled={!manage} value={f.threshold ?? ''} onChange={set('threshold')} className={inputCls} aria-label={t('assets.set.threshold', { cur: money.cur })} /></Field>
            <Field label={t('assets.set.keeper')} hint={t('assets.set.keeperHint')}>
              <select disabled={!manage} value={f.keeper ?? ''} onChange={set('keeper')} className={inputCls} aria-label={t('assets.set.keeper')}>
                <option value="">{t('assets.set.firstManager')}</option>
                {dir.people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </Field>
            <Field label={t('assets.set.warrantyDays')}><input type="number" min="0" disabled={!manage} value={f.warrantyDays ?? ''} onChange={set('warrantyDays')} className={inputCls} aria-label={t('assets.set.warrantyDays')} /></Field>
            <Field label={t('assets.set.maintDays')}><input type="number" min="0" disabled={!manage} value={f.maintDays ?? ''} onChange={set('maintDays')} className={inputCls} aria-label={t('assets.set.maintDays')} /></Field>
            <Field label={t('assets.set.leaverDays')} hint={t('assets.set.leaverHint')}><input type="number" min="0" disabled={!manage} value={f.leaverDays ?? ''} onChange={set('leaverDays')} className={inputCls} aria-label={t('assets.set.leaverDays')} /></Field>
          </div>
        </Card>
        <Card className="p-5">
          <CardTitle title={t('assets.set.places')} />
          <Field label={t('assets.set.locations')} hint={t('assets.set.locationsHint')}><textarea rows={4} disabled={!manage} value={f.locations ?? ''} onChange={set('locations')} className={cx(inputCls, 'h-auto py-2.5')} aria-label={t('assets.set.locations')} /></Field>
          <p className="mb-1.5 mt-3 text-[12px] font-semibold text-ink-2">{t('assets.set.selling')}</p>
          <div className="flex flex-wrap gap-1.5">
            {dir.departments.filter((d) => !d.parent || dir.departments.find((x) => x.id === d.parent && !x.parent)).map((d) => {
              const on = (f.sellingDepts || []).includes(d.id);
              return <button key={d.id} type="button" disabled={!manage} aria-pressed={on} onClick={() => setF((x) => ({ ...x, sellingDepts: on ? x.sellingDepts.filter((y) => y !== d.id) : [...(x.sellingDepts || []), d.id] }))} className={cx('rounded-full px-3 py-1.5 text-[12px] font-semibold shadow-chip', on ? 'bg-brand-600 text-white' : 'bg-white text-ink-2')}>{d.name}</button>;
            })}
          </div>
          <p className="mt-2 text-[11.5px] text-ink-4">{t('assets.set.sellingHint')}</p>
        </Card>
      </Reveal>
      <Reveal i={2} className="mt-4">
        <Card className="p-5">
          <CardTitle title={t('assets.set.categories')} subtitle={t('assets.set.categoriesSub')} right={manage && <Btn variant="soft" icon={Plus} onClick={() => setCat({})}>{t('assets.cat.new')}</Btn>} />
          {err && <p className="mt-2 text-[12.5px] font-semibold text-[#c83e3e]" role="alert">{err}</p>}
          <div className={cx(tableWrap, 'mt-3')}>
            <table className="w-full min-w-[620px] text-left text-[12.5px]" data-table="categories">
              <thead><tr>{['code', 'name', 'kind', 'account', 'months', 'used'].map((k) => <th key={k} className={th}>{t(`assets.set.col.${k}`)}</th>)}<th className={th} /></tr></thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id} className="border-t border-black/[.05] bg-white/60" data-category={c.code}>
                    <td className={cx(td, 'font-bold')}>{c.code}</td>
                    <td className={td}>{c.name}</td>
                    <td className={cx(td, 'text-ink-3')}>{t(`assets.kind.${c.kind}`)}</td>
                    <td className={cx(td, 'tabular-nums')}>{c.account}</td>
                    <td className={cx(td, 'tabular-nums')}>{c.months}</td>
                    <td className={cx(td, 'tabular-nums')}>{used(c.id)}</td>
                    <td className={cx(td, 'text-right')}>
                      {manage && (
                        <span className="inline-flex gap-1">
                          <button type="button" onClick={() => setCat({ category: c })} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label={t('assets.cat.editNo', { code: c.code })}><Pencil size={14} /></button>
                          <button type="button" onClick={() => { const r = act.removeCategory(c.id); setErr(r.error ? t('assets.err.used') : ''); }} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label={t('assets.cat.deleteNo', { code: c.code })}><Trash2 size={14} /></button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </Reveal>
      <CategoryModal open={!!cat} onClose={() => setCat(null)} category={cat?.category} />
    </div>
  );
}
