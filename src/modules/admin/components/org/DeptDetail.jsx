import { Building2, ChevronRight, MapPin, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from '../../../../platform/i18n';
import { deptSubtree } from '../../../../platform/access';
import { useStore, useUi } from '../../../../platform/store';
import { Avatar, Card, Pill, cx, inputCls, useSize } from '../../../../ui/ui';
import { StatusBadge, UserCell, useAdminCan, useDirectory } from '../common';
import { ConfirmBox, Note } from '../users/shared';
import { DeptCrumb, DeptOptions } from './deptUtils';

/** Text that turns into an input with the pencil (Enter / blur saves, Esc cancels). onSave returns false to keep editing. */
function InlineText({ value, onSave, canEdit, label, className, inputClass, upper }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || '');
  const input = useRef(null);
  useEffect(() => {
    if (!editing) setDraft(value || '');
  }, [value, editing]);
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  const commit = () => {
    const v = upper ? draft.trim().toUpperCase() : draft.trim();
    if (v === (value || '')) return setEditing(false);
    if (onSave(v) !== false) setEditing(false);
  };
  if (!editing)
    return (
      <span className="group inline-flex min-w-0 max-w-full items-center gap-1">
        <span className={cx('min-w-0 truncate', className)}>{value || '—'}</span>
        {canEdit && (
          <button type="button" onClick={() => setEditing(true)} aria-label={t('adminOrg.detail.editField', { field: label })} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-4 transition hover:bg-black/5 hover:text-ink sm:opacity-60 sm:group-hover:opacity-100 sm:focus-visible:opacity-100">
            <Pencil size={13} />
          </button>
        )}
      </span>
    );
  return (
    <input
      ref={input}
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(upper ? e.target.value.toUpperCase() : e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') {
          e.stopPropagation();
          setDraft(value || '');
          setEditing(false);
        }
      }}
      className={cx('h-9 rounded-xl bg-white px-2.5 text-ink shadow-chip outline-none focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)]', inputClass)}
    />
  );
}

const smallSelect = 'h-8 max-w-[180px] rounded-full bg-white pl-3 pr-7 text-[16px] font-semibold text-ink-2 shadow-chip outline-none focus:shadow-[0_0_0_2px_rgb(var(--b-400)/.55)] sm:text-[12px]';

