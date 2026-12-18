// What Documents shows on Home: documents about to expire and reviews waiting.
import { useMemo } from 'react';
import { TODAY_ISO } from '../../platform/format';
import { useAccess } from '../../platform/store';
import { docsReport } from './report';
import { useDocs, useFolders } from './store';

export function useGlance() {
  const access = useAccess();
  const docs = useDocs();
  const folders = useFolders();
  const r = useMemo(() => docsReport({ docs, folders, today: TODAY_ISO }), [docs, folders]);
  if (!access.can('docs', 'documents')) return [];
  return [{ id: 'docs-expiring', label: 'home.glance.docsExpiring', value: r.expiring.length, note: r.waiting.length ? { key: 'home.glance.reviews', params: { count: r.waiting.length } } : null, warn: r.expired > 0, page: 'docs-library' }];
}
