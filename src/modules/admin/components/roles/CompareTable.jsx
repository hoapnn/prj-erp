import { Check as CheckIcon } from 'lucide-react';
import { Fragment } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { Card, CardTitle, Pill, cx } from '../../../../ui/ui';
import { ScopeBadge } from '../common';
import { useResourceLabel } from './PermissionMatrix';
import { resourcesOf } from './perm';

/** All roles of a module as columns, every resource·action as a row */
export default function CompareTable({ module, roles, membersOf, onPick }) {
  const { t } = useI18n();
  const label = useResourceLabel();
  const resources = resourcesOf(module);
  const hasScope = module !== 'admin';
  const colW = 128;
  return (
    <Card className="p-5">
      <CardTitle title={t('adminRoles.compareView.title', { module: t(`admin.modules.${module}`) })} subtitle={t('adminRoles.compareView.text')} />
      <div className="-mx-5 mt-4 overflow-x-auto px-5 pb-1">
        <table className="w-full border-separate border-spacing-0 text-left" style={{ minWidth: 190 + colW * roles.length }}>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-[2] min-w-[170px] bg-soft pb-3 pr-3 align-bottom text-[11px] font-bold uppercase tracking-[0.06em] text-ink-4">
                {t('adminRoles.compareView.permission')}
              </th>
              {roles.map((r) => (
                <th key={r.id} scope="col" className="px-1.5 pb-3 align-bottom" style={{ width: colW }}>
                  <button type="button" onClick={() => onPick(r.id)} className="block w-full rounded-xl px-2 py-1.5 text-center transition hover:bg-white hover:shadow-card">
                    <span className="block text-[12.5px] font-bold leading-tight text-ink">{r.name}</span>
                    <span className="mt-1 inline-flex">
                      <Pill tone={r.builtIn ? 'grey' : 'violet'}>{t(r.builtIn ? 'admin.builtIn' : 'admin.custom')}</Pill>
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-[12.5px]">
            {hasScope && (
              <tr>
                <th scope="row" className="sticky left-0 z-[1] border-t border-black/[.06] bg-soft py-2 pr-3 font-semibold text-ink-2">
                  {t('adminRoles.compareView.scope')}
                </th>
                {roles.map((r) => (
                  <td key={r.id} className="border-t border-black/[.06] px-1.5 py-2 text-center">
                    <ScopeBadge scope={r.scope} />
                  </td>
                ))}
              </tr>
            )}
            <tr>
              <th scope="row" className="sticky left-0 z-[1] border-t border-black/[.06] bg-soft py-2 pr-3 font-semibold text-ink-2">
                {t('adminRoles.compareView.members')}
              </th>
              {roles.map((r) => (
                <td key={r.id} className="border-t border-black/[.06] px-1.5 py-2 text-center font-bold tabular-nums text-ink">
                  {membersOf(r.id).length}
                </td>
              ))}
            </tr>
            {resources.map((res) => (
              <Fragment key={res.id}>
                <tr>
                  <th scope="rowgroup" colSpan={1} className="sticky left-0 z-[1] bg-soft pb-1 pr-3 pt-4 text-[11px] font-bold uppercase tracking-[0.06em] text-ink-4">
                    {label(module, res)}
                  </th>
                  <td colSpan={roles.length} className="pt-4" />
                </tr>
                {res.actions.map((a) => (
                  <tr key={a} className="hover:[&>*]:bg-white/80">
                    <th scope="row" className="sticky left-0 z-[1] rounded-l-lg border-t border-black/[.045] bg-soft py-1.5 pl-2.5 pr-3 font-medium text-ink-2">
                      {t(`admin.actions.${a}`)}
                    </th>
                    {roles.map((r, i) => {
                      const on = !!r.permissions?.[res.id]?.includes(a);
                      return (
                        <td key={r.id} className={cx('border-t border-black/[.045] px-1.5 py-1.5 text-center', i === roles.length - 1 && 'rounded-r-lg')}>
                          {on ? (
                            <span className="inline-grid h-5 w-5 place-items-center rounded-full bg-brand-100 text-brand-700" title={t('adminRoles.compareView.yes')}>
                              <CheckIcon size={12} strokeWidth={3.2} />
                              <span className="sr-only">{t('adminRoles.compareView.yes')}</span>
                            </span>
                          ) : (
                            <span className="text-ink-4/50" title={t('adminRoles.compareView.no')}>
                              <span aria-hidden>–</span>
                              <span className="sr-only">{t('adminRoles.compareView.no')}</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
