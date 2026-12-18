// The library: folders on the left (a select on phones), documents of the folder and its sub-folders on the right,
// with filters (mine, shared with me, starred, category, status, tag, linked record) and search.
import { ChevronRight, Folder, FolderOpen, FolderPlus, Pencil, Search, Star, Trash2, UploadCloud, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess } from '../../../platform/store';
import { ExportBtn } from '../../../ui/reportKit';
import { Btn, Card, Empty, PageHeader, Reveal, Segmented, cx } from '../../../ui/ui';
import { FolderModal, UploadModal } from '../components/Modals';
import { FileBadge, StatusPill } from '../components/parts';
import '../messages.more';
import { searchDocs } from '../search';
import { CATEGORIES, DOC_STATUS, current, fmtSize, folderPath, folderTree, useDocActions, useDocs, useFolders } from '../store';

function Tree({ folders, value, onPick, counts }) {
  const { t } = useI18n();
  const kids = (id) => folders.filter((f) => (f.parent || null) === id && (id === null || folders.some((x) => x.id === id)));
  const roots = folders.filter((f) => !f.parent || !folders.some((x) => x.id === f.parent));
  const row = (f, depth) => (
    <li key={f.id}>
      <button type="button" onClick={() => onPick(f.id)} data-folder={f.name} aria-current={value === f.id || undefined} className={cx('flex w-full items-center gap-2 rounded-xl py-1.5 pr-2 text-left text-[12.5px] font-semibold transition', value === f.id ? 'bg-white text-ink shadow-chip' : 'text-ink-2 hover:bg-white/60')} style={{ paddingLeft: 8 + depth * 14 }}>
        {value === f.id ? <FolderOpen size={14} className="shrink-0 text-brand-600" /> : <Folder size={14} className="shrink-0 text-ink-4" />}
        <span className="min-w-0 flex-1 truncate">{f.name}</span>
        <span className="text-[11px] font-semibold tabular-nums text-ink-4">{counts[f.id] || ''}</span>
      </button>
      {kids(f.id).length > 0 && <ul>{kids(f.id).map((k) => row(k, depth + 1))}</ul>}
    </li>
  );
  return (
    <ul className="space-y-0.5">
      <li>
        <button type="button" onClick={() => onPick('')} aria-current={!value || undefined} className={cx('flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-[12.5px] font-semibold transition', !value ? 'bg-white text-ink shadow-chip' : 'text-ink-2 hover:bg-white/60')}>
          <FolderOpen size={14} className="text-ink-4" />
          <span className="flex-1">{t('docs.lib.allFolders')}</span>
          <span className="text-[11px] tabular-nums text-ink-4">{counts[''] || ''}</span>
        </button>
      </li>
      {roots.map((f) => row(f, 0))}
    </ul>
  );
}

