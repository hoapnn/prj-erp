// Dịch vụ dùng chung trong giao dịch: số chứng từ, outbox, audit, quyền
import type { Ctx, Tx } from '../db';
import { AppError } from '../errors';

/**
 * Số chứng từ kế tiếp cho khoá (order, delivery, invoice, receipt…) theo năm của ngày chứng từ.
 * branchId: chi nhánh có cài đặt đánh số riêng thì dùng bộ đếm riêng, không thì bộ đếm chung (0006, Q2).
 */
export async function nextNumber(tx: Tx, ctx: Ctx, key: string, date: string, branchId: string | null = null): Promise<string> {
  const r = await tx.query('SELECT next_doc_number($1, $2, $3, $4) AS n', [ctx.tenantId, key, Number(date.slice(0, 4)), branchId]);
  return r.rows[0].n;
}

/** Ghi sự kiện vào outbox trong cùng giao dịch; tên và payload giữ như bus trong trình duyệt */
export async function emit(tx: Tx, ctx: Ctx, type: string, payload: Record<string, unknown>) {
  await tx.query('INSERT INTO event_outbox (tenant_id, type, payload, actor) VALUES ($1, $2, $3, $4)', [ctx.tenantId, type, JSON.stringify(payload), ctx.userId]);
}

export async function audit(tx: Tx, ctx: Ctx, module: string, action: string, target: string, meta: Record<string, unknown> = {}) {
  (ctx.changes ??= []).length < 50 && ctx.changes.push({ module, action, target, meta });
  await tx.query('INSERT INTO audit_log (tenant_id, actor, module, action, target, meta) VALUES ($1, $2, $3, $4, $5, $6)', [ctx.tenantId, ctx.userId, module, action, target, JSON.stringify(meta)]);
}

const RANK = { viewer: 1, member: 2, manager: 3, admin: 4 } as const;
export type Role = keyof typeof RANK;

/** Vai trò role có đạt cấp min không (không có vai trò = không đạt) */
export const levelAtLeast = (role: string | undefined, min: Role) => !!role && (RANK[role as Role] ?? 0) >= RANK[min];

/** Cần ít nhất vai trò min trong module; không có quyền thì 403 */
export function need(ctx: Ctx, module: string, min: Role) {
  const role = ctx.access[module];
  if (!role || RANK[role] < RANK[min]) throw new AppError('forbidden', `Cần quyền ${min} trong ${module}`);
}

/**
 * Cần quyền chi tiết (0008, Q21): người dùng đăng nhập có danh sách quyền từ vai trò thì xét quyền đó;
 * ngữ cảnh không có danh sách (consumer hệ thống, test dịch vụ) thì xét theo cấp tối thiểu như need().
 */
export function needPerm(ctx: Ctx, perm: string, minLevel: Role) {
  const module = perm.split('.')[0];
  if (!ctx.perms) return need(ctx, module, minLevel);
  if (!ctx.perms.includes(perm)) throw new AppError('forbidden', `Cần quyền ${perm}`);
}

/** Cập nhật có khoá lạc quan, bắt buộc: thiếu version thì 400, sai version thì 409 (CSDL còn chặn UPDATE không tăng version) */
export function checkVersion(row: { version: number }, version: number | undefined) {
  if (typeof version !== 'number' || !Number.isInteger(version)) throw new AppError('invalid', 'Cần version của bản ghi (khoá lạc quan)', { field: 'version' });
  if (row.version !== version) throw new AppError('conflict', 'Bản ghi đã bị người khác sửa', { version: row.version });
}

/** Đọc một dòng theo id, khoá FOR UPDATE; không có thì 404 */
export async function lockRow<T>(tx: Tx, table: string, id: string, what: string): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppError('not_found', `${what} không tồn tại`);
  const r = await tx.query(`SELECT * FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
  if (!r.rows[0]) throw new AppError('not_found', `${what} không tồn tại`);
  return r.rows[0] as T;
}
