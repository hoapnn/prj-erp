// Dự án (0033): dự án, mốc, công việc, chấm giờ, bảng giờ tuần, chi phí. Dạng bản ghi giống frontend (src/modules/projects).
import { AppError } from '../../errors';
import { emit, needPerm, nextNumber } from '../../platform/core';
import type { Coll } from '../../platform/records';
import type { Tx } from '../../db';

const text = (json: string, col = json, extra: object = {}) => ({ json, col, kind: 'text' as const, ...extra });
const num = (json: string, col = json) => ({ json, col, kind: 'num' as const });
const date = (json: string, col: string, extra: object = {}) => ({ json, col, kind: 'date' as const, ...extra });
const PRIO = ['high', 'medium', 'low'];

export const projects: Coll = {
  table: 'prj_project', module: 'projects', resource: 'projects', what: 'Dự án',
  cols: [text('number', 'number', { required: true }), text('code', 'code', { required: true }), text('name', 'name', { required: true }), text('client'), text('manager'),
    text('status', 'status', { enum: ['planning', 'active', 'on_hold', 'done', 'cancelled'] }), date('start', 'start_date'), date('end', 'end_date'), num('budget')],
  search: ['name', 'code', 'client'],
  number: { json: 'number', key: 'project', prefix: 'DA-{YYYY}-', dateJson: 'createdAt' },
  before: (_tx, ctx, rec, prev) => {
    rec.status ||= 'planning';
    rec.budget = Number(rec.budget) || 0;
    rec.code = String(rec.code ?? '').toUpperCase();
    if (!prev) { rec.createdAt ||= ctx.today; rec.taskSeq ??= 0; }
    else if (prev.code !== rec.code) throw new AppError('state', 'Không đổi mã dự án vì khoá công việc đã dùng mã này', { field: 'code' });
    if (rec.status === 'done' && prev?.status !== 'done') rec.doneAt = ctx.today;
    if (rec.end && rec.start && String(rec.end) < String(rec.start)) throw new AppError('invalid', 'Ngày kết thúc trước ngày bắt đầu', { field: 'end' });
  },
  after: async (tx, ctx, rec, prev) => {
    if (prev && prev.status !== rec.status) await emit(tx, ctx, `projects.project.${rec.status}`, { project: rec.id, code: rec.code, name: rec.name, from: prev.status, to: rec.status });
  },
};

const projectOf = async (tx: Tx, id: unknown) => {
  const p = (await tx.query('SELECT id, code, status FROM prj_project WHERE id = $1 AND archived_at IS NULL', [String(id ?? '')])).rows[0];
  if (!p) throw new AppError('invalid', 'Dự án không tồn tại', { field: 'project' });
  return p as { id: string; code: string; status: string };
};

export const milestones: Coll = {
  table: 'prj_milestone', module: 'projects', resource: 'projects', what: 'Mốc dự án',
  perm: { view: 'projects.projects.view', create: 'projects.projects.edit', edit: 'projects.projects.edit', delete: 'projects.projects.edit' },
  cols: [text('project', 'project', { required: true }), text('name', 'name', { required: true }), date('due', 'due'), { json: 'done', col: 'done', kind: 'bool' as const }],
  before: async (tx, ctx, rec, prev) => {
    await projectOf(tx, rec.project);
    if (rec.done && !prev?.done) rec.doneAt = ctx.today;
    if (!rec.done) rec.doneAt = null;
  },
};

export const tasks: Coll = {
  table: 'prj_task', module: 'projects', resource: 'tasks', what: 'Công việc dự án',
  cols: [text('project', 'project', { required: true }), text('key', 'key', { required: true }), text('title', 'title', { required: true }), text('status', 'status', { enum: ['todo', 'doing', 'review', 'done'] }),
    text('priority', 'priority', { enum: PRIO }), text('assignee'), date('due', 'due'), num('estimate'), text('milestone')],
  search: ['title', 'key'],
  before: async (tx, ctx, rec, prev) => {
    const p = await projectOf(tx, rec.project);
    if (prev && prev.project !== rec.project) throw new AppError('state', 'Không chuyển công việc sang dự án khác', { field: 'project' });
    if (!prev && ['done', 'cancelled'].includes(p.status)) throw new AppError('state', 'Dự án đã đóng, không thêm công việc');
    rec.status ||= 'todo';
    rec.priority ||= 'medium';
    rec.estimate = Number(rec.estimate) || 0;
    if (!prev) {
      // khoá công việc = mã dự án + số thứ tự; bộ đếm riêng từng dự án (không đụng version của dự án)
      const key = `task-${p.id}`;
      await tx.query('SELECT ensure_sequence($1, $2, $3, 1)', [ctx.tenantId, key, `${p.code}-`]);
      rec.key = await nextNumber(tx, ctx, key, '2000-01-01');
      rec.createdAt ||= ctx.today;
    } else rec.key = prev.key;
    if (rec.milestone && !(await tx.query('SELECT 1 FROM prj_milestone WHERE id = $1 AND project = $2', [rec.milestone, rec.project])).rowCount) throw new AppError('invalid', 'Mốc không thuộc dự án này', { field: 'milestone' });
    if (rec.status === 'done') rec.doneAt ||= ctx.today;
    else rec.doneAt = null;
  },
  after: async (tx, ctx, rec, prev) => {
    if (prev && prev.status !== rec.status && rec.status === 'done') await emit(tx, ctx, 'projects.task.done', { task: rec.id, key: rec.key, project: rec.project, assignee: rec.assignee });
  },
};

