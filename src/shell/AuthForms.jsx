// Real sign-in forms (VITE_ERP_AUTH=session): sign in (+ 6-digit code when MFA is on), forgot password, reset / activate by link.
// The token travels in the hash: #/reset?tenant=vvs&token=…  (an invite or a reset link from the email).
import { useState } from 'react';
import { ApiError, authPost, setToken } from '../platform/api';
import { PASSWORD_MESSAGES, passwordProblems } from '../platform/auth/policy.js';
import '../platform/auth/messages';
import { useI18n } from '../platform/i18n';
import { Btn, Field, inputCls } from '../ui/ui';

export const resetParams = () => {
  const m = /^#\/?(reset|invite)\?(.*)$/.exec(typeof window !== 'undefined' ? window.location.hash : '');
  if (!m) return null;
  const q = new URLSearchParams(m[2]);
  return { kind: m[1], tenant: q.get('tenant') || '', token: q.get('token') || '' };
};

const errText = (e) => (e instanceof ApiError ? e.message : String(e?.message || e));

export default function AuthForms({ tenant, onSignedIn, showDemoHint }) {
  const { t } = useI18n();
  const link = resetParams();
  const [mode, setMode] = useState(link ? 'reset' : 'signin');
  const [f, setF] = useState({ login: '', password: '', otp: '', password2: '', token: link?.token || '' });
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const run = async (fn) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'mfa_required') setMode('otp');
      else setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const signIn = () =>
    run(async () => {
      const r = await authPost('login', { tenant, login: f.login.trim(), password: f.password, ...(mode === 'otp' ? { otp: f.otp.trim() } : {}) });
      setToken(tenant, r.token);
      if (!onSignedIn(r.user)) {
        setToken(tenant, null);
        setErr(t('auth.notInUi'));
      }
    });
  const forgot = () =>
    run(async () => {
      await authPost('forgot', { tenant, login: f.login.trim() });
      setInfo(t('auth.sentLink'));
    });
  const problems = passwordProblems(f.password, { login: f.login });
  const reset = () =>
    run(async () => {
      if (f.password !== f.password2) throw new Error(t('auth.mismatch'));
      const p = passwordProblems(f.password);
      if (p.length) throw new Error(PASSWORD_MESSAGES[p[0]]);
      await authPost('reset', { token: f.token.trim(), password: f.password });
      setInfo(t('auth.resetDone'));
      setF((s) => ({ ...s, password: '', password2: '' }));
      setMode('signin');
      try {
        window.history.replaceState(null, '', '#/login');
      } catch {
        /* sandboxed frame */
      }
    });
  const submit = (e) => {
    e.preventDefault();
    if (mode === 'forgot') forgot();
    else if (mode === 'reset') reset();
    else signIn();
  };

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-[380px] space-y-3.5 p-4 sm:p-6" data-auth={mode}>
      <h2 className="text-[16px] font-bold text-ink">{mode === 'forgot' ? t('auth.forgotTitle') : mode === 'reset' ? (link?.kind === 'invite' ? t('auth.inviteTitle') : t('auth.resetTitle')) : t('auth.signIn')}</h2>
      {mode === 'forgot' && <p className="text-[12.5px] text-ink-3">{t('auth.forgotText')}</p>}
      {mode !== 'reset' && (
        <Field label={t('auth.login')}>
          <input value={f.login} onChange={set('login')} autoComplete="username" className={inputCls} disabled={mode === 'otp'} />
        </Field>
      )}
      {(mode === 'signin' || mode === 'otp') && (
        <Field label={t('auth.password')}>
          <input type="password" value={f.password} onChange={set('password')} autoComplete="current-password" className={inputCls} disabled={mode === 'otp'} />
        </Field>
      )}
      {mode === 'otp' && (
        <Field label={t('auth.otp')} hint={t('auth.otpHint')}>
          <input value={f.otp} onChange={set('otp')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={inputCls} autoFocus />
        </Field>
      )}
      {mode === 'reset' && (
        <>
          {!link?.token && (
            <Field label={t('auth.token')}>
              <input value={f.token} onChange={set('token')} className={inputCls} />
            </Field>
          )}
          <Field label={t('auth.newPassword')}>
            <input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" className={inputCls} />
          </Field>
          <Field label={t('auth.confirm')}>
            <input type="password" value={f.password2} onChange={set('password2')} autoComplete="new-password" className={inputCls} />
          </Field>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px]">
            {['short', 'no_letter', 'no_digit', 'common'].map((k) => (
              <li key={k} className={f.password && !problems.includes(k) ? 'text-green-700' : 'text-ink-4'}>{t(`auth.rule.${k}`)}</li>
            ))}
          </ul>
        </>
      )}
      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{err}</p>}
      {info && <p role="status" className="rounded-xl bg-green-50 px-3 py-2 text-[12.5px] text-green-800">{info}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Btn type="submit" disabled={busy || (mode !== 'reset' && !f.login) || (mode === 'otp' && f.otp.length !== 6)}>
          {mode === 'forgot' ? t('auth.sendLink') : mode === 'reset' ? t('auth.save') : mode === 'otp' ? t('auth.signIn') : t('auth.signIn')}
        </Btn>
        {mode !== 'signin' && (
          <Btn type="button" variant="ghost" onClick={() => (setMode('signin'), setErr(''), setInfo(''))}>{t('auth.back')}</Btn>
        )}
        {mode === 'signin' && (
          <button type="button" className="text-[12.5px] font-semibold text-brand-700 hover:underline" onClick={() => (setMode('forgot'), setErr(''), setInfo(''))}>{t('auth.forgot')}</button>
        )}
      </div>
      {showDemoHint && mode === 'signin' && <p className="text-[11.5px] text-ink-4">{t('auth.demoHint')}</p>}
    </form>
  );
}