export default function Library({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useDocActions();
  const docs = useDocs();
  const folders = useFolders();
  const me = access.me.id;
  const [folder, setFolder] = useState(params?.folder || '');
  const [who, setWho] = useState('all');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [tag, setTag] = useState(params?.tag || '');
  const [link, setLink] = useState(params?.link || '');
  const [q, setQ] = useState('');
  const [upload, setUpload] = useState(false);
  const [folderModal, setFolderModal] = useState(null); // {} new | { folder }
  const [err, setErr] = useState('');
  useEffect(() => {
    if (params?.folder !== undefined) setFolder(params.folder || '');
    if (params?.tag !== undefined) setTag(params.tag || '');
    if (params?.link !== undefined) setLink(params.link || '');
    if (params?.upload && access.can('docs', 'documents', 'create')) setUpload(true);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = folders.find((f) => f.id === folder);
  const inFolder = useMemo(() => (folder ? folderTree(folder, folders) : null), [folder, folders]);
  const counts = useMemo(() => {
    const c = { '': docs.filter((d) => d.status !== 'archived').length };
    for (const f of folders) c[f.id] = docs.filter((d) => d.status !== 'archived' && folderTree(f.id, folders).has(d.folder)).length;
    return c;
  }, [docs, folders]);
  const [lt, lid] = link.split(':');
  const linkLabel = link && docs.flatMap((d) => d.links).find((l) => l.type === lt && l.id === lid)?.label;
  const base = q.trim().length >= 2 ? searchDocs(docs, q) : [...docs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.number.localeCompare(a.number));
  const shown = base.filter(
    (d) =>
      (!inFolder || inFolder.has(d.folder)) &&
      (who === 'all' || (who === 'mine' ? d.owner === me : who === 'shared' ? d.owner !== me : (d.starred || []).includes(me))) &&
      (!category || d.category === category) &&
      (status ? d.status === status : d.status !== 'archived') &&
      (!tag || d.tags.includes(tag)) &&
      (!link || d.links.some((l) => l.type === lt && l.id === lid)),
  );
  const fname = (id) => folders.find((f) => f.id === id)?.name || '';
  const canUpload = access.can('docs', 'documents', 'create') && folders.some((f) => f.rights.add);
  const canFolder = access.can('docs', 'folders', 'manage');
  const removeFolder = () => {
    const r = act.removeFolder(cur.id);
    if (r.error) return setErr(t('docs.lib.notEmpty'));
    setFolder(cur.parent || '');
  };
  const chip = (label, onClear) => (
    <span className="inline-flex items-center gap-1 rounded-full bg-white py-1 pl-3 pr-1 text-[12px] font-semibold text-ink shadow-chip">
      {label}
      <button type="button" onClick={onClear} aria-label={`${t('docs.lib.clear')} ${label}`} className="grid h-6 w-6 place-items-center rounded-full text-ink-3 hover:bg-black/5"><X size={12} /></button>
    </span>
  );
  const selCls = 'h-10 rounded-full bg-[#f1f3f2] px-3.5 text-[12.5px] font-semibold text-ink outline-none ring-1 ring-black/[.03]';
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('docs.name')}
        title={cur ? cur.name : t('docs.lib.title')}
        subtitle={
          cur ? (
            <span className="flex flex-wrap items-center gap-1">
              <button type="button" className="font-semibold hover:text-ink" onClick={() => setFolder('')}>{t('docs.lib.title')}</button>
              {folderPath(cur.id, folders).map((f) => (
                <span key={f.id} className="flex items-center gap-1">
                  <ChevronRight size={12} />
                  <button type="button" className="font-semibold hover:text-ink" onClick={() => setFolder(f.id)}>{f.name}</button>
                </span>
              ))}
              <span>· {t('docs.lib.subtitle', { count: shown.length })}</span>
            </span>
          ) : (
            t('docs.lib.subtitle', { count: shown.length })
          )
        }
        actions={
          <>
            {access.can('docs', 'reports', 'export') && <ExportBtn filename="documents.csv" rows={shown} columns={[{ label: t('docs.reports.number'), get: (d) => d.number }, { label: t('docs.reports.document'), get: (d) => d.name }, { label: t('docs.reports.category'), get: (d) => t(`docs.category.${d.category || 'other'}`) }, { label: t('docs.reports.folder'), get: (d) => fname(d.folder) }, { label: t('docs.reports.status'), get: (d) => t(`docs.status.${d.status}`) }, { label: t('docs.reports.version'), get: (d) => d.version }, { label: t('docs.reports.size'), get: (d) => current(d)?.size || 0 }, { label: t('docs.reports.owner'), get: (d) => personById(d.owner)?.name || '' }, { label: t('docs.reports.expires'), get: (d) => d.expires || '' }]} />}
            {cur?.rights.manage && <Btn variant="soft" icon={Pencil} onClick={() => setFolderModal({ folder: cur })}>{t('docs.lib.editFolder')}</Btn>}
            {cur?.rights.manage && <Btn variant="ghost" icon={Trash2} onClick={removeFolder}>{t('docs.lib.deleteFolder')}</Btn>}
            {canFolder && <Btn variant="soft" icon={FolderPlus} onClick={() => setFolderModal({})}>{t('docs.newFolder')}</Btn>}
            {canUpload && <Btn icon={UploadCloud} onClick={() => setUpload(true)}>{t('docs.newDoc')}</Btn>}
          </>
        }
      />
      {err && <p className="mt-3 rounded-xl bg-[#fdecec] px-3 py-2 text-[12.5px] font-semibold text-[#c03a3a]" role="alert">{err}</p>}
      <div className="mt-5 grid gap-4 lg:grid-cols-[250px_1fr]">
        <Reveal i={1} className="hidden lg:block">
          <Card className="p-3">
            <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-4">{t('docs.lib.folders')}</p>
            <Tree folders={folders} value={folder} onPick={(id) => (setFolder(id), setErr(''))} counts={counts} />
          </Card>
        </Reveal>
        <Reveal i={2} className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <select value={folder} onChange={(e) => (setFolder(e.target.value), setErr(''))} aria-label={t('docs.lib.folder')} className={cx(selCls, 'w-full lg:hidden')}>
              <option value="">{t('docs.lib.allFolders')}</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{folderPath(f.id, folders).map((x) => x.name).join(' / ')}</option>)}
            </select>
            <div className="max-w-full overflow-x-auto">
              <Segmented size="sm" value={who} onChange={setWho} className="w-max bg-[#f1f3f2]" options={[{ value: 'all', label: t('docs.all') }, { value: 'mine', label: t('docs.lib.mine') }, { value: 'shared', label: t('docs.lib.shared') }, { value: 'starred', label: t('docs.lib.starred') }]} />
            </div>
            <div className="relative ml-auto w-full sm:w-[260px]">
              <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('docs.search')} aria-label={t('docs.search')} className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-3 text-[13px] outline-none ring-1 ring-black/[.03] focus:ring-2 focus:ring-brand-300" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t('docs.lib.category')} className={cx(selCls, 'min-w-0 flex-1 sm:flex-none')}>
              <option value="">{t('docs.lib.anyCategory')}</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{t(`docs.category.${c}`)}</option>)}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('docs.lib.statusLabel')} className={cx(selCls, 'min-w-0 flex-1 sm:flex-none')}>
              <option value="">{t('docs.lib.anyStatus')}</option>
              {Object.entries(DOC_STATUS).map(([k, [l]]) => <option key={k} value={k}>{t(l)}</option>)}
            </select>
            {tag && chip(t('docs.lib.tag', { tag }), () => setTag(''))}
            {link && chip(t('docs.lib.linked', { label: linkLabel || lid }), () => setLink(''))}
          </div>
          <Card className="overflow-hidden">
            {shown.length === 0 ? (
              <Empty icon={FolderOpen} title={t('docs.lib.empty')} text={t('docs.lib.emptyText')} />
            ) : (
              <>
                <table className="hidden w-full text-left text-[12.5px] md:table" data-table="docs">
                  <thead>
                    <tr className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-4">
                      <th className="w-8 py-2.5 pl-4" aria-label={t('docs.lib.starred')} />
                      <th className="py-2.5 pr-3">{t('docs.lib.colName')}</th>
                      <th className="hidden py-2.5 pr-3 xl:table-cell">{t('docs.lib.colFolder')}</th>
                      <th className="py-2.5 pr-3">{t('docs.lib.colOwner')}</th>
                      <th className="py-2.5 pr-3">{t('docs.lib.colStatus')}</th>
                      <th className="py-2.5 pr-3">{t('docs.lib.colUpdated')}</th>
                      <th className="py-2.5 pr-4 text-right">{t('docs.lib.colSize')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((d) => {
                      const v = current(d);
                      const starred = (d.starred || []).includes(me);
                      return (
                        <tr key={d.id} data-doc={d.number} className="cursor-pointer border-t border-black/[.05] hover:bg-white/70" onClick={() => onNavigate('docs-doc', { doc: d.id })}>
                          <td className="py-2.5 pl-4" onClick={(e) => e.stopPropagation()}>
                            <button type="button" onClick={() => act.star(d.id)} aria-pressed={starred} aria-label={t('docs.lib.star', { name: d.name })} className={cx('grid h-7 w-7 place-items-center rounded-full hover:bg-black/5', starred ? 'text-[#d99a16]' : 'text-ink-4')}>
                              <Star size={14} fill={starred ? 'currentColor' : 'none'} />
                            </button>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="flex items-center gap-3">
                              <FileBadge file={v.file} size={32} />
                              <span className="min-w-0">
                                <span className="block max-w-[340px] truncate font-semibold text-ink">{d.name}</span>
                                <span className="block truncate text-[11.5px] text-ink-4">{d.number} · v{d.version} · {t(`docs.category.${d.category}`)}{d.tags.length ? ` · #${d.tags.slice(0, 2).join(' #')}` : ''}</span>
                              </span>
                            </span>
                          </td>
                          <td className="hidden py-2.5 pr-3 text-ink-3 xl:table-cell">{fname(d.folder)}</td>
                          <td className="py-2.5 pr-3 text-ink-2">{personById(d.owner)?.name || d.owner}</td>
                          <td className="py-2.5 pr-3"><StatusPill status={d.status} /></td>
                          <td className="py-2.5 pr-3 text-ink-3">{fmtDay(d.updatedAt)}</td>
                          <td className="py-2.5 pr-4 text-right tabular-nums text-ink-3">{fmtSize(v.size)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <ul className="divide-y divide-black/[.05] md:hidden" data-list="docs">
                  {shown.map((d) => {
                    const v = current(d);
                    return (
                      <li key={d.id} data-doc={d.number}>
                        <button type="button" onClick={() => onNavigate('docs-doc', { doc: d.id })} className="flex w-full items-start gap-3 px-4 py-3 text-left">
                          <FileBadge file={v.file} size={34} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-ink">{d.name}</span>
                            <span className="block truncate text-[11.5px] text-ink-4">{d.number} · v{d.version} · {fname(d.folder)}</span>
                            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-ink-4">
                              <StatusPill status={d.status} />
                              <span>{personById(d.owner)?.name}</span>
                              <span>· {fmtDay(d.updatedAt)}</span>
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </Card>
        </Reveal>
      </div>
      <UploadModal open={upload} onClose={() => setUpload(false)} folder={folder || undefined} onSaved={(d) => onNavigate('docs-doc', { doc: d.id })} />
      <FolderModal open={!!folderModal} onClose={() => setFolderModal(null)} folder={folderModal?.folder} parent={folderModal?.folder ? undefined : folder || undefined} onSaved={(f) => !folderModal?.folder && setFolder(f.id)} />
    </div>
  );
}
