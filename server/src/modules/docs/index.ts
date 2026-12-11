// Tài liệu (0033): thư mục và tài liệu (phiên bản chỉ thêm, chia sẻ, duyệt). Dạng bản ghi giống frontend (src/modules/docs),
// riêng số phiên bản của tài liệu gọi là docVersion vì `version` là khoá lạc quan của bản ghi.
import { AppError } from '../../errors';
import { emit, needPerm } from '../../platform/core';
import { actor, isSelf, same, type Coll } from '../../platform/records';

const text = (json: string, col = json, extra: object = {}) => ({ json, col, kind: 'text' as const, ...extra });
export const CATEGORIES = ['contract', 'policy', 'proposal', 'report', 'design', 'hr', 'finance', 'other'] as const;

export const folders: Coll = {
  table: 'doc_folder', module: 'docs', resource: 'folders', what: 'Thư mục',
  perm: { create: 'docs.folders.manage', edit: 'docs.folders.manage', delete: 'docs.folders.manage' },
  cols: [text('name', 'name', { required: true }), text('parent')],
  before: async (tx, _ctx, rec, prev) => {
    if (rec.parent) {
      if (rec.parent === rec.id || rec.parent === prev?.id) throw new AppError('invalid', 'Thư mục không nằm trong chính nó', { field: 'parent' });
      if (!(await tx.query('SELECT 1 FROM doc_folder WHERE id = $1 AND archived_at IS NULL', [rec.parent])).rowCount) throw new AppError('invalid', 'Thư mục cha không tồn tại', { field: 'parent' });
      // chặn vòng: đi ngược từ cha lên gốc không được gặp lại chính nó
      let cur = String(rec.parent);
      for (let i = 0; i < 50 && prev; i++) {
        const row = (await tx.query('SELECT parent FROM doc_folder WHERE id = $1', [cur])).rows[0];
        if (!row?.parent) break;
        if (row.parent === prev.id) throw new AppError('invalid', 'Không chuyển thư mục vào thư mục con của nó', { field: 'parent' });
        cur = row.parent;
      }
    }
  },
};

const sameVersions = (a: unknown, b: unknown) => {
  const x = (a ?? []) as unknown[];
  const y = (b ?? []) as unknown[];
  return y.length >= x.length && x.every((v, i) => same(v, y[i]));
};

export const documents: Coll = {
  table: 'doc_document', module: 'docs', resource: 'documents', what: 'Tài liệu',
  cols: [text('number', 'number', { required: true }), text('name', 'title', { required: true }), text('category', 'category', { enum: CATEGORIES }), text('status', 'status', { enum: ['draft', 'in_review', 'approved', 'rejected', 'archived'] }),
    text('owner'), text('folder'), { json: 'expires', col: 'expires', kind: 'date' as const }],
  search: ['name', 'number'],
  number: { json: 'number', key: 'document', prefix: 'TL-{YYYY}-', dateJson: 'createdAt' },
  before: async (tx, ctx, rec, prev) => {
    rec.status ||= 'draft';
    rec.category ||= 'other';
    if (rec.folder && !(await tx.query('SELECT 1 FROM doc_folder WHERE id = $1 AND archived_at IS NULL', [rec.folder])).rowCount) throw new AppError('invalid', 'Thư mục không tồn tại', { field: 'folder' });
    const versions = (rec.versions ?? []) as Array<{ file?: string }>;
    if (!Array.isArray(versions)) throw new AppError('invalid', 'versions phải là danh sách', { field: 'versions' });
    rec.docVersion = versions.length;
    rec.editedOn ||= rec.createdAt || ctx.today; // ngày sửa của chính tài liệu (updatedAt là dấu thời gian của máy chủ)
    if (!prev) {
      rec.createdAt ||= ctx.today;
      rec.owner ||= await actor(tx, ctx);
      if (rec.status !== 'draft') needPerm(ctx, 'docs.approvals.approve', 'manager'); // nhập lại tài liệu đã duyệt cần quyền duyệt
      return;
    }
    // phiên bản chỉ thêm: không sửa hay bớt bản cũ (hồ sơ để đối chiếu)
    if (!sameVersions(prev.versions, versions)) throw new AppError('state', 'Phiên bản đã lưu không sửa hoặc xoá; chỉ thêm phiên bản mới');
    if (['in_review', 'approved'].includes(String(prev.status)) && rec.status === prev.status && versions.length !== (prev.versions as unknown[] | undefined)?.length) throw new AppError('state', 'Tài liệu đang duyệt hoặc đã duyệt không thêm phiên bản; đưa về nháp trước');
    if (!same(prev.share, rec.share)) needPerm(ctx, 'docs.documents.share', 'member');
    if (prev.status !== rec.status) {
      if (rec.status === 'in_review') needPerm(ctx, 'docs.approvals.create', 'member');
      if (['approved', 'rejected'].includes(String(rec.status))) {
        needPerm(ctx, 'docs.approvals.approve', 'manager');
        if (await isSelf(tx, ctx, rec.owner)) throw new AppError('forbidden', 'Không tự duyệt tài liệu của mình');
        rec.decidedBy = await actor(tx, ctx);
        rec.decidedAt = ctx.today;
        if (rec.status === 'approved') rec.approvedVersion = versions.length;
      }
      const act = (rec.activity ?? []) as unknown[];
      rec.activity = [{ at: ctx.today, by: await actor(tx, ctx), action: String(rec.status) }, ...act];
    }
  },
  after: async (tx, ctx, rec, prev) => {
    if (prev && prev.status !== rec.status && ['approved', 'rejected', 'in_review'].includes(String(rec.status))) await emit(tx, ctx, `docs.document.${rec.status}`, { document: rec.id, number: rec.number, name: rec.name, category: rec.category, version: rec.docVersion });
  },
};
