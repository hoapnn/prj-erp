// Consumer của lát cắt này (thay FinanceService trong trình duyệt nghe sales.order.delivered)
import { queueEinvoice } from './modules/finance/einvoice';
import { queueDeliveredOrder } from './modules/finance/service';
import type { Consumer } from './platform/outbox';

export const CONSUMERS: Consumer[] = [
  { name: 'finance.invoice-queue', on: ['sales.order.delivered'], handle: (tx, ctx, e) => queueDeliveredOrder(tx, ctx, e.payload.orderId as string) },
  // hoá đơn phát hành → hàng gửi hoá đơn điện tử (bỏ qua khi tenant chưa cấu hình nhà cung cấp)
  { name: 'finance.einvoice', on: ['finance.invoice.issued'], handle: async (tx, ctx, e) => { await queueEinvoice(tx, ctx, e.payload.invoiceId as string); } },
];
