// Security of the signed-in person on the server: two-step verification (TOTP), change password, sessions.
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Btn, Card, Field, Pill, inputCls } from '../../ui/ui';
import { LoadError, useAct, useLoad, useMasterApi } from '../master/kit';
import { PASSWORD_MESSAGES, passwordProblems } from './policy.js';
import './messages';

export default function ServerSecurity() {
  const api = useMasterApi();
  return api ? <Panel api={api} /> : null;
}

function Panel({ api }) {
  const { t } = useI18n();
  const act = useAct();
  const me = useLoad(() => api.get('/auth/me'), [api]);
  const sessions = useLoad(() => api.get('/auth/sessions'), [api]);
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [off, setOff] = useState({ open: false, password: '', code: '' });
  const [pw, setPw] = useState({ current: '', next: '' });
  const mfa = me.data?.user?.mfa_enabled;
  const problems = passwordProblems(pw.next);
  return (
    <Card className="mt-4 space-y-5 p-5" data-testid="server-security">
      <h3 className="text-[14px] font-bold text-ink">{t('auth.sec.title')}</h3>
      <LoadError error={me.error} onRetry={me.reload} />
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold text-ink">{t('auth.sec.mfa')}</span>
          <Pill tone={mfa ? 'green' : 'amber'}>{mfa ? t('auth.sec.on') : t('auth.sec.off')}</Pill>
          {!mfa && !setup && <Btn variant="soft" onClick={() => act(async () => setSetup(await api.post('/auth/mfa/setup', {})))}>{t('auth.sec.enable')}</Btn>}
          {mfa && !off.open && <Btn variant="ghost" onClick={() => setOff({ open: true, password: '', code: '' })}>{t('auth.sec.disable')}</Btn>}
        </div>
        {setup && (
          <div className="space-y-2 rounded-xl bg-black/[0.03] p-3">
            <p className="text-[12.5px] text-ink-3">{t('auth.sec.setupText')}</p>
            <p className="break-all text-[12px] text-ink-2">{t('auth.sec.secret')}: <code data-testid="mfa-secret">{setup.secret}</code></p>
            <p className="break-all text-[11.5px] text-ink-4">{t('auth.sec.uri')}: {setup.uri}</p>
            <div className="flex max-w-[320px] gap-2">
              <input aria-label={t('auth.sec.code')} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={6} className={inputCls} />
              <Btn disabled={code.length !== 6} onClick={() => act(async () => (await api.post('/auth/mfa/enable', { code }), setSetup(null), setCode(''), me.reload()), t('auth.sec.mfaOn'))}>{t('auth.sec.confirm')}</Btn>
            </div>
          </div>
        )}
        {off.open && (
          <div className="grid max-w-[420px] gap-2 rounded-xl bg-black/[0.03] p-3">
            <p className="text-[12.5px] font-semibold text-ink">{t('auth.sec.disableTitle')}</p>
            <input aria-label={t('auth.password')} type="password" placeholder={t('auth.password')} value={off.password} onChange={(e) => setOff({ ...off, password: e.target.value })} className={inputCls} />
            <input aria-label={t('auth.sec.code')} placeholder={t('auth.sec.code')} value={off.code} onChange={(e) => setOff({ ...off, code: e.target.value })} maxLength={6} className={inputCls} />
            <div className="flex gap-2">
              <Btn onClick={() => act(async () => (await api.post('/auth/mfa/disable', { password: off.password, code: off.code }), setOff({ open: false, password: '', code: '' }), me.reload()), t('auth.sec.mfaOff'))}>{t('auth.sec.disable')}</Btn>
              <Btn variant="ghost" onClick={() => setOff({ open: false, password: '', code: '' })}>{t('auth.back')}</Btn>
            </div>
          </div>
        )}
      </div>
      <form
        className="grid max-w-[420px] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (problems.length) return act(async () => { throw new Error(PASSWORD_MESSAGES[problems[0]]); });
          act(async () => (await api.post('/auth/password', { current: pw.current, password: pw.next }), setPw({ current: '', next: '' }), sessions.reload()), t('auth.sec.pwChanged'));
        }}
      >
        <span className="text-[13px] font-semibold text-ink">{t('auth.sec.changePw')}</span>
        <Field label={t('auth.sec.current')}><input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" className={inputCls} /></Field>
        <Field label={t('auth.newPassword')}><input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" className={inputCls} /></Field>
        <div><Btn type="submit" variant="soft" disabled={!pw.current || !pw.next}>{t('auth.sec.changePw')}</Btn></div>
      </form>
      <div className="space-y-2">
        <span className="text-[13px] font-semibold text-ink">{t('auth.sec.sessions')}</span>
        {(sessions.data || []).map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-black/[0.03] p-2.5 text-[12.5px] text-ink-3">
            <span className="min-w-[160px] flex-1 truncate">{s.current ? t('auth.sec.thisDevice') : (s.user_agent || '—').slice(0, 60)} · {s.method}</span>
            <span>{t('auth.sec.lastSeen', { date: String(s.last_seen_at).slice(0, 16).replace('T', ' ') })}</span>
            {!s.current && <Btn variant="ghost" onClick={() => act(async () => (await api.del(`/auth/sessions/${s.id}`), sessions.reload()), t('auth.sec.revoked'))}>{t('auth.sec.revoke')}</Btn>}
          </div>
        ))}
      </div>
    </Card>
  );
}
