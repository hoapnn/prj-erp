// Tài sản cố định và công cụ dụng cụ (0019): nhóm, sổ tài sản, chạy khấu hao/phân bổ theo kỳ, thanh lý. Có bút toán tự động.
// Quy tắc tính: hàm thuần src/platform/assets/depreciation.js. Khấu hao chạy tuần tự từng tháng; hao mòn đầu kỳ (0024) vào sổ một lần khi đăng ký.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, need } from '../../platform/core';
import { precision } from '../../platform/decimal.js';
import { addMonths, amountIn, disposalResult, periodOf } from '../../../../src/platform/assets/depreciation.js';
import { postAssetAcquisition, postAssetDisposal, postAssetOpening, postAssetRun } from '../finance/ledger';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const bad = (message: string, field?: string) => new AppError('invalid', message, field ? { field } : undefined);

export const CategoryIn = z.object({
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(200),
  kind: z.enum(['fixed', 'tool']),
  assetAccount: z.string().trim().min(3).max(10).optional(),
  defaultMonths: z.number().int().min(1).max(600),
});
export const AssetIn = z.object({
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(200),
  categoryId: uuid,
  cost: z.number().positive(),
  residual: z.number().min(0).default(0),
  acquiredOn: date,
  startPeriod: period.optional(),
  months: z.number().int().min(1).max(600).optional(),
  serial: z.string().max(100).default(''),
  note: z.string().max(1000).default(''),
  /** Tài sản đang dùng khi chuyển sang hệ thống: hao mòn luỹ kế đến ngày `date`; phần còn lại vào tài khoản vốn đầu kỳ `offsetAccount` */
  opening: z.object({ accumulated: z.number().min(0), date, offsetAccount: z.string().trim().min(3).max(10) }).optional(),
});
export const AcquireIn = z.object({
  source: z.enum(['payable', 'bank', 'cash']),
  partnerId: uuid.optional(),
  vat: z.number().min(0).default(0),
  date: date.optional(),
  version: z.number().int(),
});
export const DisposeIn = z.object({
  date: date.optional(),
  method: z.enum(['sale', 'scrap', 'donation', 'write_off']),
  proceeds: z.number().min(0).default(0),
  costs: z.number().min(0).default(0),
  note: z.string().max(500).default(''),
  version: z.number().int(),
});

