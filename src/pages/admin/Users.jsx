import { Building2, Eye, KeyRound, Mail, PauseCircle, PlayCircle, Search, ShieldOff, Trash2, UserPlus, UserRound, Users as UsersIcon, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MfaBadge, StatusBadge, UserCell, useAdminCan, useDirectory } from '../../components/admin/common';
import { DeptCrumb, DeptOptions, flatTree } from '../../components/admin/org/deptUtils';
import { BulkDeptModal, BulkRoleModal, BulkSuspendModal } from '../../components/admin/users/BulkDialogs';
import InviteModal from '../../components/admin/users/InviteModal';
import UserDrawer from '../../components/admin/users/UserDrawer';
import { ActionMenu, ModuleStrip, Note, STATUS_ORDER, filterSelectCls, useGuards, useInviteExpiry, usePreviewAs } from '../../components/admin/users/shared';
import { Avatar, Btn, Card, Empty, PageHeader, Pill, Reveal, Segmented, cx, useSize } from '../../components/ui';
import { useI18n } from '../../i18n';
import { deptSubtree } from '../../lib/access';
import { demoNow, stripAccents } from '../../lib/messaging';
import { useAccess, useStore, useUi } from '../../store';

const STATUSES = ['all', 'active', 'invited', 'suspended'];

function Tile({ label, value, sub, active, onClick, children, className, hint }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={hint}
      className={cx(
        'flex flex-col justify-start rounded-2xl px-4 py-3 text-left ring-1 transition hover:bg-white hover:shadow-card',
        active ? 'bg-brand-50/70 ring-brand-300' : 'bg-soft ring-black/[.035]',
        className,
      )}
    >
      <p className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-ink-4">
        <span className="truncate">{label}</span>
        {active && <X size={12} className="shrink-0 text-brand-700" />}
      </p>
      <p className="mt-0.5 text-[17px] font-bold tracking-[-0.02em] text-ink tabular-nums">{value}</p>
      {sub && <p className="truncate text-[11px] text-ink-4">{sub}</p>}
      {children}
    </button>
  );
}

