import crmLeads from './messages.leads';
import vi from './messages.vi';

// English dictionary of the CRM module's newer screens (older CRM pages are extracted in the i18n pass)
export default {
  en: {
    crmLeads,
    crm: {
      nav: { commission: 'Commission' },
      commission: {
        eyebrow: 'Reports',
        title: 'Commission',
        subtitle: 'Paid on money collected, before VAT. The standard rate is {rate}%.',
        period: { month: 'This month', quarter: 'This quarter', year: 'This year' },
        kCollected: 'Collected (before VAT)', kCommission: 'Commission', kPayments: 'Payments',
        byRep: 'By sales rep', defaultRate: 'Standard rate', repRate: 'Rate for {name}',
        collectedOf: { one: '{amount} from {count} payment', other: '{amount} from {count} payments' },
        payments: 'Payments received', paymentsHint: 'Recorded by Finance against the rep’s invoices.',
        empty: 'No payments collected in this period.',
        noFinance: 'Finance is switched off for this organization, so no new payments come in. The list shows what was received before.',
      },
    },
  },
  vi: vi,
};
