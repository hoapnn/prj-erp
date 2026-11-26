// Create or edit a project: client from the shared directory, a CRM deal, the manager, dates, budget and team.
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TODAY_ISO, addDays } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useMasterData } from '../../../platform/store';
import { Avatar, Btn, Field, Modal, cx, inputCls } from '../../../ui/ui';
import { useProj, useProjectActions } from '../store';
import { usePeople } from './parts';

const codeFrom = (name) =>
  String(name || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 4) || 'PRJ';

export default function ProjectModal({ open, onClose, project, fromDeal, onSaved }) {
  const { t } = useI18n();
  const md = useMasterData();
  const act = useProjectActions();
  const people = usePeople();
  const deals = useProj((s) => s.links.deals);
  const settings = useProj((s) => s.settings);
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  const [add, setAdd] = useState('');
  useEffect(() => {
    if (!open) return;
    const d = fromDeal && deals.find((x) => x.id === fromDeal);
    if (project) setF({ ...project, budget: String(project.budget || ''), members: project.members.map((m) => ({ ...m, rate: m.rate == null ? '' : String(m.rate) })) });
    else {
      const client = d && md.partnerByName(d.company);
      setF({ name: d ? `${d.company} · ${d.name}` : '', code: d ? codeFrom(d.company) : '', client: client?.id || '', deal: d?.id || '', manager: '', start: TODAY_ISO, end: addDays(TODAY_ISO, 42), budget: '', description: '', members: [] });
    }
    setErr('');
    setAdd('');
  }, [open, project?.id, fromDeal]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const customers = md.partners.filter((p) => p.roles?.includes('customer')).sort((a, b) => a.name.localeCompare(b.name));
  const dealOptions = [...deals].sort((a, b) => (a.stage === 'won') === (b.stage === 'won') ? a.company.localeCompare(b.company) : a.stage === 'won' ? -1 : 1);
  const member = (id) => people.find((p) => p.id === id);
  const save = () => {
    const r = act.saveProject(f, project?.id);
    if (r.error) return setErr(t(r.error === 'code' ? 'projects.project.codeTaken' : r.error === 'dates' ? 'projects.project.dates' : 'projects.project.incomplete'));
    onSaved?.(r.project);
    onClose();
  };
  const fromDealObj = fromDeal && deals.find((x) => x.id === fromDeal);
  return (
    <Modal open={open} onClose={onClose} width={720} title={project ? t('projects.project.edit', { number: project.number }) : t('projects.project.new')} subtitle={fromDealObj ? t('projects.project.fromDeal', { name: `${fromDealObj.company} · ${fromDealObj.name}` }) : undefined} footer={<>{err && <p className="mr-auto text-[12.5px] font-semibold text-red-600">{err}</p>}<Btn variant="soft" onClick={onClose}>{t('projects.cancel')}</Btn><Btn onClick={save}>{t('projects.save')}</Btn></>}>
      <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
        <Field label={t('projects.project.name')}>
          <input value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value, code: project || s.codeTouched ? s.code : codeFrom(e.target.value) }))} className={inputCls} aria-label={t('projects.project.name')} />
        </Field>
        <Field label={t('projects.project.code')} hint={t('projects.project.codeHint')}>
          <input value={f.code} onChange={(e) => setF((s) => ({ ...s, code: e.target.value.toUpperCase(), codeTouched: true }))} maxLength={6} className={cx(inputCls, 'uppercase')} aria-label={t('projects.project.code')} />
        </Field>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label={t('projects.project.client')}>
          <select value={f.client || ''} onChange={set('client')} className={inputCls} aria-label={t('projects.project.client')}>
            <option value="">{t('projects.project.internal')}</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label={t('projects.project.deal')}>
          <select
            value={f.deal || ''}
            onChange={(e) => {
              const d = deals.find((x) => x.id === e.target.value);
              const c = d && md.partnerByName(d.company);
              setF((s) => ({ ...s, deal: e.target.value, client: c ? c.id : s.client }));
            }}
            className={inputCls}
            aria-label={t('projects.project.deal')}
          >
            <option value="">{t('projects.project.noDeal')}</option>
            {dealOptions.map((d) => <option key={d.id} value={d.id}>{d.company} · {d.name}{d.stage === 'won' ? ' ✓' : ''}</option>)}
          </select>
        </Field>
        <Field label={t('projects.project.manager')}>
          <select value={f.manager || ''} onChange={set('manager')} className={inputCls} aria-label={t('projects.project.manager')}>
            <option value="">{t('projects.none')}</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label={t('projects.project.budget', { currency: md.business.currency })}>
          <input type="number" min="0" step="any" value={f.budget} onChange={set('budget')} className={inputCls} aria-label={t('projects.project.budget', { currency: md.business.currency })} />
        </Field>
        <Field label={t('projects.project.start')}>
          <input type="date" value={f.start} onChange={set('start')} className={inputCls} aria-label={t('projects.project.start')} />
        </Field>
        <Field label={t('projects.project.end')}>
          <input type="date" value={f.end} onChange={set('end')} className={inputCls} aria-label={t('projects.project.end')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label={t('projects.project.description')}>
            <textarea value={f.description} onChange={set('description')} rows={2} className={cx(inputCls, '!h-auto py-2.5')} aria-label={t('projects.project.description')} />
          </Field>
        </div>
      </div>
      <p className="mb-2 mt-5 text-[12px] font-semibold text-ink-2">{t('projects.project.team')}</p>
      <div className="space-y-2">
        {f.members.map((m) => {
          const u = member(m.user);
          return (
            <div key={m.user} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-black/[.04]">
              <Avatar name={u?.name || m.user} size={26} />
              <span className="min-w-[110px] flex-1 truncate text-[12.5px] font-semibold text-ink">{u?.name || m.user}<span className="block truncate text-[11px] font-normal text-ink-4">{u?.title}</span></span>
              <input type="number" min="0" step="any" value={m.rate} placeholder={t('projects.project.rateHint', { rate: settings.defaultRate })} onChange={(e) => setF((s) => ({ ...s, members: s.members.map((x) => (x.user === m.user ? { ...x, rate: e.target.value } : x)) }))} aria-label={`${t('projects.project.rate')} ${u?.name || m.user}`} className={cx(inputCls, '!h-9 w-[92px] shrink-0 sm:w-[170px]')} />
              <button type="button" onClick={() => setF((s) => ({ ...s, members: s.members.filter((x) => x.user !== m.user) }))} className="grid h-9 w-9 place-items-center rounded-xl text-ink-3 hover:bg-black/5" aria-label={t('projects.project.removeMember', { name: u?.name || m.user })}>
                <Trash2 size={15} />
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2">
        <select value={add} onChange={(e) => setAdd(e.target.value)} className={cx(inputCls, '!h-10')} aria-label={t('projects.project.addMember')}>
          <option value="">{t('projects.project.addMember')}…</option>
          {people.filter((p) => !f.members.some((m) => m.user === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.title}</option>)}
        </select>
        <Btn variant="soft" icon={Plus} disabled={!add} onClick={() => (setF((s) => ({ ...s, members: [...s.members, { user: add, rate: '' }] })), setAdd(''))}>{t('projects.project.addMember')}</Btn>
      </div>
    </Modal>
  );
}
