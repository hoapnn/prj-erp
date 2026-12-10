// Phê duyệt chứng từ: cổng chặn (gate) + hộp duyệt + quy tắc. Quy tắc từ approval_rule/approval_step (0008).
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, emit, lockRow, need } from '../../platform/core';

export const DOC_TYPES = ['invoice_issue', 'invoice_void', 'journal_post', 'period_reopen'] as const;
export type DocType = (typeof DOC_TYPES)[number];

export interface PendingApproval { approvalRequired: true; requestId: string; status: 'pending'; docType: DocType; docNumber: string | null; ruleName: string }

/**
 * Cổng phê duyệt. Trả null nếu được đi tiếp (không có quy tắc, hoặc đã có yêu cầu duyệt chưa dùng: đánh dấu đã dùng).
 * Ngược lại tạo (hoặc lấy lại) yêu cầu chờ duyệt và trả PendingApproval; người gọi phải return ngay (không ném lỗi: ném lỗi sẽ huỷ yêu cầu).
 * Chỉ áp cho người dùng đăng nhập (ctx.perms có): consumer hệ thống và seed đi thẳng.
 */
export async function gate(tx: Tx, ctx: Ctx, docType: DocType, docId: string, amount: number, docNumber: string | null, scope: { branchId?: string | null } = {}): Promise<PendingApproval | null> {
  if (!ctx.perms) return null;
  const ruleId = (await tx.query('SELECT approval_rule_for($1, $2, $3, NULL) AS id', [docType, amount, scope.branchId ?? null])).rows[0].id as string | null;
  if (!ruleId) return null;
  const rule = (await tx.query('SELECT name FROM approval_rule WHERE id = $1', [ruleId])).rows[0];
  const existing = (await tx.query("SELECT id, status FROM approval_request WHERE doc_type = $1 AND doc_id = $2 AND status IN ('pending', 'approved') FOR UPDATE", [docType, docId])).rows[0];
  if (existing?.status === 'approved') {
    await tx.query("UPDATE approval_request SET status = 'used', used_at = now(), version = version + 1 WHERE id = $1", [existing.id]);
    return null;
  }
  let id = existing?.id as string | undefined;
  if (!id) {
    id = (await tx.query(
      'INSERT INTO approval_request (tenant_id, doc_type, doc_id, doc_number, amount, rule_id, requested_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [ctx.tenantId, docType, docId, docNumber, amount, ruleId, ctx.userId])).rows[0].id as string;
    await audit(tx, ctx, 'finance', 'approval.requested', docNumber || docId, { docType, amount });
    await emit(tx, ctx, 'finance.approval.requested', { requestId: id, docType, docId, amount });
  }
  return { approvalRequired: true, requestId: id, status: 'pending', docType, docNumber, ruleName: rule.name };
}

interface Req { id: string; doc_type: DocType; doc_id: string; doc_number: string | null; amount: string; rule_id: string; current_step: number; status: string; requested_by: string; requested_at: string; decided_at: string | null; used_at: string | null; memo: string | null; version: number }
interface Step { seq: number; approver_kind: 'user' | 'role' | 'department_head' | 'manager'; approver_ref: string | null; quorum: number }

async function stepsOf(tx: Tx, ruleId: string): Promise<Step[]> {
  return (await tx.query('SELECT seq, approver_kind, approver_ref, quorum FROM approval_step WHERE rule_id = $1 ORDER BY seq', [ruleId])).rows;
}

/** Người này có đúng là người duyệt của bước không (không bao giờ là người yêu cầu) */
async function canDecide(tx: Tx, userId: string, req: Req, step: Step): Promise<boolean> {
  if (userId === req.requested_by) return false;
  switch (step.approver_kind) {
    case 'user': return step.approver_ref === userId;
    case 'role': return (await tx.query('SELECT 1 FROM user_module_role WHERE user_id = $1 AND role_id = $2 LIMIT 1', [userId, step.approver_ref])).rowCount! > 0;
    case 'manager': return (await tx.query('SELECT 1 FROM app_user WHERE id = $1 AND manager_id = $2', [req.requested_by, userId])).rowCount! > 0;
    case 'department_head': return (await tx.query(
      'SELECT 1 FROM user_department ud JOIN department d ON d.id = ud.department_id WHERE ud.user_id = $1 AND d.head_id = $2 LIMIT 1', [req.requested_by, userId])).rowCount! > 0;
  }
}

async function decorate(tx: Tx, ctx: Ctx, reqs: Req[]) {
  const out = [];
  for (const r of reqs) {
    const steps = await stepsOf(tx, r.rule_id);
    const decisions = (await tx.query(
      'SELECT d.step, d.user_id, u.name AS user_name, d.decision, d.comment, d.created_at FROM approval_decision d JOIN app_user u ON u.id = d.user_id WHERE d.request_id = $1 ORDER BY d.created_at', [r.id])).rows;
    const cur = steps.find((s) => s.seq === r.current_step);
    const mine = r.status === 'pending' && cur ? await canDecide(tx, ctx.userId, r, cur) && !decisions.some((d) => d.step === r.current_step && d.user_id === ctx.userId) : false;
    const names = (await tx.query('SELECT u.name AS requester_name, ar.name AS rule_name FROM app_user u, approval_rule ar WHERE u.id = $1 AND ar.id = $2', [r.requested_by, r.rule_id])).rows[0];
    out.push({
      id: r.id, docType: r.doc_type, docId: r.doc_id, docNumber: r.doc_number, amount: Number(r.amount), status: r.status, currentStep: r.current_step,
      requestedBy: r.requested_by, requesterName: names.requester_name, ruleName: names.rule_name, requestedAt: r.requested_at, decidedAt: r.decided_at, usedAt: r.used_at,
      steps: steps.map((s) => ({ seq: s.seq, kind: s.approver_kind, ref: s.approver_ref, quorum: s.quorum })), decisions, canDecide: mine, version: r.version,
    });
  }
  return out;
}

/** scope: todo = chờ tôi duyệt, mine = tôi gửi, all = tất cả (cần quản lý Tài chính) */
export async function listRequests(tx: Tx, ctx: Ctx, scope: 'todo' | 'mine' | 'all' = 'todo', status?: string) {
  need(ctx, 'finance', 'viewer');
  if (scope === 'all') need(ctx, 'finance', 'manager');
  const rows = (await tx.query(
    `SELECT * FROM approval_request WHERE ($1::text IS NULL OR status = $1) AND ($2::text <> 'mine' OR requested_by = $3)
       AND ($2::text <> 'todo' OR status = 'pending') ORDER BY requested_at DESC LIMIT 200`, [status ?? null, scope, ctx.userId])).rows as Req[];
  const all = await decorate(tx, ctx, rows);
  return scope === 'todo' ? all.filter((r) => r.canDecide) : all;
}

export const DecideIn = z.object({ decision: z.enum(['approve', 'reject']), comment: z.string().trim().max(500).optional(), version: z.number().int().optional() });
export async function decide(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof DecideIn>) {
  need(ctx, 'finance', 'member');
  const v = DecideIn.parse(input);
  const req = await lockRow<Req>(tx, 'approval_request', id, 'Yêu cầu duyệt');
  if (v.version !== undefined) checkVersion(req, v.version);
  if (req.status !== 'pending') throw new AppError('state', 'Yêu cầu đã được xử lý');
  if (req.requested_by === ctx.userId) throw new AppError('forbidden', 'Người gửi không tự duyệt yêu cầu của mình');
  const steps = await stepsOf(tx, req.rule_id);
  const step = steps.find((s) => s.seq === req.current_step);
  if (!step) throw new AppError('state', 'Quy tắc duyệt không còn bước này');
  if (!(await canDecide(tx, ctx.userId, req, step))) throw new AppError('forbidden', 'Bạn không phải người duyệt ở bước này');
  if (v.decision === 'reject' && !v.comment) throw new AppError('invalid', 'Từ chối phải ghi lý do', { field: 'comment' });
  const dup = await tx.query('SELECT 1 FROM approval_decision WHERE request_id = $1 AND step = $2 AND user_id = $3', [id, step.seq, ctx.userId]);
  if (dup.rowCount) throw new AppError('conflict', 'Bạn đã quyết định ở bước này');
  await tx.query('INSERT INTO approval_decision (tenant_id, request_id, step, user_id, decision, comment) VALUES ($1, $2, $3, $4, $5, $6)', [ctx.tenantId, id, step.seq, ctx.userId, v.decision, v.comment ?? null]);
  let status = 'pending';
  let next = req.current_step;
  if (v.decision === 'reject') status = 'rejected';
  else {
    const n = (await tx.query("SELECT count(*)::int AS n FROM approval_decision WHERE request_id = $1 AND step = $2 AND decision = 'approve'", [id, step.seq])).rows[0].n;
    if (n >= step.quorum) {
      const following = steps.find((s) => s.seq > step.seq);
      if (following) next = following.seq; else status = 'approved';
    }
  }
  await tx.query("UPDATE approval_request SET status = $2, current_step = $3, decided_at = CASE WHEN $2 = 'pending' THEN NULL ELSE now() END, version = version + 1 WHERE id = $1", [id, status, next]);
  await audit(tx, ctx, 'finance', `approval.${v.decision}`, req.doc_number || req.doc_id, { docType: req.doc_type, step: step.seq });
  if (status !== 'pending') await emit(tx, ctx, `finance.approval.${status}`, { requestId: id, docType: req.doc_type, docId: req.doc_id });
  const row = (await tx.query('SELECT * FROM approval_request WHERE id = $1', [id])).rows[0] as Req;
  return (await decorate(tx, ctx, [row]))[0];
}

/** Người gửi rút yêu cầu đang chờ */
export async function cancelRequest(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'finance', 'viewer');
  const req = await lockRow<Req>(tx, 'approval_request', id, 'Yêu cầu duyệt');
  if (req.requested_by !== ctx.userId) throw new AppError('forbidden', 'Chỉ người gửi mới rút được yêu cầu');
  if (req.status !== 'pending') throw new AppError('state', 'Yêu cầu đã được xử lý');
  await tx.query("UPDATE approval_request SET status = 'cancelled', decided_at = now(), version = version + 1 WHERE id = $1", [id]);
  await audit(tx, ctx, 'finance', 'approval.cancelled', req.doc_number || req.doc_id);
  return (await decorate(tx, ctx, [(await tx.query('SELECT * FROM approval_request WHERE id = $1', [id])).rows[0] as Req]))[0];
}

// ───────── Quy tắc ─────────
export async function listRules(tx: Tx, ctx: Ctx) {
  need(ctx, 'finance', 'viewer');
  const rules = (await tx.query('SELECT id, doc_type, name, min_amount::float AS min_amount, branch_id, priority, active, version FROM approval_rule ORDER BY doc_type, min_amount DESC, priority')).rows;
  const steps = (await tx.query('SELECT rule_id, seq, approver_kind, approver_ref, quorum FROM approval_step ORDER BY seq')).rows;
  return rules.map((r) => ({
    id: r.id, docType: r.doc_type, name: r.name, minAmount: r.min_amount, branchId: r.branch_id, priority: r.priority, active: r.active, version: r.version,
    steps: steps.filter((s) => s.rule_id === r.id).map((s) => ({ seq: s.seq, kind: s.approver_kind, ref: s.approver_ref, quorum: s.quorum })),
  }));
}

export const RuleIn = z.object({
  docType: z.enum(DOC_TYPES), name: z.string().trim().min(1), minAmount: z.number().min(0).default(0), branchId: z.string().uuid().nullish(), priority: z.number().int().default(100),
  steps: z.array(z.object({ kind: z.enum(['user', 'role', 'department_head', 'manager']), ref: z.string().uuid().nullish(), quorum: z.number().int().min(1).default(1) })).min(1).max(20),
});
export async function createRule(tx: Tx, ctx: Ctx, input: z.input<typeof RuleIn>) {
  need(ctx, 'finance', 'admin');
  const v = RuleIn.parse(input);
  const id = (await tx.query(
    'INSERT INTO approval_rule (tenant_id, doc_type, name, min_amount, branch_id, priority) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [ctx.tenantId, v.docType, v.name, v.minAmount, v.branchId ?? null, v.priority])).rows[0].id as string;
  let seq = 0;
  for (const s of v.steps) {
    seq += 1;
    const needsRef = s.kind === 'user' || s.kind === 'role';
    if (needsRef !== !!s.ref) throw new AppError('invalid', needsRef ? 'Bước duyệt theo người/vai trò cần chọn người hoặc vai trò' : 'Bước theo quản lý/trưởng phòng không chọn người', { field: 'steps' });
    await tx.query('INSERT INTO approval_step (tenant_id, rule_id, seq, approver_kind, approver_ref, quorum) VALUES ($1, $2, $3, $4, $5, $6)', [ctx.tenantId, id, seq, s.kind, s.ref ?? null, s.quorum]);
  }
  await audit(tx, ctx, 'finance', 'approval_rule.created', v.name, { docType: v.docType, minAmount: v.minAmount });
  return (await listRules(tx, ctx)).find((r) => r.id === id);
}

export async function setRuleActive(tx: Tx, ctx: Ctx, id: string, input: { active: boolean; version?: number }) {
  need(ctx, 'finance', 'admin');
  const r = await lockRow<{ version: number; name: string }>(tx, 'approval_rule', id, 'Quy tắc duyệt');
  checkVersion(r, input.version);
  await tx.query('UPDATE approval_rule SET active = $2, version = version + 1 WHERE id = $1', [id, !!input.active]);
  await audit(tx, ctx, 'finance', input.active ? 'approval_rule.enabled' : 'approval_rule.disabled', r.name);
  return (await listRules(tx, ctx)).find((x) => x.id === id);
}
