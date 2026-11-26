// Dialogs of the Documents module: upload (new document or new version), edit details, share, ask for a review,
// link a record of another module, and create or edit a folder.
import { Paperclip, Plus, Trash2, UploadCloud } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useMasterData, useStore as usePlatform } from '../../../platform/store';
import { Avatar, Btn, Field, Modal, cx, inputCls } from '../../../ui/ui';
import { CATEGORIES, LEVELS, LINK_TYPES, defaultReviewer, fmtSize, folderPath, requestLinks, reviewers, useDocActions, useDocsStore, useFolders } from '../store';
import { FileBadge, useDirectory, useShareLabel } from './parts';

const selectCls = cx(inputCls, 'pr-8');
const Err = ({ children }) => (children ? <p className="mr-auto self-center text-[12.5px] font-semibold text-red-600">{children}</p> : null);

/** Folder choices with their path ("Company / Policies & handbooks") */
function useFolderOptions(filter = () => true) {
  const folders = useFolders();
  return useMemo(() => folders.filter(filter).map((f) => ({ id: f.id, label: folderPath(f.id, folders).map((x) => x.name).join(' / ') })).sort((a, b) => a.label.localeCompare(b.label)), [folders]); // eslint-disable-line react-hooks/exhaustive-deps
}

function FilePicker({ file, onChange }) {
  const { t } = useI18n();
  const ref = useRef(null);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-black/15 bg-white/60 p-3">
        {file?.name ? <FileBadge file={file.name} /> : <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600"><UploadCloud size={17} /></span>}
        <div className="min-w-0 flex-1 text-[12.5px]">
          <p className="truncate font-semibold text-ink">{file?.name || t('docs.upload.choose')}</p>
          <p className="text-ink-4">{file?.name ? `${fmtSize(file.size)}${file.type ? ` · ${file.type.split('/').pop().slice(0, 24)}` : ''}` : t('docs.upload.fileHint')}</p>
        </div>
        <Btn variant="soft" icon={Paperclip} type="button" onClick={() => ref.current?.click()}>{t('docs.upload.file')}</Btn>
        <input
          ref={ref}
          type="file"
          className="sr-only"
          aria-label={t('docs.upload.file')}
          tabIndex={-1}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onChange({ name: f.name, size: f.size, type: f.type });
            e.target.value = '';
          }}
        />
      </div>
      <Field label={t('docs.upload.fileName')}>
        <input value={file?.name || ''} onChange={(e) => onChange({ ...(file || {}), name: e.target.value })} className={inputCls} aria-label={t('docs.upload.fileName')} placeholder="contract.pdf" />
      </Field>
    </div>
  );
}

