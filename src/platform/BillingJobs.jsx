// Runs the scheduled billing jobs (platform/billing.js planJobs) in the browser as of the billing date: period
// invoices, trial reminders, payment reminders, read-only suspension and restore. Mounted by the shell for the
// whole session, signed in or not, like a server cron. Idempotent: each job has a key in the data it writes.
import { useEffect, useRef } from 'react';
import { planJobs } from './billing';
import { useStore } from './store';

export default function BillingJobs() {
  const { state, dispatch } = useStore();
  const { vvs, tenants, data } = state;
  const last = useRef('');
  useEffect(() => {
    const { actions, log } = planJobs(vvs, tenants, data);
    if (!actions.length) return;
    // the same plan twice in a row (React re-running the effect before the store caught up) is applied once
    const sig = JSON.stringify(actions);
    if (sig === last.current) return;
    last.current = sig;
    actions.forEach(dispatch);
    if (log.length) dispatch({ type: 'vvs/job.log', entry: { asOf: vvs.asOf, lines: log, count: actions.length } });
  }, [vvs, tenants, data, dispatch]);
  return null;
}
