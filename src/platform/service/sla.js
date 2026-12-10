// SLA của phiếu hỗ trợ (hàm thuần, có test): hạn xử lý theo mức ưu tiên, trạng thái SLA tại một thời điểm. Giờ theo lịch (không trừ cuối tuần).
export const SLA_HOURS = { urgent: 4, high: 8, normal: 24, low: 72 };
const HOUR = 3600_000;

/** Hạn xử lý (ISO) = lúc mở + số giờ SLA của mức ưu tiên (hoặc `policy` riêng của tenant) */
export function slaDue(openedAt, priority, policy = SLA_HOURS) {
  const h = policy[priority];
  if (!(h > 0)) throw new RangeError(`Mức ưu tiên không hợp lệ: ${priority}`);
  return new Date(new Date(openedAt).getTime() + h * HOUR).toISOString();
}

/**
 * 'met' = đã xử lý kịp; 'missed' = đã xử lý trễ; 'breached' = chưa xử lý và quá hạn;
 * 'at_risk' = chưa xử lý, còn dưới 25% thời gian; 'ok' = còn thoải mái.
 * @param {{ openedAt: string, dueAt: string, resolvedAt?: string | null }} t
 * @param {string} now ISO
 */
export function slaState(t, now) {
  const due = new Date(t.dueAt).getTime();
  if (t.resolvedAt) return new Date(t.resolvedAt).getTime() <= due ? 'met' : 'missed';
  const at = new Date(now).getTime();
  if (at > due) return 'breached';
  const total = due - new Date(t.openedAt).getTime();
  return due - at < total * 0.25 ? 'at_risk' : 'ok';
}

/** Số giờ còn lại (âm là đã quá hạn), làm tròn một chữ số thập phân */
export const hoursLeft = (dueAt, now) => Math.round(((new Date(dueAt).getTime() - new Date(now).getTime()) / HOUR) * 10) / 10;