/** New document (doc not given) or a new version of `doc` */
export function UploadModal({ open, onClose, doc, folder, links, onSaved }) {
  const { t } = useI18n();
  const act = useDocActions();
  const folders = useFolders();
  const options = useFolderOptions((f) => f.rights.add);
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    const first = options.find((o) => o.id === folder)?.id || options[0]?.id || '';
    setF({ name: '', folder: first, category: 'other', tags: '', expires: '', description: '', note: '', file: null });
    setErr('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = () => {
    const r = doc ? act.addVersion(doc.id, f) : act.create({ ...f, links: links || [] });
    if (r.error) return setErr(t(r.error === 'folder' ? 'docs.upload.noFolder' : 'docs.upload.incomplete'));
    onSaved?.(r.doc);
    onClose();
  };
  const fname = folders.find((x) => x.id === f.folder)?.name;
  const onFile = (file) => setF((s) => ({ ...s, file, name: doc || s.name || !file?.name ? s.name : file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') }));
  return (
    <Modal open={open} onClose={onClose} width={620} title={doc ? t('docs.upload.versionTitle', { name: doc.name }) : t('docs.upload.title')} subtitle={doc ? `${doc.number} · v${doc.version + 1}` : undefined} footer={<><Err>{err}</Err><Btn variant="soft" onClick={onClose}>{t('docs.cancel')}</Btn><Btn icon={UploadCloud} onClick={save}>{t('docs.uploadBtn')}</Btn></>}>
      <div className="space-y-3">
        <FilePicker file={f.file} onChange={onFile} />
        {doc ? (
          <Field label={t('docs.upload.note')}>
            <input value={f.note} onChange={set('note')} className={inputCls} aria-label={t('docs.upload.note')} />
          </Field>
        ) : options.length === 0 ? (
          <p className="rounded-xl bg-[#fdf3dc] p-3 text-[12.5px] text-[#8a5c08]">{t('docs.upload.noFolder')}</p>
        ) : (
          <>
            <Field label={t('docs.upload.name')}>
              <input value={f.name} onChange={set('name')} className={inputCls} aria-label={t('docs.upload.name')} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('docs.upload.folder')}>
                <select value={f.folder} onChange={set('folder')} className={selectCls} aria-label={t('docs.upload.folder')}>
                  {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </Field>
              <Field label={t('docs.upload.category')}>
                <select value={f.category} onChange={set('category')} className={selectCls} aria-label={t('docs.upload.category')}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{t(`docs.category.${c}`)}</option>)}
                </select>
              </Field>
              <Field label={t('docs.upload.tags')} hint={t('docs.upload.tagsHint')}>
                <input value={f.tags} onChange={set('tags')} className={inputCls} aria-label={t('docs.upload.tags')} />
              </Field>
              <Field label={t('docs.upload.expires')}>
                <input type="date" value={f.expires} onChange={set('expires')} className={inputCls} aria-label={t('docs.upload.expires')} />
              </Field>
            </div>
            <Field label={t('docs.upload.description')}>
              <textarea value={f.description} onChange={set('description')} rows={2} className={cx(inputCls, 'h-auto py-2.5')} aria-label={t('docs.upload.description')} />
            </Field>
            {fname && <p className="text-[12px] text-ink-4">{t('docs.upload.sharedLike', { folder: fname })}</p>}
          </>
        )}
      </div>
    </Modal>
  );
}

export function DetailsModal({ open, onClose, doc }) {
  const { t } = useI18n();
  const act = useDocActions();
  const options = useFolderOptions((x) => x.rights.add || x.id === doc?.folder);
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open && doc) setF({ name: doc.name, folder: doc.folder, category: doc.category, tags: doc.tags.join(', '), expires: doc.expires || '', description: doc.description || '' });
    setErr('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f || !doc) return null;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const save = () => {
    const r = act.update(doc.id, f);
    if (r.error) return setErr(t('docs.upload.incomplete'));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={600} title={`${t('docs.edit')} ${doc.number}`} footer={<><Err>{err}</Err><Btn variant="soft" onClick={onClose}>{t('docs.cancel')}</Btn><Btn onClick={save}>{t('docs.save')}</Btn></>}>
      <div className="space-y-3">
        <Field label={t('docs.upload.name')}>
          <input value={f.name} onChange={set('name')} className={inputCls} aria-label={t('docs.upload.name')} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('docs.upload.folder')}>
            <select value={f.folder} onChange={set('folder')} className={selectCls} aria-label={t('docs.upload.folder')}>
              {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </Field>
          <Field label={t('docs.upload.category')}>
            <select value={f.category} onChange={set('category')} className={selectCls} aria-label={t('docs.upload.category')}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{t(`docs.category.${c}`)}</option>)}
            </select>
          </Field>
          <Field label={t('docs.upload.tags')} hint={t('docs.upload.tagsHint')}>
            <input value={f.tags} onChange={set('tags')} className={inputCls} aria-label={t('docs.upload.tags')} />
          </Field>
          <Field label={t('docs.upload.expires')}>
            <input type="date" value={f.expires} onChange={set('expires')} className={inputCls} aria-label={t('docs.upload.expires')} />
          </Field>
        </div>
        <Field label={t('docs.upload.description')}>
          <textarea value={f.description} onChange={set('description')} rows={3} className={cx(inputCls, 'h-auto py-2.5')} aria-label={t('docs.upload.description')} />
        </Field>
      </div>
    </Modal>
  );
}

