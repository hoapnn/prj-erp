// Dự án (0033): dự án, mốc, công việc, chấm giờ, bảng giờ tuần, chi phí. Dạng bản ghi giống frontend (src/modules/projects).
import { AppError } from '../../errors';
import { emit, needPerm, nextNumber } from '../../platform/core';
import { actor, isSelf, type Coll } from '../../platform/records';
import type { Tx } from '../../db';

const text = (json: string, col = json, extra: object = {}) => ({ json, col, kind: 'text' as const, ...extra });
const num = (json: string, col = json) => ({ json, col, kind: 'num' as const });
const date = (json: string, col: string, extra: object = {}) => ({ json, col, kind: 'date' as const, ...extra });
const PRIO = ['high', 'medium', 'low'];

export const projects: Coll = {
  table: 'prj_project', module: 'projects', resource: 'projects', what: 'Dự án',
  // liên kết do hệ thống ghi thay người dùng (đơn bán, hoá đơn mua, bộ đếm mã việc): ai xem được dự án đều ghi được các trường này
  decide: { perm: 'projects.projects.view', fields: ['orders', 'bills', 'taskSeq'] },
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
    if (!prev && ['done', 'cancelled'].includes(p.status) && rec.status !== 'done') throw new AppError('state', 'Dự án đã đóng, không thêm công việc');
    rec.status ||= 'todo';
    rec.priority ||= 'medium';
    rec.estimate = Number(rec.estimate) || 0;
    if (!prev) {
      // khoá công việc = mã dự án + số thứ tự; bộ đếm riêng từng dự án (không đụng version của dự án).
      // Khoá do client gửi (nhập lại công việc có sẵn) được giữ nếu đúng dạng và chưa dùng; bộ đếm nâng qua nó.
      const key = `task-${p.id}`;
      await tx.query("SELECT ensure_sequence($1, $2, '', 8)", [ctx.tenantId, key]); // chỉ lấy số; ghép mã dự án ở đây vì lpad cắt số dài hơn độ rộng
      const m = new RegExp(`^${p.code}-(\\d+)$`).exec(String(rec.key ?? ''));
      if (m && !(await tx.query('SELECT 1 FROM prj_task WHERE key = $1', [rec.key])).rowCount) await tx.query('SELECT bump_sequence($1, $2, 2000, $3)', [ctx.tenantId, key, Number(m[1]) + 1]);
      else rec.key = `${p.code}-${parseInt(await nextNumber(tx, ctx, key, '2000-01-01'), 10)}`;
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
    const p = await projectOf(tx, rec.project);
    rec.status ||= 'draft';
    const h = Number(rec.hours);
    if (!(h > 0 && h <= 24)) throw new AppError('invalid', 'Số giờ phải trong khoảng (0, 24]', { field: 'hours' });
    if (String(rec.date) > ctx.today) throw new AppError('invalid', 'Không ghi giờ cho ngày chưa đến', { field: 'date' });
    if (rec.task && !(await tx.query('SELECT 1 FROM prj_task WHERE id = $1 AND project = $2', [rec.task, rec.project])).rowCount) throw new AppError('invalid', 'Công việc không thuộc dự án này', { field: 'task' });
    if (prev?.status === 'approved') throw new AppError('state', 'Giờ đã duyệt không sửa');
    const self = await isSelf(tx, ctx, rec.user);
    const approver = !!ctx.perms?.includes('projects.timesheets.approve') || ctx.access.projects === 'admin' || ctx.access.projects === 'manager';
    // duyệt (từ chối) giờ của người khác cần quyền duyệt; quản lý dự án tự duyệt giờ của mình khi nộp (như giao diện)
    if (prev && prev.status !== rec.status && ['approved', 'rejected'].includes(String(rec.status))) {
      const mgr = (await tx.query('SELECT manager FROM prj_project WHERE id = $1', [p.id])).rows[0]?.manager;
      if (!(self && mgr && (await isSelf(tx, ctx, mgr)))) {
        needPerm(ctx, 'projects.timesheets.approve', 'manager');
        if (self) throw new AppError('forbidden', 'Không tự duyệt giờ của mình');
      }
    }
    if (!prev && !self && !approver) throw new AppError('forbidden', 'Chỉ ghi giờ cho chính mình');
  },
};

