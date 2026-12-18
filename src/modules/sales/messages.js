import vi from './messages.vi';
// English dictionary of the Sales module (registered with the platform i18n through the manifest)
export default {
  en: {
    sales: {
      name: 'Sales',
      nav: { dashboard: 'Overview', orders: 'Orders', deliveries: 'Deliveries', products: 'Price list', customers: 'Customers' },
      status: { draft: 'Draft', confirmed: 'Confirmed', delivering: 'Delivering', delivered: 'Delivered', cancelled: 'Cancelled', shipped: 'Shipped' },
      search: 'Search orders, customers…',
      newOrder: 'New order',
      dashboard: {
        eyebrow: 'Sales',
        title: 'Sales overview',
        subtitle: '{open} open orders worth {value}. {late} late for delivery.',
        kOrders: 'Orders this month', kValue: 'Booked this month', kToShip: 'To deliver', kLate: 'Late deliveries',
        action: 'Needs action', actionEmpty: 'Nothing waiting. Orders to confirm or ship show up here.',
        toConfirm: 'Confirm', toShip: 'Ship', late: 'late since {date}', due: 'due {date}',
        top: 'Top customers this quarter', handoffs: 'Won in the CRM, no order yet', create: 'Create order',
      },
      orders: {
        eyebrow: 'Sales', title: 'Orders', subtitle: { one: '{count} order', other: '{count} orders' },
        all: 'All', empty: 'No orders match', emptyText: 'Try another filter, or create an order.',
        col: { number: 'Order', customer: 'Customer', date: 'Date', delivery: 'Delivery', status: 'Status', total: 'Total', owner: 'Owner' },
      },
      order: {
        new: 'New sales order', edit: 'Order {number}', customer: 'Customer', contact: 'Contact person', currency: 'Currency', orderDate: 'Order date', deliveryDate: 'Delivery date',
        address: 'Deliver to', notes: 'Notes', saveDraft: 'Save draft', confirm: 'Confirm order', save: 'Save', fromQuote: 'From quote {number} accepted in the CRM.', fromDeal: 'From the deal {name} won in the CRM.',
        delivered: 'Delivered', ship: 'Ship remaining', markDelivered: 'Mark delivered', cancel: 'Cancel order', delete: 'Delete', print: 'Print', deliveries: 'Delivery notes', noDeliveries: 'Nothing shipped yet.',
        created: '{number} created for {company}', saved: '{number} saved', inCrm: 'Open the deal in the CRM', pickCustomer: 'Choose a customer from the partner directory',
      },
      deliveries: { eyebrow: 'Sales', title: 'Deliveries', subtitle: '{shipped} on the way · {delivered} delivered', empty: 'No delivery notes yet', col: { number: 'Delivery note', order: 'Order', customer: 'Customer', date: 'Shipped', items: 'Items', status: 'Status' } },
      products: { eyebrow: 'Sales', title: 'Price list', subtitle: 'The shared product catalogue every app uses.', add: 'Add product', name: 'Name', unit: 'Unit', price: 'Price', vat: 'VAT', active: 'For sale', readOnly: 'Your role can view prices but not change them.' },
      customers: { eyebrow: 'Sales', title: 'Customers', subtitle: 'Customers in the partner directory and what they ordered.', orders: 'Orders', value: 'Ordered', last: 'Last order', openCrm: 'Open in CRM' },
      deal: { create: 'Create sales order', existing: 'Sales order {number} · {status}', hint: 'Turns the accepted quote (or the deal) into an order in Sales.' },
      partnerTab: 'Sales orders',
      partnerEmpty: 'No orders yet.',
    },
  },
  vi: vi,
};
