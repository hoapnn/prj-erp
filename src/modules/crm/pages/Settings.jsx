import { ArrowRight, Check, Copy, RotateCcw } from 'lucide-react';
import { ChannelTile, ConnectionStatus } from '../components/ChannelIcon';
import { copyText } from '../components/channels/shared';
import { Locked, useCrm } from '../components/Modals';
import { CHANNELS } from '../data/channels';
import { useState } from 'react';
import { Btn, Card, CardTitle, Modal, PageHeader, Reveal, Segmented, Toggle, cx, inputCls } from '../../../ui/ui';
import { CustomFieldsEditor } from '../components/CustomFields';
import { THEMES } from '../../../platform/themes';
import { useMetrics, useStore, useUi } from '../store';
import { fmtK } from '../../../platform/format';

function Row({ title, text, children, locked }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[.05] py-3.5 first:border-t-0">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-ink">{title}</p>
        {text && <p className="mt-0.5 text-[12px] text-ink-4">{text}</p>}
      </div>
      {locked ? (
        // read-only for roles without settings:manage: shown as set, not operable
        <span title={locked} className="inline-flex cursor-not-allowed">
          <span inert="" aria-disabled className="pointer-events-none inline-flex opacity-50">
            {children}
          </span>
        </span>
      ) : (
        children
      )}
    </div>
  );
}

