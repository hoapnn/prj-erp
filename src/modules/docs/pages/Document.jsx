// One document: the current file, versions, review (ask, withdraw, decide), details, linked records, access and activity.
import { Archive, ArchiveRestore, ArrowLeft, Check, Download, Link2, ListFilter, Pencil, RotateCcw, Send, Share2, Star, Trash2, UploadCloud, Undo2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { dayDiff, fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals } from '../../../platform/store';
import { Avatar, Btn, Card, CardTitle, Empty, PageHeader, Reveal, cx, inputCls } from '../../../ui/ui';
import { DetailsModal, LinkModal, ReviewModal, ShareModal, UploadModal } from '../components/Modals';
import { FileBadge, StatusPill, Tag, useDirectory, useShareLabel } from '../components/parts';
import { LINK_TARGET, current, fmtSize, folderPath, isExpiring, reviewId, useDocActions, useDocs, useDocsStore, useFolders } from '../store';

const row = 'flex items-start justify-between gap-3 py-2 text-[12.5px]';
const name = (id) => personById(id)?.name || id || '—';

function Decide({ doc }) {
  const { t } = useI18n();
  const approvals = useApprovals();
  const ap = approvals.list.find((a) => a.id === reviewId(doc));
  const [note, setNote] = useState('');
  if (!ap || !approvals.canDecide(ap)) return null;
  return (
    <div className="mt-3 rounded-2xl bg-white p-3 shadow-chip" data-card="decide">
      <p className="text-[12.5px] font-semibold text-ink">{t('docs.doc.youReview', { v: doc.review.version })}</p>
      {doc.review.note && <p className="mt-1 text-[12px] text-ink-3">“{doc.review.note}”</p>}
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('docs.doc.reviewNote')} aria-label={t('docs.doc.reviewNote')} className={cx(inputCls, 'mt-2 h-10')} />
      <div className="mt-2 flex flex-wrap justify-end gap-1.5">
        <Btn variant="soft" icon={X} onClick={() => approvals.decide(ap.id, 'rejected', note)}>{t('docs.reject')}</Btn>
        <Btn variant="dark" icon={Check} onClick={() => approvals.decide(ap.id, 'approved', note)}>{t('docs.approve')}</Btn>
      </div>
    </div>
  );
}

