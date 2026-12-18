// Helpers shared by the Users page, the user drawer and the bulk/invite dialogs.
import { AnimatePresence, motion } from 'framer-motion';
import { Info, MoreHorizontal } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../../../platform/i18n';
import { canRole, roleFor } from '../../../../platform/access';
import { useAccess, useStore, useUi } from '../../../../platform/store';
import { getModules } from '../../../../platform/registry';
import { EASE, cx } from '../../../../ui/ui';
import { ModuleTile, useDirectory } from '../common';

export const DAY = 864e5;
export const INVITE_DAYS = 7;
export const STATUS_ORDER = { active: 0, invited: 1, suspended: 2 };

/** When the (latest) invite went out: stored on resend/invite, otherwise read from the audit log, otherwise the join date */
export function invitedAt(user, audit) {
  if (user.invitedAt) return user.invitedAt;
  const e = audit.find((a) => a.action === 'user.invited' && (a.target === user.id || a.target === user.email));
  if (e) return e.at;
  return user.joined ? new Date(`${user.joined}T09:00:00+07:00`).getTime() : null;
}

/** "expires in 6 days" / "expires today" / "invite expired" */
export function useInviteExpiry() {
  const { t } = useI18n();
  const { audit } = useDirectory();
  return (user, now) => {
    const at = invitedAt(user, audit);
    if (!at) return t('adminUsers.expiresIn', { count: INVITE_DAYS });
    const left = at + INVITE_DAYS * DAY - now;
    if (left <= 0) return t('adminUsers.expired');
    const days = Math.round(left / DAY);
    return days < 1 ? t('adminUsers.expiresToday') : t('adminUsers.expiresIn', { count: days });
  };
}

export const orgAdminsOf = (users) => users.filter((u) => u.status === 'active' && u.access?.admin === 'org-admin');

/** Refusal reasons for actions that could lock the organization out. Each returns a sentence or null. */
export function useGuards() {
  const access = useAccess();
  const { users } = useDirectory();
  const { t } = useI18n();
  return useMemo(() => {
    const admins = orgAdminsOf(users);
    const isSelf = (u) => !!u && (u.id === access.real.id || u.id === access.me.id);
    const lastAdmin = (u) => !!u && u.status === 'active' && u.access?.admin === 'org-admin' && admins.length <= 1;
    const lockout = (u) => (isSelf(u) ? t('adminUsers.guard.self') : lastAdmin(u) ? t('adminUsers.guard.lastAdmin', { name: u.name }) : null);
    return {
      isSelf,
      lastAdmin,
      suspend: lockout,
      remove: lockout,
      /** changing u's Administration role to nextRole (null = no access) */
      adminRole: (u, nextRole) => (isSelf(u) ? t('adminUsers.guard.selfShort') : lastAdmin(u) && nextRole !== 'org-admin' ? t('adminUsers.guard.lastAdmin', { name: u.name }) : null),
    };
  }, [users, access.real.id, access.me.id, t]);
}

/** First page the user can open: the first nav item their roles allow, module by module (CRM first), else Home */
export function firstPageFor(user, roles) {
  for (const m of getModules()) {
    const role = roleFor(user, m.id, roles);
    if (!role) continue;
    const item = m.nav.find((n) => !n.perm || canRole(role, n.perm[0], n.perm[1] || 'view'));
    if (item) return item.id;
  }
  return 'home';
}

/** Start previewing the app as `user` and land on a page they can open */
export function usePreviewAs(onNavigate) {
  const { dispatch } = useStore();
  const { toast } = useUi();
  const { t } = useI18n();
  const { roles } = useDirectory();
  return (user) => {
    dispatch({ type: 'session/viewAs', userId: user.id });
    toast(t('shell.preview.started', { name: user.name }));
    const page = firstPageFor(user, roles);
    if (onNavigate) onNavigate(page);
    else window.dispatchEvent(new CustomEvent('vvs:navigate', { detail: { page } }));
  };
}

/** Module tiles for the modules a user can open; hover shows the role */
export function ModuleStrip({ user, size = 22, max, nowrap }) {
  const { t } = useI18n();
  const { modules, roleById } = useDirectory();
  const held = modules.filter((m) => user.access?.[m.id]);
  if (!held.length) return <span className="text-[11.5px] text-ink-4">{t('adminUsers.noModules')}</span>;
  const shown = max ? held.slice(0, max) : held;
  return (
    <span className={cx('flex items-center gap-1', nowrap ? 'flex-nowrap' : 'flex-wrap')}>
      {shown.map((m) => {
        const label = t('adminUsers.moduleRole', { module: t(`admin.modules.${m.id}`), role: roleById[user.access[m.id]]?.name || user.access[m.id] });
        return (
          <span key={m.id} title={label} aria-label={label} role="img" className={cx('inline-flex', (!m.enabled || user.status === 'suspended') && 'opacity-40 grayscale')}>
            <ModuleTile module={m.id} size={size} className="!rounded-[7px]" />
          </span>
        );
      })}
      {max && held.length > max && <span className="text-[11px] font-semibold text-ink-4">+{held.length - max}</span>}
    </span>
  );
}

