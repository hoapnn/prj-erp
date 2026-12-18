// Billing rules the portal pages use (re-exported from the platform) plus portal-only labels.
export * from '../../platform/billing';

/** "Add People & HR with 6 seats", translated */
export function requestLabelOf(r, t) {
  const mod = r.module ? t(`portal.moduleName.${r.module}`) : '';
  if (r.type === 'module') return t('portal.req.module', { module: mod, n: r.seats });
  if (r.type === 'seats') return t('portal.req.seats', { module: mod, n: r.seats });
  if (r.type === 'plan') return t('portal.req.plan', { plan: r.plan });
  return t('portal.req.period', { period: t(`portal.period.${r.period}`) });
}
