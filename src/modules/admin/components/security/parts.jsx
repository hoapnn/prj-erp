// Form-row building blocks for the Security page (same rhythm as the CRM Settings page).
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { cx } from '../../../../ui/ui';

export function Row({ title, text, children, dim, className, id }) {
  return (
    <div className={cx('flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-t border-black/[.05] py-3.5 first:border-t-0', dim && 'opacity-50', className)}>
      <div className="min-w-0 max-w-[560px] flex-1 basis-[220px]">
        <p id={id} className="text-[13px] font-semibold text-ink">
          {title}
        </p>
        {text && <p className="mt-0.5 text-[12px] leading-snug text-ink-4">{text}</p>}
      </div>
      {children}
    </div>
  );
}

/** Disables every control inside when the viewer can't manage security (fieldset semantics, no layout box) */
export function Ctl({ ro, children, className }) {
  // a scrolling strip must stay keyboard-reachable, and nothing inside a disabled fieldset is focusable: the scroller goes outside
  const scrolls = /overflow/.test(className || '');
  const field = (
    <fieldset disabled={ro} className={cx('m-0 min-w-0 border-0 p-0', ro && 'cursor-not-allowed opacity-60 [&_*]:cursor-not-allowed', scrolls ? 'w-max min-w-full' : className)}>
      {children}
    </fieldset>
  );
  return scrolls ? <div className={className}>{field}</div> : field;
}

const NOTE = {
  red: ['bg-[#fdecec] text-[#a83232]', CircleAlert],
  amber: ['bg-[#fdf3dc] text-[#8a5a06]', TriangleAlert],
  green: ['bg-brand-50 text-brand-800', CircleCheck],
  grey: ['bg-[#eef0ef] text-ink-2', Info],
};
export function Note({ tone = 'grey', children, action, className }) {
  const [cls, Icon] = NOTE[tone];
  return (
    <div role={tone === 'red' ? 'alert' : undefined} className={cx('flex flex-wrap items-start gap-x-2.5 gap-y-2 rounded-xl px-3 py-2.5 text-[12.5px] leading-snug', cls, className)}>
      <Icon size={15} strokeWidth={2.3} className="mt-[1px] shrink-0" />
      <div className="min-w-0 flex-1 basis-[200px]">{children}</div>
      {action}
    </div>
  );
}

export const selectCls =
  'h-10 rounded-xl bg-white pl-3 pr-8 text-[16px] font-semibold text-ink-2 shadow-chip outline-none focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] disabled:bg-[#f4f6f5] sm:text-[13px]';
