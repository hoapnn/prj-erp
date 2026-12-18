// Shared pieces of the server-backed master-data screens (partners, products, price lists, warehouses, stock).
// They talk to the backend (server/) directly: no browser copy, so what's on screen is what the server holds.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiClient, apiEnabled, isPending } from '../api';
import { useStore, useUi } from '../store';
import { useI18n } from '../i18n';
import '../shellMessages';
import { Btn, Card, Empty, Field, Modal, Toggle, inputCls } from '../../ui/ui';

/** The API client of the signed-in organization, or null when it keeps its data in the browser */
export function useMasterApi() {
  const { state } = useStore();
  const tenantId = state.tenant.id;
  const who = state.session.viewAs || state.session.userId;
  return useMemo(() => (apiEnabled(tenantId) ? apiClient(tenantId, () => who) : null), [tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Message of an API failure for a toast: the server's reason, in Vietnamese */
export const errText = (e) => (e instanceof ApiError ? e.message : String(e?.message || e));

/** Run an action, toast its failure (or `ok` on success), return its result or undefined */
export function useAct() {
  const { toast } = useUi();
  return useCallback(
    async (fn, ok) => {
      try {
        const r = await fn();
        if (ok) toast(ok);
        return r ?? true;
      } catch (e) {
        if (isPending(e)) {
          toast(errText(e));
          return { approvalPending: true };
        }
        toast(errText(e), { tone: 'error' });
        return undefined;
      }
    },
    [toast],
  );
}

/** Load data from the server; `reload()` reads it again. deps: reload when they change. */
export function useLoad(fn, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const seq = useRef(0);
  const reload = useCallback(() => {
    const n = ++seq.current;
    setState((s) => ({ ...s, loading: true }));
    return Promise.resolve()
      .then(fn)
      .then(
        (data) => n === seq.current && setState({ data, error: null, loading: false }),
        (error) => n === seq.current && setState({ data: null, error, loading: false }),
      );
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    reload();
  }, [reload]);
  return { ...state, reload };
}

/** Shown in place of a screen when the organization keeps its data in the browser */
export function NeedsServer() {
  const { t } = useI18n();
  return (
    <div className="px-4 pb-10 pt-[26px] sm:px-5">
      <Empty title={t('master.needsServer')} text={t('master.needsServerText')} />
    </div>
  );
}

export function LoadError({ error, onRetry }) {
  const { t } = useI18n();
  if (!error) return null;
  // the server cannot be reached at all: a clear screen block, not a raw message
  if (error.code === 'network' || error.status === 0) {
    return (
      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3 p-5 text-[13px] text-ink-2" data-screen="api-down">
        <span>
          <b className="block text-[14px] text-ink">{t('master.apiDown.title')}</b>
          {t('master.apiDown.text')}
        </span>
        <Btn variant="soft" onClick={onRetry}>{t('master.apiDown.retry')}</Btn>
      </Card>
    );
  }
  return (
    <Card className="mt-4 flex flex-wrap items-center justify-between gap-3 p-4 text-[13px] text-ink-2">
      <span>{errText(error)}</span>
      <Btn variant="soft" onClick={onRetry}>{t('master.retry')}</Btn>
    </Card>
  );
}

/** Debounced copy of a value (search boxes) */
export function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

/**
 * A small form in a dialog. fields: [{ key, label, type: text|number|date|select|bool|textarea, options: [{value,label}], required, hint }].
 * onSubmit(values) → promise; the dialog closes when it returns something truthy.
 */
export function FormModal({ open, onClose, title, subtitle, fields, initial, submitLabel, onSubmit }) {
  const { t } = useI18n();
  const [vals, setVals] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setVals(Object.fromEntries(fields.map((f) => [f.key, initial?.[f.key] ?? (f.type === 'bool' ? false : f.default ?? '')])));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const missing = fields.some((f) => f.required && (vals[f.key] === '' || vals[f.key] === undefined || vals[f.key] === null));
  const submit = async () => {
    if (missing || busy) return;
    setBusy(true);
    try {
      const ok = await onSubmit(vals);
      if (ok) onClose();
    } finally {
      setBusy(false);
    }
  };
  const set = (k, v) => setVals((s) => ({ ...s, [k]: v }));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>{t('master.cancel')}</Btn>
          <Btn onClick={submit} disabled={missing || busy}>{submitLabel || t('master.save')}</Btn>
        </>
      }
    >
      <form
        className="space-y-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {fields.map((f) => (
          <Field key={f.key} label={f.label + (f.required ? ' *' : '')} hint={f.hint}>
            {f.type === 'select' ? (
              <select value={vals[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} className={inputCls} disabled={f.disabled}>
                {f.optional && <option value="">—</option>}
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            ) : f.type === 'bool' ? (
              <div className="pt-1"><Toggle checked={!!vals[f.key]} onChange={(v) => set(f.key, v)} label={f.label} /></div>
            ) : f.type === 'textarea' ? (
              <textarea value={vals[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} rows={3} className={`${inputCls} h-auto py-2.5`} />
            ) : (
              <input
                type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                inputMode={f.type === 'number' ? 'decimal' : undefined}
                step={f.type === 'number' ? 'any' : undefined}
                value={vals[f.key] ?? ''}
                onChange={(e) => set(f.key, f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
                disabled={f.disabled}
                className={inputCls}
              />
            )}
          </Field>
        ))}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

/** A labelled value in a detail panel */
export function Row({ label, children }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-black/[.05] py-2 text-[13px] last:border-0">
      <span className="shrink-0 text-ink-4">{label}</span>
      <span className="min-w-0 break-words text-right font-medium text-ink">{children ?? '—'}</span>
    </div>
  );
}

const NULLABLE = new Set(['email', 'phone', 'website', 'taxCode', 'creditLimit', 'barcode', 'categoryId', 'validTo', 'parentId']);
const OMIT = new Set(['validFrom', 'date']);
/** Empty strings for the API: nullable fields become null (clears them), date-like fields are left out, text stays '' */
export const clean = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? (NULLABLE.has(k) ? null : OMIT.has(k) ? undefined : '') : v]));
