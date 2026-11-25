// English dictionary of the Finance module (registered with the platform i18n through the manifest)
export default {
  en: {
    finance: {
      name: 'Finance',
      nav: { dashboard: 'Overview', invoices: 'Invoices', payments: 'Payments', receivables: 'Receivables' },
      status: { draft: 'Draft', open: 'Open', partial: 'Part paid', overdue: 'Overdue', paid: 'Paid', void: 'Void' },
      method: { bank: 'Bank transfer', cash: 'Cash', card: 'Card' },
      search: 'Search invoices, customers…',
      newInvoice: 'New invoice',
      recordPayment: 'Record payment',
      aging: { current: 'Not due', d30: '1–30 days', d60: '31–60 days', d90: '61–90 days', d90p: 'Over 90 days' },
      dashboard: {
        eyebrow: 'Finance',
        title: 'Finance overview',
        subtitle: 'Customers owe {owed}. {overdue} of it is overdue.',
        kOwed: 'Receivables', kOverdue: 'Overdue', kCollected: 'Collected this month', kReady: 'Ready to invoice',
        ready: 'Delivered, not invoiced', readyEmpty: 'Nothing waiting. Orders show up here once Sales delivers them in full.', createInvoice: 'Create invoice', skip: 'Skip',
        aging: 'Receivables by age', overdue: 'Overdue invoices', overdueEmpty: 'No overdue invoices.', late: '{days} days late',
        recent: 'Latest payments',
      },
      invoices: {
        eyebrow: 'Finance', title: 'Invoices', subtitle: { one: '{count} invoice', other: '{count} invoices' },
        all: 'All', empty: 'No invoices match', emptyText: 'Try another filter, or create an invoice.',
        col: { number: 'Invoice', customer: 'Customer', issued: 'Issued', due: 'Due', status: 'Status', total: 'Total', balance: 'Balance' },
        draftNumber: 'Draft',
      },
      invoice: {
        new: 'New invoice', edit: 'Edit draft invoice', customer: 'Customer', contact: 'Contact person', currency: 'Currency', issueDate: 'Invoice date', dueDate: 'Due date', notes: 'Notes',
        fromOrder: 'From sales order {number}.', save: 'Save draft', issue: 'Issue invoice', void: 'Void', voidReason: 'Why is it void?', delete: 'Delete draft', print: 'Print',
        paid: 'Paid', balance: 'Balance due', payments: 'Payments', noPayments: 'No payments yet.', order: 'Open the sales order', rep: 'Sales rep', late: '{days} days overdue', dueIn: 'due {date}',
        draftHint: 'Drafts have no number yet. The number is given when the invoice is issued.', voided: 'Voided: {reason}', pickCustomer: 'Choose a customer from the partner directory',
        created: 'Draft invoice for {company} created',
      },
      payment: { title: 'Record payment', invoice: 'Invoice', amount: 'Amount', date: 'Date received', method: 'Method', ref: 'Bank reference', save: 'Record payment', tooMuch: 'More than the balance due ({balance}).', pick: 'Choose an open invoice' },
      payments: { eyebrow: 'Finance', title: 'Payments', subtitle: '{count} receipts · {sum} collected this month', empty: 'No payments recorded yet', col: { number: 'Receipt', date: 'Date', customer: 'Customer', invoice: 'Invoice', method: 'Method', amount: 'Amount', by: 'Recorded by' } },
      receivables: { eyebrow: 'Finance', title: 'Receivables', subtitle: 'What each customer owes, by how late it is.', customer: 'Customer', total: 'Total owed', export: 'Export CSV', empty: 'No customer owes anything.', terms: 'Payment terms', days: 'days', termsHint: 'New invoices fall due this many days after they’re issued.' },
      partner: { owed: 'Owed', overdue: 'Overdue', invoiced: 'Invoiced this year', empty: 'No invoices yet.' },
      order: { invoice: 'Invoice {number} · {status}', draft: 'Draft invoice · {total}', create: 'Create invoice', hint: 'Delivered in full — Finance can invoice it.' },
    },
  },
};
