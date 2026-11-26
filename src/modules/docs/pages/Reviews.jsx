// Reviews: documents waiting for my decision, reviews I asked for, and what was decided.
import { Check, FileCheck2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { personById } from '../../../platform/people';
import { useAccess, useApprovals } from '../../../platform/store';
import { Btn, Card, Empty, PageHeader, Reveal, Segmented, cx, inputCls } from '../../../ui/ui';
import { FileBadge, StatusPill, Tag } from '../components/parts';
import { current, reviewId, useDocs } from '../store';

const name = (id) => personById(id)?.name || id;

function Row({ d, children, onOpen, meta }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3" data-review={d.number}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <FileBadge file={current(d).file} size={34} />
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-ink">{d.name}</span>
          <span className="block truncate text-[11.5px] text-ink-4">{meta}</span>
        </span>
      </button>
      {children}
    </li>
  );
}

export default function Reviews({ onNavigate, params }) {
  const { t } = useI18n();
  const access = useAccess();
  const approvals = useApprovals();
  const docs = useDocs();
  const me = access.me.id;
  const [tab, setTab] = useState(params?.tab || 'waiting');
  const [notes, setNotes] = useState({});
  useEffect(() => {
    if (params?.tab) setTab(params.tab);
  }, [params]);
  const waiting = docs.filter((d) => d.status === 'in_review' && d.review && approvals.list.some((a) => a.id === reviewId(d) && approvals.canDecide(a)));
  const sent = docs.filter((d) => d.status === 'in_review' && d.review?.requester === me);
  const decided = docs
    .flatMap((d) => d.reviews.filter((r) => r.by === me || r.requester === me).map((r) => ({ d, r })))
    .sort((a, b) => b.r.at.localeCompare(a.r.at));
  const open = (d) => () => onNavigate('docs-doc', { doc: d.id });
  const decide = (d, status) => approvals.decide(reviewId(d), status, notes[d.id] || '');
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('docs.name')} title={t('docs.reviews.title')} subtitle={t('docs.reviews.subtitle', { waiting: waiting.length, sent: sent.length })} />
      <Reveal i={1} className="mt-5">
        <div className="max-w-full overflow-x-auto">
          <Segmented value={tab} onChange={setTab} className="w-max bg-[#f1f3f2]" options={[{ value: 'waiting', label: `${t('docs.reviews.waiting')} ${waiting.length}` }, { value: 'sent', label: `${t('docs.reviews.sent')} ${sent.length}` }, { value: 'decided', label: t('docs.reviews.decided') }]} />
        </div>
      </Reveal>
      <Reveal i={2} className="mt-4">
        <Card className="px-5 py-2">
          {tab === 'waiting' &&
            (waiting.length === 0 ? (
              <Empty icon={FileCheck2} title={t('docs.reviews.empty')} />
            ) : (
              <ul className="divide-y divide-black/[.05]">
                {waiting.map((d) => (
                  <Row key={d.id} d={d} onOpen={open(d)} meta={`${d.number} · v${d.review.version} · ${t('docs.reviews.from', { name: name(d.review.requester) })} · ${fmtDay(d.review.at)}${d.review.note ? ` · “${d.review.note}”` : ''}`}>
                    <span className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto">
                      <input value={notes[d.id] || ''} onChange={(e) => setNotes((s) => ({ ...s, [d.id]: e.target.value }))} placeholder={t('docs.doc.reviewNote')} aria-label={`${t('docs.doc.reviewNote')} ${d.number}`} className={cx(inputCls, 'h-9 w-full sm:w-[220px]')} />
                      <Btn variant="soft" icon={X} onClick={() => decide(d, 'rejected')}>{t('docs.reject')}</Btn>
                      <Btn variant="dark" icon={Check} onClick={() => decide(d, 'approved')}>{t('docs.approve')}</Btn>
                    </span>
                  </Row>
                ))}
              </ul>
            ))}
          {tab === 'sent' &&
            (sent.length === 0 ? (
              <Empty icon={FileCheck2} title={t('docs.reviews.empty')} />
            ) : (
              <ul className="divide-y divide-black/[.05]">
                {sent.map((d) => (
                  <Row key={d.id} d={d} onOpen={open(d)} meta={`${d.number} · v${d.review.version} · ${t('docs.reviews.to', { names: d.review.approvers.map(name).join(', ') })} · ${fmtDay(d.review.at)}`}>
                    <StatusPill status={d.status} />
                  </Row>
                ))}
              </ul>
            ))}
          {tab === 'decided' &&
            (decided.length === 0 ? (
              <Empty icon={FileCheck2} title={t('docs.reviews.empty')} />
            ) : (
              <ul className="divide-y divide-black/[.05]">
                {decided.map(({ d, r }, i) => (
                  <Row key={`${d.id}-${i}`} d={d} onOpen={open(d)} meta={`${d.number} · v${r.version} · ${t('docs.doc.decidedBy', { status: t(`docs.status.${r.status}`), name: name(r.by), date: fmtDay(r.at) })}${r.note ? ` · “${r.note}”` : ''}`}>
                    <Tag tone={r.status === 'approved' ? 'green' : 'red'}>{t(`docs.status.${r.status}`)}</Tag>
                  </Row>
                ))}
              </ul>
            ))}
        </Card>
      </Reveal>
    </div>
  );
}
