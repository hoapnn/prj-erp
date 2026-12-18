import { useI18n } from '../../../../platform/i18n';
import { cx } from '../../../../ui/ui';
import { Check } from './Check';
import { allState, columnState, columnsOf, resourcesOf, rowState, setAll, setCell, setColumn, setRow } from './perm';

/** Translated resource label, falling back to the catalog's English label */
export function useResourceLabel() {
  const { t } = useI18n();
  return (module, r) => {
    const key = `adminRoles.resources.${module}.${r.id}`;
    const v = t(key);
    return v === key ? r.label : v;
  };
}

/**
 * Rows = the module's resources, columns = the union of their actions.
 * Phones get one card per resource with toggle chips instead of a wide table.
 */
export default function PermissionMatrix({ module, permissions, editable, onChange }) {
  const { t } = useI18n();
  const label = useResourceLabel();
  const resources = resourcesOf(module);
  const cols = columnsOf(module);
  const perms = permissions || {};
  const act = (a) => t(`admin.actions.${a}`);
  const ro = !editable;

  return (
    <>
      <div tabIndex={0} role="region" aria-label={t('adminRoles.matrix.scroll')} className="-mx-1 hidden overflow-x-auto px-1 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-400/70 sm:block">
        <table className="w-full border-separate border-spacing-0 text-left" style={{ minWidth: 220 + 64 * (cols.length + 1) }}>
          <thead>
            <tr className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-4">
              <th scope="col" className="sticky left-0 z-[1] bg-soft px-2 pb-2 align-bottom font-bold">
                {t('adminRoles.matrix.resource')}
              </th>
              <th scope="col" className="w-[64px] border-r border-black/[.06] px-1 pb-1 text-center align-bottom font-bold">
                <span className="block">{t('adminRoles.matrix.all')}</span>
                <Check state={allState(module, perms)} readOnly={ro} onChange={(on) => onChange(setAll(module, on))} label={t('adminRoles.matrix.all')} />
              </th>
              {cols.map((a) => (
                <th key={a} scope="col" className="w-[64px] px-1 pb-1 text-center align-bottom font-bold">
                  <span className="block whitespace-nowrap">{act(a)}</span>
                  <Check state={columnState(module, perms, a)} readOnly={ro} onChange={(on) => onChange(setColumn(module, perms, a, on))} label={t('adminRoles.matrix.column', { action: act(a) })} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {resources.map((r) => {
              const name = label(module, r);
              const granted = perms[r.id] || [];
              return (
                <tr key={r.id} className="group/row [&>*]:border-t [&>*]:border-black/[.05] hover:[&>*]:bg-white/80">
                  <th scope="row" className="sticky left-0 z-[1] rounded-l-xl bg-soft px-2 py-1 text-[12.5px] font-semibold text-ink group-hover/row:bg-[#fafbfa]">
                    <span className="block whitespace-nowrap">{name}</span>
                  </th>
                  <td className="border-r border-black/[.06] px-1 py-0.5 text-center">
                    <Check state={rowState(module, perms, r.id)} readOnly={ro} onChange={(on) => onChange(setRow(module, perms, r.id, on))} label={t('adminRoles.matrix.allRow', { resource: name })} />
                  </td>
                  {cols.map((a, i) => (
                    <td key={a} className={cx('px-1 py-0.5 text-center', i === cols.length - 1 && 'rounded-r-xl')}>
                      {r.actions.includes(a) ? (
                        <Check state={granted.includes(a)} readOnly={ro} onChange={(on) => onChange(setCell(module, perms, r.id, a, on))} label={t('adminRoles.matrix.cell', { action: act(a), resource: name })} />
                      ) : (
                        <span aria-hidden className="inline-block h-1 w-1 rounded-full bg-black/[.08]" />
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* phones: a card per resource, actions as toggle chips */}
      <ul className="space-y-2 sm:hidden">
        {resources.map((r) => {
          const name = label(module, r);
          const granted = perms[r.id] || [];
          return (
            <li key={r.id} className="rounded-2xl bg-white/70 p-3 ring-1 ring-black/[.04]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-ink">{name}</span>
                <span className="-my-1.5 -mr-1.5 flex items-center gap-1 text-[11px] font-semibold text-ink-4">
                  {t('adminRoles.matrix.all')}
                  <Check state={rowState(module, perms, r.id)} readOnly={ro} onChange={(on) => onChange(setRow(module, perms, r.id, on))} label={t('adminRoles.matrix.allRow', { resource: name })} />
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {r.actions.map((a) => {
                  const on = granted.includes(a);
                  const cls = cx(
                    'inline-flex h-8 items-center rounded-full px-3 text-[12px] font-semibold transition',
                    on ? (ro ? 'bg-brand-100 text-brand-800' : 'bg-brand-600 text-white') : ro ? 'bg-transparent text-ink-4 ring-1 ring-inset ring-black/[.08]' : 'bg-white text-ink-3 shadow-chip',
                  );
                  return ro ? (
                    <span key={a} role="checkbox" aria-checked={on} aria-readonly="true" className={cls}>
                      {act(a)}
                    </span>
                  ) : (
                    <button key={a} type="button" role="checkbox" aria-checked={on} aria-label={t('adminRoles.matrix.cell', { action: act(a), resource: name })} onClick={() => onChange(setCell(module, perms, r.id, a, !on))} className={cls}>
                      {act(a)}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
