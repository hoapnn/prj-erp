import { Building2, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { Avatar, cx } from '../../../../ui/ui';
import { useDirectory } from '../common';
import { shortName } from './deptUtils';

/**
 * Keyboard-accessible department tree (WAI-ARIA tree pattern):
 * ↑/↓ move, → expands or enters, ← collapses or goes to the parent, Home/End, Enter/Space selects.
 */
export default function DeptTree({ kids, counts, selectedId, onSelect, expanded, setExpanded }) {
  const { t } = useI18n();
  const { userById, deptById } = useDirectory();
  const [focusId, setFocusId] = useState(selectedId);
  const refs = useRef({});
  useEffect(() => setFocusId(selectedId), [selectedId]);

  // visible order, for arrow-key moves
  const visible = [];
  const walk = (d) => {
    visible.push(d.id);
    if (expanded.has(d.id)) (kids[d.id] || []).forEach(walk);
  };
  (kids.__top || []).forEach(walk);
  // the focusable item must be visible (a collapsed ancestor hides it)
  const tabId = visible.includes(focusId) ? focusId : visible.includes(selectedId) ? selectedId : visible[0];

  const focus = (id) => {
    if (!id) return;
    setFocusId(id);
    refs.current[id]?.focus();
  };
  const toggle = (id, open) =>
    setExpanded((s) => {
      const n = new Set(s);
      (open ?? !n.has(id)) ? n.add(id) : n.delete(id);
      return n;
    });

  const onKey = (e, d) => {
    const i = visible.indexOf(d.id);
    const children = kids[d.id] || [];
    const open = expanded.has(d.id);
    switch (e.key) {
      case 'ArrowDown':
        focus(visible[Math.min(visible.length - 1, i + 1)]);
        break;
      case 'ArrowUp':
        focus(visible[Math.max(0, i - 1)]);
        break;
      case 'Home':
        focus(visible[0]);
        break;
      case 'End':
        focus(visible[visible.length - 1]);
        break;
      case 'ArrowRight':
        if (children.length && !open) toggle(d.id, true);
        else if (children.length) focus(children[0].id);
        break;
      case 'ArrowLeft':
        if (children.length && open) toggle(d.id, false);
        else if (d.parent && deptById[d.parent]) focus(d.parent);
        break;
      case 'Enter':
      case ' ':
        onSelect(d.id, { fromKeyboard: true });
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  // a render function, not a component: nodes keep their DOM (and focus) across re-renders
  const renderNode = (d, depth) => {
    const children = kids[d.id] || [];
    const open = expanded.has(d.id);
    const head = userById[d.head];
    const sel = d.id === selectedId;
    return (
      <li key={d.id} role="none">
        <div
          ref={(el) => (refs.current[d.id] = el)}
          role="treeitem"
          aria-level={depth + 1}
          aria-expanded={children.length ? open : undefined}
          aria-selected={sel}
          tabIndex={d.id === tabId ? 0 : -1}
          onClick={() => {
            setFocusId(d.id);
            onSelect(d.id);
          }}
          onKeyDown={(e) => onKey(e, d)}
          className={cx(
            'group relative flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl py-1 pl-1 pr-2 outline-none transition focus-visible:ring-2 focus-visible:ring-brand-400/70',
            sel ? 'bg-white shadow-card ring-1 ring-black/[.05]' : 'hover:bg-white/70',
          )}
        >
          {sel && <span aria-hidden className="absolute bottom-2.5 left-0 top-2.5 w-[3px] rounded-full bg-brand-500" />}
          <button
            type="button"
            tabIndex={-1}
            aria-hidden={!children.length}
            aria-label={t(open ? 'adminOrg.tree.collapse' : 'adminOrg.tree.expand', { name: d.name })}
            onClick={(e) => {
              e.stopPropagation();
              toggle(d.id);
            }}
            className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-lg text-ink-4 transition hover:bg-black/5 hover:text-ink', !children.length && 'invisible')}
          >
            <ChevronRight size={14} strokeWidth={2.4} className={cx('transition-transform duration-200', open && 'rotate-90')} />
          </button>
          {head ? (
            <Avatar name={head.name} size={26} me={head.id === 'ava'} />
          ) : (
            <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full bg-[#eef0ef] text-ink-4">
              <Building2 size={12} />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className={cx('block truncate text-[13px] font-semibold', sel ? 'text-ink' : 'text-ink-2')} title={d.name}>
              {shortName(d, deptById[d.parent])}
            </span>
            <span className="block truncate text-[11px] text-ink-4">{head ? head.name : t('adminOrg.detail.noHead')}</span>
          </span>
          <span title={t('adminOrg.tree.members', { count: counts[d.id] || 0 })} className={cx('shrink-0 rounded-full px-2 py-[2px] text-[11px] font-bold tabular-nums', sel ? 'bg-brand-50 text-brand-700' : 'bg-black/[.05] text-ink-3')}>
            {counts[d.id] || 0}
          </span>
        </div>
        {children.length > 0 && open && (
          <ul role="group" className="relative ml-[18px] border-l border-black/[.09] pl-1.5">
            {children.map((c) => renderNode(c, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <ul role="tree" aria-label={t('adminOrg.tree.label')} className="space-y-0.5">
      {(kids.__top || []).map((d) => renderNode(d, 0))}
    </ul>
  );
}
