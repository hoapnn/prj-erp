// Nhân sự (0033): hồ sơ nhân viên, nghỉ phép, chấm công, kỳ lương, quy tắc. Dạng bản ghi giống frontend (src/modules/hr).
import { AppError } from '../../errors';
import { emit, needPerm } from '../../platform/core';
import { actor, isSelf, same, type Coll, type Rec } from '../../platform/records';
import { HOLIDAYS, LEAVE_TYPES, workDays } from '../../../../src/modules/hr/data/calc.js';

const text = (json: string, col = json, extra: object = {}) => ({ json, col, kind: 'text' as const, ...extra });
const num = (json: string, col = json) => ({ json, col, kind: 'num' as const });
const date = (json: string, col: string, extra: object = {}) => ({ json, col, kind: 'date' as const, ...extra });

export const profiles: Coll = {
  table: 'hr_profile', module: 'hr', resource: 'employees', what: 'Hồ sơ nhân viên',
  cols: [num('salary'), num('allowance'), text('contract', 'contract', { enum: ['indefinite', 'fixed', 'probation', 'intern', 'contractor'] }), date('contractEnd', 'contract_end')],
  before: (_tx, _ctx, rec) => {
    rec.contract ||= 'indefinite';
    if (rec.contract === 'fixed' || rec.contract === 'probation') { if (!rec.contractEnd) throw new AppError('invalid', 'Hợp đồng có thời hạn cần ngày kết thúc', { field: 'contractEnd' }); }
  },
};

export const leave: Coll = {
  table: 'hr_leave', module: 'hr', resource: 'leave', what: 'Đơn nghỉ phép',
  perm: { edit: 'hr.leave.create', delete: 'hr.leave.create' },
  cols: [text('user', 'employee', { required: true }), text('type', 'type', { enum: Object.keys(LEAVE_TYPES) }), date('from', 'from_date', { required: true }), date('to', 'to_date', { required: true }), num('days'), { json: 'half', col: 'half', kind: 'bool' as const },
    text('status', 'status', { enum: ['pending', 'approved', 'rejected', 'cancelled'] }), text('decidedBy', 'decided_by')],
  search: ['user'],
  before: async (tx, ctx, rec, prev) => {
    rec.status ||= 'pending';
    const from = String(rec.from);
    const to = String(rec.to);
    if (to < from) throw new AppError('invalid', 'Ngày kết thúc trước ngày bắt đầu', { field: 'to' });
    const holidays = (await tx.query("SELECT data FROM hr_setting WHERE id = 'holidays' AND archived_at IS NULL")).rows[0]?.data?.dates ?? HOLIDAYS;
    const half = rec.half === true && from === to;
    rec.half = half;
    rec.days = half ? 0.5 : workDays(from, to, holidays);
    if (!(Number(rec.days) > 0)) throw new AppError('invalid', 'Khoảng nghỉ không có ngày làm việc nào', { field: 'from' });
    const lim = (LEAVE_TYPES as Record<string, { limit?: number }>)[String(rec.type)]?.limit;
    if (lim && Number(rec.days) > lim) throw new AppError('invalid', `Loại nghỉ này tối đa ${lim} ngày`, { field: 'days' });
    if (!prev) {
      rec.createdAt ||= ctx.today;
      if (rec.status !== 'pending') needPerm(ctx, 'hr.leave.approve', 'manager'); // nhập lại đơn đã xử lý cần quyền duyệt
    }
    // không trùng đơn khác còn hiệu lực của cùng người
    const dup = await tx.query(
      "SELECT 1 FROM hr_leave WHERE employee = $1 AND archived_at IS NULL AND status IN ('pending', 'approved') AND from_date <= $3 AND to_date >= $2 AND id <> $4 LIMIT 1",
      [rec.user, from, to, String(rec.id ?? prev?.id ?? '')]);
    if (dup.rowCount && ['pending', 'approved'].includes(String(rec.status))) throw new AppError('conflict', 'Trùng với đơn nghỉ khác của người này', { field: 'from' });
    if (prev && prev.status !== rec.status) {
      if (['approved', 'rejected'].includes(String(rec.status))) {
        needPerm(ctx, 'hr.leave.approve', 'manager');
        if (await isSelf(tx, ctx, rec.user)) throw new AppError('forbidden', 'Không tự duyệt đơn nghỉ của mình');
        rec.decidedBy = await actor(tx, ctx);
        rec.decidedAt = ctx.today;
      }
    } else if (prev && prev.status !== 'pending' && !same([prev.from, prev.to, prev.type, prev.half], [rec.from, rec.to, rec.type, rec.half])) {
      throw new AppError('state', 'Đơn đã xử lý không sửa ngày hoặc loại nghỉ');
    }
  },
  after: async (tx, ctx, rec, prev) => {
    if (prev && prev.status !== rec.status && ['approved', 'rejected'].includes(String(rec.status))) await emit(tx, ctx, `hr.leave.${rec.status}`, { leave: rec.id, user: rec.user, from: rec.from, to: rec.to, days: rec.days, type: rec.type });
  },
};