export default function Settings({ onNavigate }) {
  const { state, dispatch } = useStore();
  const { toast } = useUi();
  const { can, deny } = useCrm();
  const m = useMetrics();
  const s = state.settings;
  const set = (patch) => dispatch({ type: 'settings/set', patch });
  // workspace-wide CRM settings (targets, formats, notifications, reset) need settings:manage; theme and roundness are personal
  const canManage = can('settings', 'manage');
  const locked = canManage ? null : deny('settings', 'manage');
  const setCrm = (patch) => canManage && set(patch);
  const canExport = can('contacts', 'export');
  const [confirm, setConfirm] = useState(false);
  // the quota field keeps its own text so it can be cleared and retyped; only valid numbers are saved
  const [quotaDraft, setQuotaDraft] = useState(null);
  const rMin = 8;
  const rMax = 28;

  const exportJson = async () => {
    if (!canExport) return;
    // only what this user may see (state is already narrowed to their data scope) and export
    const ok = await copyText(JSON.stringify({ contacts: state.contacts, ...(can('deals', 'export') ? { deals: state.deals } : {}), tasks: state.tasks }, null, 2));
    toast(ok ? 'Workspace data copied as JSON' : 'Copy was blocked in this view', ok ? undefined : { tone: 'error' });
  };

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow="Workspace" title="Settings" subtitle="Make Vạn Vật Số your own: theme, targets and your data. Changes save automatically." />

      {can('channels') && (
      <Reveal i={1}>
        <Card className="p-5">
          <CardTitle
            title="Channels & integrations"
            subtitle={`${Object.values(state.connections).filter((c) => c.status !== 'disconnected').length} of ${Object.keys(CHANNELS).length} connected. Customer messages land in Inbox; Slack gets team alerts.`}
            right={
              <Btn variant="soft" onClick={() => onNavigate('integrations')} className="hidden sm:inline-flex">
                Manage channels <ArrowRight size={14} strokeWidth={2.4} />
              </Btn>
            }
          />
          <div className="mt-4 grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 lg:grid-cols-3">
            {Object.keys(CHANNELS).map((ch) => {
              const c = state.connections[ch] || { status: 'disconnected' };
              return (
                <button key={ch} onClick={() => onNavigate('integrations', { channel: ch })} className="flex min-h-[56px] items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5 text-left ring-1 ring-black/[.04] transition hover:bg-white hover:shadow-card">
                  <ChannelTile channel={ch} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-ink">{CHANNELS[ch].label}</span>
                    <span className="block truncate text-[11.5px] text-ink-4">{c.status === 'disconnected' ? 'Not set up' : c.account}</span>
                  </span>
                  <ConnectionStatus status={c.status} />
                </button>
              );
            })}
          </div>
          <Btn variant="soft" onClick={() => onNavigate('integrations')} className="mt-3 w-full sm:hidden">
            Manage channels <ArrowRight size={14} strokeWidth={2.4} />
          </Btn>
        </Card>
      </Reveal>
      )}

      <Reveal i={1}>
        <Card className="p-5">
          <CardTitle title="Appearance" subtitle="Pick an accent. It recolours the sidebar, charts and buttons." />
          <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
            {Object.entries(THEMES).filter(([, th]) => !th.hidden).map(([k, t]) => {
              const on = s.theme === k;
              const sh = (n) => `rgb(${t.shades[n]})`;
              return (
                <button
                  key={k}
                  onClick={() => set({ theme: k })}
                  aria-pressed={on}
                  className={cx('relative flex flex-col items-center gap-2 rounded-2xl px-2 pb-3 pt-4 transition', on ? 'bg-white shadow-card ring-1 ring-black/[.06]' : 'hover:bg-white/70')}
                >
                  {on && (
                    <span className="absolute right-2 top-2 grid h-[18px] w-[18px] place-items-center rounded-full bg-brand-600 text-white">
                      <Check size={11} strokeWidth={3} />
                    </span>
                  )}
                  <span className="relative h-[54px] w-[54px] rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,.3),0_8px_18px_-8px_rgba(0,0,0,.45)]" style={{ background: `radial-gradient(circle at 32% 28%, ${sh(400)}, ${t.side[1]} 70%)` }}>
                    <span className="absolute bottom-[7px] right-[7px] h-[15px] w-[15px] rounded-full ring-2 ring-white/80" style={{ background: t.accent2 }} />
                  </span>
                  <span className={cx('text-[12px] font-semibold', on ? 'text-ink' : 'text-ink-3')}>{t.label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between text-[12.5px]">
              <span className="font-semibold text-ink-2">Corner roundness</span>
              <span className="font-bold tabular-nums text-ink">{s.radius}px</span>
            </div>
            <input
              type="range"
              min={rMin}
              max={rMax}
              value={s.radius}
              onChange={(e) => set({ radius: Number(e.target.value) })}
              className="range w-full"
              style={{ '--p': `${((s.radius - rMin) / (rMax - rMin)) * 100}%` }}
              aria-label="Corner roundness"
            />
          </div>
        </Card>
      </Reveal>

      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal i={2}>
          <Card className="p-5">
            <CardTitle title="Sales targets" subtitle={canManage ? 'Used by the quota ring, forecast and coverage.' : 'Used by the quota ring, forecast and coverage. Set by your CRM admin.'} />
            <div className="mt-3">
              <Row title="Q4 team quota" text={`Currently ${m.quotaPct}% closed · ${fmtK(m.gap, 1)} to go`} locked={locked}>
                <div className="relative w-[150px]">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[13.5px] font-semibold text-ink-3">$</span>
                  <input
                    type="number"
                    min="10"
                    step="5"
                    value={quotaDraft ?? s.quota}
                    onChange={(e) => {
                      setQuotaDraft(e.target.value);
                      const n = Number(e.target.value);
                      if (e.target.value !== '' && n > 0) setCrm({ quota: n });
                    }}
                    onBlur={() => setQuotaDraft(null)}
                    className={cx(inputCls, 'pl-7 pr-10 text-right font-semibold')}
                    aria-label="Quarterly quota in thousands"
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-ink-3">K</span>
                </div>
              </Row>
              <Row title="Time format" text="How task and meeting times read." locked={locked}>
                <Segmented size="sm" value={s.timeFormat} onChange={(v) => setCrm({ timeFormat: v })} options={[{ value: '12h', label: '1:00 PM' }, { value: '24h', label: '13:00' }]} />
              </Row>
              <Row title="Week starts on" text="Calendar layout." locked={locked}>
                <Segmented size="sm" value={s.weekStart} onChange={(v) => setCrm({ weekStart: v })} options={[{ value: 'mon', label: 'Monday' }, { value: 'sun', label: 'Sunday' }]} />
              </Row>
            </div>
          </Card>
        </Reveal>
        <Reveal i={3}>
          <Card className="p-5">
            <CardTitle title="Notifications" subtitle={canManage ? 'What reaches the bell in the top bar.' : 'What reaches the bell in the top bar. Set by your CRM admin.'} />
            <div className="mt-3">
              {[
                ['dealMoves', 'Deal stage changes', 'When a teammate moves a deal.'],
                ['overdue', 'Overdue follow-ups', 'A nudge each morning.'],
                ['mentions', 'Mentions', 'When someone tags you in a note.'],
                ['digest', 'Weekly digest', 'Monday summary by email.'],
              ].map(([k, t, d]) => (
                <Row key={k} title={t} text={d} locked={locked}>
                  <Toggle checked={s.notify[k]} onChange={(v) => setCrm({ notify: { ...s.notify, [k]: v } })} label={t} />
                </Row>
              ))}
            </div>
          </Card>
        </Reveal>
      </div>

      <Reveal i={4}>
        <Card className="mb-4 p-5">
          <CardTitle title="Custom fields" subtitle={canManage ? 'Extra fields on contacts, deals and companies, for everyone in the CRM.' : 'Extra fields on contacts, deals and companies. Set by your CRM admin.'} />
          <CustomFieldsEditor fields={s.customFields || []} editable={canManage} onChange={(customFields) => setCrm({ customFields })} />
        </Card>
        <Card className="p-5">
          <CardTitle title="Your data" subtitle="Everything is kept in this browser for the demo." />
          <div className="mt-4 flex flex-wrap gap-2">
            <Locked ok={canExport} why={deny('contacts', 'export')}>
              <Btn variant="soft" icon={Copy} onClick={exportJson}>
                Copy data as JSON
              </Btn>
            </Locked>
            <Locked ok={canManage} why={deny('settings', 'manage')}>
              <Btn variant="soft" icon={RotateCcw} onClick={() => setConfirm(true)} className="text-[#c43d3d]">
                Reset demo data
              </Btn>
            </Locked>
          </div>
          <p className="mt-3 text-[12px] text-ink-4">
            {state.contacts.length} contacts · {state.deals.length} deals · {state.tasks.length} tasks
          </p>
        </Card>
      </Reveal>

      <Modal
        open={confirm && canManage}
        onClose={() => setConfirm(false)}
        title="Reset demo data?"
        subtitle="Contacts, deals, tasks and settings go back to how they started."
        width={420}
        footer={
          <>
            <Btn variant="ghost" onClick={() => setConfirm(false)}>
              Keep my changes
            </Btn>
            <Btn
              onClick={() => {
                dispatch({ type: 'reset' });
                setConfirm(false);
                toast('Demo data reset');
              }}
            >
              Reset
            </Btn>
          </>
        }
      >
        <p className="text-[13px] text-ink-3">This can’t be undone.</p>
      </Modal>
    </div>
  );
}
