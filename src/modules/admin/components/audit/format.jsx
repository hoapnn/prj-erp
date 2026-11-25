// Turns raw audit entries ({at, actor, action, target, module, meta, ip}) into readable sentences.
// Covers every code seeded in src/data/erp.js and every code the store's auditEntry() writes.
import { Bot } from 'lucide-react';
import { Fragment, useMemo } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { useAccess } from '../../../../platform/store';

// a module's own status words (deal stages, …) read as capitalised labels in the log
const label = (w) => w.charAt(0).toUpperCase() + w.slice(1);
import { Avatar, cx } from '../../../../ui/ui';
import { useDirectory } from '../common';

export const AUDIT_CATEGORIES = ['signin', 'users', 'access', 'roles', 'org', 'security', 'crm'];

const CATEGORY_OF = {
  'auth.login': 'signin',
  'auth.failed': 'signin',
  'user.invited': 'users',
  'user.updated': 'users',
  'user.suspended': 'users',
  'user.reactivated': 'users',
  'user.deleted': 'users',
  'user.access': 'access',
  'user.impersonated': 'access',
  'role.created': 'roles',
  'role.updated': 'roles',
  'role.deleted': 'roles',
  'org.created': 'org',
  'org.updated': 'org',
  'org.deleted': 'org',
  'module.updated': 'org',
  'security.updated': 'security',
  'sso.updated': 'security',
  'deal.moved': 'crm',
  'deal.created': 'crm',
  'contact.created': 'crm',
  'contact.exported': 'crm',
  'channel.connected': 'crm',
  'channel.disconnected': 'crm',
};
const PREFIX_CATEGORY = { auth: 'signin', user: 'users', role: 'roles', org: 'org', module: 'org', security: 'security', sso: 'security', deal: 'crm', contact: 'crm', channel: 'crm' };
export const categoryOf = (action = '') => CATEGORY_OF[action] || PREFIX_CATEGORY[String(action).split('.')[0]] || 'other';

// admin page → the admin resource whose 'view' it needs (mirrors App.jsx PAGE_PERM)
const PAGE_RESOURCE = { 'admin-users': 'users', 'admin-org': 'org', 'admin-roles': 'roles', 'admin-modules': 'modules', 'admin-security': 'security' };
const SECURITY_AREAS = ['sso', 'mfa', 'password', 'session', 'ip'];

/** Replace {name} placeholders in a translated template with React nodes */
export function fillNodes(template, parts) {
  return String(template)
    .split(/(\{\w+\})/)
    .filter(Boolean)
    .map((seg, i) => {
      const m = seg.match(/^\{(\w+)\}$/);
      return <Fragment key={i}>{m && parts[m[1]] !== undefined ? parts[m[1]] : seg}</Fragment>;
    });
}

/**
 * Formatter bound to the current directory and locale:
 *   actorName(id), target(entry) → {label, page?, params?}, meta(entry), template(entry), text(entry)
 */
