// VVS portal store: what only Vạn Vật Số staff use (on-premise licence files, beta feedback), persisted as
// vvs-portal-v1:<tenant> like every module store; in practice only the host organization has it. Billing data
// (price book, subscriptions, invoices, payments) is platform data (useVvs), because tenants read their own part.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { signLicence } from '../../platform/billing';
import { useEvent } from '../../platform/events';
import { useStore as usePlatform } from '../../platform/store';
import { LICENCE_COUNTER, SEED_FEEDBACK, SEED_LICENCES } from './data/seed';

const seed = () => JSON.parse(JSON.stringify({ licences: SEED_LICENCES.map((l) => ({ ...l, key: signLicence(l) })), feedback: SEED_FEEDBACK, next: LICENCE_COUNTER }));
const stores = {};
const patchIn = (list, id, p) => list.map((x) => (x.id === id ? { ...x, ...p } : x));

export function portalStore(tenantId) {
  stores[tenantId] ||= create(
    persist(
      (set) => ({
        ...seed(),
        addLicence: (l) => set((s) => ({ licences: [{ ...l, number: `LIC-2026-${String(s.next).padStart(3, '0')}` }, ...s.licences], next: s.next + 1 })),
        patchLicence: (id, p) => set((s) => ({ licences: patchIn(s.licences, id, p) })),
        patchFeedback: (id, p) => set((s) => ({ feedback: patchIn(s.feedback, id, p) })),
        reset: () => set(seed()),
      }),
      { name: `vvs-portal-v1:${tenantId}`, partialize: (s) => ({ licences: s.licences, feedback: s.feedback, next: s.next }) },
    ),
  );
  stores[tenantId].setState({}); // write the sample data out now
  return stores[tenantId];
}

/** The portal store of the signed-in organization */
export function usePortal(sel = (s) => s) {
  const { state } = usePlatform();
  return portalStore(state.tenant.id)(sel);
}

/** Mounted while a VVS operator uses the portal: "Reset demo data" brings the portal's own data back too */
export function PortalProvider({ children }) {
  const { state } = usePlatform();
  useEvent('platform.reset', () => portalStore(state.tenant.id).getState().reset());
  return children;
}
