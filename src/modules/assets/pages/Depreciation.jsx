// Period close: the next month to post with depreciation of fixed assets, allocation of tools and subscription
// costs, line by line and as accounting entries (Circular 200 accounts), posted once and in order, sent to Finance;
// the latest close can be reopened. Earlier closes with CSV.
import { Download, Lock, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fmtDay } from '../../../platform/format';
import { useI18n } from '../../../platform/i18n';
import { useAccess, useStore as usePlatform } from '../../../platform/store';
import { Btn, Card, CardTitle, Modal, PageHeader, Pill, Reveal, Segmented, cx } from '../../../ui/ui';
import { downloadCsv, emptyCls, tableWrap, td, th, useDirectory, useMoney } from '../components/parts';
import { CURRENT_PERIOD, addMonths, periodLines } from '../logic';
import { sellingWith, useAssetActions, useAssetsStore } from '../store';

function Entries({ entries, fmt }) {
  const { t } = useI18n();
  return (
    <div className={tableWrap}>
      <table className="w-full min-w-[420px] text-left text-[12.5px]" data-table="entries">
        <thead><tr><th className={th}>{t('assets.dep.debit')}</th><th className={th}>{t('assets.dep.credit')}</th><th className={th}>{t('assets.dep.meaning')}</th><th className={cx(th, 'text-right')}>{t('assets.dep.amount')}</th></tr></thead>
        <tbody>
          {entries.map((e) => (
            <tr key={`${e.debit}${e.credit}`} className="border-t border-black/[.05] bg-white/60">
              <td className={cx(td, 'font-bold')}>{e.debit}</td>
              <td className={cx(td, 'font-bold')}>{e.credit}</td>
              <td className={cx(td, 'text-ink-3')}>{t(`assets.acct.${e.credit === '242' ? (e.debit.endsWith('7') ? 'sub242' : 'tool') : e.credit === '331' ? 'sub331' : 'fixed'}`)} · {e.debit.startsWith('641') ? t('assets.acct.selling') : t('assets.acct.admin')}</td>
              <td className={cx(td, 'text-right font-semibold tabular-nums')}>{fmt(e.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Depreciation() {
  const { t } = useI18n();
  const access = useAccess();
  const { state } = usePlatform();
  const money = useMoney();
  const dir = useDirectory();
  const act = useAssetActions();
  const store = useAssetsStore((s) => s);
  const [kind, setKind] = useState('all');
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState('');
  const posted = store.settings.postedThrough;
  const next = posted ? addMonths(posted, 1) : CURRENT_PERIOD;
  const preview = useMemo(() => periodLines({ assets: store.assets, subs: store.subs, categories: store.categories, period: next, cur: money.cur, selling: sellingWith(store.settings, state.erp.departments) }), [store, next, money.cur, state.erp.departments]);
  const lines = preview.lines.filter((l) => kind === 'all' || l.kind === kind);
  const canPost = access.can('assets', 'depreciation', 'manage');
  const future = next > CURRENT_PERIOD;
  const post = () => {
    const r = act.postPeriod(next);
    setConfirm(false);
    if (r.error) setErr(r.error === 'order' ? t('assets.dep.errOrder', { period: r.want }) : t(`assets.err.${r.error}`, { number: r.number }));
    else setErr('');
  };
  const csv = (run) =>
    downloadCsv(`asset-close-${run.period}.csv`, [
      ['Run', 'Period', 'Code', 'Name', 'Kind', 'Department', 'Debit', 'Credit', 'Amount'],
      ...run.lines.map((l) => [run.number, run.period, l.code, l.name, l.kind, dir.dept(l.dept)?.name || '', l.debit, l.credit, l.amount]),
      [],
      ['Entries'],
      ...run.entries.map((e) => [run.number, run.period, '', '', '', '', e.debit, e.credit, e.amount]),
    ]);
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('assets.name')}
        title={t('assets.dep.title')}
        subtitle={posted ? t('assets.dep.subtitle', { period: posted }) : t('assets.dep.subtitleNone')}
        actions={
          <>
            {canPost && store.runs.length > 0 && <Btn variant="soft" icon={RotateCcw} onClick={() => { const r = act.reopenPeriod(); setErr(r.error ? t(`assets.err.${r.error}`, { number: r.number }) : ''); }}>{t('assets.dep.reopen', { period: store.runs[0].period })}</Btn>}
            {canPost && <Btn icon={Lock} disabled={future || preview.lines.length === 0} onClick={() => setConfirm(true)}>{t('assets.dep.post', { period: next })}</Btn>}
          </>
        }
      />
      {err && <p className="mt-3 rounded-xl bg-[#fdecec] px-3 py-2 text-[12.5px] font-semibold text-[#c83e3e]" role="alert">{err}</p>}
      <Reveal i={1} className="mt-5 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="min-w-0 p-5">
          <CardTitle title={t('assets.dep.preview', { period: next })} subtitle={future ? t('assets.dep.future') : t('assets.dep.previewSub', { count: preview.lines.length, total: money.fmt(preview.total) })} />
          <div className="mt-3 max-w-full overflow-x-auto"><Segmented size="sm" value={kind} onChange={setKind} className="w-max bg-[#f1f3f2]" options={[{ value: 'all', label: t('assets.all') }, { value: 'fixed', label: t('assets.kind.fixed') }, { value: 'tool', label: t('assets.kind.tool') }, { value: 'subscription', label: t('assets.kind.subscription') }]} /></div>
          {lines.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.dep.noLines')}</p> : (
            <div className={cx(tableWrap, 'mt-3')}>
              <table className="w-full min-w-[560px] text-left text-[12.5px]" data-table="lines">
                <thead><tr><th className={th}>{t('assets.dep.item')}</th><th className={th}>{t('assets.f.dept')}</th><th className={th}>{t('assets.dep.accounts')}</th><th className={cx(th, 'text-right')}>{t('assets.dep.amount')}</th></tr></thead>
                <tbody>
                  {lines.map((l) => (
                    <tr key={l.ref} className="border-t border-black/[.05] bg-white/60" data-line={l.code}>
                      <td className={td}><b className="text-ink">{l.code}</b> <span className="text-ink-3">{l.name}</span></td>
                      <td className={cx(td, 'text-ink-3')}>{dir.dept(l.dept)?.name || '—'}</td>
                      <td className={cx(td, 'tabular-nums text-ink-3')}>{l.debit} / {l.credit}</td>
                      <td className={cx(td, 'text-right font-semibold tabular-nums')}>{money.fmt(l.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <div className="min-w-0 space-y-4">
          <Card className="p-5">
            <CardTitle title={t('assets.dep.entries')} subtitle={t('assets.dep.entriesSub')} />
            <div className="mt-3"><Entries entries={preview.entries} fmt={money.fmt} /></div>
            <p className="mt-2 text-right text-[13px]"><span className="text-ink-3">{t('assets.close.total')}</span> <b className="tabular-nums">{money.fmt(preview.total)}</b></p>
          </Card>
          <Card className="p-5">
            <CardTitle title={t('assets.dep.runs')} subtitle={t('assets.dep.runsSub')} />
            {store.runs.length === 0 ? <p className={cx(emptyCls, 'mt-3')}>{t('assets.dep.noRuns')}</p> : (
              <ul className="mt-2 divide-y divide-black/[.05]" data-list="runs">
                {store.runs.map((r, i) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 py-2.5 text-[12.5px]" data-run={r.period}>
                    <span className="min-w-0"><b>{r.period}</b> · {r.number}{i === 0 && <Pill tone="green" className="ml-1.5">{t('assets.dep.latest')}</Pill>}<span className="block text-ink-4">{dir.name(r.by)} · {fmtDay(r.at)}</span></span>
                    <span className="flex items-center gap-2"><b className="tabular-nums">{money.fmt(r.total)}</b>{access.can('assets', 'reports', 'export') && <button type="button" onClick={() => csv(r)} className="grid h-8 w-8 place-items-center rounded-full text-ink-3 hover:bg-black/5" aria-label={t('assets.dep.csv', { period: r.period })}><Download size={15} /></button>}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </Reveal>
      <Modal open={confirm} onClose={() => setConfirm(false)} width={460} title={t('assets.dep.confirmTitle', { period: next })} footer={<><Btn variant="ghost" onClick={() => setConfirm(false)}>{t('assets.cancel')}</Btn><Btn icon={Lock} onClick={post}>{t('assets.dep.postBtn')}</Btn></>}>
        <p className="text-[13px] text-ink-3">{t('assets.dep.confirmText', { count: preview.lines.length, total: money.fmt(preview.total) })}</p>
      </Modal>
    </div>
  );
}
