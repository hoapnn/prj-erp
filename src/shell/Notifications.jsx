// Notification center: the full history with an unread filter, and per-kind channel preferences (in-app now, email saved for later).
import { Bell, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { MODULES } from '../platform/data/erp';
import { useI18n } from '../platform/i18n';
import { NOTIFY_KINDS, notifyKind, useNotificationPrefs, useNotifications } from '../platform/store';
import { Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented, Toggle, cx } from '../ui/ui';
import './messages.notifications';

const MOD = Object.fromEntries(MODULES.map((m) => [m.id, m]));

export default function Notifications({ onNavigate }) {
  const { t } = useI18n();
  const all = useNotifications();
  const prefs = useNotificationPrefs();
  const [tab, setTab] = useState('inbox');
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [mod, setMod] = useState('all');
  const modules = [...new Set(all.list.map((n) => n.module))];
  const list = all.list.filter((n) => (!onlyUnread || !n.read) && (mod === 'all' || n.module === mod));
  const kindsPresent = [...new Set([...NOTIFY_KINDS, ...all.list.map(notifyKind)])];
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5" data-screen="notifications">
      <PageHeader eyebrow={t('shell.page.notifications')} title={t('shell.page.notifications')} subtitle={t('shell.notif.subtitle')} actions={tab === 'inbox' && all.unread > 0 && <Btn variant="soft" icon={CheckCheck} onClick={all.readAll}>{t('shell.notifications.markAll')}</Btn>} />
      <Reveal className="mt-5 flex flex-wrap items-center gap-2">
        <Segmented value={tab} onChange={setTab} options={['inbox', 'settings'].map((k) => ({ value: k, label: t(`shell.notif.tab.${k}`) }))} />
        {tab === 'inbox' && <Segmented size="sm" value={onlyUnread ? 'unread' : 'all'} onChange={(v) => setOnlyUnread(v === 'unread')} options={[{ value: 'all', label: t('shell.notif.all') }, { value: 'unread', label: `${t('shell.notif.unread')}${all.unread ? ` (${all.unread})` : ''}` }]} />}
        {tab === 'inbox' && modules.length > 1 && (
          <select value={mod} onChange={(e) => setMod(e.target.value)} aria-label={t('shell.notif.allModules')} className="h-9 rounded-full bg-[#f1f3f2] px-3 text-[12.5px] outline-none">
            <option value="all">{t('shell.notif.allModules')}</option>
            {modules.map((m) => <option key={m} value={m}>{MOD[m]?.name || m}</option>)}
          </select>
        )}
      </Reveal>
      {tab === 'inbox' ? (
        <Reveal i={1} className="mt-4 space-y-2">
          {list.length === 0 && <Empty icon={Bell} title={t('shell.notif.empty')} text="" />}
          {list.map((n) => (
            <Card key={n.id} className={cx('flex flex-wrap items-center gap-3 p-3.5', !n.read && 'ring-1 ring-brand-200')} data-notification={n.read ? 'read' : 'unread'}>
              <div className="min-w-[220px] flex-1">
                <p className={cx('text-[13px] leading-snug', n.read ? 'text-ink-3' : 'font-semibold text-ink')}>{n.title}</p>
                <p className="mt-0.5 text-[11.5px] text-ink-4">{MOD[n.module]?.name || n.module} · {n.meta}</p>
              </div>
              <Pill tone="grey">{t(`shell.notif.kinds.${notifyKind(n)}`)}</Pill>
              <div className="flex gap-1.5">
                {n.page && <Btn variant="soft" onClick={() => { all.read(n.id); onNavigate(n.page, n.conversation ? { conversation: n.conversation } : n.params || null); }}>{t('shell.notif.open')}</Btn>}
                {!n.read && <Btn variant="ghost" onClick={() => all.read(n.id)}>{t('shell.notif.markRead')}</Btn>}
              </div>
            </Card>
          ))}
        </Reveal>
      ) : (
        <Reveal i={1} className="mt-4">
          <p className="mb-3 max-w-[640px] text-[12.5px] text-ink-3">{t('shell.notif.settingsHint')}</p>
          <div className="overflow-hidden rounded-[var(--radius)] bg-soft ring-1 ring-black/[.035]">
            <div className="grid grid-cols-[1fr_88px_72px] gap-2 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-ink-4">
              <span>{t('shell.notif.kind')}</span><span>{t('shell.notif.channelApp')}</span><span>{t('shell.notif.channelEmail')}</span>
            </div>
            {kindsPresent.map((k) => (
              <div key={k} className="grid grid-cols-[1fr_88px_72px] items-center gap-2 border-t border-black/[.05] bg-white/60 px-4 py-2.5" data-kind={k}>
                <span className="text-[13px] font-semibold text-ink">{t(`shell.notif.kinds.${k}`)}</span>
                <Toggle checked={prefs.get(k).app} onChange={(v) => prefs.set(k, { app: v })} label={`${t(`shell.notif.kinds.${k}`)} · ${t('shell.notif.channelApp')}`} />
                <Toggle checked={prefs.get(k).email} onChange={(v) => prefs.set(k, { email: v })} label={`${t(`shell.notif.kinds.${k}`)} · ${t('shell.notif.channelEmail')}`} />
              </div>
            ))}
          </div>
        </Reveal>
      )}
    </div>
  );
}
