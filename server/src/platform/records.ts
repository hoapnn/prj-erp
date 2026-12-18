// Bản ghi dùng chung cho CRM, Nhân sự, Dự án, Tài liệu (0032): cột có kiểu để lọc, phần còn lại ở data jsonb.
// Dạng JSON ra vào giống bản ghi frontend ({ id, version, ...trường }), nên app mobile và giao diện dùng cùng một dạng.
import { redact } from './redact';
import type { Ctx, Tx } from '../db';
import { AppError } from '../errors';
import { audit, checkVersion, needPerm, nextNumber, type Role } from './core';

export type Kind = 'text' | 'num' | 'date' | 'bool';
/** json: tên trường trong bản ghi; col: cột trong bảng */
export interface Col { json: string; col: string; kind: Kind; required?: boolean; enum?: readonly string[] }
export interface Coll {
  table: string;
  module: string;
  resource: string;
  what: string;
  cols: Col[];
  /** Cột (json) tìm kiếm văn bản khi có ?q= */
  search?: string[];
  /** Tự cấp số chứng từ khi bản ghi chưa có số */
  number?: { json: string; key: string; prefix: string; dateJson: string };
  /** Chuẩn hoá/kiểm tra nghiệp vụ; sửa thẳng rec. prev có khi cập nhật */
  before?: (tx: Tx, ctx: Ctx, rec: Rec, prev?: Rec) => Promise<void> | void;
  after?: (tx: Tx, ctx: Ctx, rec: Rec, prev?: Rec) => Promise<void> | void;
  /** Quyền theo hành động khi khác `${module}.${resource}.${action}` */
  perm?: Partial<Record<'view' | 'create' | 'edit' | 'delete', string>>;
  /** Người chỉ có quyền duyệt (không có quyền sửa) vẫn đổi được các trường quyết định này khi PATCH */
  decide?: { perm: string; fields: string[]; /** chỉ áp dụng khi điều kiện đúng (ví dụ: bản ghi của chính mình) */ when?: (tx: Tx, ctx: Ctx, prev: Rec) => Promise<boolean> | boolean };
}
export type Rec = Record<string, unknown> & { id?: string; version?: number };

const strip = (r: Rec) => { const { id: _i, version: _v, archivedAt: _a, updatedAt: _u, ...rest } = r; return rest; };

/** So sánh giá trị JSON không phụ thuộc thứ tự khoá (jsonb sắp lại khoá khi lưu) */
export const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
export const same = (a: unknown, b: unknown) => canon(a ?? null) === canon(b ?? null);

/** Mã người dùng đang thao tác (app_user.code): các trường người trong bản ghi (owner, decidedBy…) dùng mã, như frontend */
export async function actor(tx: Tx, ctx: Ctx): Promise<string> {
  return (await tx.query('SELECT code FROM app_user WHERE id = $1', [ctx.userId])).rows[0]?.code ?? ctx.userId;
}
/** Giá trị này là chính người đang thao tác (mã hoặc id)? */
export async function isSelf(tx: Tx, ctx: Ctx, who: unknown): Promise<boolean> {
  return !!who && (who === ctx.userId || who === (await actor(tx, ctx)));
}

const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);
const MIN: Record<string, Role> = { view: 'viewer', create: 'member', edit: 'member', delete: 'manager' };
const allow = (ctx: Ctx, c: Coll, action: 'view' | 'create' | 'edit' | 'delete') => needPerm(ctx, c.perm?.[action] ?? `${c.module}.${c.resource}.${action}`, MIN[action]);

function value(col: Col, v: unknown): unknown {
  if (v === undefined || v === null || v === '') {
    if (col.kind === 'bool') return false;
    if (col.required) throw bad(`Thiếu ${col.json}`, col.json);
    return null;
  }
  if (col.kind === 'num') {
    const n = Number(v);
    if (!Number.isFinite(n)) throw bad(`${col.json} phải là số`, col.json);
    return n;
  }
  if (col.kind === 'date') {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw bad(`${col.json} phải là ngày YYYY-MM-DD`, col.json);
    return v;
  }
  if (col.kind === 'bool') return v === true || v === 'true';
  const s = String(v);
  if (col.enum && !col.enum.includes(s)) throw bad(`${col.json} không hợp lệ (${col.enum.join(', ')})`, col.json);
  return s;
}

