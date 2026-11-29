// Consumer của lát cắt này (thay FinanceService trong trình duyệt nghe sales.order.delivered)
import { queueDeliveredOrder } from './modules/finance/service';
import type { Consumer } from './platform/outbox';

export const CONSUMERS: Consumer[] = [
  { name: 'finance.invoice-queue', on: ['sales.order.delivered'], handle: (tx, ctx, e) => queueDeliveredOrder(tx, ctx, e.payload.orderId as string) },
];