export const attendance: Coll = {
  table: 'hr_attendance', module: 'hr', resource: 'attendance', what: 'Chấm công',
  perm: { delete: 'hr.attendance.edit' },
  // nhân viên tự chấm công: sửa giờ vào/ra của chính mình (ra sau vào) bằng quyền tạo; sửa của người khác cần hr.attendance.edit
  decide: { perm: 'hr.attendance.create', fields: ['in', 'out'], when: (tx, ctx, prev) => isSelf(tx, ctx, String(prev.user)) },
  cols: [text('user', 'employee', { required: true }), date('day', 'day', { required: true }), text('in', 'check_in'), text('out', 'check_out')],
  before: async (tx, ctx, rec, prev) => {
    if (!prev && ctx.perms && !ctx.perms.includes('hr.attendance.edit') && !(await isSelf(tx, ctx, rec.user))) throw new AppError('forbidden', 'Chỉ chấm công cho chính mình');
    for (const k of ['in', 'out'] as const) if (rec[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(rec[k]))) throw new AppError('invalid', `${k === 'in' ? 'Giờ vào' : 'Giờ ra'} phải dạng HH:MM`, { field: k });
    if (rec.in && rec.out && String(rec.out) < String(rec.in)) throw new AppError('invalid', 'Giờ ra trước giờ vào', { field: 'out' });
    if (String(rec.day) > ctx.today) throw new AppError('invalid', 'Không chấm công cho ngày chưa đến', { field: 'day' });
  },
};

const sum = (slips: Record<string, Record<string, number>>, k: string) => Math.round(Object.values(slips).reduce((s, x) => s + (Number(x[k]) || 0), 0));
export const payrollRuns: Coll = {
  table: 'hr_payroll_run', module: 'hr', resource: 'payroll', what: 'Kỳ lương',
  perm: { create: 'hr.payroll.edit', edit: 'hr.payroll.edit', delete: 'hr.payroll.edit' },
  decide: { perm: 'hr.payroll.approve', fields: ['status', 'approvedBy', 'approvedAt', 'paidAt', 'note', 'approval'] },
  cols: [text('month', 'month', { required: true }), text('status', 'status', { enum: ['draft', 'pending', 'approved', 'paid'] }), num('headcount'), num('gross'), num('net'), num('cost')],
  before: async (tx, ctx, rec, prev) => {
    rec.status ||= 'draft';
    const slips = (rec.slips ?? {}) as Record<string, Record<string, number>>;
    if (prev && prev.status !== 'draft' && !same(slips, prev.slips ?? {})) throw new AppError('state', 'Kỳ lương đã gửi duyệt không sửa phiếu lương; đưa về nháp trước');
    if (!prev && rec.status !== 'draft') needPerm(ctx, 'hr.payroll.approve', 'manager'); // nhập lại kỳ lương đã duyệt/đã trả cần quyền duyệt
    rec.headcount = Object.keys(slips).length;
    rec.gross = sum(slips, 'gross'); rec.net = sum(slips, 'net'); rec.cost = sum(slips, 'cost');
    if (prev && prev.status !== rec.status && ['approved', 'paid'].includes(String(rec.status))) {
      needPerm(ctx, 'hr.payroll.approve', 'manager');
      if (rec.status === 'approved') { rec.approvedBy = await actor(tx, ctx); rec.approvedAt = ctx.today; } else { rec.paidAt = ctx.today; }
    }
  },
  after: async (tx, ctx, rec, prev) => {
    if (prev && prev.status !== rec.status && ['approved', 'paid'].includes(String(rec.status))) await emit(tx, ctx, `hr.payroll.${rec.status}`, { run: rec.id, month: rec.month, net: rec.net, cost: rec.cost, headcount: rec.headcount } as Rec);
  },
};

export const settings: Coll = {
  table: 'hr_setting', module: 'hr', resource: 'payroll', what: 'Cài đặt nhân sự',
  perm: { view: 'hr.payroll.view', create: 'hr.payroll.edit', edit: 'hr.payroll.edit', delete: 'hr.payroll.edit' },
  cols: [text('kind')],
  before: (_tx, _ctx, rec) => { rec.kind ||= 'rules'; },
};
