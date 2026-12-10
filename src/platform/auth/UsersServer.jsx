// Users and roles on the server: invite, assign a role per module (applies on the person's next request), lock / unlock.
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Empty, PageHeader, Pill, Reveal } from '../../ui/ui';
import { FormModal, LoadError, NeedsServer, useAct, useLoad, useMasterApi } from '../master/kit';
import './messages';

const TONE = { active: 'green', invited: 'amber', locked: 'red', disabled: 'grey' };

export default function UsersServer() {
  const api = useMasterApi();
  return api ? <Page api={api} /> : <NeedsServer />;
}

function Page({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const users = useLoad(() => api.get('/admin/users'), [api]);
  const roles = useLoad(() => api.get('/admin/roles'), [api]);
  const [form, setForm] = useState(false);
  const [link, setLink] = useState('');
  const rows = users.data || [];
  const modules = [...new Set((roles.data || []).map((r) => r.module_id))];
  const setRole = (u, module, roleId) => act(async () => (await api.post(`/admin/users/${u.id}/role`, { module, roleId: roleId || null }), users.reload()), t('auth.users.saved'));
  const status = (u, s) => act(async () => (await api.post(`/admin/users/${u.id}/status`, { status: s }), users.reload()), t('auth.users.saved'));
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader eyebrow={t('shell.nav.adminUsers')} title={t('auth.users.title')} subtitle={t('auth.users.subtitle')} actions={<Btn icon={UserPlus} onClick={() => setForm(true)}>{t('auth.users.invite')}</Btn>} />
      <LoadError error={users.error || roles.error} onRetry={() => (users.reload(), roles.reload())} />
      {link && <p className="mt-4 break-all rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-900" data-testid="invite-link">{t('auth.users.inviteLink')}: {link}</p>}
      <Reveal i={1} className="mt-5 space-y-2">
        {!users.loading && !users.error && rows.length === 0 && <Empty title={t('auth.users.empty')} text="" />}
        {rows.map((u) => (
          <Card key={u.id} className="space-y-2 p-3.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <div className="min-w-[200px] flex-1">
                <p className="text-[13px] font-bold text-ink">{u.name} <span className="font-normal text-ink-4">· {u.code}{u.email ? ` · ${u.email}` : ''}</span></p>
                <p className="text-[11.5px] text-ink-4">{u.last_login_at ? `${t('auth.users.lastLogin')}: ${String(u.last_login_at).slice(0, 16).replace('T', ' ')}` : t('auth.users.never')}{u.locked_until && new Date(u.locked_until) > new Date() ? ` · ${t('auth.users.locked', { date: String(u.locked_until).slice(0, 16).replace('T', ' ') })}` : ''}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Pill tone={TONE[u.status]}>{t(`auth.users.status.${u.status}`)}</Pill>
                {u.mfa_enabled && <Pill tone="blue">{t('auth.users.mfa')}</Pill>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {u.status === 'invited' && <Btn variant="soft" onClick={() => act(async () => { const r = await api.post(`/admin/users/${u.id}/invite`, {}); if (r.token) setLink(inviteUrl(r.token, api.tenantId)); }, t('auth.users.invited'))}>{t('auth.users.resend')}</Btn>}
                {u.status === 'active' && <Btn variant="ghost" onClick={() => status(u, 'disabled')}>{t('auth.users.disable')}</Btn>}
                {u.status === 'disabled' && <Btn variant="ghost" onClick={() => status(u, 'active')}>{t('auth.users.enable')}</Btn>}
                {u.mfa_enabled && <Btn variant="ghost" onClick={() => act(async () => (await api.post(`/admin/users/${u.id}/mfa-reset`, {}), users.reload()), t('auth.users.saved'))}>{t('auth.users.resetMfa')}</Btn>}
              </div>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map((m) => (
                <label key={m} className="flex items-center gap-2 text-[12px] text-ink-3">
                  <span className="w-[84px] shrink-0 font-semibold">{m}</span>
                  <select aria-label={`${u.code} ${m}`} value={u.roles?.[m]?.roleId || ''} onChange={(e) => setRole(u, m, e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-black/10 bg-white px-2 text-[12.5px] text-ink">
                    <option value="">{t('auth.users.none')}</option>
                    {(roles.data || []).filter((r) => r.module_id === m).map((r) => <option key={r.id} value={r.id}>{r.name} ({r.level})</option>)}
                  </select>
                </label>
              ))}
            </div>
          </Card>
        ))}
      </Reveal>
      <FormModal
        open={form}
        onClose={() => setForm(false)}
        title={t('auth.users.invite')}
        fields={[
          { key: 'code', label: t('auth.users.code'), required: true },
          { key: 'name', label: t('auth.users.name'), required: true },
          { key: 'email', label: t('auth.users.email'), required: true },
        ]}
        onSubmit={(v) => act(async () => {
          const r = await api.post('/admin/users', { code: v.code.trim().toLowerCase(), name: v.name.trim(), email: v.email.trim() }, crypto.randomUUID());
          if (r.token) setLink(inviteUrl(r.token, api.tenantId));
          users.reload();
          return true;
        }, t('auth.users.invited'))}
      />
    </div>
  );
}

const inviteUrl = (token, tenant) => `${window.location.href.split('#')[0]}#/invite?tenant=${tenant}&token=${token}`;
