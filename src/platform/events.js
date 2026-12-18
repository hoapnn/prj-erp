// In-browser event bus between modules (the backend uses a queue with the same event names).
// Event names: "<module>.<entity>.<verb>", e.g. "crm.deal.won", "finance.invoice.issued".
import { useEffect, useRef } from 'react';

const subs = new Map();
const log = [];

export function publish(name, payload = {}) {
  const evt = { name, payload, at: Date.now() };
  log.unshift(evt);
  log.length = Math.min(log.length, 200);
  for (const [pattern, fns] of subs) if (pattern === name || pattern === '*' || (pattern.endsWith('.*') && name.startsWith(pattern.slice(0, -1)))) fns.forEach((fn) => fn(evt));
  return evt;
}
export function subscribe(pattern, fn) {
  if (!subs.has(pattern)) subs.set(pattern, new Set());
  subs.get(pattern).add(fn);
  return () => subs.get(pattern)?.delete(fn);
}
export const recentEvents = () => [...log];

/** Subscribe for the lifetime of a component; the handler may change between renders. */
export function useEvent(pattern, handler) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => subscribe(pattern, (e) => ref.current(e)), [pattern]);
}
