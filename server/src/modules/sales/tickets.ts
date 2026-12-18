// Phiếu hỗ trợ (0029): mở → đang xử lý → đã xử lý → đóng. SLA theo mức ưu tiên (hàm thuần src/platform/service/sla.js).
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, need, nextNumber } from '../../platform/core';
import { slaDue, slaState } from '../../../../src/platform/service/sla.js';

const uuid = z.string().uuid();
const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);

export const TicketIn = z.object({
  partnerId: uuid,
  contractId: uuid.optional(),
  title: z.string().trim().min(3).max(200),
  description: z.string().max(4000).default(''),
  priority: z.enum(['urgent', 'high', 'normal', 'low']).default('normal'),
  assigneeId: uuid.optional(),
  inboxRef: z.string().max(100).optional(),
  /** Nhập lại phiếu cũ (chuyển từ hộp thư): thời điểm mở thật */
  openedAt: z.string().datetime().optional(),
});

interface TicketRow { id: string; version: number; number: string; status: string; opened_at: Date; due_at: Date; resolved_at: Date | null; first_response_at: Date | null }
const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);

const SELECT = `SELECT t.*, p.name AS partner_name, u.name AS assignee_name, c.number AS contract_number
  FROM service_ticket t JOIN partner p ON p.id = t.partner_id LEFT JOIN app_user u ON u.id = t.assignee_id LEFT JOIN sales_contract c ON c.id = t.contract_id`;
const withSla = (r: Record<string, unknown> & { opened_at: Date; due_at: Date; resolved_at: Date | null }, now: Date) => ({
  ...r, sla: slaState({ openedAt: iso(r.opened_at)!, dueAt: iso(r.due_at)!, resolvedAt: iso(r.resolved_at) }, now.toISOString()),
});

export async function createTicket(tx: Tx, ctx: Ctx, input: z.input<typeof TicketIn>) {
  need(ctx, 'sales', 'member');
  const v = TicketIn.parse(input);
  if (!(await tx.query('SELECT 1 FROM partner WHERE id = $1', [v.partnerId])).rowCount) throw bad('Khách hàng không tồn tại', 'partnerId');
  if (v.contractId) {
    const c = (await tx.query('SELECT partner_id FROM sales_contract WHERE id = $1', [v.contractId])).rows[0];
    if (!c) throw bad('Hợp đồng không tồn tại', 'contractId');
    if (c.partner_id !== v.partnerId) throw bad('Hợp đồng không thuộc khách này', 'contractId');
  }
  if (v.assigneeId && !(await tx.query('SELECT 1 FROM app_user WHERE id = $1', [v.assigneeId])).rowCount) throw bad('Người xử lý không tồn tại', 'assigneeId');
  const opened = v.openedAt ?? new Date().toISOString();
  const number = await nextNumber(tx, ctx, 'service_ticket', opened.slice(0, 10));
  const id = (await tx.query(
    `INSERT INTO service_ticket (tenant_id, number, partner_id, contract_id, title, description, priority, assignee_id, inbox_ref, opened_at, due_at, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12) RETURNING id`,
    [ctx.tenantId, number, v.partnerId, v.contractId ?? null, v.title, v.description, v.priority, v.assigneeId ?? null, v.inboxRef ?? null, opened, slaDue(opened, v.priority), ctx.userId])).rows[0].id as string;
  await audit(tx, ctx, 'sales', 'ticket.opened', number, { priority: v.priority });
  return getTicket(tx, ctx, id);
}

export async function getTicket(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'sales', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Phiếu hỗ trợ không tồn tại');
  const t = (await tx.query(`${SELECT} WHERE t.id = $1`, [id])).rows[0];
  if (!t) throw new AppError('not_found', 'Phiếu hỗ trợ không tồn tại');
  const comments = (await tx.query(
    `SELECT m.id, m.body, m.internal, m.created_at, m.author_id, u.name AS author_name FROM service_ticket_comment m LEFT JOIN app_user u ON u.id = m.author_id WHERE m.ticket_id = $1 ORDER BY m.created_at, m.id`, [id])).rows;
  return { ...withSla(t, new Date()), comments };
}

