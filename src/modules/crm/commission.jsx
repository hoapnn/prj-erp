// Sales commission (decision 65): paid on money actually collected, before VAT. The CRM never reads Finance's
// data — Finance publishes every payment (finance.payment.recorded / .deleted, and a full snapshot on request),
// and this service keeps the facts the CRM needs, per organization, in vvs-crm-commission-v1:<tenant>.
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { publish, useEvent } from '../../platform/events';
import { useStore as usePlatform } from '../../platform/store';

const stores = {};
export function commissionStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        collections: [], // { id, number, date, amount, currency, company, invoiceNumber, owner, deal, net }
        rate: 5, // % of net collected
        rates: {}, // rep id → own rate
        put: (p) => set((s) => ({ collections: [p, ...s.collections.filter((x) => x.id !== p.id)] })),
        drop: (id) => set((s) => ({ collections: s.collections.filter((x) => x.id !== id) })),
        replace: (list) => set({ collections: list }),
        setRate: (rate) => set({ rate }),
        setRepRate: (id, r) => set((s) => ({ rates: r == null ? Object.fromEntries(Object.entries(s.rates).filter(([k]) => k !== id)) : { ...s.rates, [id]: r } })),
        reset: () => set({ collections: [], rate: 5, rates: {} }),
      }),
      { name: `vvs-crm-commission-v1:${tenantId}`, partialize: (s) => ({ collections: s.collections, rate: s.rate, rates: s.rates }) },
    ),
  );
  return stores[tenantId];
}

/** Background service: keeps the collected payments the CRM pays commission on */
export function CommissionService() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const useC = commissionStore(tenantId);
  const mine = (e) => e.payload.tenantId === tenantId;
  useEvent('finance.payment.recorded', (e) => mine(e) && useC.getState().put(e.payload.payment));
  useEvent('finance.payment.deleted', (e) => mine(e) && useC.getState().drop(e.payload.payment.id));
  useEvent('finance.payments.snapshot', (e) => mine(e) && useC.getState().replace(e.payload.payments));
  useEvent('platform.reset', () => {
    useC.getState().reset();
    publish('finance.payments.request', { tenantId });
  });
  // ask Finance for everything it has (it answers if it's switched on; otherwise the last known list stays)
  useEffect(() => {
    publish('finance.payments.request', { tenantId });
  }, [tenantId]);
  return null;
}

/** The selected organization's commission data, for pages */
export function useCommission(selector = (s) => s) {
  const { state } = usePlatform();
  return commissionStore(state.tenant.id)(selector);
}
export const commissionActions = (tenantId) => commissionStore(tenantId).getState();
