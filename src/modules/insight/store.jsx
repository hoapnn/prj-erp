// Insight store (vvs-insight-v1:<tenant>): the warehouse (monthly facts, sales cube, customers), the ETL log and the live
// feed of what other modules announced. The ETL gate rejects bad rows and logs why.
import { useMemo } from 'react';
import { demoNow } from '../../platform/clock';
import { useEvent } from '../../platform/events';
import { TODAY_ISO } from '../../platform/format';
import { useStore as usePlatform } from '../../platform/store';
import { createModStore } from '../../ui/modkit';
import { uid } from '../../ui/kitlib.js';
import { dataQuality } from './logic';
import { seedInsight } from './data/seed';

export const ins = createModStore('insight', seedInsight);
export const InsightProvider = ins.Provider;
export const useIns = ins.useMod;
export const stamp = () => `${TODAY_ISO}T${new Date(demoNow()).toTimeString().slice(0, 5)}`;

export function useInsActions() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const store = ins.useStoreApi();
  return useMemo(() => {
    const st = () => store.getState();
    return {
      /** extract the next batch from the source systems into staging (demo: a fixed small batch with one bad row) */
      stage: () => {
        const s = st();
        const n = s.batch + 1;
        const m = s.monthly[s.monthly.length - 1]?.month || TODAY_ISO.slice(0, 7);
        s.put({ batch: n, staged: [...s.staged, { key: `b${n}-1`, month: m, region: 'South', channel: 'Direct', product: 'Gateway', amount: 7000000 + n * 1000000 }, { key: `b${n}-2`, month: m, region: 'North', channel: 'Online', product: 'Tracker', amount: 0 }] });
      },
      /** load staging into the cube: good rows in, bad rows out with the reason, one log line */
      runEtl: () => {
        const s = st();
        const { good, rejected } = dataQuality(s.staged, new Set(s.sales.map((r) => r.key)));
        s.put({ sales: [...s.sales, ...good], staged: [], etl: [{ id: uid('e'), at: stamp(), source: 'sales', rows: s.staged.length, loaded: good.length, rejected: rejected.length, reasons: rejected.map((r) => `${r.row.key}: ${r.reason}`) }, ...s.etl].slice(0, 30) });
        return { loaded: good.length, rejected: rejected.length };
      },
    };
  }, [store, tenantId]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Background: keep a feed of what the other modules announce (never reads their data, only the events) */
export function InsightService() {
  const { state } = usePlatform();
  const tenantId = state.tenant.id;
  const useS = ins.storeFor(tenantId);
  useEvent('*', (e) => {
    if (e.payload?.tenantId !== tenantId || e.name.startsWith('insight.')) return;
    const s = useS.getState();
    s.put({ feed: [{ id: uid('f'), at: stamp(), name: e.name, text: e.payload.number || e.payload.order || e.payload.shipment || e.payload.campaign || e.payload.lot || '' }, ...s.feed].slice(0, 40) });
  });
  useEvent('platform.reset', () => useS.getState().reset());
  return null;
}