/** Hàng CSDL → bản ghi frontend */
export function toRec(c: Coll, row: Record<string, unknown>): Rec {
  const rec: Rec = { ...(row.data as Record<string, unknown>) };
  for (const k of c.cols) {
    const v = row[k.col];
    if (v !== null && v !== undefined) rec[k.json] = v;
    else if (k.kind === 'bool') rec[k.json] = false;
  }
  rec.id = row.id as string;
  rec.version = row.version as number;
  if (row.archived_at) rec.archivedAt = new Date(row.archived_at as string).toISOString();
  rec.updatedAt = new Date(row.updated_at as string).toISOString();
  return rec;
}

function split(c: Coll, rec: Rec) {
  const typed: Record<string, unknown> = {};
  const data: Record<string, unknown> = {};
  const names = new Set(c.cols.map((k) => k.json));
  for (const k of c.cols) typed[k.col] = value(k, rec[k.json]);
  for (const [k, v] of Object.entries(rec)) if (!names.has(k) && !['id', 'version', 'archivedAt', 'updatedAt'].includes(k)) data[k] = v;
  return { typed, data };
}

async function fetchRow(tx: Tx, c: Coll, id: string, lock = false) {
  const r = (await tx.query(`SELECT * FROM ${c.table} WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [String(id).slice(0, 80)])).rows[0];
  if (!r) throw new AppError('not_found', `${c.what} không tồn tại`);
  return r as Record<string, unknown>;
}

export async function getRec(tx: Tx, ctx: Ctx, c: Coll, id: string) {
  allow(ctx, c, 'view');
  return toRec(c, await fetchRow(tx, c, id));
}

export interface ListQuery { [k: string]: string | undefined }
export async function listRecs(tx: Tx, ctx: Ctx, c: Coll, q: ListQuery) {
  allow(ctx, c, 'view');
  const where: string[] = [];
  const params: unknown[] = [];
  // ?since=ISO: mọi thay đổi sau thời điểm đó kể cả bản ghi đã lưu trữ (đồng bộ mobile); không có thì bỏ bản ghi lưu trữ
  if (q.since) {
    if (Number.isNaN(Date.parse(q.since))) throw bad('since phải là thời điểm ISO', 'since');
    where.push(`updated_at > $${params.push(q.since)}`);
  } else if (q.archived !== 'true') where.push('archived_at IS NULL');
  for (const k of c.cols) {
    const v = q[k.json];
    if (v === undefined || v === '') continue;
    if (k.kind === 'bool') where.push(`${k.col} = $${params.push(v === 'true')}`);
    else if (k.kind === 'num' && !Number.isFinite(Number(v))) throw bad(`${k.json} phải là số`, k.json);
    else if (k.kind === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw bad(`${k.json} phải là ngày`, k.json);
    else where.push(`${k.col} = $${params.push(v)}`);
  }
  for (const k of c.cols.filter((x) => x.kind === 'date' || x.kind === 'num')) {
    const a = q[`${k.json}From`];
    const b = q[`${k.json}To`];
    if (a) where.push(`${k.col} >= $${params.push(a)}`);
    if (b) where.push(`${k.col} <= $${params.push(b)}`);
  }
  if (q.q && c.search?.length) {
    const cols = c.search.map((j) => c.cols.find((k) => k.json === j)?.col).filter(Boolean);
    where.push(`(${cols.map((col) => `${col} ILIKE $${params.length + 1}`).join(' OR ')})`);
    params.push(`%${q.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
  }
  const limit = Math.min(Math.max(Number(q.limit) || 200, 1), 1000);
  const offset = Math.max(Number(q.offset) || 0, 0);
  const rows = (await tx.query(`SELECT * FROM ${c.table} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY updated_at DESC, id LIMIT ${limit} OFFSET ${offset}`, params)).rows;
  return rows.map((r) => toRec(c, r));
}

export async function createRec(tx: Tx, ctx: Ctx, c: Coll, body: Rec) {
  allow(ctx, c, 'create');
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('Nội dung phải là một đối tượng');
  const rec: Rec = { ...body };
  delete rec.version;
  const id = rec.id === undefined ? undefined : String(rec.id);
  if (id !== undefined && !/^[\w.:-]{1,80}$/.test(id)) throw bad('id chỉ gồm chữ, số, . : _ -', 'id');
  if (c.number) {
    await tx.query('SELECT ensure_sequence($1, $2, $3, 4)', [ctx.tenantId, c.number.key, c.number.prefix]);
    const given = rec[c.number.json] ? String(rec[c.number.json]) : '';
    // số do client gửi (nhập lại dữ liệu có sẵn) thì giữ nguyên và nâng bộ đếm qua số đó; không thì cấp số mới
    const m = given ? /(\d{4})-(\d+)$/.exec(given) : null;
    if (given && m) await tx.query('SELECT bump_sequence($1, $2, $3, $4)', [ctx.tenantId, c.number.key, Number(m[1]), Number(m[2]) + 1]);
    else {
      const date = String(rec[c.number.dateJson] ?? ctx.today).slice(0, 10);
      rec[c.number.json] = await nextNumber(tx, ctx, c.number.key, /^\d{4}-/.test(date) ? date : ctx.today);
    }
  }
  // id đã có nhưng đã lưu trữ (xoá ở giao diện rồi tạo lại cùng id): dùng lại dòng đó, thay toàn bộ nội dung
  if (id) {
    const old = (await tx.query(`SELECT version, archived_at FROM ${c.table} WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (old?.archived_at) return patchRec(tx, ctx, c, id, { ...rec, version: old.version }, 'edit', { archived_at: null }, true);
  }
  await c.before?.(tx, ctx, rec);
  const { typed, data } = split(c, rec);
  const names = Object.keys(typed);
  const cols = ['tenant_id', ...(id ? ['id'] : []), ...names, 'data', 'created_by', 'updated_by'];
  const vals = [ctx.tenantId, ...(id ? [id] : []), ...names.map((n) => typed[n]), JSON.stringify(data), ctx.userId, ctx.userId];
  const row = (await tx.query(`INSERT INTO ${c.table} (${cols.join(', ')}) VALUES (${vals.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`, vals)).rows[0];
  const out = toRec(c, row);
  await audit(tx, ctx, c.module, `${c.resource}.created`, out.id as string, {});
  await c.after?.(tx, ctx, out);
  return out;
}

/** Sửa từng phần: trường nào gửi lên thì đổi, trường khác giữ nguyên; cần version hiện tại */
export async function patchRec(tx: Tx, ctx: Ctx, c: Coll, id: string, patch: Rec, action: 'edit' | 'delete' = 'edit', extra?: Record<string, unknown>, replace = false) {
  let decideOnly = false;
  try {
    allow(ctx, c, action);
  } catch (e) {
    if (action !== 'edit' || !c.decide || !ctx.perms?.includes(c.decide.perm)) throw e;
    decideOnly = true;
  }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw bad('Nội dung phải là một đối tượng');
  const row = await fetchRow(tx, c, id, true);
  checkVersion(row as { version: number }, patch.version as number | undefined);
  const prev = toRec(c, row);
  const rec: Rec = replace ? { ...patch } : { ...prev, ...patch };
  delete rec.id;
  delete rec.version;
  if (c.number) rec[c.number.json] = prev[c.number.json];
  // gửi lại đúng nội dung đang có (đồng bộ lặp): không ghi, không tăng version
  if (!replace && !extra && same(strip(rec), strip(prev))) return prev;
  if (decideOnly) {
    if (c.decide!.when && !(await c.decide!.when(tx, ctx, prev))) throw new AppError('forbidden', `Cần quyền ${c.perm?.edit ?? `${c.module}.${c.resource}.edit`}`);
    const allowed = new Set([...c.decide!.fields, 'id', 'version', 'updatedAt', 'archivedAt']);
    const other = [...new Set([...Object.keys(rec), ...Object.keys(prev)])].filter((k) => !allowed.has(k) && !same(rec[k], prev[k]));
    if (other.length) throw new AppError('forbidden', `Cần quyền sửa; quyền duyệt chỉ đổi ${c.decide!.fields.join(', ')}`);
  }
  await c.before?.(tx, ctx, rec, prev);
  const { typed, data } = split(c, rec);
  // chỉ ghi cột có đổi: cột bất biến (người nộp đơn, ngày chấm công, số chứng từ) không được gửi lại
  for (const k of c.cols) if (String(row[k.col] ?? null) === String(typed[k.col] ?? null)) delete typed[k.col];
  const names = Object.keys(typed);
  const sets = [...names.map((n, i) => `${n} = $${i + 3}`), `data = $${names.length + 3}`, `version = version + 1`, 'updated_at = now()', `updated_by = $${names.length + 4}`];
  const vals: unknown[] = [ctx.tenantId, row.id, ...names.map((n) => typed[n]), JSON.stringify(data), ctx.userId];
  let extraSql = '';
  for (const [k, v] of Object.entries(extra ?? {})) extraSql += `, ${k} = $${vals.push(v)}`;
  const upd = (await tx.query(`UPDATE ${c.table} SET ${sets.join(', ')}${extraSql} WHERE tenant_id = $1 AND id = $2 RETURNING *`, vals)).rows[0];
  const out = toRec(c, upd);
  const changed = [...new Set([...Object.keys(out), ...Object.keys(prev)])].filter((k) => !['version', 'updatedAt', 'archivedAt'].includes(k) && !same(out[k], prev[k]));
  await audit(tx, ctx, c.module, `${c.resource}.${action === 'delete' ? 'archived' : 'updated'}`, id, { before: redact(Object.fromEntries(changed.map((k) => [k, prev[k]]))), after: redact(Object.fromEntries(changed.map((k) => [k, out[k]]))) });
  await c.after?.(tx, ctx, out, prev);
  return out;
}

/** Xoá = lưu trữ (không xoá dòng); khôi phục bằng restore */
export async function archiveRec(tx: Tx, ctx: Ctx, c: Coll, id: string, version: number | undefined) {
  allow(ctx, c, 'delete');
  const row = await fetchRow(tx, c, id, true);
  checkVersion(row as { version: number }, version);
  if (row.archived_at) return toRec(c, row);
  const upd = (await tx.query(`UPDATE ${c.table} SET archived_at = now(), version = version + 1, updated_at = now(), updated_by = $3 WHERE tenant_id = $1 AND id = $2 RETURNING *`, [ctx.tenantId, id, ctx.userId])).rows[0];
  await audit(tx, ctx, c.module, `${c.resource}.archived`, id, {});
  return toRec(c, upd);
}
export async function restoreRec(tx: Tx, ctx: Ctx, c: Coll, id: string, version: number | undefined) {
  allow(ctx, c, 'delete');
  const row = await fetchRow(tx, c, id, true);
  checkVersion(row as { version: number }, version);
  const upd = (await tx.query(`UPDATE ${c.table} SET archived_at = NULL, version = version + 1, updated_at = now(), updated_by = $3 WHERE tenant_id = $1 AND id = $2 RETURNING *`, [ctx.tenantId, id, ctx.userId])).rows[0];
  await audit(tx, ctx, c.module, `${c.resource}.restored`, id, {});
  return toRec(c, upd);
}