const prec = async (tx: Tx, ctx: Ctx) => precision((await tx.query('SELECT currency FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0].currency as string);

export async function createCategory(tx: Tx, ctx: Ctx, input: z.input<typeof CategoryIn>) {
  need(ctx, 'assets', 'manager');
  const c = CategoryIn.parse(input);
  const account = c.kind === 'tool' ? '242' : c.assetAccount;
  if (!account) throw bad('Nhóm TSCĐ cần tài khoản nguyên giá (211x, 213x)', 'assetAccount');
  if (c.kind === 'fixed' && !/^21[13]/.test(account)) throw bad('Tài khoản nguyên giá TSCĐ phải thuộc 211 hoặc 213', 'assetAccount');
  if (!(await tx.query('SELECT 1 FROM gl_account WHERE code = $1 AND active', [account])).rowCount) throw bad(`Tài khoản ${account} chưa có trong sổ tài khoản của tenant`, 'assetAccount');
  const r = await tx.query(
    'INSERT INTO asset_category (tenant_id, code, name, kind, asset_account, default_months, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $7) RETURNING *',
    [ctx.tenantId, c.code, c.name, c.kind, account, c.defaultMonths, ctx.userId]);
  await audit(tx, ctx, 'assets', 'category.created', c.code);
  return r.rows[0];
}
export async function listCategories(tx: Tx, ctx: Ctx) {
  need(ctx, 'assets', 'viewer');
  return (await tx.query('SELECT * FROM asset_category ORDER BY code')).rows;
}

async function lastRun(tx: Tx) {
  return (await tx.query('SELECT max(period) AS p FROM asset_run')).rows[0].p as string | null;
}

/** Đăng ký tài sản: bắt đầu khấu hao từ tháng sau tháng đã chạy gần nhất; trước đó cần số hao mòn đầu kỳ (chưa hỗ trợ) */
export async function createAsset(tx: Tx, ctx: Ctx, input: z.input<typeof AssetIn>) {
  need(ctx, 'assets', 'member');
  const a = AssetIn.parse(input);
  const cat = (await tx.query('SELECT * FROM asset_category WHERE id = $1', [a.categoryId])).rows[0];
  if (!cat || !cat.active) throw bad('Nhóm tài sản không tồn tại hoặc đã ngừng', 'categoryId');
  const start = a.startPeriod ?? addMonths(periodOf(a.acquiredOn), 1);
  const last = await lastRun(tx);
  if (last && start <= last) throw new AppError('state', `Kỳ khấu hao đã chạy đến ${last}: tài sản mới phải bắt đầu khấu hao từ ${addMonths(last, 1)}`);
  if (a.residual >= a.cost) throw bad('Giá trị thanh lý phải nhỏ hơn nguyên giá', 'residual');
  const opened = a.opening?.accumulated ?? 0;
  if (a.opening && opened >= a.cost) throw bad('Hao mòn đầu kỳ phải nhỏ hơn nguyên giá', 'opening');
  if (a.opening && cat.kind === 'fixed' && a.cost - opened <= a.residual) throw bad('Giá trị còn lại đầu kỳ phải lớn hơn giá trị thanh lý', 'opening');
  const r = await tx.query(
    `INSERT INTO fixed_asset (tenant_id, code, name, category_id, kind, asset_account, cost, residual, acquired_on, start_period, months, serial, note, opening_accumulated, posting, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $16) RETURNING id`,
    [ctx.tenantId, a.code, a.name, cat.id, cat.kind, cat.asset_account, a.cost, a.residual, a.acquiredOn, start, a.months ?? cat.default_months, a.serial, a.note, opened, a.opening ? 'opening' : 'none', ctx.userId]);
  if (a.opening) await postAssetOpening(tx, ctx, r.rows[0].id as string, a.opening.date, a.opening.offsetAccount);
  await audit(tx, ctx, 'assets', 'asset.created', a.code, a.opening ? { opening: opened } : {});
  return getAsset(tx, ctx, r.rows[0].id);
}

const posted = `(a.opening_accumulated + coalesce((SELECT sum(l.amount) FROM asset_run_line l WHERE l.asset_id = a.id), 0))`;
export async function getAsset(tx: Tx, ctx: Ctx, id: string) {
  need(ctx, 'assets', 'viewer');
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Tài sản không tồn tại');
  const a = (await tx.query(`SELECT a.*, ${posted} AS accumulated, a.cost - ${posted} AS nbv FROM fixed_asset a WHERE a.id = $1`, [id])).rows[0];
  if (!a) throw new AppError('not_found', 'Tài sản không tồn tại');
  const history = (await tx.query('SELECT period, amount FROM asset_run_line WHERE asset_id = $1 ORDER BY period', [id])).rows;
  const acquisition = (await tx.query('SELECT date, source, partner_id, vat, total FROM asset_acquisition WHERE asset_id = $1', [id])).rows[0] ?? null;
  const disposal = (await tx.query('SELECT * FROM asset_disposal WHERE asset_id = $1', [id])).rows[0] ?? null;
  return { ...a, history, disposal, acquisition };
}
export async function listAssets(tx: Tx, ctx: Ctx, q: { status?: string; kind?: string }) {
  need(ctx, 'assets', 'viewer');
  const where: string[] = [];
  const params: unknown[] = [];
  if (q.status) where.push(`a.status = $${params.push(q.status)}`);
  if (q.kind) where.push(`a.kind = $${params.push(q.kind)}`);
  return (await tx.query(
    `SELECT a.id, a.code, a.name, a.kind, a.status, a.cost, a.start_period, a.months, ${posted} AS accumulated, a.cost - ${posted} AS nbv
       FROM fixed_asset a ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.code`, params)).rows;
}

/** Chạy khấu hao/phân bổ một tháng: tuần tự, mỗi tháng một lần, ra một bút toán cho cả kỳ */
export async function runPeriod(tx: Tx, ctx: Ctx, p: string) {
  need(ctx, 'assets', 'manager');
  if (!period.safeParse(p).success) throw bad('Kỳ phải có dạng YYYY-MM', 'period');
  const pr = await prec(tx, ctx);
  const end = new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5)), 0)).toISOString().slice(0, 10);
  if (end >= ctx.today) throw new AppError('state', `Kỳ ${p} chưa kết thúc`);
  const last = await lastRun(tx);
  if (last && p <= last) throw new AppError('conflict', `Kỳ ${p} đã chạy khấu hao (kỳ gần nhất ${last})`);
  if (last && p !== addMonths(last, 1)) throw new AppError('state', `Chạy tuần tự: kỳ kế tiếp là ${addMonths(last, 1)}`);
  const assets = (await tx.query("SELECT * FROM fixed_asset WHERE status = 'active' ORDER BY code")).rows;
  const lines = assets
    .map((a) => ({ a, amount: amountIn({ cost: Number(a.cost) - Number(a.opening_accumulated), residual: Number(a.residual), start: a.start_period, months: a.months }, p, pr) as number }))
    .filter((x) => x.amount > 0);
  const total = lines.reduce((s, x) => s + x.amount, 0);
  const runId = (await tx.query('INSERT INTO asset_run (tenant_id, period, date, total, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id', [ctx.tenantId, p, end, total, ctx.userId])).rows[0].id as string;
  for (const x of lines) await tx.query('INSERT INTO asset_run_line (tenant_id, run_id, asset_id, period, amount) VALUES ($1, $2, $3, $4, $5)', [ctx.tenantId, runId, x.a.id, p, x.amount]);
  await postAssetRun(tx, ctx, runId);
  await audit(tx, ctx, 'assets', 'run.posted', p, { assets: lines.length, total });
  return { id: runId, period: p, date: end, total, assets: lines.length };
}
export async function listRuns(tx: Tx, ctx: Ctx) {
  need(ctx, 'assets', 'viewer');
  return (await tx.query('SELECT r.*, (SELECT count(*)::int FROM asset_run_line l WHERE l.run_id = r.id) AS assets FROM asset_run r ORDER BY period DESC')).rows;
}