export default function Document({ onNavigate, params, recordId }) {
  const { t } = useI18n();
  const access = useAccess();
  const act = useDocActions();
  const docs = useDocs();
  const folders = useFolders();
  const dir = useDirectory();
  const shareLabel = useShareLabel();
  const last = useDocsStore((s) => s.last);
  const id = params?.doc || recordId || last;
  const d = docs.find((x) => x.id === id);
  const [modal, setModal] = useState(null); // version | edit | share | review | link
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (d && last !== d.id) act.open(d.id);
    setConfirm(false);
  }, [d?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d)
    return (
      <div className="px-4 pb-10 pt-[26px] sm:px-5">
        <Empty title={t('docs.doc.notFound')} />
        <div className="text-center"><Btn variant="soft" icon={ArrowLeft} onClick={() => onNavigate('docs-library')}>{t('docs.doc.back')}</Btn></div>
      </div>
    );
  const r = d.rights;
  const v = current(d);
  const me = access.me.id;
  const starred = (d.starred || []).includes(me);
  const path = folderPath(d.folder, folders);
  const days = d.expires ? dayDiff(d.expires) : null;
  const go = (l) => {
    const x = LINK_TARGET[l.type]?.(l.id);
    return x && access.can(x.module, x.resource) ? () => onNavigate(x.page, x.params) : null;
  };
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <button type="button" onClick={() => onNavigate('docs-library', { folder: d.folder })} className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-3 hover:text-ink">
        <ArrowLeft size={14} /> {path.map((f) => f.name).join(' / ') || t('docs.doc.back')}
      </button>
      <PageHeader
        eyebrow={`${d.number} · ${t(`docs.category.${d.category}`)}`}
        title={d.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <StatusPill status={d.status} />
            <span>{t('docs.doc.version', { v: d.version })} · {name(d.owner)} · {fmtDay(d.updatedAt)}</span>
            {d.expires && <Tag tone={days < 0 ? 'red' : isExpiring(d) ? 'amber' : 'grey'}>{t(days < 0 ? 'docs.dash.ended' : 'docs.dash.ends', { date: fmtDay(d.expires) })}</Tag>}
          </span>
        }
        actions={
          <>
            <button type="button" onClick={() => act.star(d.id)} aria-pressed={starred} aria-label={t('docs.lib.star', { name: d.name })} className={cx('grid h-9 w-9 place-items-center rounded-full bg-white shadow-chip', starred ? 'text-[#d99a16]' : 'text-ink-3')}>
              <Star size={15} fill={starred ? 'currentColor' : 'none'} />
            </button>
            {r.share && <Btn variant="soft" icon={Share2} onClick={() => setModal('share')}>{t('docs.doc.share')}</Btn>}
            {r.review && <Btn variant="soft" icon={Send} onClick={() => setModal('review')}>{t('docs.doc.submit')}</Btn>}
            {d.status === 'in_review' && (r.own || d.review?.requester === me) && <Btn variant="soft" icon={Undo2} onClick={() => act.withdrawReview(d.id)}>{t('docs.doc.withdraw')}</Btn>}
            {r.edit && <Btn icon={UploadCloud} onClick={() => setModal('version')}>{t('docs.doc.newVersion')}</Btn>}
          </>
        }
      />
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <div className="min-w-0 space-y-4">
          <Card className="p-5" data-card="file">
            <div className="flex flex-wrap items-center gap-4">
              <FileBadge file={v.file} size={52} />
              <div className="min-w-0 flex-1 basis-[180px]">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-4">{t('docs.doc.current')}</p>
                <p className="truncate text-[15px] font-bold text-ink">{v.file}</p>
                <p className="text-[12px] text-ink-4">{fmtSize(v.size)} · {name(v.by)} · {fmtDay(v.at)}</p>
                <p className="mt-1 text-[12px] font-semibold text-ink-3">{d.approvedVersion ? t('docs.doc.approvedV', { v: d.approvedVersion }) : t('docs.doc.notApproved')}</p>
              </div>
              <Btn variant="soft" icon={Download} className="w-full sm:w-auto" onClick={() => act.download(d.id)}>{t('docs.doc.download')}</Btn>
            </div>
            {d.status === 'in_review' && d.review && (
              <div className="mt-4 rounded-2xl bg-[#fdf3dc] p-3 text-[12.5px] text-[#7a5308]" data-card="review">
                <b>{t('docs.doc.review')} v{d.review.version}</b> · {t('docs.doc.reviewWaiting', { names: d.review.approvers.map(name).join(', '), date: fmtDay(d.review.at) })}
              </div>
            )}
            <Decide doc={d} />
          </Card>
          <Card className="p-5" data-card="versions">
            <CardTitle title={t('docs.doc.versions')} subtitle={t('docs.doc.versionsSub')} />
            <ul className="mt-1 divide-y divide-black/[.05]">
              {[...d.versions].reverse().map((x) => (
                <li key={x.v} className="flex flex-wrap items-center gap-3 py-2.5" data-version={x.v}>
                  <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11.5px] font-bold', x.v === d.version ? 'bg-brand-600 text-white' : 'bg-white text-ink-2 shadow-chip')}>v{x.v}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{x.file}</span>
                    <span className="block truncate text-[11.5px] text-ink-4">{fmtSize(x.size)} · {name(x.by)} · {fmtDay(x.at)}{x.note ? ` · ${x.note}` : ''}</span>
                  </span>
                  {d.approvedVersion === x.v && <Tag tone="green">{t('docs.status.approved')}</Tag>}
                  <span className="flex gap-1">
                    <button type="button" onClick={() => act.download(d.id, x.v)} aria-label={`${t('docs.doc.download')} v${x.v}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5"><Download size={14} /></button>
                    {r.edit && x.v !== d.version && <button type="button" onClick={() => act.restore(d.id, x.v)} aria-label={t('docs.doc.restore', { v: x.v })} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5"><RotateCcw size={14} /></button>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5" data-card="reviews">
              <CardTitle title={t('docs.doc.reviewHistory')} />
              {d.reviews.length === 0 ? (
                <p className="rounded-xl bg-white/70 p-3 text-center text-[12.5px] text-ink-4">{t('docs.doc.noReviews')}</p>
              ) : (
                <ul className="divide-y divide-black/[.05]">
                  {d.reviews.map((x, i) => (
                    <li key={i} className="py-2 text-[12.5px]">
                      <span className="flex items-center gap-2">
                        <Tag tone={x.status === 'approved' ? 'green' : 'red'}>v{x.version}</Tag>
                        <span className="font-semibold text-ink">{t('docs.doc.decidedBy', { status: t(`docs.status.${x.status}`), name: name(x.by), date: fmtDay(x.at) })}</span>
                      </span>
                      <span className="mt-0.5 block text-[11.5px] text-ink-4">{t('docs.doc.askedBy', { name: name(x.requester) })}{x.note ? ` · “${x.note}”` : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5" data-card="activity">
              <CardTitle title={t('docs.doc.activity')} />
              <ul className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
                {d.activity.slice(0, 12).map((a, i) => (
                  <li key={i} className="flex gap-2 text-[12px]">
                    <Avatar name={name(a.by)} size={22} />
                    <span className="min-w-0 text-ink-3">
                      <b className="text-ink">{name(a.by)}</b> {t(`docs.act.${a.action}`)} {a.meta}
                      <span className="block text-[11px] text-ink-4">{fmtDay(a.at)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
        <div className="min-w-0 space-y-4">
          <Card className="p-5" data-card="details">
            <CardTitle title={t('docs.doc.details')} right={r.edit && <Btn variant="soft" icon={Pencil} onClick={() => setModal('edit')}>{t('docs.edit')}</Btn>} />
            <dl className="divide-y divide-black/[.05]">
              <div className={row}><dt className="text-ink-4">{t('docs.doc.number')}</dt><dd className="font-semibold text-ink">{d.number}</dd></div>
              <div className={row}><dt className="text-ink-4">{t('docs.lib.folder')}</dt><dd className="text-right font-semibold text-ink">{path.map((f) => f.name).join(' / ')}</dd></div>
              <div className={row}><dt className="text-ink-4">{t('docs.doc.owner')}</dt><dd className="font-semibold text-ink">{name(d.owner)}</dd></div>
              <div className={row}><dt className="text-ink-4">{t('docs.doc.department')}</dt><dd className="text-right font-semibold text-ink">{dir.dept(d.dept)?.name || '—'}</dd></div>
              <div className={row}><dt className="text-ink-4">{t('docs.doc.expires')}</dt><dd className="font-semibold text-ink">{d.expires ? fmtDay(d.expires) : t('docs.doc.noExpiry')}</dd></div>
              <div className={row}>
                <dt className="text-ink-4">{t('docs.doc.tags')}</dt>
                <dd className="flex flex-wrap justify-end gap-1">
                  {d.tags.length ? d.tags.map((x) => <button key={x} type="button" onClick={() => onNavigate('docs-library', { tag: x, folder: '' })} className="rounded-md bg-white px-2 py-[3px] text-[11px] font-semibold text-ink-2 shadow-chip hover:text-ink">#{x}</button>) : <span className="text-ink-4">{t('docs.doc.noTags')}</span>}
                </dd>
              </div>
            </dl>
            {d.description && <p className="mt-2 rounded-xl bg-white/70 p-3 text-[12.5px] text-ink-2">{d.description}</p>}
          </Card>
          <Card className="p-5" data-card="links">
            <CardTitle title={t('docs.doc.links')} subtitle={t('docs.doc.linksSub')} right={r.edit && <Btn variant="soft" icon={Link2} onClick={() => setModal('link')}>{t('docs.doc.addLink')}</Btn>} />
            {d.links.length === 0 ? (
              <p className="rounded-xl bg-white/70 p-3 text-center text-[12.5px] text-ink-4">{t('docs.doc.noLinks')}</p>
            ) : (
              <ul className="divide-y divide-black/[.05]">
                {d.links.map((l) => {
                  const open = go(l);
                  return (
                    <li key={`${l.type}:${l.id}`} className="flex items-center justify-between gap-2 py-2">
                      <button type="button" disabled={!open} onClick={open || undefined} className="min-w-0 text-left disabled:cursor-default">
                        <span className="block text-[11px] font-semibold text-ink-4">{t(`docs.linkShort.${l.type}`)}</span>
                        <span className={cx('block truncate text-[13px] font-semibold', open ? 'text-brand-700 hover:underline' : 'text-ink')}>{l.label}</span>
                      </button>
                      <span className="flex shrink-0 gap-1">
                        <button type="button" onClick={() => onNavigate('docs-library', { link: `${l.type}:${l.id}`, folder: '' })} aria-label={`${t('docs.lib.linked', { label: l.label })}`} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5"><ListFilter size={14} /></button>
                        {r.edit && <button type="button" onClick={() => act.unlink(d.id, l.type, l.id)} aria-label={t('docs.doc.unlink', { label: l.label })} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5"><Trash2 size={14} /></button>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="p-5" data-card="access">
            <CardTitle title={t('docs.doc.access')} subtitle={t('docs.doc.accessSub')} right={r.share && <Btn variant="soft" icon={Share2} onClick={() => setModal('share')}>{t('docs.doc.share')}</Btn>} />
            <ul className="divide-y divide-black/[.05]">
              <li className={row}>
                <span className="flex items-center gap-2 font-semibold text-ink"><Avatar name={name(d.owner)} size={24} />{name(d.owner)}</span>
                <span className="text-ink-4">{t('docs.share.owner')}</span>
              </li>
              {d.share.length === 0 && <li className="py-2 text-[12px] text-ink-4">{t('docs.doc.restricted')}</li>}
              {d.share.map((e) => (
                <li key={`${e.kind}:${e.id}`} className={row}>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{shareLabel(e)}</span>
                    <span className="text-[11px] text-ink-4">{t(`docs.kind.${e.kind}`)}</span>
                  </span>
                  <span className="shrink-0 text-ink-3">{t(`docs.level.${e.level}`)}</span>
                </li>
              ))}
            </ul>
          </Card>
          {(r.remove || r.edit) && (
            <div className="flex flex-wrap justify-end gap-2">
              {r.edit && d.status !== 'archived' && <Btn variant="ghost" icon={Archive} onClick={() => act.archive(d.id)}>{t('docs.doc.archive')}</Btn>}
              {d.status === 'archived' && (r.remove || r.own) && <Btn variant="ghost" icon={ArchiveRestore} onClick={() => act.archive(d.id, false)}>{t('docs.doc.unarchive')}</Btn>}
              {r.remove && !confirm && <Btn variant="ghost" icon={Trash2} onClick={() => setConfirm(true)}>{t('docs.delete')}</Btn>}
              {r.remove && confirm && (
                <span className="flex flex-wrap items-center justify-end gap-2 rounded-2xl bg-[#fdecec] px-3 py-2 text-[12.5px] font-semibold text-[#b03535]">
                  {t('docs.doc.deleteConfirm', { number: d.number })}
                  <Btn variant="soft" onClick={() => setConfirm(false)}>{t('docs.cancel')}</Btn>
                  <Btn variant="dark" onClick={() => (act.remove(d.id), onNavigate('docs-library', { folder: d.folder }))}>{t('docs.delete')}</Btn>
                </span>
              )}
            </div>
          )}
        </div>
      </Reveal>
      <UploadModal open={modal === 'version'} onClose={() => setModal(null)} doc={d} />
      <DetailsModal open={modal === 'edit'} onClose={() => setModal(null)} doc={d} />
      <ShareModal open={modal === 'share'} onClose={() => setModal(null)} doc={d} />
      <ReviewModal open={modal === 'review'} onClose={() => setModal(null)} doc={d} />
      <LinkModal open={modal === 'link'} onClose={() => setModal(null)} doc={d} />
    </div>
  );
}
