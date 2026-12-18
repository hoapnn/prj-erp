import { Globe, Moon, Sun } from 'lucide-react';
import { useI18n } from '../platform/i18n';
import { LOCALES } from '../platform/i18n/config';
import { useColorScheme } from '../platform/scheme';
import { useStore } from '../platform/store';

// A filled pill: "ink" is light in dark mode, so the text colour flips with it (see index.css .bg-ink rule)
const pill = (on) => `flex-1 whitespace-nowrap rounded-full px-2 py-1 text-[12px] font-semibold transition ${on ? 'bg-ink text-white' : 'bg-soft text-ink-3 hover:text-ink'}`;

/** Language and light/dark switches. Shared by the account menu in the top bar and the one at the bottom of the sidebar. */
export default function PrefsPanel() {
  const { t, locale, setLocale } = useI18n();
  const { dispatch } = useStore();
  const { scheme, setMode } = useColorScheme();
  return (
    <div className="mt-1 space-y-2 border-t border-black/5 px-3 py-2.5" data-testid="prefs-menu">
      <div className="flex items-center gap-2">
        <Globe size={15} className="shrink-0 text-ink-3" aria-hidden />
        <div role="group" aria-label={t('shell.account.language')} className="flex flex-1 gap-1">
          {LOCALES.filter((l) => l.ready).map((l) => (
            <button key={l.code} type="button" lang={l.code} aria-pressed={locale === l.code} aria-label={l.label} title={l.label} data-testid={`lang-${l.code}`}
              onClick={() => { setLocale(l.code); dispatch({ type: 'prefs/set', patch: { language: l.code } }); }} className={pill(locale === l.code)}>
              {l.code === 'zh' ? l.label : l.code.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2">
        {scheme === 'dark' ? <Moon size={15} className="shrink-0 text-ink-3" aria-hidden /> : <Sun size={15} className="shrink-0 text-ink-3" aria-hidden />}
        <div role="group" aria-label={t('shell.account.appearance')} className="flex flex-1 gap-1">
          {[['light', 'shell.account.themeLight'], ['dark', 'shell.account.themeDark']].map(([m, k]) => (
            <button key={m} type="button" aria-pressed={scheme === m} data-testid={`scheme-${m}`} onClick={() => setMode(m)} className={pill(scheme === m)}>{t(k)}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