/** Small inline explanation (why a control is missing or disabled) */
export function Note({ children, tone = 'amber', className }) {
  const cls = tone === 'amber' ? 'bg-[#fdf3dc] text-[#8a5a0c]' : tone === 'red' ? 'bg-[#fdecec] text-[#a83232]' : 'bg-soft text-ink-3';
  return (
    <p className={cx('flex items-start gap-2 rounded-xl px-3 py-2 text-[12px] leading-snug', cls, className)}>
      <Info size={14} className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** Inline confirmation used instead of a second dialog */
export function ConfirmBox({ text, confirmLabel, cancelLabel, onConfirm, onCancel, tone = 'danger' }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.querySelector('button[data-confirm]')?.focus({ preventScroll: true });
  }, []);
  const danger = tone === 'danger';
  return (
    <motion.div ref={ref} role="alertdialog" aria-label={confirmLabel} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: EASE }} className={cx('rounded-2xl p-3.5 ring-1', danger ? 'bg-[#fdf1f0] ring-[#f3d2cf]' : 'bg-[#fdf6e7] ring-[#f1dfb6]')}>
      <p className={cx('text-[12.5px] leading-snug', danger ? 'text-[#8f2f2f]' : 'text-[#7a5410]')}>{text}</p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="h-8 rounded-full px-3 text-[12px] font-semibold text-ink-2 hover:bg-black/5">
          {cancelLabel}
        </button>
        <button type="button" data-confirm onClick={onConfirm} className={cx('h-8 rounded-full px-3.5 text-[12px] font-bold text-white', danger ? 'bg-[#c43d3d] hover:bg-[#ad3333]' : 'bg-[#a86b0c] hover:bg-[#8f5a09]')}>
          {confirmLabel}
        </button>
      </div>
    </motion.div>
  );
}

/**
 * "⋯" row menu rendered in a portal with fixed positioning, so table overflow can't clip it.
 * items: [{ key, label, icon, onClick, danger, hidden, disabled, title }]
 */
export function ActionMenu({ label, items, className }) {
  const list = items.filter((i) => !i.hidden);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btn = useRef(null);
  const menu = useRef(null);
  // anchor the menu to its button; returns false once the button has left the viewport
  const place = () => {
    if (!btn.current) return false;
    const r = btn.current.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return false;
    const h = list.length * 38 + 14;
    const up = window.innerHeight - r.bottom < h + 12 && r.top > h + 12;
    setPos({ right: Math.max(8, window.innerWidth - r.right), ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
    return true;
  };
  useLayoutEffect(() => {
    if (open) place();
  }, [open, list.length]); // eslint-disable-line
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (menu.current?.contains(e.target) || btn.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        btn.current?.focus();
      }
    };
    // a smooth scroll still settling after the click (or the user scrolling) moves the button: follow it, close only when it is gone
    const close = (e) => {
      if (e?.target && menu.current?.contains(e.target)) return;
      if (!place()) setOpen(false);
    };
    const t = setTimeout(() => menu.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true }), 20);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', close);
    document.addEventListener('scroll', close, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', close);
      document.removeEventListener('scroll', close, true);
    };
  }, [open]);
  if (!list.length) return null;
  const onMenuKey = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const els = [...(menu.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])];
    const i = els.indexOf(document.activeElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : e.key === 'ArrowDown' ? (i + 1) % els.length : (i - 1 + els.length) % els.length;
    els[next]?.focus();
  };
  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => e.stopPropagation()}
        className={cx('grid h-8 w-8 place-items-center rounded-full text-ink-3 transition hover:bg-black/5 hover:text-ink', open && 'bg-black/5 text-ink', className)}
      >
        <MoreHorizontal size={16} />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={menu}
              role="menu"
              aria-label={label}
              onKeyDown={onMenuKey}
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -2, scale: 0.98 }}
              transition={{ duration: 0.14, ease: EASE }}
              style={{ position: 'fixed', ...pos }}
              className="z-[75] min-w-[210px] rounded-2xl bg-white p-1.5 shadow-pop"
            >
              {list.map((it) => {
                const Icon = it.icon;
                return (
                  <button
                    key={it.key}
                    type="button"
                    role="menuitem"
                    disabled={it.disabled}
                    title={it.title}
                    onClick={() => {
                      setOpen(false);
                      it.onClick();
                    }}
                    className={cx('flex h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[12.5px] font-semibold outline-none transition focus-visible:bg-soft disabled:opacity-45', it.danger ? 'text-[#c43d3d] hover:bg-[#fdecec]' : 'text-ink-2 hover:bg-soft')}
                  >
                    {Icon && <Icon size={15} className={it.danger ? '' : 'text-ink-3'} />}
                    <span className="truncate">{it.label}</span>
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

export const filterSelectCls = 'h-10 w-full rounded-full bg-white pl-3.5 pr-8 text-[16px] font-semibold text-ink-2 shadow-chip outline-none focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] sm:w-auto sm:text-[13px]';