export const sheets: Coll = {
  table: 'prj_sheet', module: 'projects', resource: 'timesheets', what: 'Bảng giờ tuần',
  perm: { edit: 'projects.timesheets.create', delete: 'projects.timesheets.create' },
  cols: [text('user', 'employee', { required: true }), date('week', 'week', { required: true }), text('project', 'project', { required: true }), text('status', 'status', { enum: ['draft', 'submitted', 'approved', 'rejected'] }), text('decidedBy', 'decided_by')],
  before: async (tx, ctx, rec, prev) => {
    const p = await projectOf(tx, rec.project);
    rec.status ||= 'submitted';
    if (new Date(`${rec.week}T00:00:00Z`).getUTCDay() !== 1) throw new AppError('invalid', 'Tuần bắt đầu từ thứ Hai', { field: 'week' });
    const self = await isSelf(tx, ctx, rec.user);
    const mgr = (await tx.query('SELECT manager FROM prj_project WHERE id = $1', [p.id])).rows[0]?.manager;
    const mine = self && !!mgr && (await isSelf(tx, ctx, mgr)); // quản lý dự án nộp giờ của mình: tự duyệt
    const decide = async () => {
      if (mine) return;
      needPerm(ctx, 'projects.timesheets.approve', 'manager');
      if (self) throw new AppError('forbidden', 'Không tự duyệt bảng giờ của mình');
    };
    if (!prev) {
      if (!self && !ctx.perms?.includes('projects.timesheets.approve') && ctx.access.projects !== 'admin' && ctx.access.projects !== 'manager') throw new AppError('forbidden', 'Chỉ nộp bảng giờ của chính mình');
      if (rec.status === 'approved') await decide();
    } else if (prev.status !== rec.status && ['approved', 'rejected'].includes(String(rec.status))) await decide();
    if (['approved', 'rejected'].includes(String(rec.status)) && prev?.status !== rec.status) {
      if (prev || !rec.decidedBy) rec.decidedBy = mine ? 'auto' : await actor(tx, ctx); // nhập lại bảng đã duyệt giữ người duyệt cũ
      rec.decidedAt = ctx.today;
    }
  },
  after: async (tx, ctx, rec, prev) => {
    if (!prev || prev.status === rec.status) return;
    // kéo theo các dòng giờ của bảng: duyệt → đã duyệt; từ chối → về nháp, bỏ gắn bảng (như giao diện)
    if (rec.status === 'approved') await tx.query("UPDATE prj_time SET status = 'approved', version = version + 1, updated_at = now(), updated_by = $2 WHERE sheet = $1 AND status IN ('submitted', 'draft') AND archived_at IS NULL", [rec.id, ctx.userId]);
    if (rec.status === 'rejected') await tx.query("UPDATE prj_time SET status = 'draft', sheet = NULL, version = version + 1, updated_at = now(), updated_by = $2 WHERE sheet = $1 AND status = 'submitted' AND archived_at IS NULL", [rec.id, ctx.userId]);
    if (['approved', 'rejected'].includes(String(rec.status))) await emit(tx, ctx, `projects.timesheet.${rec.status}`, { sheet: rec.id, user: rec.user, week: rec.week, project: rec.project });
  },
};

export const expenses: Coll = {
  table: 'prj_expense', module: 'projects', resource: 'budget', what: 'Chi phí dự án',
  perm: { create: 'projects.budget.edit', edit: 'projects.budget.edit', delete: 'projects.budget.edit' },
  cols: [text('project', 'project', { required: true }), date('date', 'day', { required: true }), num('amount'), text('category')],
  search: ['category'],
  before: async (tx, _ctx, rec) => {
    await projectOf(tx, rec.project);
    if (!(Number(rec.amount) > 0)) throw new AppError('invalid', 'Số tiền phải lớn hơn 0', { field: 'amount' });
  },
};
