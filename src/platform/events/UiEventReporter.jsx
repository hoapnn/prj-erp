// Sends the browser's own problems and file exports to the server event log (organizations connected to the server only).
// Only a fixed set of actions is accepted by the server; the text is cut and masked there. Throttled so a render loop can't flood it.
import { useEffect } from 'react';
import { useMasterApi } from '../master/kit';

const LIMIT_PER_MINUTE = 20;

export default function UiEventReporter() {
  const api = useMasterApi();
  useEffect(() => {
    if (!api) return undefined;
    let sent = 0;
    const reset = setInterval(() => { sent = 0; }, 60_000);
    const send = (action, message, meta) => {
      if (sent++ >= LIMIT_PER_MINUTE) return;
      api.post('/events/client', { events: [{ action, target: window.location.pathname, message, meta }] }).catch(() => {});
    };
    const onError = (e) => send('ui.error', e.message, { source: e.filename, line: e.lineno });
    const onRejection = (e) => send('ui.unhandled', String(e.reason?.message || e.reason));
    const onExport = (e) => send('ui.export', e.detail?.name || 'file');
    const onPrint = () => send('ui.print', document.title);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('erp:export', onExport);
    window.addEventListener('beforeprint', onPrint);
    return () => {
      clearInterval(reset);
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('erp:export', onExport);
      window.removeEventListener('beforeprint', onPrint);
    };
  }, [api]);
  return null;
}
