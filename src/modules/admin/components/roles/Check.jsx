import { Check as CheckIcon, Minus } from 'lucide-react';
import { cx } from '../../../../ui/ui';

/**
 * Tri-state checkbox for the permission matrix. state: true | false | 'mixed'.
 * Read-only cells keep checkbox semantics (aria-readonly) but use a softer look.
 */
export function Check({ state, onChange, label, readOnly, size = 18, className }) {
  const on = state === true || state === 'mixed';
  const box = (
    <span
      aria-hidden
      className={cx(
        'grid place-items-center rounded-[6px] transition-colors duration-150',
        readOnly
          ? on
            ? 'bg-brand-100 text-brand-700'
            : 'bg-transparent ring-1 ring-inset ring-black/[.09]'
          : on
            ? 'bg-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.22)]'
            : 'bg-white ring-1 ring-inset ring-black/[.18] group-hover:ring-brand-400',
      )}
      style={{ width: size, height: size }}
    >
      {state === true ? <CheckIcon size={Math.round(size * 0.68)} strokeWidth={3.2} /> : state === 'mixed' ? <Minus size={Math.round(size * 0.68)} strokeWidth={3.2} /> : null}
    </span>
  );
  if (readOnly)
    return (
      <span role="checkbox" aria-checked={state === 'mixed' ? 'mixed' : !!state} aria-readonly="true" aria-label={label} className={cx('inline-grid h-9 w-9 place-items-center', className)}>
        {box}
      </span>
    );
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={state === 'mixed' ? 'mixed' : !!state}
      aria-label={label}
      onClick={() => onChange(state !== true)}
      className={cx('group inline-grid h-9 w-9 place-items-center rounded-lg outline-none transition hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-300', className)}
    >
      {box}
    </button>
  );
}