/** Edit a share list (documents and folders): everyone on/off plus people, departments and roles, each view or edit */
function ShareEditor({ share, onChange, owner }) {
  const { t } = useI18n();
  const dir = useDirectory();
  const label = useShareLabel();
  const [kind, setKind] = useState('user');
  const [pick, setPick] = useState('');
  const org = share.find((e) => e.kind === 'org');
  const rest = share.filter((e) => e.kind !== 'org');
  const choices = kind === 'user' ? dir.people.filter((u) => u.id !== owner).map((u) => [u.id, u.name]) : kind === 'dept' ? dir.departments.map((d) => [d.id, d.name]) : dir.roles.map((r) => [r.id, `${dir.moduleName(r.module)} · ${r.name}`]).sort((a, b) => a[1].localeCompare(b[1]));
  const taken = new Set(rest.filter((e) => e.kind === kind).map((e) => e.id));
  const add = () => {
    if (!pick) return;
    onChange([...share, { kind, id: pick, level: 'view' }]);
    setPick('');
  };
  const setLevel = (e, level) => onChange(share.map((x) => (x === e ? { ...x, level } : x)));
  const levelSelect = (e, name) => (
    <select value={e.level} onChange={(ev) => setLevel(e, ev.target.value)} aria-label={t('docs.share.level', { name })} className="h-8 rounded-full bg-white px-2.5 text-[12px] font-semibold text-ink shadow-chip outline-none">
      {LEVELS.map((l) => <option key={l} value={l}>{t(`docs.level.${l}`)}</option>)}
    </select>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-3 shadow-chip">
        <label className="flex items-center gap-2.5 text-[13px] font-semibold text-ink">
          <input type="checkbox" checked={!!org} onChange={(e) => onChange(e.target.checked ? [{ kind: 'org', id: '*', level: 'view' }, ...rest] : rest)} className="h-4 w-4 accent-[rgb(var(--b-600))]" aria-label={t('docs.share.general')} />
          {t('docs.share.general')}
        </label>
        {org && levelSelect(org, t('docs.everyone'))}
      </div>
      <div className="grid gap-2 sm:grid-cols-[130px_1fr_auto]">
        <select value={kind} onChange={(e) => (setKind(e.target.value), setPick(''))} className={selectCls} aria-label={t('docs.share.addWho')}>
          <option value="user">{t('docs.share.person')}</option>
          <option value="dept">{t('docs.share.department')}</option>
          <option value="role">{t('docs.share.role')}</option>
        </select>
        <select value={pick} onChange={(e) => setPick(e.target.value)} className={selectCls} aria-label={t('docs.share.add')}>
          <option value="">{t('docs.linkModal.pick')}</option>
          {choices.filter(([id]) => !taken.has(id)).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <Btn variant="soft" icon={Plus} onClick={add} disabled={!pick}>{t('docs.share.add')}</Btn>
      </div>
      {rest.length === 0 && !org ? (
        <p className="rounded-xl bg-soft p-3 text-[12.5px] text-ink-4">{t('docs.share.empty')}</p>
      ) : (
        <ul className="divide-y divide-black/[.05] rounded-2xl bg-soft px-3" data-share-list>
          {rest.map((e) => {
            const name = label(e);
            return (
              <li key={`${e.kind}:${e.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink">
                  <Avatar name={name} size={26} />
                  <span className="min-w-0">
                    <span className="block truncate">{name}</span>
                    <span className="block text-[11px] font-normal text-ink-4">{t(`docs.kind.${e.kind}`)}</span>
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  {levelSelect(e, name)}
                  <button type="button" onClick={() => onChange(share.filter((x) => x !== e))} aria-label={t('docs.share.remove', { name })} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5">
                    <Trash2 size={14} />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ShareModal({ open, onClose, doc }) {
  const { t } = useI18n();
  const act = useDocActions();
  const dir = useDirectory();
  const [share, setShare] = useState([]);
  useEffect(() => {
    if (open && doc) setShare(doc.share || []);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!doc) return null;
  return (
    <Modal open={open} onClose={onClose} width={600} title={t('docs.share.title', { name: doc.name })} subtitle={`${t('docs.share.owner')}: ${dir.user(doc.owner)?.name || doc.owner}`} footer={<><Btn variant="soft" onClick={onClose}>{t('docs.cancel')}</Btn><Btn onClick={() => (act.setShare(doc.id, share), onClose())}>{t('docs.save')}</Btn></>}>
      <ShareEditor share={share} onChange={setShare} owner={doc.owner} />
    </Modal>
  );
}

export function ReviewModal({ open, onClose, doc }) {
  const { t } = useI18n();
  const { state } = usePlatform();
  const access = useAccess();
  const act = useDocActions();
  const people = useMemo(() => (doc ? reviewers(state, access.me.id) : []), [state, doc, access.me.id]);
  const [sel, setSel] = useState([]);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open || !doc) return;
    const d = defaultReviewer(state, doc, access.me.id);
    setSel(d ? [d] : []);
    setNote('');
    setErr('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!doc) return null;
  const send = () => {
    const r = act.submitReview(doc.id, sel, note);
    if (r.error) return setErr(t('docs.reviewModal.noApprovers'));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={520} title={t('docs.reviewModal.title', { v: doc.version })} subtitle={`${doc.number} · ${doc.name}`} footer={<><Err>{err}</Err><Btn variant="soft" onClick={onClose}>{t('docs.cancel')}</Btn><Btn onClick={send}>{t('docs.reviewModal.send')}</Btn></>}>
      <p className="mb-1.5 text-[12px] font-semibold text-ink-2">{t('docs.reviewModal.approvers')}</p>
      <ul className="max-h-[260px] divide-y divide-black/[.05] overflow-y-auto rounded-2xl bg-soft px-3">
        {people.map((u) => (
          <li key={u.id}>
            <label className="flex cursor-pointer items-center gap-2.5 py-2 text-[13px] text-ink">
              <input type="checkbox" checked={sel.includes(u.id)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, u.id] : s.filter((x) => x !== u.id)))} className="h-4 w-4 accent-[rgb(var(--b-600))]" aria-label={u.name} />
              <Avatar name={u.name} size={24} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{u.name}</span>
                <span className="block truncate text-[11px] text-ink-4">{u.title}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-[11.5px] text-ink-4">{t('docs.reviewModal.approversHint')}</p>
      <div className="mt-3">
        <Field label={t('docs.reviewModal.note')}>
          <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} aria-label={t('docs.reviewModal.note')} />
        </Field>
      </div>
    </Modal>
  );
}

/** Records of other modules a document can link to, as [id, label] */
function useLinkChoices(type) {
  const { t } = useI18n();
  const md = useMasterData();
  const links = useDocsStore((s) => s.links);
  const dir = useDirectory();
  return useMemo(() => {
    if (type === 'partner') return md.partners.map((p) => [p.id, p.name, p.code]).sort((a, b) => a[1].localeCompare(b[1]));
    if (type === 'deal') return links.deals.map((d) => [d.id, `${d.company} · ${d.name}`, d.stage]).sort((a, b) => a[1].localeCompare(b[1]));
    if (type === 'project') return links.projects.map((p) => [p.id, `${p.code} · ${p.name}`, p.clientName]);
    if (type === 'order') return links.orders.map((o) => [o.id, `${o.number} · ${o.company}`, o.status]);
    if (type === 'asset') return (links.assets || []).map((a) => [a.id, `${a.code} · ${a.name}`, '']);
    if (type === 'employee') {
      const byUser = Object.fromEntries(links.contracts.map((c) => [c.user, c]));
      return dir.people.filter((u) => byUser[u.id]).map((u) => {
        const c = byUser[u.id];
        return [u.id, u.name, c.contract === 'indefinite' || !c.contractEnd ? t('docs.contract.indefinite') : t(`docs.contract.${c.contract}`, { date: fmtDay(c.contractEnd) })];
      });
    }
    return [];
  }, [type, md.partners, links, dir, t]);
}

export function LinkModal({ open, onClose, doc }) {
  const { t } = useI18n();
  const act = useDocActions();
  const { state } = usePlatform();
  const [type, setType] = useState('partner');
  const [id, setId] = useState('');
  const [err, setErr] = useState('');
  const choices = useLinkChoices(type);
  useEffect(() => {
    if (!open) return;
    setType('partner');
    setId('');
    setErr('');
    requestLinks(state.tenant.id);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!doc) return null;
  const taken = new Set(doc.links.filter((l) => l.type === type).map((l) => l.id));
  const save = () => {
    const c = choices.find((x) => x[0] === id);
    if (!c) return setErr(t('docs.linkModal.pick'));
    const r = act.link(doc.id, { type, id, label: c[1] });
    if (r.error) return setErr(t('docs.linkModal.dup'));
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={520} title={t('docs.linkModal.title')} subtitle={`${doc.number} · ${doc.name}`} footer={<><Err>{err}</Err><Btn variant="soft" onClick={onClose}>{t('docs.cancel')}</Btn><Btn onClick={save}>{t('docs.linkModal.save')}</Btn></>}>
      <div className="space-y-3">
        <Field label={t('docs.linkModal.type')}>
          <select value={type} onChange={(e) => (setType(e.target.value), setId(''))} className={selectCls} aria-label={t('docs.linkModal.type')}>
            {LINK_TYPES.map((x) => <option key={x} value={x}>{t(`docs.link.${x}`)}</option>)}
          </select>
        </Field>
        <Field label={t('docs.linkModal.record')} hint={choices.length ? undefined : t('docs.linkModal.loading')}>
          <select value={id} onChange={(e) => setId(e.target.value)} className={selectCls} aria-label={t('docs.linkModal.record')}>
            <option value="">{t('docs.linkModal.pick')}</option>
            {choices.filter((c) => !taken.has(c[0])).map(([cid, label, meta]) => <option key={cid} value={cid}>{meta ? `${label} (${meta})` : label}</option>)}
          </select>
        </Field>
      </div>
    </Modal>
  );
}

export function FolderModal({ open, onClose, folder, parent, onSaved }) {
  const { t } = useI18n();
  const act = useDocActions();
  const access = useAccess();
  const options = useFolderOptions((x) => x.rights.manage || x.rights.add);
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!open) return;
    const me = access.me;
    setF(folder ? { name: folder.name, parent: folder.parent || '', share: folder.share || [] } : { name: '', parent: parent || '', share: me?.dept ? [{ kind: 'dept', id: me.dept, level: 'edit' }] : [] });
    setErr('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const save = () => {
    const r = act.saveFolder(f, folder?.id);
    if (r.error) return setErr(t(`docs.folderModal.${r.error}`));
    onSaved?.(r.folder);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={600} title={folder ? t('docs.folderModal.edit') : t('docs.folderModal.new')} footer={<><Err>{err}</Err><Btn variant="soft" onClick={onClose}>{t('docs.cancel')}</Btn><Btn onClick={save}>{t('docs.save')}</Btn></>}>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('docs.folderModal.name')}>
            <input value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} className={inputCls} aria-label={t('docs.folderModal.name')} />
          </Field>
          <Field label={t('docs.folderModal.parent')}>
            <select value={f.parent} onChange={(e) => setF((s) => ({ ...s, parent: e.target.value }))} className={selectCls} aria-label={t('docs.folderModal.parent')}>
              <option value="">{t('docs.folderModal.top')}</option>
              {options.filter((o) => o.id !== folder?.id).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </Field>
        </div>
        <p className="text-[12px] font-semibold text-ink-2">{t('docs.folderModal.access')}</p>
        <ShareEditor share={f.share} onChange={(share) => setF((s) => ({ ...s, share }))} owner={folder?.owner} />
      </div>
    </Modal>
  );
}
