// Building blocks for the record-keeping modules: a per-organization zustand store, a plain top bar, a sortable
// table with CSV export, and a modal that edits one record from a field list.
import { Calendar, Menu, Plus } from 'lucide-react';
import { createContext, useContext, useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { TODAY_ISO, fmtDay } from '../platform/format';
import { useI18n } from '../platform/i18n';
import { useStore as usePlatform } from '../platform/store';
import { patchIn, removeIn, upsertIn } from './kitlib.js';
import { ExportBtn, SortTh, useSorted } from './reportKit';
import { useModSync } from './modSync';
import { Btn, Card, Empty, Field, Modal, Pill, inputCls } from './ui';

/** One persisted store per organization: `vvs-<key>-v1:<tenant>`. Collections are arrays in the seed. */
export function createModStore(key, seedFn) {
  const stores = {};
  const storeFor = (tenantId) => {
    if (!stores[tenantId]) {
      stores[tenantId] = create(
        persist(
          (set) => ({
            ...seedFn(tenantId),
            upsert: (c, r) => set((s) => ({ [c]: upsertIn(s[c], r) })),
            patch: (c, id, p) => set((s) => ({ [c]: patchIn(s[c], id, p) })),
            remove: (c, id) => set((s) => ({ [c]: removeIn(s[c], id) })),
            put: (p) => set((s) => (typeof p === 'function' ? p(s) : p)),
            reset: () => set(seedFn(tenantId)),
          }),
          { name: `vvs-${key}-v1:${tenantId}`, partialize: (s) => Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== 'function')) },
        ),
      );
      stores[tenantId].setState({}); // write the sample data out now so it survives a reload
    }
    return stores[tenantId];
  };
  const Ctx = createContext(null);
  /** background: the server sync (only does anything when the build has the API) */
  function Sync({ useS }) {
    useModSync(key, useS, seedFn);
    return null;
  }
  function Provider({ children }) {
    const { state } = usePlatform();
    const useS = storeFor(state.tenant.id);
    return (
      <Ctx.Provider value={useS}>
        <Sync useS={useS} />
        {children}
      </Ctx.Provider>
    );
  }
  /** useMod(selector) reads the module's store inside its pages */
  const useMod = (selector = (s) => s) => useContext(Ctx)(selector);
  /** the store itself: store.getState() is always fresh, so actions can read what earlier ones wrote */
  const useStoreApi = () => useContext(Ctx);
  return { storeFor, Provider, useMod, useStoreApi, Ctx };
}

/** Top bar: menu button (phones), waffle, date, bell, optional "+" action */
export function makeTopbar({ create: createCfg } = {}) {
  return function Topbar({ onMenu, onNavigate, slots = {} }) {
    const { t } = useI18n();
    return (
      <header className="relative z-40 flex h-[66px] shrink-0 items-center gap-2 px-4 pt-1.5 sm:px-5">
        <button onClick={onMenu} className="grid h-9 w-9 place-items-center rounded-full bg-white text-ink shadow-chip md:hidden" aria-label="Open menu">
          <Menu size={17} />
        </button>
        {slots.waffle}
        <span className="flex h-[34px] items-center gap-2 rounded-full bg-white px-3 text-[12.5px] font-semibold text-ink shadow-chip">
          <Calendar size={14} className="text-ink-3" />
          {fmtDay(TODAY_ISO)}
        </span>
        <div className="flex-1" />
        {slots.bell}
        {createCfg && (
          <button
            onClick={() => onNavigate(createCfg.page, { create: Date.now() })}
            className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-b from-brand-600 to-brand-800 text-white shadow-[0_8px_18px_-6px_rgb(var(--b-700)/.7),inset_0_1px_0_rgba(255,255,255,.2)] transition hover:brightness-110"
            aria-label={t(createCfg.label)}
          >
            <Plus size={18} />
          </button>
        )}
      </header>
    );
  };
}

export const Screen = ({ children }) => <div className="px-4 pb-10 pt-[26px] sm:px-5">{children}</div>;

/** Coloured status pill: map = { value: [label, tone] } */
export function Status({ map, value }) {
  const { t } = useI18n();
  const [label, tone] = map[value] || [String(value ?? '—'), 'grey'];
  return <Pill tone={tone}>{t(label)}</Pill>;
}

/**
 * Table with sortable columns and CSV export. columns: [{ key, label, get?(row), render?(row), right?, hide? }];
 * `get` is the sort and export value, `render` what is shown.
 */