export default function DeptDetail({ dept, kids, counts, onSelect, onNavigate }) {
  const { t } = useI18n();
  const { dispatch } = useStore();
  const { toast } = useUi();
  const can = useAdminCan();
  const { users, departments, deptById, userById, roleById } = useDirectory();
  const [confirm, setConfirm] = useState(false);
  const [box, size] = useSize();
  useEffect(() => setConfirm(false), [dept?.id]);

  const subtree = useMemo(() => (dept ? deptSubtree(dept.id, departments) : new Set()), [dept, departments]);
  if (!dept) return null;
  const canEdit = can('org', 'edit');
  const canOpenUsers = can('users', 'view');
  const parent = deptById[dept.parent];
  const subs = kids[dept.id] || [];
  const direct = users.filter((u) => u.dept === dept.id).sort((a, b) => (b.id === dept.head) - (a.id === dept.head) || a.name.localeCompare(b.name));
  const total = counts[dept.id] || 0;
  const below = total - direct.length;
  const head = userById[dept.head];
  const headChoices = users.filter((u) => subtree.has(u.dept) && u.status !== 'suspended').sort((a, b) => a.name.localeCompare(b.name));
  const F = (k) => t(`adminOrg.detail.${k}`);

  const update = (patch, msg) => {
    dispatch({ type: 'erp/dept.update', id: dept.id, patch });
    if (msg) toast(msg);
  };
  const saveText = (field, label) => (v) => {
    if (!v && field !== 'location') {
      toast(t('adminOrg.toast.empty', { field: label }), { tone: 'error' });
      return false;
    }
    if (field === 'code') {
      const clash = departments.find((d) => d.id !== dept.id && (d.code || '').toUpperCase() === v);
      if (clash) {
        toast(t('adminOrg.toast.codeTaken', { code: v, name: clash.name }), { tone: 'error' });
        return false;
      }
    }
    update({ [field]: v }, t('adminOrg.toast.saved', { field: label }));
    return true;
  };
  const move = (u, to) => {
    if (!to || to === u.dept) return;
    dispatch({ type: 'erp/user.update', id: u.id, patch: { dept: to } });
    toast(t('adminOrg.toast.moved', { name: u.name, dept: deptById[to]?.name }));
  };
  const remove = () => {
    const parentName = parent?.name;
    dispatch({ type: 'erp/dept.remove', id: dept.id });
    toast(t('adminOrg.toast.deleted', { name: dept.name, parent: parentName }));
    onSelect(dept.parent);
  };

  const wide = size.w >= 700;
  const mid = size.w >= 520;
  const person = (u) => {
    const cell = <UserCell user={u} size={30} sub={wide ? u.email : u.title} />;
    return (
      <span className="flex min-w-0 items-center gap-2">
        {canOpenUsers ? (
          <button type="button" onClick={() => onNavigate('admin-users', { user: u.id })} aria-label={t('adminOrg.detail.openProfile', { name: u.name })} className="min-w-0 rounded-lg text-left outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-brand-400/70">
            {cell}
          </button>
        ) : (
          cell
        )}
        {u.id === dept.head && <Pill tone="green" className="!px-1.5 !py-px !text-[10px]">{F('lead')}</Pill>}
      </span>
    );
  };
  const crmRole = (u) => {
    const r = roleById[u.access?.crm];
    return r ? <span className="font-medium text-ink-2">{r.name}</span> : <span className="text-ink-4">{F('noCrm')}</span>;
  };
  const mover = (u) =>
    canEdit && (
      <select value="" onChange={(e) => move(u, e.target.value)} aria-label={t('adminOrg.detail.moveLabel', { name: u.name })} className={smallSelect}>
        <option value="" disabled>
          {F('moveTo')}
        </option>
        <DeptOptions departments={departments} disabled={new Set([u.dept])} />
      </select>
    );

  return (
    <Card className="p-4 sm:p-5">
      <div ref={box}>
        {/* header */}
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="min-w-[min(100%,240px)] flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-4">{parent ? <DeptCrumb id={parent.id} departments={departments} className="normal-case tracking-normal" /> : F('root')}</p>
            <h2 className="mt-1 flex min-w-0 items-center text-[21px] font-bold tracking-[-0.025em] text-ink">
              <InlineText value={dept.name} label={F('name')} canEdit={canEdit} onSave={saveText('name', F('name'))} className="leading-tight" inputClass="h-10 w-full max-w-[360px] text-[16px] font-bold sm:text-[17px]" />
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="text-ink-4">{F('code')}</span>
                <InlineText value={dept.code} label={F('code')} canEdit={canEdit} upper onSave={saveText('code', F('code'))} className="rounded-md bg-black/[.05] px-1.5 py-px font-mono text-[11.5px] font-bold text-ink-2" inputClass="w-[110px] font-mono text-[16px] sm:text-[12.5px]" />
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin size={13} className="shrink-0 text-ink-4" />
                <InlineText value={dept.location} label={F('location')} canEdit={canEdit} onSave={saveText('location', F('location'))} className="font-medium text-ink-2" inputClass="w-[200px] text-[16px] sm:text-[12.5px]" />
              </span>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <div className="rounded-2xl bg-white/80 px-3.5 py-2 text-center ring-1 ring-black/[.04]">
              <p className="text-[17px] font-bold tabular-nums text-ink">{direct.length}</p>
              <p className="text-[11px] text-ink-4">{t('adminOrg.detail.statDirect', { count: direct.length })}</p>
            </div>
            <div className="rounded-2xl bg-white/80 px-3.5 py-2 text-center ring-1 ring-black/[.04]">
              <p className="text-[17px] font-bold tabular-nums text-ink">{total}</p>
              <p className="text-[11px] text-ink-4">{t('adminOrg.detail.statTotal', { count: total })}</p>
            </div>
          </div>
        </div>

        {/* head + parent */}
        <div className={cx('mt-4 grid gap-3', size.w >= 560 && 'grid-cols-2')}>
          <div className="rounded-2xl bg-white/80 p-3 ring-1 ring-black/[.04]">
            <p className="text-[12px] font-semibold text-ink-2">{F('head')}</p>
            <div className="mt-2 flex items-center gap-2.5">
              {head ? (
                <Avatar name={head.name} size={32} me={head.id === 'ava'} />
              ) : (
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#eef0ef] text-ink-4">
                  <Building2 size={14} />
                </span>
              )}
              {canEdit ? (
                <select
                  aria-label={t('adminOrg.detail.headLabel', { name: dept.name })}
                  value={dept.head || ''}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    update({ head: id }, id ? t('adminOrg.toast.head', { name: userById[id]?.name, dept: dept.name }) : t('adminOrg.toast.headCleared', { dept: dept.name }));
                  }}
                  className={cx(inputCls, 'h-10 min-w-0 flex-1')}
                >
                  <option value="">{F('noHead')}</option>
                  {head && !headChoices.includes(head) && <option value={head.id}>{head.name}</option>}
                  {headChoices.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-ink">{head?.name || F('noHead')}</span>
                  {head && <span className="block truncate text-[11.5px] text-ink-4">{head.title}</span>}
                </span>
              )}
            </div>
            {canEdit && <p className="mt-1.5 text-[11.5px] text-ink-4">{F('headHint')}</p>}
          </div>
          <div className="rounded-2xl bg-white/80 p-3 ring-1 ring-black/[.04]">
            <p className="text-[12px] font-semibold text-ink-2">{F('parent')}</p>
            {parent && canEdit ? (
              <>
                <select
                  aria-label={F('parent')}
                  value={dept.parent}
                  onChange={(e) => {
                    const p = e.target.value;
                    if (!p || subtree.has(p)) return;
                    update({ parent: p }, t('adminOrg.toast.parent', { name: dept.name, parent: deptById[p]?.name }));
                  }}
                  className={cx(inputCls, 'mt-2 h-10')}
                >
                  <DeptOptions departments={departments} disabled={subtree} selected={dept.parent} />
                </select>
                <p className="mt-1.5 text-[11.5px] text-ink-4">{F('parentHint')}</p>
              </>
            ) : parent ? (
              <p className="mt-2 text-[13px] font-semibold text-ink">{parent.name}</p>
            ) : (
              <p className="mt-2 text-[12px] leading-snug text-ink-4">{F('parentRoot')}</p>
            )}
          </div>
        </div>

        {/* members */}
        <div className="mt-5">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 className="text-[13.5px] font-bold text-ink">{F('members')}</h3>
            <span className="text-[11.5px] text-ink-4">{t('adminOrg.detail.direct', { count: direct.length })}</span>
          </div>
          {direct.length === 0 ? (
            <p className="rounded-2xl bg-white/60 px-3.5 py-4 text-center text-[12.5px] text-ink-4 ring-1 ring-black/[.04]">{F('membersEmpty')}</p>
          ) : mid ? (
            <div className="overflow-hidden rounded-2xl bg-white/70 ring-1 ring-black/[.04]">
              <table className="w-full border-separate border-spacing-0 text-left text-[12.5px]">
                <thead>
                  <tr className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-4">
                    <th className="px-3 py-2 font-bold">{F('cols.person')}</th>
                    {wide && <th className="px-3 py-2 font-bold">{F('cols.title')}</th>}
                    <th className="px-3 py-2 font-bold">{F('cols.crm')}</th>
                    <th className="px-3 py-2 font-bold">{F('cols.status')}</th>
                    {canEdit && (
                      <th className="px-3 py-2 text-right font-bold">
                        <span className="sr-only">{F('cols.move')}</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {direct.map((u) => (
                    <tr key={u.id} className="[&>td]:border-t [&>td]:border-black/[.05]">
                      <td className="max-w-[260px] px-3 py-2">{person(u)}</td>
                      {wide && <td className="max-w-[180px] truncate px-3 py-2 font-medium text-ink-2">{u.title}</td>}
                      <td className="whitespace-nowrap px-3 py-2">{crmRole(u)}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={u.status} />
                      </td>
                      {canEdit && <td className="px-3 py-2 text-right">{mover(u)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ul className="divide-y divide-black/[.05] rounded-2xl bg-white/70 ring-1 ring-black/[.04]">
              {direct.map((u) => (
                <li key={u.id} className="px-3 py-2.5">
                  {person(u)}
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-[40px] text-[12px]">
                    <StatusBadge status={u.status} />
                    {crmRole(u)}
                    {canEdit && <span className="ml-auto">{mover(u)}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {below > 0 && <p className="mt-2 text-[11.5px] text-ink-4">{t('adminOrg.detail.belowNote', { count: below })}</p>}
        </div>

        {/* sub-departments */}
        <div className="mt-5">
          <h3 className="mb-2 text-[13.5px] font-bold text-ink">{F('subs')}</h3>
          {subs.length === 0 ? (
            <p className="text-[12px] text-ink-4">{F('subsEmpty')}</p>
          ) : (
            <div className={cx('grid gap-2', size.w >= 480 && 'grid-cols-2')}>
              {subs.map((s) => {
                const h = userById[s.head];
                return (
                  <button key={s.id} type="button" onClick={() => onSelect(s.id)} className="flex min-h-[52px] items-center gap-2.5 rounded-2xl bg-white/80 px-3 py-2 text-left ring-1 ring-black/[.04] transition hover:bg-white hover:shadow-card">
                    {h ? <Avatar name={h.name} size={28} me={h.id === 'ava'} /> : <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#eef0ef] text-ink-4"><Building2 size={13} /></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-ink">{s.name}</span>
                      <span className="block truncate text-[11px] text-ink-4">{h ? h.name : F('noHead')}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-black/[.05] px-2 py-[2px] text-[11px] font-bold tabular-nums text-ink-3">{counts[s.id] || 0}</span>
                    <ChevronRight size={14} className="shrink-0 text-ink-4" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* delete */}
        {canEdit && (
          <div className="mt-5 border-t border-black/[.06] pt-4">
            {confirm && parent ? (
              <ConfirmBox
                text={t('adminOrg.detail.deleteConfirm', { name: dept.name, people: t('adminOrg.detail.peopleN', { count: direct.length }), subs: t('adminOrg.detail.subsN', { count: subs.length }), parent: parent.name })}
                confirmLabel={F('deleteGo')}
                cancelLabel={F('cancel')}
                onCancel={() => setConfirm(false)}
                onConfirm={remove}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!parent}
                  onClick={() => setConfirm(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-[#c43d3d] shadow-chip transition hover:bg-[#fdf1f0] disabled:pointer-events-none disabled:opacity-45"
                >
                  <Trash2 size={14} /> {F('delete')}
                </button>
                {!parent && <span className="text-[11.5px] text-ink-4">{F('deleteRoot')}</span>}
              </div>
            )}
          </div>
        )}
        {!canEdit && <Note tone="grey" className="mt-5">{t('admin.readOnly')}</Note>}
      </div>
    </Card>
  );
}
