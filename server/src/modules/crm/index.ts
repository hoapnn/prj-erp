// CRM (0032): liên hệ, cơ hội, báo giá, công việc. Dạng bản ghi giống frontend (src/modules/crm).
import { AppError } from '../../errors';
import { emit } from '../../platform/core';
import { same, type Coll, type Rec } from '../../platform/records';
import { moveDeal, quoteProblems, quoteTotals } from '../../../../src/platform/crm/quote.js';

const text = (json: string, col = json, extra: object = {}) => ({ json, col, kind: 'text' as const, ...extra });

export const contacts: Coll = {
  table: 'crm_contact', module: 'crm', resource: 'contacts', what: 'Liên hệ',
  cols: [text('name', 'name', { required: true }), text('company'), text('email'), text('phone'), text('status', 'status', { enum: ['lead', 'prospect', 'customer'] }), text('source'), text('owner'), { json: 'lastContact', col: 'last_contact', kind: 'date' }],
  search: ['name', 'company', 'email'],
  before: (_tx, ctx, rec, prev) => {
    rec.status ||= 'lead';
    if (!prev) rec.lastContact ||= ctx.today;
  },
};

export const deals: Coll = {
  table: 'crm_deal', module: 'crm', resource: 'deals', what: 'Cơ hội',
  cols: [text('name', 'name', { required: true }), text('company'), text('contact', 'contact_id'), text('owner'), { json: 'value', col: 'value', kind: 'num' }, text('stage', 'stage', { enum: ['lead', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] }), { json: 'close', col: 'close_date', kind: 'date' }],
  search: ['name', 'company'],
  before: (_tx, ctx, rec, prev) => {
    rec.stage ||= 'lead';
    rec.value = Number(rec.value) || 0;
    if (Number(rec.value) < 0) throw new AppError('invalid', 'Giá trị cơ hội không âm', { field: 'value' });
    // chốt thắng thì ghi ngày hôm nay, rời khỏi "thắng" thì trả ngày dự kiến (hàm thuần dùng chung với frontend)
    if (!prev && rec.stage === 'won' && rec.close && String(rec.close) <= ctx.today) return; // thắng ở quá khứ: giữ ngày
    const from = prev ? String(prev.stage) : 'lead';
    if (from !== rec.stage) {
      const moved = moveDeal({ ...rec, stage: from, prevClose: prev?.prevClose } as never, String(rec.stage), ctx.today) as Rec;
      rec.close = moved.close;
      if (moved.prevClose) rec.prevClose = moved.prevClose;
      else delete rec.prevClose;
    }
  },
  after: async (tx, ctx, rec, prev) => {
    if (prev && prev.stage !== rec.stage) await emit(tx, ctx, rec.stage === 'won' ? 'crm.deal.won' : 'crm.deal.moved', { deal: rec.id, name: rec.name, company: rec.company, from: prev.stage, to: rec.stage, value: rec.value });
  },
};

export const quotes: Coll = {
  table: 'crm_quote', module: 'crm', resource: 'quotes', what: 'Báo giá',
  cols: [text('number', 'number', { required: true }), text('deal', 'deal_id'), text('company'), text('contact', 'contact_id'), text('currency'), text('status', 'status', { enum: ['draft', 'pending', 'approved', 'sent', 'accepted', 'declined', 'expired'] }),
    { json: 'net', col: 'net', kind: 'num' }, { json: 'vat', col: 'vat', kind: 'num' }, { json: 'total', col: 'total', kind: 'num' }, { json: 'validUntil', col: 'valid_until', kind: 'date' }],
  search: ['number', 'company'],
  number: { json: 'number', key: 'crm_quote', prefix: 'BG-{YYYY}-', dateJson: 'createdAt' },
  before: (_tx, ctx, rec, prev) => {
    rec.status ||= 'draft';
    rec.currency ||= 'VND';
    if (!prev) rec.createdAt ||= ctx.today;
    const lines = (rec.lines ?? []) as Array<Record<string, unknown>>;
    const problems = quoteProblems(lines, { draft: rec.status === 'draft' });
    if (problems.length) throw new AppError('invalid', 'Dòng báo giá không hợp lệ', { fields: problems });
    // báo giá đã gửi (hoặc đã có kết quả) chỉ đổi trạng thái; muốn sửa nội dung phải đưa về nháp
    if (prev && !['draft', 'pending', 'approved'].includes(String(prev.status)) && !same(lines, prev.lines)) throw new AppError('state', 'Báo giá đã gửi không sửa dòng; đưa về nháp trước');
    Object.assign(rec, quoteTotals(lines as never));
    if (rec.status === 'sent' && (!prev || prev.status !== 'sent')) rec.sentAt = ctx.today;
  },
  after: async (tx, ctx, rec, prev) => {
    if (prev && prev.status !== rec.status && rec.status === 'accepted') await emit(tx, ctx, 'crm.quote.accepted', { quote: rec.id, number: rec.number, deal: rec.deal, total: rec.total, currency: rec.currency });
  },
};

export const tasks: Coll = {
  table: 'crm_task', module: 'crm', resource: 'tasks', what: 'Công việc',
  cols: [text('title', 'title', { required: true }), text('kind'), { json: 'due', col: 'due', kind: 'date' }, { json: 'done', col: 'done', kind: 'bool' }, text('owner'), text('contact', 'contact_id'), text('deal', 'deal_id'), text('priority', 'priority', { enum: ['high', 'medium', 'low'] })],
  search: ['title'],
  before: (_tx, _ctx, rec) => {
    rec.kind ||= 'task';
    rec.priority ||= 'medium';
  },
};