export function DataTable({ columns, rows, onRow, exportName, empty, rowKey = (r) => r.id, dense = false, search }) {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const getters = Object.fromEntries(columns.map((c) => [c.key, c.get || ((r) => r[c.key])]));
  const filtered = q.trim() && search ? rows.filter((r) => search(r).toLowerCase().includes(q.trim().toLowerCase())) : rows;
  const { rows: sorted, sort, toggle } = useSorted(filtered, getters);
  return (
    <Card className="overflow-hidden">
      {(search || exportName) && (
        <div className="flex items-center justify-between gap-2 px-4 pt-3">
          {search ? <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('rk.filter')} aria-label={t('rk.filter')} className="h-9 w-full max-w-[260px] rounded-full bg-[#f1f3f2] px-4 text-[12.5px] outline-none placeholder:text-ink-4 focus:bg-white focus:ring-2 focus:ring-brand-300" /> : <span />}
          {exportName && <ExportBtn filename={exportName} rows={sorted} columns={columns.filter((c) => !c.hide).map((c) => ({ label: c.label, get: c.get || ((r) => r[c.key]) }))} />}
        </div>
      )}
      {sorted.length === 0 ? (
        <Empty title={empty || t('rk.noData')} text="" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-[12.5px]">
            <thead>
              <tr className="text-[10.5px]">
                {columns.map((c) => (
                  <SortTh key={c.key} col={c.key} sort={sort} onSort={toggle} right={c.right}>
                    {c.label}
                  </SortTh>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={rowKey(r)} onClick={onRow ? () => onRow(r) : undefined} className={`border-t border-black/[.05] ${onRow ? 'cursor-pointer hover:bg-soft' : ''}`}>
                  {columns.map((c) => (
                    <td key={c.key} className={`px-4 ${dense ? 'py-2' : 'py-3'} align-middle ${c.right ? 'text-right tabular-nums' : ''}`}>
                      {c.render ? c.render(r) : (c.get ? c.get(r) : r[c.key]) ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** Edit one record. fields: [{ key, label, type: text|number|date|select|textarea, options: [{value,label}], span, hint, show?(form) }] */
export function RecordModal({ open, onClose, title, fields, value, onSave, saveLabel, extra }) {
  const { t } = useI18n();
  const [f, setF] = useState(null);
  useEffect(() => {
    if (open) setF({ ...(value || {}) });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null;
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const shown = fields.filter((x) => !x.show || x.show(f));
  const missing = shown.some((x) => x.required && (f[x.key] === undefined || f[x.key] === '' || f[x.key] === null));
  const save = () => {
    if (missing) return;
    const out = { ...f };
    for (const x of fields) if (x.type === 'number' && out[x.key] !== '' && out[x.key] != null) out[x.key] = Number(out[x.key]);
    onSave(out);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} width={620} title={title} footer={<Btn disabled={missing} onClick={save}>{saveLabel || t('rk.save')}</Btn>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {shown.map((x) => (
          <div key={x.key} className={x.span === 2 || x.type === 'textarea' ? 'sm:col-span-2' : ''}>
            <Field label={x.label + (x.required ? ' *' : '')} hint={x.hint}>
              {x.type === 'select' ? (
                <select value={f[x.key] ?? ''} onChange={(e) => set(x.key, e.target.value)} className={inputCls} aria-label={x.label}>
                  {!x.required && <option value="">—</option>}
                  {(x.options || []).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : x.type === 'textarea' ? (
                <textarea value={f[x.key] ?? ''} onChange={(e) => set(x.key, e.target.value)} rows={3} className={`${inputCls} h-auto py-2.5`} aria-label={x.label} />
              ) : (
                <input type={x.type || 'text'} step={x.step} min={x.min} value={f[x.key] ?? ''} onChange={(e) => set(x.key, e.target.value)} className={inputCls} aria-label={x.label} />
              )}
            </Field>
          </div>
        ))}
        {extra && <div className="sm:col-span-2">{extra(f, set)}</div>}
      </div>
    </Modal>
  );
}

/** Tabs inside a page (state kept by the caller) */
export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-full bg-[#eef0ef] p-[3px]" role="tablist">
      {tabs.map((x) => (
        <button key={x.value} type="button" role="tab" aria-selected={x.value === value} onClick={() => onChange(x.value)} className={`h-8 shrink-0 whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold ${x.value === value ? 'bg-white text-ink shadow-chip' : 'text-ink-3 hover:text-ink-2'}`}>
          {x.label}
        </button>
      ))}
    </div>
  );
}

/** "Open the create dialog when the top bar's + was pressed": returns [open, setOpen] */
export function useCreateFlag(params) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (params?.create) setOpen(true);
  }, [params?.create]);
  return [open, setOpen];
}