export function useAuditFormat() {
  const { t } = useI18n();
  const dir = useDirectory();
  const access = useAccess();
  return useMemo(() => {
    const tr = (key, vars) => {
      const v = t(key, vars);
      return v === key ? null : v;
    };
    const userOf = (id) => (id ? dir.userById[id] || dir.users.find((u) => u.email && u.email === id) || null : null);
    const moduleName = (idOrName) => {
      const m = dir.modules.find((x) => x.id === idOrName || x.name === idOrName);
      return m ? t(`admin.modules.${m.id}`) : idOrName;
    };
    const actorName = (id) => (id === 'system' ? t('adminAudit.system') : userOf(id)?.name || id || '—');
    const canOpen = (page) => !PAGE_RESOURCE[page] || access.can('admin', PAGE_RESOURCE[page], 'view');
    const link = (label, page, params) => (canOpen(page) ? { label, page, params } : { label });

    const target = (e) => {
      const raw = e.target ?? '';
      const [area] = String(e.action || '').split('.');
      if (area === 'user' || area === 'auth') {
        const u = userOf(raw);
        if (u) return link(u.name, 'admin-users', { user: u.id });
        return { label: raw || '—' };
      }
      if (area === 'role') {
        if (e.action === 'role.deleted') return { label: raw };
        const named = dir.roles.filter((r) => r.name === raw && (e.action !== 'role.created' || !e.meta || r.module === e.meta));
        return named.length === 1 ? link(raw, 'admin-roles', { role: named[0].id }) : link(raw, 'admin-roles', null);
      }
      if (area === 'module') return link(moduleName(raw), 'admin-modules', null);
      if (area === 'security') {
        const parts = String(raw).split(/,\s*/);
        const label = parts.every((p) => SECURITY_AREAS.includes(p)) ? parts.map((p) => t(`adminAudit.securityArea.${p}`)).join(', ') : raw;
        return link(label, 'admin-security', null);
      }
      if (area === 'sso') return link(raw, 'admin-security', null);
      if (area === 'org') {
        if (raw === dir.org.name) return link(raw, 'admin-org', null);
        const d = dir.departments.find((x) => x.name === raw);
        return d && e.action !== 'org.deleted' ? link(raw, 'admin-org', { dept: d.id }) : { label: raw };
      }
      return { label: raw || '—' };
    };

    const meta = (e) => {
      let m = String(e.meta || '');
      let via = '';
      const pv = m.match(/\s*\(previewing as (.+)\)$/);
      if (pv) {
        via = t('adminAudit.meta.via', { name: pv[1] });
        m = m.slice(0, pv.index);
      }
      const keys = /^[a-zA-Z]+(, [a-zA-Z]+)*$/.test(m) ? m.split(', ') : null;
      switch (e.action) {
        case 'user.access': {
          const x = m.match(/^([a-z]+) → (.+)$/);
          if (x) m = `${moduleName(x[1])} → ${x[2] === 'no access' ? t('admin.noRole') : x[2]}`;
          break;
        }
        case 'module.updated':
          m = m
            .split(/,\s*/)
            .filter(Boolean)
            .map((pair) => {
              const [k, v] = pair.split(/:\s*/);
              if (k === 'enabled') return t(v === 'false' ? 'adminAudit.meta.disabled' : 'adminAudit.meta.enabled');
              if (k === 'seats') return t('adminAudit.meta.seats', { n: v });
              return pair;
            })
            .join(' · ');
          break;
        case 'deal.moved': {
          const x = m.match(/^(\w+) → (\w+)$/);
          if (x) m = `${label(x[1])} → ${label(x[2])}`;
          break;
        }
        case 'role.created':
          if (dir.modules.some((x) => x.id === m)) m = moduleName(m);
          break;
        case 'user.impersonated':
          if (m === 'Preview started') m = t('adminAudit.meta.previewStarted');
          break;
        case 'user.updated':
        case 'role.updated':
        case 'org.updated':
          if (keys) m = t('adminAudit.meta.changed', { fields: keys.map((k) => tr(`adminAudit.fields.${k}`) || k).join(', ') });
          break;
        default:
          break;
      }
      return [m, via].filter(Boolean).join(' · ');
    };

    // the org profile and departments share org.updated; the target tells them apart
    const sentenceKey = (e) => (e.action === 'org.updated' && e.target === dir.org.name ? 'org.profile' : e.action);
    const template = (e) => tr(`adminAudit.sentence.${sentenceKey(e)}`) || t('adminAudit.sentence.fallback');
    const text = (e) => {
      const vars = { actor: actorName(e.actor), target: target(e).label, action: e.action };
      return template(e).replace(/\{(\w+)\}/g, (all, k) => (vars[k] !== undefined ? vars[k] : all));
    };

    return { userOf, actorName, target, meta, template, text, moduleName };
  }, [t, dir, access]);
}

/** Avatar for a person, or a neutral tile for automated entries */
export function ActorAvatar({ id, size = 28 }) {
  const f = useAuditFormat();
  if (id === 'system')
    return (
      <span className="grid shrink-0 place-items-center rounded-full bg-[#e9ecea] text-ink-3" style={{ width: size, height: size }}>
        <Bot size={Math.round(size * 0.5)} strokeWidth={2.2} />
      </span>
    );
  const u = f.userOf(id);
  return <Avatar name={u?.name || id} size={size} me={id === 'ava'} />;
}

/** One entry as a sentence; the actor is bold, the target is a link when there's a page for it */
export function AuditSentence({ entry, onNavigate, className }) {
  const f = useAuditFormat();
  const tg = f.target(entry);
  const parts = {
    actor: <b className="font-semibold text-ink">{f.actorName(entry.actor)}</b>,
    action: <code className="text-[11.5px]">{entry.action}</code>,
    target:
      tg.page && onNavigate ? (
        <button type="button" onClick={() => onNavigate(tg.page, tg.params)} className="font-semibold text-brand-700 underline-offset-2 hover:underline">
          {tg.label}
        </button>
      ) : (
        <b className="font-semibold text-ink">{tg.label}</b>
      ),
  };
  return <span className={cx('text-ink-2', className)}>{fillNodes(f.template(entry), parts)}</span>;
}