export const time: Coll = {
  table: 'prj_time', module: 'projects', resource: 'timesheets', what: 'Giờ làm',
  perm: { edit: 'projects.timesheets.create', delete: 'projects.timesheets.create' },
  cols: [text('project', 'project', { required: true }), text('task'), text('user', 'employee', { required: true }), date('date', 'day', { required: true }), num('hours'), text('status', 'status', { enum: ['draft', 'submitted', 'approved', 'rejected'] }), text('sheet')],
  before: async (tx, ctx, rec, prev) => {
    await projectOf(tx, rec.project);
    rec.status ||= 'draft';
    const h = Number(rec.hours);
    if (!(h > 0 && h <= 24)) throw new AppError('invalid', 'Số giờ phải trong khoảng (0, 24]', { field: 'hours' });
    if (String(rec.date) > ctx.today) throw new AppError('invalid', 'Không ghi giờ cho ngày chưa đến', { field: 'date' });
    if (rec.task && !(await tx.query('SELECT 1 FROM prj_task WHERE id = $1 AND project = $2', [rec.task, rec.project])).rowCount) throw new AppError('invalid', 'Công việc không thuộc dự án này', { field: 'task' });
    if (prev?.status === 'approved') throw new AppError('state', 'Giờ đã duyệt không sửa');
    if (prev && prev.status !== rec.status && ['approved', 'rejected'].includes(String(rec.status))) {
      needPerm(ctx, 'projects.timesheets.approve', 'manager');
      if (rec.user === ctx.userId) throw new AppError('forbidden', 'Không tự duyệt giờ của mình');
    }
    // người chỉ có quyền ghi giờ thì chỉ ghi cho mình
    if (!prev && rec.user !== ctx.userId && !ctx.perms?.includes('projects.timesheets.approve') && ctx.access.projects !== 'admin' && ctx.access.projects !== 'manager') throw new AppError('forbidden', 'Chỉ ghi giờ cho chính mình');
  },
};

export const sheets: Coll = {
  table: 'prj_sheet', module: 'projects', resource: 'timesheets', what: 'Bảng giờ tuần',
  perm: { edit: 'projects.timesheets.create', delete: 'projects.timesheets.create' },
  cols: [text('user', 'employee', { required: true }), date('week', 'week', { required: true }), num('hours'), text('status', 'status', { enum: ['draft', 'submitted', 'approved', 'rejected'] }), text('decidedBy', 'decided_by')],
  before: async (tx, ctx, rec, prev) => {
    rec.status ||= 'draft';
    const w = new Date(`${rec.week}T00:00:00Z`);
    if (w.getUTCDay() !== 1) throw new AppError('invalid', 'Tuần bắt đầu từ thứ Hai', { field: 'week' });
    const end = new Date(w.getTime() + 6 * 864e5).toISOString().slice(0, 10);
    rec.hours = Number((await tx.query("SELECT coalesce(sum(hours), 0) AS h FROM prj_time WHERE employee = $1 AND day BETWEEN $2 AND $3 AND archived_at IS NULL AND status <> 'rejected'", [rec.user, rec.week, end])).rows[0].h);
    if (prev && prev.status !== rec.status) {
      if (rec.status === 'submitted' && !(Number(rec.hours) > 0)) throw new AppError('invalid', 'Tuần này chưa có giờ nào để gửi');
      if (['approved', 'rejected'].includes(String(rec.status))) {
        needPerm(ctx, 'projects.timesheets.approve', 'manager');
        if (rec.user === ctx.userId) throw new AppError('forbidden', 'Không tự duyệt bảng giờ của mình');
        rec.decidedBy = ctx.userId;
        rec.decidedAt = ctx.today;
      }
    }
  },
  after: async (tx, ctx, rec, prev) => {
    if (!prev || prev.status === rec.status) return;
    // trạng thái bảng giờ kéo theo các dòng giờ của tuần
    const end = new Date(new Date(`${rec.week}T00:00:00Z`).getTime() + 6 * 864e5).toISOString().slice(0, 10);
    const from = rec.status === 'submitted' ? ['draft', 'rejected'] : rec.status === 'draft' ? ['rejected', 'submitted'] : ['submitted'];
    await tx.query(
      "UPDATE prj_time SET status = $1, sheet = $2, data = data, version = version + 1, updated_at = now(), updated_by = $3 WHERE employee = $4 AND day BETWEEN $5 AND $6 AND archived_at IS NULL AND status = ANY($7)",
      [rec.status, rec.id, ctx.userId, rec.user, rec.week, end, from]);
    if (['approved', 'rejected'].includes(String(rec.status))) await emit(tx, ctx, `projects.timesheet.${rec.status}`, { sheet: rec.id, user: rec.user, week: rec.week, hours: rec.hours });
  },
};

export const expenses: Coll = {
  table: 'prj_expense', module: 'projects', resource: 'budget', what: 'Chi phí dự án',
  perm: { create: 'projects.budget.edit', edit: 'projects.budget.edit', delete: 'projects.budget.edit' },
  cols: [text('project', 'project', { required: true }), date('date', 'day', { required: true }), num('amount'), text('category')],
  before: async (tx, _ctx, rec) => {
    await projectOf(tx, rec.project);
    if (!(Number(rec.amount) > 0)) throw new AppError('invalid', 'Số tiền phải lớn hơn 0', { field: 'amount' });
  },
};