export async function listTickets(tx: Tx, ctx: Ctx, q: { status?: string; assigneeId?: string; partnerId?: string; open?: boolean }) {
  need(ctx, 'sales', 'viewer');
  const where: string[] = [];
  const params: unknown[] = [];
  if (q.status) where.push(`t.status = $${params.push(q.status)}`);
  if (q.open) where.push("t.status IN ('open', 'in_progress')");
  if (q.assigneeId && uuid.safeParse(q.assigneeId).success) where.push(`t.assignee_id = $${params.push(q.assigneeId)}`);
  if (q.partnerId && uuid.safeParse(q.partnerId).success) where.push(`t.partner_id = $${params.push(q.partnerId)}`);
  const rows = (await tx.query(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY t.due_at, t.number LIMIT 500`, params)).rows;
  const now = new Date();
  return rows.map((r) => withSla(r, now));
}

export async function listAssignees(tx: Tx, ctx: Ctx) {
  need(ctx, 'sales', 'viewer');
  return (await tx.query('SELECT id, code, name FROM app_user ORDER BY name')).rows;
}

async function load(tx: Tx, id: string, version: number | undefined) {
  const t = await lockRow<TicketRow>(tx, 'service_ticket', id, 'Phiếu hỗ trợ');
  checkVersion(t, version);
  return t;
}

export async function assignTicket(tx: Tx, ctx: Ctx, id: string, input: { assigneeId?: string | null; version?: number }) {
  need(ctx, 'sales', 'member');
  const t = await load(tx, id, input.version);
  if (t.status === 'closed') throw new AppError('state', 'Phiếu đã đóng');
  const a = input.assigneeId ?? null;
  if (a && !(await tx.query('SELECT 1 FROM app_user WHERE id = $1', [a])).rowCount) throw bad('Người xử lý không tồn tại', 'assigneeId');
  await tx.query('UPDATE service_ticket SET assignee_id = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1', [id, a, ctx.userId]);
  await audit(tx, ctx, 'sales', 'ticket.assigned', t.number, { assignee: a });
  return getTicket(tx, ctx, id);
}

export async function commentTicket(tx: Tx, ctx: Ctx, id: string, input: { body?: string; internal?: boolean }) {
  need(ctx, 'sales', 'member');
  const body = String(input.body ?? '').trim();
  if (!body) throw bad('Bình luận trống', 'body');
  const t = await lockRow<TicketRow>(tx, 'service_ticket', id, 'Phiếu hỗ trợ');
  if (t.status === 'closed') throw new AppError('state', 'Phiếu đã đóng');
  await tx.query('INSERT INTO service_ticket_comment (tenant_id, ticket_id, author_id, internal, body) VALUES ($1, $2, $3, $4, $5)', [ctx.tenantId, id, ctx.userId, !!input.internal, body]);
  // phản hồi đầu tiên cho khách (không phải ghi chú nội bộ) tính vào SLA phản hồi
  if (!input.internal && !t.first_response_at) {
    await tx.query('UPDATE service_ticket SET first_response_at = now(), version = version + 1, updated_at = now(), updated_by = $2 WHERE id = $1', [id, ctx.userId]);
  }
  return getTicket(tx, ctx, id);
}

async function setStatus(tx: Tx, ctx: Ctx, id: string, version: number | undefined, from: string[], to: string, extra: { resolution?: string } = {}) {
  need(ctx, 'sales', 'member');
  const t = await load(tx, id, version);
  if (!from.includes(t.status)) throw new AppError('state', `Phiếu đang ${t.status}, không chuyển sang ${to}`);
  await tx.query(
    `UPDATE service_ticket SET status = $2,
       resolved_at = CASE WHEN $2 = 'resolved' THEN now() WHEN $2 = 'open' THEN NULL ELSE resolved_at END,
       closed_at = CASE WHEN $2 = 'closed' THEN now() ELSE closed_at END,
       resolution = CASE WHEN $2 = 'resolved' THEN $4 WHEN $2 = 'open' THEN NULL ELSE resolution END,
       version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1`, [id, to, ctx.userId, extra.resolution ?? null]);
  await audit(tx, ctx, 'sales', `ticket.${to}`, t.number);
  return getTicket(tx, ctx, id);
}
export const startTicket = (tx: Tx, ctx: Ctx, id: string, version?: number) => setStatus(tx, ctx, id, version, ['open'], 'in_progress');
export const reopenTicket = (tx: Tx, ctx: Ctx, id: string, version?: number) => setStatus(tx, ctx, id, version, ['resolved', 'in_progress'], 'open');
export const closeTicket = (tx: Tx, ctx: Ctx, id: string, version?: number) => setStatus(tx, ctx, id, version, ['resolved'], 'closed');
export async function resolveTicket(tx: Tx, ctx: Ctx, id: string, input: { resolution?: string; version?: number }) {
  const resolution = String(input.resolution ?? '').trim();
  if (resolution.length < 3) throw bad('Cần ghi cách đã xử lý', 'resolution');
  return setStatus(tx, ctx, id, input.version, ['open', 'in_progress'], 'resolved', { resolution });
}