/** Thanh lý: giá trị còn lại = nguyên giá − hao mòn đã hạch toán; dừng khấu hao từ tháng thanh lý */
export async function dispose(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof DisposeIn>) {
  need(ctx, 'assets', 'manager');
  const d = DisposeIn.parse(input);
  const a = await lockRow<Record<string, unknown> & { version: number; status: string; code: string; kind: string; cost: string; opening_accumulated: string }>(tx, 'fixed_asset', id, 'Tài sản');
  checkVersion(a, d.version);
  if (a.status !== 'active') throw new AppError('state', 'Tài sản đã thanh lý');
  const day = d.date || ctx.today;
  const pr = await prec(tx, ctx);
  const accumulated = Number(a.opening_accumulated) + Number((await tx.query('SELECT coalesce(sum(amount), 0) AS s FROM asset_run_line WHERE asset_id = $1', [id])).rows[0].s);
  const r = disposalResult({ cost: Number(a.cost), accumulated, proceeds: d.proceeds, costs: d.costs }, pr) as { nbv: number; gain: number };
  const postedTotal = (a.kind === 'fixed' ? Number(a.cost) : r.nbv) + d.proceeds + d.costs;
  const did = (await tx.query(
    `INSERT INTO asset_disposal (tenant_id, asset_id, date, method, accumulated, nbv, proceeds, costs, gain, posted_total, note, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
    [ctx.tenantId, id, day, d.method, accumulated, r.nbv, d.proceeds, d.costs, r.gain, postedTotal, d.note, ctx.userId])).rows[0].id as string;
  await tx.query("UPDATE fixed_asset SET status = 'disposed', version = version + 1, updated_at = now(), updated_by = $2 WHERE id = $1", [id, ctx.userId]);
  await postAssetDisposal(tx, ctx, did);
  await audit(tx, ctx, 'assets', 'asset.disposed', a.code, { nbv: r.nbv, gain: r.gain });
  return getAsset(tx, ctx, id);
}

/** Mua tài sản lên sổ cái: Nợ nguyên giá (+ thuế) / Có 331 (người bán), 112 hoặc 111. Một lần cho mỗi tài sản, không áp cho tài sản có số dư đầu kỳ. */
export async function acquire(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof AcquireIn>) {
  need(ctx, 'assets', 'manager');
  const v = AcquireIn.parse(input);
  const a = await lockRow<{ version: number; status: string; code: string; cost: string; posting: string }>(tx, 'fixed_asset', id, 'Tài sản');
  checkVersion(a, v.version);
  if (a.status !== 'active') throw new AppError('state', 'Tài sản đã thanh lý');
  if (a.posting !== 'none') throw new AppError('state', a.posting === 'opening' ? 'Tài sản có số dư đầu kỳ, không ghi nhận mua lại' : 'Tài sản đã ghi nhận mua');
  if (v.source === 'payable' && !v.partnerId) throw bad('Mua chịu cần chọn nhà cung cấp', 'partnerId');
  if (v.partnerId && !(await tx.query('SELECT 1 FROM partner WHERE id = $1', [v.partnerId])).rowCount) throw bad('Nhà cung cấp không tồn tại', 'partnerId');
  const day = v.date || ctx.today;
  const total = Number(a.cost) + v.vat;
  const qid = (await tx.query(
    'INSERT INTO asset_acquisition (tenant_id, asset_id, date, source, partner_id, vat, total, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
    [ctx.tenantId, id, day, v.source, v.partnerId ?? null, v.vat, total, ctx.userId])).rows[0].id as string;
  await tx.query("UPDATE fixed_asset SET posting = 'acquired', version = version + 1, updated_at = now(), updated_by = $2 WHERE id = $1", [id, ctx.userId]);
  await postAssetAcquisition(tx, ctx, qid);
  await audit(tx, ctx, 'assets', 'asset.acquired', a.code, { source: v.source, total });
  return getAsset(tx, ctx, id);
}