export default function AdminUsers({ onNavigate, params }) {
  const { t, fmt, locale } = useI18n();
  const { dispatch } = useStore();
  const access = useAccess();
  const { toast } = useUi();
  const can = useAdminCan();
  const guards = useGuards();
  const expiry = useInviteExpiry();
  const preview = usePreviewAs(onNavigate);
  const { users, departments, modules, rolesOf, deptById } = useDirectory();

  const [q, setQ] = useState('');
  const [status, setStatus] = useState(STATUSES.includes(params?.status) ? params.status : 'all');
  const [dept, setDept] = useState(params?.dept || 'all');
  const [module, setModule] = useState(params?.module || 'all');
  const [role, setRole] = useState('all');
  const [mfaOff, setMfaOff] = useState(params?.mfa === 'off');
  const [sort, setSort] = useState('name');
  const [selected, setSelected] = useState(() => new Set());
  const [openId, setOpenId] = useState(params?.user || null);
  const [confirmOnOpen, setConfirmOnOpen] = useState(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [bulk, setBulk] = useState(null); // 'dept' | 'role' | 'suspend'

  // a new navigation (command palette, overview links) can point at a person or a filter
  useEffect(() => {
    setOpenId(params?.user || null);
    setConfirmOnOpen(null);
    if (STATUSES.includes(params?.status)) setStatus(params.status);
    if (params?.mfa === 'off') setMfaOff(true);
    if (params?.module) setModule(params.module);
    if (params?.dept) setDept(params.dept);
    if (params?.invite && can('users', 'invite')) setInviteOpen(true);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const openUser = useCallback((id, confirm = null) => {
    setConfirmOnOpen(confirm);
    setOpenId(id);
  }, []);
  const closeDrawer = useCallback(() => {
    setOpenId(null);
    setConfirmOnOpen(null);
  }, []);

  // columns follow the space the table actually has (sidebar open or closed), not the viewport
  const [tableBox, box] = useSize();
  const W = box.w;
  const cols = {
    split: W >= 1120,
    combined: W >= 900 && W < 1120,
    mfa: W >= 960,
    last: W >= 620,
    narrow: W < 900,
    tiles: W >= 900 ? undefined : 4,
  };
  const pad = W < 700 ? 'px-2' : 'px-3';

  const now = demoNow();
  const counts = useMemo(() => {
    const c = { all: users.length, active: 0, invited: 0, suspended: 0 };
    users.forEach((u) => (c[u.status] = (c[u.status] || 0) + 1));
    return c;
  }, [users]);
  const noMfa = users.filter((u) => u.status === 'active' && !u.mfa).length;
  const crm = modules.find((m) => m.id === 'crm');
  const seatsUsed = users.filter((u) => u.access?.crm && u.status !== 'suspended').length;
  const seatPct = crm?.seats ? Math.min(100, Math.round((seatsUsed / crm.seats) * 100)) : 0;
  const deptOrder = useMemo(() => Object.fromEntries(flatTree(departments).map((x, i) => [x.dept.id, i])), [departments]);

  const rows = useMemo(() => {
    const s = stripAccents(q.trim().toLowerCase());
    const inDept = dept === 'all' || !deptById[dept] ? null : deptSubtree(dept, departments);
    const list = users.filter(
      (u) =>
        (status === 'all' || u.status === status) &&
        (!inDept || inDept.has(u.dept)) &&
        (module === 'all' || (u.access?.[module] && (role === 'all' || u.access[module] === role))) &&
        (!mfaOff || !u.mfa) &&
        (!s || stripAccents(`${u.name} ${u.email} ${u.title || ''}`.toLowerCase()).includes(s)),
    );
    const byName = (a, b) => a.name.localeCompare(b.name, locale);
    const cmp = {
      name: byName,
      recent: (a, b) => (b.lastActive || 0) - (a.lastActive || 0) || byName(a, b),
      joined: (a, b) => String(b.joined || '').localeCompare(String(a.joined || '')) || byName(a, b),
      dept: (a, b) => (deptOrder[a.dept] ?? 999) - (deptOrder[b.dept] ?? 999) || byName(a, b),
      status: (a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || byName(a, b),
    }[sort];
    return [...list].sort(cmp);
  }, [users, q, status, dept, module, role, mfaOff, sort, departments, deptById, deptOrder, locale]);

  // selection only ever covers people that are on screen
  const sel = rows.filter((r) => selected.has(r.id));
  const allOn = rows.length > 0 && sel.length === rows.length;
  const toggle = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const toggleAll = () => setSelected(allOn ? new Set() : new Set(rows.map((r) => r.id)));

  const canBulk = can('users', 'edit') || can('users', 'suspend') || can('users', 'invite');
  const anyWrite = canBulk || can('users', 'delete') || can('users', 'impersonate');
  const filtered = q || status !== 'all' || dept !== 'all' || module !== 'all' || mfaOff;
  const clearFilters = () => {
    setQ('');
    setStatus('all');
    setDept('all');
    setModule('all');
    setRole('all');
    setMfaOff(false);
  };

  const resend = (u) => {
    dispatch({ type: 'erp/user.update', id: u.id, patch: { invitedAt: demoNow() } });
    toast(t('adminUsers.toast.resent', { email: u.email }));
  };
  const resendSelected = () => {
    const inv = sel.filter((u) => u.status === 'invited');
    inv.forEach((u) => dispatch({ type: 'erp/user.update', id: u.id, patch: { invitedAt: demoNow() } }));
    toast(inv.length ? t('adminUsers.toast.resentMany', { count: inv.length }) : t('adminUsers.toast.noInvites'), inv.length ? undefined : { tone: 'error' });
  };
  const reactivate = (u) => {
    dispatch({ type: 'erp/user.update', id: u.id, patch: { status: 'active' } });
    toast(t('adminUsers.toast.reactivated', { name: u.name }));
  };

  const menuItems = (u) => [
    { key: 'open', label: t('adminUsers.menu.open'), icon: UserRound, onClick: () => openUser(u.id) },
    { key: 'preview', label: t('adminUsers.menu.preview', { name: u.name }), icon: Eye, hidden: !can('users', 'impersonate') || guards.isSelf(u) || u.status === 'suspended', onClick: () => preview(u) },
    { key: 'resend', label: t('adminUsers.menu.resend'), icon: Mail, hidden: !can('users', 'invite') || u.status !== 'invited', onClick: () => resend(u) },
    { key: 'suspend', label: t('adminUsers.menu.suspend'), icon: PauseCircle, hidden: !can('users', 'suspend') || u.status !== 'active' || !!guards.suspend(u), onClick: () => openUser(u.id, 'suspend') },
    { key: 'reactivate', label: t('adminUsers.menu.reactivate'), icon: PlayCircle, hidden: !can('users', 'suspend') || u.status !== 'suspended', onClick: () => reactivate(u) },
    { key: 'reset', label: t('adminUsers.menu.reset2fa'), icon: KeyRound, hidden: !can('users', 'edit') || !u.mfa || u.status === 'invited', onClick: () => openUser(u.id, 'reset2fa') },
    { key: 'delete', label: t('adminUsers.menu.delete'), icon: Trash2, danger: true, hidden: !can('users', 'delete') || u.status === 'active' || !!guards.remove(u), onClick: () => openUser(u.id, 'delete') },
  ];

  const lastActive = (u) => (u.status === 'invited' || !u.lastActive ? t('adminUsers.never') : fmt.relative(u.lastActive - now));
  const statusCell = (u) => (
    <span className="flex flex-col items-start gap-1">
      <StatusBadge status={u.status} />
      {u.status === 'invited' && (
        <span className="whitespace-nowrap text-[11px] text-ink-4">
          {expiry(u, now)}
          {can('users', 'invite') && (
            <>
              {' · '}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  resend(u);
                }}
                onKeyDown={(e) => e.stopPropagation()}
                className="font-bold text-brand-700 hover:underline"
              >
                {t('adminUsers.resend')}
              </button>
            </>
          )}
        </span>
      )}
    </span>
  );
  const youPill = (u) => u.id === access.real.id && <Pill tone="green" className="!px-1.5 !py-px !text-[10px]">{t('adminUsers.you')}</Pill>;
  const stop = (e) => e.stopPropagation();

  const people = t('adminUsers.people', { count: counts.all });
  const subtitle = t('adminUsers.subtitle', { people, invites: t('adminUsers.pendingInvites', { count: counts.invited }), suspended: t('adminUsers.suspendedCount', { count: counts.suspended }) });
  const moduleName = module !== 'all' ? t(`admin.modules.${module}`) : '';
  const bulkBtn = 'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3 text-[12px] font-semibold text-white transition hover:bg-white/20';

  return (
    <div className="space-y-4 px-4 pb-10 pt-[26px] sm:px-5">
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={t('adminUsers.title')}
        subtitle={subtitle}
        actions={
          can('users', 'invite') && (
            <Btn icon={UserPlus} onClick={() => setInviteOpen(true)}>
              {t('adminUsers.inviteBtn')}
            </Btn>
          )
        }
      />

      <Reveal i={1} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <Tile label={t('adminUsers.tiles.active')} value={fmt.number(counts.active)} active={status === 'active' && !mfaOff} hint={t('adminUsers.tiles.filterHint')} onClick={() => (setMfaOff(false), setStatus(status === 'active' && !mfaOff ? 'all' : 'active'))} />
        <Tile label={t('adminUsers.tiles.invited')} value={fmt.number(counts.invited)} active={status === 'invited'} hint={t('adminUsers.tiles.filterHint')} onClick={() => (setMfaOff(false), setStatus(status === 'invited' ? 'all' : 'invited'))} />
        <Tile label={t('adminUsers.tiles.suspended')} value={fmt.number(counts.suspended)} active={status === 'suspended'} hint={t('adminUsers.tiles.filterHint')} onClick={() => (setMfaOff(false), setStatus(status === 'suspended' ? 'all' : 'suspended'))} />
        <Tile
          label={t('adminUsers.tiles.noMfa')}
          value={
            <span className={cx('inline-flex items-center gap-1.5', noMfa > 0 && 'text-[#b9741a]')}>
              {noMfa > 0 && <ShieldOff size={15} strokeWidth={2.3} />}
              {fmt.number(noMfa)}
            </span>
          }
          sub={t('adminUsers.tiles.noMfaHint')}
          active={mfaOff}
          hint={t('adminUsers.tiles.filterHint')}
          onClick={() => {
            if (mfaOff) setMfaOff(false);
            else {
              setMfaOff(true);
              setStatus('active');
            }
          }}
        />
        <Tile
          className="col-span-2 sm:col-span-2 lg:col-span-1"
          label={t('adminUsers.tiles.seats')}
          value={crm?.seats ? t('adminUsers.tiles.seatsOf', { used: fmt.number(seatsUsed), total: fmt.number(crm.seats) }) : t('adminUsers.tiles.seatsUnlimited', { used: fmt.number(seatsUsed) })}
          active={module === 'crm' && role === 'all'}
          hint={t('adminUsers.filters.hasAccess', { module: t('admin.modules.crm') })}
          onClick={() => {
            setRole('all');
            setModule(module === 'crm' && role === 'all' ? 'all' : 'crm');
          }}
        >
          {crm?.seats ? (
            <>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-black/[.06]">
                <span className={cx('block h-full rounded-full', seatsUsed > crm.seats ? 'bg-[#d24545]' : seatPct >= 90 ? 'bg-[#e0a13a]' : 'bg-brand-500')} style={{ width: `${seatPct}%` }} />
              </span>
              <span className="mt-1 block truncate text-[11px] text-ink-4">{seatsUsed > crm.seats ? t('adminUsers.tiles.seatsOver', { count: seatsUsed - crm.seats }) : t('adminUsers.tiles.seatsLeft', { count: crm.seats - seatsUsed })}</span>
            </>
          ) : null}
        </Tile>
      </Reveal>

      <Reveal i={2} className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-auto sm:min-w-[240px] sm:max-w-[320px] sm:flex-1">
            <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-4" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label={t('adminUsers.filters.searchLabel')}
              placeholder={t('adminUsers.filters.search')}
              className="h-10 w-full rounded-full bg-[#f1f3f2] pl-9 pr-4 text-[16px] text-ink outline-none ring-1 ring-black/[.03] placeholder:text-ink-4 focus:bg-white focus:ring-brand-300 sm:text-[13px]"
            />
          </div>
          <div className="scroll-x -mx-1 -my-1.5 w-[calc(100%+8px)] overflow-x-auto px-1 py-1.5 sm:mx-0 sm:w-auto sm:px-0">
            <Segmented size="sm" value={status} onChange={setStatus} className="bg-[#f1f3f2]" options={STATUSES.map((s) => ({ value: s, label: t(`adminUsers.filters.${s}`, { count: counts[s] || 0 }) }))} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
          <select aria-label={t('adminUsers.filters.dept')} value={dept} onChange={(e) => setDept(e.target.value)} className={cx(filterSelectCls, 'sm:max-w-[220px]')}>
            <option value="all">{t('adminUsers.filters.allDepts')}</option>
            <DeptOptions departments={departments} selected={dept} />
          </select>
          <select
            aria-label={t('adminUsers.filters.module')}
            value={module}
            onChange={(e) => {
              setModule(e.target.value);
              setRole('all');
            }}
            className={cx(filterSelectCls, 'sm:max-w-[220px]')}
          >
            <option value="all">{t('adminUsers.filters.anyModule')}</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {t('adminUsers.filters.hasAccess', { module: t(`admin.modules.${m.id}`) })}
              </option>
            ))}
          </select>
          {module !== 'all' && (
            <select aria-label={t('adminUsers.filters.role')} value={role} onChange={(e) => setRole(e.target.value)} className={cx(filterSelectCls, 'sm:max-w-[220px]')}>
              <option value="all">{t('adminUsers.filters.anyRole', { module: moduleName })}</option>
              {rolesOf(module).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          )}
          {mfaOff && (
            <button type="button" onClick={() => setMfaOff(false)} aria-label={t('adminUsers.filters.removeFilter', { name: t('adminUsers.filters.noMfa') })} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#fdf3dc] px-3.5 text-[12.5px] font-semibold text-[#8a5a0c]">
              <ShieldOff size={13} /> {t('adminUsers.filters.noMfa')} <X size={13} />
            </button>
          )}
          {filtered && (
            <button type="button" onClick={clearFilters} className="h-10 rounded-full px-3 text-[12.5px] font-semibold text-brand-700 hover:bg-brand-50">
              {t('adminUsers.filters.clear')}
            </button>
          )}
          <select aria-label={t('adminUsers.filters.sort')} value={sort} onChange={(e) => setSort(e.target.value)} className={cx(filterSelectCls, 'col-span-2 sm:ml-auto')}>
            {['name', 'recent', 'joined', 'dept', 'status'].map((k) => (
              <option key={k} value={k}>
                {t(`adminUsers.filters.sortBy.${k}`)}
              </option>
            ))}
          </select>
        </div>
        {!anyWrite && <Note tone="grey">{t('admin.readOnly')}</Note>}
      </Reveal>

      <Reveal i={3} className="space-y-2">
        {canBulk && sel.length > 0 && (
          <div className="sticky top-2 z-20 flex items-center gap-2 rounded-2xl bg-ink py-2 pl-3.5 pr-2 text-white shadow-pop">
            <span className="shrink-0 text-[12.5px] font-bold tabular-nums">{t('adminUsers.bulk.selected', { count: sel.length })}</span>
            <div className="scroll-x flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
              {can('users', 'edit') && (
                <button type="button" className={bulkBtn} onClick={() => setBulk('dept')}>
                  <Building2 size={13} /> {t('adminUsers.bulk.changeDept')}
                </button>
              )}
              {can('users', 'edit') && (
                <button type="button" className={bulkBtn} onClick={() => setBulk('role')}>
                  <KeyRound size={13} /> {t('adminUsers.bulk.grantRole')}
                </button>
              )}
              {can('users', 'suspend') && (
                <button type="button" className={bulkBtn} onClick={() => setBulk('suspend')} disabled={!sel.some((u) => u.status === 'active')}>
                  <PauseCircle size={13} /> {t('adminUsers.bulk.suspend')}
                </button>
              )}
              {can('users', 'invite') && (
                <button type="button" className={bulkBtn} onClick={resendSelected}>
                  <Mail size={13} /> {t('adminUsers.bulk.resend')}
                </button>
              )}
            </div>
            <button type="button" onClick={() => setSelected(new Set())} aria-label={t('adminUsers.bulk.clear')} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white">
              <X size={15} />
            </button>
          </div>
        )}
        <div ref={tableBox}>
        <Card className="overflow-hidden p-1.5">
          {rows.length === 0 ? (
            <Empty icon={UsersIcon} title={t('adminUsers.empty.title')} text={t('adminUsers.empty.text')} />
          ) : (
            <>
              <ul className="divide-y divide-black/[.05] sm:hidden" aria-label={t('adminUsers.title')}>
                {canBulk && (
                  <li className="flex items-center gap-2.5 px-2.5 pb-2 pt-1.5">
                    <input type="checkbox" className="task-check" checked={allOn} onChange={toggleAll} aria-label={t('adminUsers.select.all')} />
                    <span className="text-[11.5px] font-semibold text-ink-4">{t('adminUsers.filters.showing', { count: rows.length })}</span>
                  </li>
                )}
                {rows.map((u) => (
                  <li key={u.id} className="flex items-start gap-2.5 px-2.5 py-3">
                    {canBulk && <input type="checkbox" className="task-check mt-[9px]" checked={selected.has(u.id)} onChange={() => toggle(u.id)} aria-label={t('adminUsers.select.one', { name: u.name })} />}
                    <button type="button" onClick={() => openUser(u.id)} aria-label={t('adminUsers.open', { name: u.name })} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                      <Avatar name={u.name} size={38} me={u.id === 'ava'} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-[13.5px] font-semibold text-ink">{u.name}</span>
                            {youPill(u)}
                          </span>
                          <span className="shrink-0 text-[11px] font-medium text-ink-4">{lastActive(u)}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-[12px] text-ink-3">{u.title}</span>
                        <DeptCrumb id={u.dept} departments={departments} className="text-[11.5px]" />
                        <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                          <StatusBadge status={u.status} />
                          {u.status === 'invited' ? <span className="text-[11px] text-ink-4">{expiry(u, now)}</span> : !u.mfa && <MfaBadge on={false} />}
                          <span className="ml-auto">
                            <ModuleStrip user={u} size={20} />
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="relative hidden overflow-x-auto sm:block">
                <table className="w-full border-separate border-spacing-0 text-left">
                  <thead>
                    <tr className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-4">
                      {canBulk && (
                        <th className="w-10 py-2.5 pl-3 pr-1">
                          <input type="checkbox" className="task-check align-middle" checked={allOn} onChange={toggleAll} aria-label={t('adminUsers.select.all')} />
                        </th>
                      )}
                      <th className={cx(pad, 'py-2.5 font-bold')}>{t('adminUsers.cols.user')}</th>
                      {cols.split && <th className={cx(pad, 'py-2.5 font-bold')}>{t('adminUsers.cols.title')}</th>}
                      {cols.split && <th className={cx(pad, 'py-2.5 font-bold')}>{t('adminUsers.cols.department')}</th>}
                      {cols.combined && <th className={cx(pad, 'py-2.5 font-bold')}>{t('adminUsers.cols.titleDept')}</th>}
                      <th className={cx(pad, 'py-2.5 font-bold')}>{t('adminUsers.cols.access')}</th>
                      <th className={cx(pad, 'py-2.5 font-bold')}>{t('adminUsers.cols.status')}</th>
                      {cols.mfa && <th className={cx(pad, 'py-2.5 font-bold')}>{t('adminUsers.cols.mfa')}</th>}
                      {cols.last && <th className={cx(pad, 'py-2.5 font-bold')}>{t('adminUsers.cols.lastActive')}</th>}
                      <th className="w-10 px-1 py-2.5">
                        <span className="sr-only">{t('adminUsers.cols.actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((u) => {
                      const on = selected.has(u.id);
                      return (
                        <tr
                          key={u.id}
                          tabIndex={0}
                          aria-label={t('adminUsers.open', { name: u.name })}
                          onClick={() => openUser(u.id)}
                          onKeyDown={(e) => e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openUser(u.id))}
                          className={cx(
                            'group cursor-pointer text-[12.5px] outline-none [&>td]:border-t [&>td]:border-black/[.045] focus-visible:[&>td]:bg-brand-50',
                            on ? '[&>td]:bg-brand-50/70' : 'hover:[&>td]:bg-white',
                            u.status === 'suspended' && '[&_.ucell]:opacity-60',
                          )}
                        >
                          {canBulk && (
                            <td className="rounded-l-xl py-2.5 pl-3 pr-1" onClick={stop}>
                              <input type="checkbox" className="task-check align-middle" checked={on} onChange={() => toggle(u.id)} aria-label={t('adminUsers.select.one', { name: u.name })} />
                            </td>
                          )}
                          <td className={cx(pad, 'py-2.5', !canBulk && 'rounded-l-xl')}>
                            <span className="ucell flex min-w-0 items-center gap-2">
                              <span className={cx('min-w-0', cols.narrow ? 'max-w-[200px]' : 'max-w-[240px]')}>
                                <UserCell user={u} size={32} sub={cols.split || cols.combined ? u.email : u.title || u.email} />
                              </span>
                              {youPill(u)}
                              {u.guest && <Pill tone="violet" className="!px-1.5 !py-px !text-[10px]">{t('adminUsers.guest')}</Pill>}
                            </span>
                          </td>
                          {cols.split && (
                            <td className={cx(pad, 'max-w-[190px] py-2.5')}>
                              <span className="block truncate font-medium text-ink-2">{u.title || '—'}</span>
                            </td>
                          )}
                          {cols.split && (
                            <td className={cx(pad, 'max-w-[210px] py-2.5')}>
                              <DeptCrumb id={u.dept} departments={departments} className="text-[12px]" />
                            </td>
                          )}
                          {cols.combined && (
                            <td className={cx(pad, 'max-w-[200px] py-2.5')}>
                              <span className="block truncate font-medium text-ink-2">{u.title || '—'}</span>
                              <DeptCrumb id={u.dept} departments={departments} className="text-[11.5px]" />
                            </td>
                          )}
                          <td className={cx(pad, 'py-2.5')}>
                            <span className="flex">
                              <ModuleStrip user={u} size={22} max={cols.tiles} nowrap />
                            </span>
                          </td>
                          <td className={cx(pad, 'py-2.5')}>
                            <span className="flex items-start gap-1.5">
                              {statusCell(u)}
                              {!cols.mfa && u.status === 'active' && !u.mfa && (
                                <span title={t('admin.mfa.off')} aria-label={t('admin.mfa.off')} role="img" className="mt-[3px] text-[#b9741a]">
                                  <ShieldOff size={13} strokeWidth={2.3} />
                                </span>
                              )}
                            </span>
                          </td>
                          {cols.mfa && <td className={cx(pad, 'py-2.5')}>{u.status === 'invited' ? <span className="text-ink-4">—</span> : <MfaBadge on={!!u.mfa} />}</td>}
                          {cols.last && <td className={cx(pad, 'whitespace-nowrap py-2.5', u.status === 'invited' || !u.lastActive ? 'text-ink-4' : 'font-medium text-ink-3')}>{lastActive(u)}</td>}
                          <td className="rounded-r-xl py-2.5 pl-1 pr-2 text-right" onClick={stop}>
                            <ActionMenu label={t('adminUsers.menu.label', { name: u.name })} items={menuItems(u)} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
        </div>
      </Reveal>

      <UserDrawer user={users.find((u) => u.id === openId)} onClose={closeDrawer} onNavigate={onNavigate} initialConfirm={confirmOnOpen} />
      {can('users', 'invite') && <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} defaultDept={dept !== 'all' ? dept : ''} />}
      {canBulk && (
        <>
          <BulkDeptModal open={bulk === 'dept'} people={sel} onClose={() => setBulk(null)} onDone={() => (setBulk(null), setSelected(new Set()))} />
          <BulkRoleModal open={bulk === 'role'} people={sel} onClose={() => setBulk(null)} onDone={() => (setBulk(null), setSelected(new Set()))} />
          <BulkSuspendModal open={bulk === 'suspend'} people={sel} onClose={() => setBulk(null)} onDone={() => (setBulk(null), setSelected(new Set()))} />
        </>
      )}
    </div>
  );
}
