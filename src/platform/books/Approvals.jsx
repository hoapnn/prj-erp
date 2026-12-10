// Approvals inbox: requests waiting for me, requests I sent, everything, and the rules (who approves what, from what amount).
import { Check, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import { useBookMoney } from './kit';

const DOCS = ['invoice_issue', 'invoice_void', 'journal_post', 'period_reopen'];
const TONE = { pending: 'amber', approved: 'green', rejected: 'red', cancelled: 'grey', used: 'blue' };

export default function Approvals() {
  const api = useMasterApi();
  return api ? <ApprovalsPage api={api} /> : <NeedsServer />;
}

function ApprovalsPage({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const money = useBookMoney();
  const [view, setView] = useState('todo');
  const [rejecting, setRejecting] = useState(null);
  const [ruleForm, setRuleForm] = useState(false);
  const [people, setPeople] = useState({ users: [], roles: [] });
  const isRules = view === 'rules';
  const list = useLoad(() => (isRules ? Promise.resolve([]) : api.get(`/finance/approvals?scope=${view}`)), [api, view]);
  const rules = useLoad(() => (isRules ? api.get('/finance/approval-rules') : Promise.resolve([])), [api, view]);
  useEffect(() => {
    // naming the approvers needs the user and role lists (administrators only); without them the rule shows no names
    Promise.all([api.get('/admin/users').catch(() => []), api.get('/admin/roles').catch(() => [])]).then(([users, roles]) => setPeople({ users, roles }));
  }, [api]);
  const names = useMemo(() => ({ ...Object.fromEntries(people.users.map((u) => [u.id, u.name])), ...Object.fromEntries(people.roles.map((r) => [r.id, r.name])) }), [people]);
  const stepText = (s) => (s.kind === 'manager' ? t('books.approvals.manager') : s.kind === 'department_head' ? t('books.approvals.head') : names[s.ref] || (s.kind === 'role' ? 'role' : 'user'));
  const approverOptions = [
    { value: 'manager', label: t('books.approvals.manager') },
    { value: 'department_head', label: t('books.approvals.head') },
    ...people.users.map((u) => ({ value: `user:${u.id}`, label: t('books.approvals.user', { name: u.name }) })),
    ...people.roles.filter((r) => r.module_id === 'finance').map((r) => ({ value: `role:${r.id}`, label: t('books.approvals.role', { name: r.name }) })),
  ];
  const toStep = (v) => (v === 'manager' || v === 'department_head' ? { kind: v } : { kind: v.split(':')[0], ref: v.split(':')[1] });
  const decide = (r, decision, comment) => act(async () => (await api.post(`/finance/approvals/${r.id}/decide`, { decision, comment, version: r.version }), list.reload(), true), decision === 'approve' ? t('books.approvals.approved') : t('books.approvals.rejected'));
  const rows = list.data || [];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5" data-screen="approvals">
      <PageHeader eyebrow={t('books.eyebrow')} title={t('books.approvals.title')} subtitle={t('books.approvals.subtitle')} actions={isRules ? <Btn icon={Plus} onClick={() => setRuleForm(true)}>{t('books.approvals.newRule')}</Btn> : null} />
      <Reveal className="mt-5">
        <Segmented value={view} onChange={setView} options={['todo', 'mine', 'all', 'rules'].map((v) => ({ value: v, label: t(`books.approvals.${v}`) }))} />
      </Reveal>
      <LoadError error={list.error || rules.error} onRetry={() => (isRules ? rules.reload() : list.reload())} />
      {!isRules && (
        <Reveal i={1} className="mt-4 space-y-2">
          {!list.loading && !list.error && rows.length === 0 && <Empty title={t(`books.approvals.empty${view[0].toUpperCase()}${view.slice(1)}`)} text="" />}
          {rows.map((r) => (
            <Card key={r.id} className="p-3.5" data-request={r.docType}>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <div className="min-w-[200px] flex-1">
                  <p className="text-[13px] font-bold text-ink">{t(`books.approvals.docs.${r.docType}`)}{r.docNumber ? <span className="font-normal text-ink-4"> · {r.docNumber}</span> : null}</p>
                  <p className="text-[11.5px] text-ink-4">{t('books.approvals.by', { name: r.requesterName })} · {String(r.requestedAt).slice(0, 10)} · {r.ruleName}</p>
                </div>
                {r.amount > 0 && <p className="text-[14px] font-bold tabular-nums text-ink">{money(money.toMinor(r.amount))}</p>}
                <div className="flex flex-wrap gap-1.5">
                  <Pill tone={TONE[r.status]}>{t(`books.approvals.status.${r.status}`)}</Pill>
                  {r.status === 'pending' && <Pill tone="grey">{t('books.approvals.step', { n: r.currentStep, total: r.steps.length })}</Pill>}
                </div>
              </div>
              {r.decisions.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-[11.5px] text-ink-3">
                  {r.decisions.map((d, i) => (
                    <li key={i}>{d.decision === 'approve' ? '✓' : '✗'} {d.user_name}{d.comment ? `: ${d.comment}` : ''}</li>
                  ))}
                </ul>
              )}
              {r.status === 'approved' && <p className="mt-2 text-[11.5px] text-ink-3">{t('books.approvals.retry')}</p>}
              {(r.canDecide || (r.status === 'pending' && view === 'mine')) && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {r.canDecide && <Btn icon={Check} onClick={() => decide(r, 'approve')}>{t('books.approvals.approve')}</Btn>}
                  {r.canDecide && <Btn variant="ghost" icon={X} onClick={() => setRejecting(r)}>{t('books.approvals.reject')}</Btn>}
                  {view === 'mine' && r.status === 'pending' && (
                    <Btn variant="ghost" onClick={() => act(async () => (await api.post(`/finance/approvals/${r.id}/cancel`), list.reload(), true), t('books.approvals.cancelled'))}>{t('books.approvals.cancel')}</Btn>
                  )}
                </div>
              )}
            </Card>
          ))}
        </Reveal>
      )}
      {isRules && (
        <Reveal i={1} className="mt-4 space-y-2">
          {!rules.loading && !rules.error && (rules.data || []).length === 0 && <Empty title={t('books.approvals.noRules')} text={t('books.approvals.noRulesText')} />}
          {(rules.data || []).map((r) => (
            <Card key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3.5" data-rule={r.docType}>
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{r.name} <span className="font-normal text-ink-4">· {t(`books.approvals.docs.${r.docType}`)}</span></p>
                <p className="text-[11.5px] text-ink-4">
                  {r.minAmount > 0 ? t('books.approvals.from', { amount: money(money.toMinor(r.minAmount)) }) : t('books.approvals.any')} · {t('books.approvals.stepsLabel')}: {r.steps.map((s) => stepText(s)).join(' → ')}
                </p>
              </div>
              <Pill tone={r.active ? 'green' : 'grey'}>{r.active ? t('books.approvals.turnOn') : t('books.approvals.off')}</Pill>
              <Btn variant="ghost" onClick={() => act(async () => (await api.patch(`/finance/approval-rules/${r.id}`, { active: !r.active, version: r.version }), rules.reload(), true), r.active ? t('books.approvals.ruleOff') : t('books.approvals.ruleOn'))}>
                {r.active ? t('books.approvals.turnOff') : t('books.approvals.turnOn')}
              </Btn>
            </Card>
          ))}
        </Reveal>
      )}
      <FormModal
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title={t('books.approvals.reject')}
        subtitle={rejecting ? `${t(`books.approvals.docs.${rejecting.docType}`)} ${rejecting.docNumber || ''}` : ''}
        fields={[{ key: 'comment', label: t('books.approvals.reason'), type: 'textarea', required: true }]}
        onSubmit={async (v) => !!(await decide(rejecting, 'reject', v.comment))}
      />
      <FormModal
        open={ruleForm}
        onClose={() => setRuleForm(false)}
        title={t('books.approvals.newRule')}
        fields={[
          { key: 'name', label: t('books.approvals.ruleName'), required: true },
          { key: 'docType', label: t('books.approvals.docType'), type: 'select', options: DOCS.map((d) => ({ value: d, label: t(`books.approvals.docs.${d}`) })), default: 'journal_post' },
          { key: 'minAmount', label: t('books.approvals.minAmount'), type: 'number', default: 0 },
          { key: 'a1', label: t('books.approvals.approver1'), type: 'select', options: approverOptions, default: 'manager', required: true },
          { key: 'a2', label: t('books.approvals.approver2'), type: 'select', options: approverOptions, optional: true },
        ]}
        onSubmit={(v) => act(async () => {
          await api.post('/finance/approval-rules', { docType: v.docType, name: v.name, minAmount: Number(v.minAmount) || 0, steps: [toStep(v.a1), ...(v.a2 ? [toStep(v.a2)] : [])] }, crypto.randomUUID());
          rules.reload();
          return true;
        }, t('books.approvals.ruleCreated'))}
      />
    </div>
  );
}
