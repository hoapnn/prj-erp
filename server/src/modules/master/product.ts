// Danh mục hàng hoá (0014): hàng/dịch vụ, nhóm hàng, quy đổi đơn vị, nhóm đối tác, bảng giá theo bậc số lượng.
// Không xoá: ngừng bán kèm lý do (product) hoặc active = false. Sửa phải gửi version. Chọn giá: hàm thuần src/platform/pricing/resolve.js.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, levelAtLeast } from '../../platform/core';
import { resolvePrice } from '../../../../src/platform/pricing/resolve.js';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const vat = z.enum(['exempt', '0', '5', '8', '10']);
const code = z.string().trim().min(1).max(64);
const name = z.string().trim().min(1).max(300);

export const ProductIn = z.object({
  code, name, externalRef: z.string().trim().min(1).max(64).optional(),
  kind: z.enum(['goods', 'service']).default('goods'),
  categoryId: uuid.nullish(),
  unit: z.string().trim().max(30).default(''),
  unitPrice: z.number().min(0).default(0),
  vatCode: vat.default('10'),
  barcode: z.string().trim().max(32).nullish(),
  sellable: z.boolean().default(true),
  purchasable: z.boolean().default(true),
  description: z.string().max(2000).default(''),
});
export const ProductPatch = ProductIn.omit({ code: true, externalRef: true }).partial().extend({ version: z.number().int(), active: z.boolean().optional(), stoppedReason: z.string().trim().max(300).nullish() });
export const CategoryIn = z.object({ code, name, parentId: uuid.nullish() });
export const CategoryPatch = z.object({ version: z.number().int(), name: name.optional(), parentId: uuid.nullish(), active: z.boolean().optional() });
export const UomIn = z.object({ unit: z.string().trim().min(1).max(30), factor: z.number().positive() });
export const UomPatch = z.object({ version: z.number().int(), factor: z.number().positive() });
export const GroupIn = z.object({ code, name, priceListId: uuid.nullish() });
export const GroupPatch = z.object({ version: z.number().int(), name: name.optional(), priceListId: uuid.nullish(), active: z.boolean().optional() });
export const PriceListIn = z.object({
  code, name, currency: z.string().length(3).default('VND'), validFrom: date.optional(), validTo: date.nullish(), isDefault: z.boolean().default(false),
  items: z.array(z.object({ productId: uuid, minQty: z.number().positive().default(1), unitPrice: z.number().min(0) })).default([]),
});
export const PriceListPatch = z.object({ version: z.number().int(), name: name.optional(), validFrom: date.optional(), validTo: date.nullish(), isDefault: z.boolean().optional(), active: z.boolean().optional() });
export const PriceItemIn = z.object({ productId: uuid, minQty: z.number().positive().default(1), unitPrice: z.number().min(0) });
export const PriceItemPatch = z.object({ version: z.number().int(), unitPrice: z.number().min(0) });

const MODULES = ['sales', 'finance', 'crm', 'procurement', 'inventory'];
function needMaster(ctx: Ctx, write: boolean) {
  const min = write ? 'member' : 'viewer';
  if (!MODULES.some((m) => levelAtLeast(ctx.access[m], min))) throw new AppError('forbidden', `Cần quyền ${min} ở một module dùng danh mục hàng hoá`);
}
const blank = (v: string | null | undefined) => (v === undefined ? undefined : v === null || v === '' ? null : v);
const pick = <T>(x: T | undefined, cur: unknown) => (x === undefined ? cur : x);

const PRODUCT_COLS = 'id, code, name, kind, category_id, unit, unit_price, vat_code, barcode, sellable, purchasable, description, active, stopped_reason, external_ref, name_i18n, version, created_at, updated_at';

// ── hàng hoá ──
export async function createProduct(tx: Tx, ctx: Ctx, input: z.input<typeof ProductIn>) {
  needMaster(ctx, true);
  const b = ProductIn.parse(input);
  const r = await tx.query(
    `INSERT INTO product (tenant_id, code, name, kind, category_id, unit, unit_price, vat_code, barcode, sellable, purchasable, description, external_ref, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14) ON CONFLICT (tenant_id, code) DO NOTHING RETURNING ${PRODUCT_COLS}`,
    [ctx.tenantId, b.code, b.name, b.kind, b.categoryId ?? null, b.unit, b.unitPrice, b.vatCode, blank(b.barcode) ?? null, b.sellable, b.purchasable, b.description, b.externalRef ?? null, ctx.userId],
  );
  if (r.rows[0]) {
    await audit(tx, ctx, 'master', 'product.created', b.code);
    return { created: true, product: r.rows[0] };
  }
  return { created: false, product: (await tx.query(`SELECT ${PRODUCT_COLS} FROM product WHERE code = $1`, [b.code])).rows[0] };
}

export async function listProducts(tx: Tx, ctx: Ctx, q: { q?: string; categoryId?: string; kind?: string; active?: boolean; sellable?: boolean; limit?: number }) {
  needMaster(ctx, false);
  const params: unknown[] = [];
  const where: string[] = [];
  if (q.q) {
    const like = `%${q.q.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push(`(lower(name) LIKE $${params.push(like)} OR lower(code) LIKE $${params.length} OR barcode = $${params.push(q.q)})`);
  }
  if (q.categoryId) where.push(`category_id = $${params.push(q.categoryId)}`);
  if (q.kind) where.push(`kind = $${params.push(q.kind)}`);
  if (q.active !== undefined) where.push(`active = $${params.push(q.active)}`);
  if (q.sellable !== undefined) where.push(`sellable = $${params.push(q.sellable)}`);
  const limit = Math.min(500, Math.max(1, q.limit || 100));
  return (await tx.query(`SELECT ${PRODUCT_COLS} FROM product ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY lower(name) LIMIT ${limit}`, params)).rows;
}

export async function getProduct(tx: Tx, ctx: Ctx, id: string) {
  needMaster(ctx, false);
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Hàng hoá không tồn tại');
  const p = (await tx.query(`SELECT ${PRODUCT_COLS} FROM product WHERE id = $1`, [id])).rows[0];
  if (!p) throw new AppError('not_found', 'Hàng hoá không tồn tại');
  const uoms = (await tx.query('SELECT * FROM uom_conversion WHERE product_id = $1 ORDER BY unit', [id])).rows;
  const prices = (await tx.query(
    `SELECT i.*, l.code AS price_list_code, l.currency FROM price_list_item i JOIN price_list l ON l.id = i.price_list_id WHERE i.product_id = $1 ORDER BY l.code, i.min_qty`, [id])).rows;
  return { ...p, uoms, prices };
}

export async function updateProduct(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof ProductPatch>) {
  needMaster(ctx, true);
  const v = ProductPatch.parse(input);
  const p = await lockRow<Record<string, unknown> & { version: number; active: boolean; code: string }>(tx, 'product', id, 'Hàng hoá');
  checkVersion(p, v.version);
  const active = v.active ?? p.active;
  if (!active && !(v.stoppedReason ?? (p.stopped_reason as string | null))) throw new AppError('invalid', 'Ngừng bán cần lý do', { field: 'stoppedReason' });
  await tx.query(
    `UPDATE product SET name = $2, kind = $3, category_id = $4, unit = $5, unit_price = $6, vat_code = $7, barcode = $8, sellable = $9, purchasable = $10, description = $11,
       active = $12, stopped_reason = $13, version = version + 1, updated_at = now(), updated_by = $14 WHERE id = $1`,
    [id, pick(v.name, p.name), pick(v.kind, p.kind), pick(v.categoryId, p.category_id), pick(v.unit, p.unit), pick(v.unitPrice, p.unit_price), pick(v.vatCode, p.vat_code), pick(blank(v.barcode), p.barcode),
      pick(v.sellable, p.sellable), pick(v.purchasable, p.purchasable), pick(v.description, p.description), active, active ? null : pick(v.stoppedReason, p.stopped_reason), ctx.userId],
  );
  await audit(tx, ctx, 'master', active ? 'product.updated' : 'product.stopped', p.code);
  return getProduct(tx, ctx, id);
}

// ── nhóm hàng ──
export async function listCategories(tx: Tx, ctx: Ctx) {
  needMaster(ctx, false);
  return (await tx.query('SELECT * FROM product_category ORDER BY code')).rows;
}
export async function createCategory(tx: Tx, ctx: Ctx, input: z.input<typeof CategoryIn>) {
  needMaster(ctx, true);
  const b = CategoryIn.parse(input);
  const r = await tx.query('INSERT INTO product_category (tenant_id, code, name, parent_id, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $5) RETURNING *', [ctx.tenantId, b.code, b.name, b.parentId ?? null, ctx.userId]);
  await audit(tx, ctx, 'master', 'product.category.created', b.code);
  return r.rows[0];
}
export async function updateCategory(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof CategoryPatch>) {
  needMaster(ctx, true);
  const v = CategoryPatch.parse(input);
  const c = await lockRow<Record<string, unknown> & { version: number; code: string }>(tx, 'product_category', id, 'Nhóm hàng');
  checkVersion(c, v.version);
  const r = await tx.query('UPDATE product_category SET name = $2, parent_id = $3, active = $4, version = version + 1, updated_at = now(), updated_by = $5 WHERE id = $1 RETURNING *',
    [id, pick(v.name, c.name), pick(v.parentId, c.parent_id) ?? null, pick(v.active, c.active), ctx.userId]);
  await audit(tx, ctx, 'master', 'product.category.updated', c.code);
  return r.rows[0];
}

// ── quy đổi đơn vị ──
async function ownProduct(tx: Tx, id: string) {
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Hàng hoá không tồn tại');
  const p = (await tx.query('SELECT id, code FROM product WHERE id = $1', [id])).rows[0];
  if (!p) throw new AppError('not_found', 'Hàng hoá không tồn tại');
  return p as { id: string; code: string };
}
export async function addUom(tx: Tx, ctx: Ctx, productId: string, input: z.input<typeof UomIn>) {
  needMaster(ctx, true);
  const b = UomIn.parse(input);
  const p = await ownProduct(tx, productId);
  const r = await tx.query('INSERT INTO uom_conversion (tenant_id, product_id, unit, factor, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $5) RETURNING *', [ctx.tenantId, productId, b.unit, b.factor, ctx.userId]);
  await audit(tx, ctx, 'master', 'product.uom.added', p.code, { unit: b.unit });
  return r.rows[0];
}
export async function updateUom(tx: Tx, ctx: Ctx, productId: string, id: string, input: z.input<typeof UomPatch>) {
  needMaster(ctx, true);
  const v = UomPatch.parse(input);
  const p = await ownProduct(tx, productId);
  const u = await lockRow<{ version: number; product_id: string }>(tx, 'uom_conversion', id, 'Quy đổi đơn vị');
  if (u.product_id !== productId) throw new AppError('not_found', 'Quy đổi đơn vị không tồn tại');
  checkVersion(u, v.version);
  const r = await tx.query('UPDATE uom_conversion SET factor = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1 RETURNING *', [id, v.factor, ctx.userId]);
  await audit(tx, ctx, 'master', 'product.uom.updated', p.code);
  return r.rows[0];
}

// ── nhóm đối tác ──
export async function listGroups(tx: Tx, ctx: Ctx) {
  needMaster(ctx, false);
  return (await tx.query('SELECT * FROM partner_group ORDER BY code')).rows;
}
export async function createGroup(tx: Tx, ctx: Ctx, input: z.input<typeof GroupIn>) {
  needMaster(ctx, true);
  const b = GroupIn.parse(input);
  const r = await tx.query('INSERT INTO partner_group (tenant_id, code, name, price_list_id, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $5) RETURNING *', [ctx.tenantId, b.code, b.name, b.priceListId ?? null, ctx.userId]);
  await audit(tx, ctx, 'master', 'partner.group.created', b.code);
  return r.rows[0];
}
export async function updateGroup(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof GroupPatch>) {
  needMaster(ctx, true);
  const v = GroupPatch.parse(input);
  const g = await lockRow<Record<string, unknown> & { version: number; code: string }>(tx, 'partner_group', id, 'Nhóm đối tác');
  checkVersion(g, v.version);
  const r = await tx.query('UPDATE partner_group SET name = $2, price_list_id = $3, active = $4, version = version + 1, updated_at = now(), updated_by = $5 WHERE id = $1 RETURNING *',
    [id, pick(v.name, g.name), pick(v.priceListId, g.price_list_id) ?? null, pick(v.active, g.active), ctx.userId]);
  await audit(tx, ctx, 'master', 'partner.group.updated', g.code);
  return r.rows[0];
}
/** Gán nhóm và bảng giá riêng cho đối tác (null = bỏ gán) */
export async function assignPartner(tx: Tx, ctx: Ctx, partnerId: string, input: { version: number; groupId?: string | null; priceListId?: string | null }) {
  needMaster(ctx, true);
  const p = await lockRow<Record<string, unknown> & { version: number; code: string }>(tx, 'partner', partnerId, 'Đối tác');
  checkVersion(p, input.version);
  await tx.query('UPDATE partner SET group_id = $2, price_list_id = $3, version = version + 1, updated_at = now(), updated_by = $4 WHERE id = $1',
    [partnerId, input.groupId === undefined ? p.group_id : input.groupId, input.priceListId === undefined ? p.price_list_id : input.priceListId, ctx.userId]);
  await audit(tx, ctx, 'master', 'partner.pricing.assigned', p.code);
  return (await tx.query('SELECT id, code, group_id, price_list_id, version FROM partner WHERE id = $1', [partnerId])).rows[0];
}

// ── bảng giá ──
export async function listPriceLists(tx: Tx, ctx: Ctx) {
  needMaster(ctx, false);
  return (await tx.query('SELECT l.*, (SELECT count(*) FROM price_list_item i WHERE i.price_list_id = l.id)::int AS item_count FROM price_list l ORDER BY l.code')).rows;
}
export async function getPriceList(tx: Tx, ctx: Ctx, id: string) {
  needMaster(ctx, false);
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Bảng giá không tồn tại');
  const l = (await tx.query('SELECT * FROM price_list WHERE id = $1', [id])).rows[0];
  if (!l) throw new AppError('not_found', 'Bảng giá không tồn tại');
  const items = (await tx.query('SELECT i.*, p.code AS product_code, p.name AS product_name FROM price_list_item i JOIN product p ON p.id = i.product_id WHERE i.price_list_id = $1 ORDER BY p.code, i.min_qty', [id])).rows;
  return { ...l, items };
}
export async function createPriceList(tx: Tx, ctx: Ctx, input: z.input<typeof PriceListIn>) {
  needMaster(ctx, true);
  const b = PriceListIn.parse(input);
  if (b.isDefault) await tx.query('UPDATE price_list SET is_default = false, version = version + 1, updated_at = now(), updated_by = $2 WHERE currency = $1 AND is_default', [b.currency, ctx.userId]);
  const r = await tx.query(
    `INSERT INTO price_list (tenant_id, code, name, currency, valid_from, valid_to, is_default, created_by, updated_by) VALUES ($1, $2, $3, $4, coalesce($5::date, '2000-01-01'), $6, $7, $8, $8) RETURNING id`,
    [ctx.tenantId, b.code, b.name, b.currency, b.validFrom ?? null, b.validTo ?? null, b.isDefault, ctx.userId],
  );
  for (const it of b.items) await insertItem(tx, ctx, r.rows[0].id, it);
  await audit(tx, ctx, 'master', 'pricelist.created', b.code, { items: b.items.length });
  return getPriceList(tx, ctx, r.rows[0].id);
}
export async function updatePriceList(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof PriceListPatch>) {
  needMaster(ctx, true);
  const v = PriceListPatch.parse(input);
  const l = await lockRow<Record<string, unknown> & { version: number; code: string; currency: string }>(tx, 'price_list', id, 'Bảng giá');
  checkVersion(l, v.version);
  const active = pick(v.active, l.active) as boolean;
  const isDefault = active && (pick(v.isDefault, l.is_default) as boolean);
  if (isDefault && !l.is_default) await tx.query('UPDATE price_list SET is_default = false, version = version + 1, updated_at = now(), updated_by = $3 WHERE currency = $1 AND is_default AND id <> $2', [l.currency, id, ctx.userId]);
  await tx.query('UPDATE price_list SET name = $2, valid_from = $3, valid_to = $4, is_default = $5, active = $6, version = version + 1, updated_at = now(), updated_by = $7 WHERE id = $1',
    [id, pick(v.name, l.name), pick(v.validFrom, l.valid_from), pick(v.validTo, l.valid_to) ?? null, isDefault, active, ctx.userId]);
  await audit(tx, ctx, 'master', 'pricelist.updated', l.code);
  return getPriceList(tx, ctx, id);
}
async function insertItem(tx: Tx, ctx: Ctx, listId: string, it: z.output<typeof PriceItemIn>) {
  const r = await tx.query(
    `INSERT INTO price_list_item (tenant_id, price_list_id, product_id, min_qty, unit_price, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $6) ON CONFLICT (tenant_id, price_list_id, product_id, min_qty) DO NOTHING RETURNING *`,
    [ctx.tenantId, listId, it.productId, it.minQty, it.unitPrice, ctx.userId]);
  if (!r.rows[0]) throw new AppError('conflict', 'Hàng đã có giá ở bậc số lượng này, hãy sửa dòng giá đó', { field: 'minQty' });
  return r.rows[0];
}
export async function addPriceItem(tx: Tx, ctx: Ctx, listId: string, input: z.input<typeof PriceItemIn>) {
  needMaster(ctx, true);
  const b = PriceItemIn.parse(input);
  const l = await lockRow<{ code: string }>(tx, 'price_list', listId, 'Bảng giá');
  const row = await insertItem(tx, ctx, listId, b);
  await audit(tx, ctx, 'master', 'pricelist.item.added', l.code);
  return row;
}
export async function updatePriceItem(tx: Tx, ctx: Ctx, listId: string, id: string, input: z.input<typeof PriceItemPatch>) {
  needMaster(ctx, true);
  const v = PriceItemPatch.parse(input);
  const l = await lockRow<{ code: string }>(tx, 'price_list', listId, 'Bảng giá');
  const i = await lockRow<{ version: number; price_list_id: string }>(tx, 'price_list_item', id, 'Dòng giá');
  if (i.price_list_id !== listId) throw new AppError('not_found', 'Dòng giá không tồn tại');
  checkVersion(i, v.version);
  const r = await tx.query('UPDATE price_list_item SET unit_price = $2, version = version + 1, updated_at = now(), updated_by = $3 WHERE id = $1 RETURNING *', [id, v.unitPrice, ctx.userId]);
  await audit(tx, ctx, 'master', 'pricelist.item.updated', l.code);
  return r.rows[0];
}

// ── chọn giá cho dòng bán ──
export type PriceQuery = { productId: string; partnerId?: string | null; qty: number; currency: string; date: string };
/** Giá bán cho (hàng, đối tác, số lượng, tiền tệ, ngày). `source` cho biết giá lấy từ đâu; null khi chỉ có giá VND mà chứng từ là ngoại tệ */
export async function priceFor(tx: Tx, ctx: Ctx, q: PriceQuery) {
  const product = (await tx.query('SELECT id, unit_price FROM product WHERE id = $1', [q.productId])).rows[0];
  if (!product) throw new AppError('invalid', 'Sản phẩm không tồn tại', { field: 'productId' });
  const tenantCurrency = (await tx.query('SELECT currency FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0].currency as string;
  const ids: Array<[string, string | null]> = [];
  if (q.partnerId) {
    const p = (await tx.query('SELECT p.price_list_id AS own, g.price_list_id AS grp FROM partner p LEFT JOIN partner_group g ON g.id = p.group_id WHERE p.id = $1', [q.partnerId])).rows[0];
    if (p) ids.push(['partner', p.own], ['group', p.grp]);
  }
  ids.push(['default', (await tx.query('SELECT id FROM price_list WHERE currency = $1 AND is_default AND active', [q.currency])).rows[0]?.id ?? null]);
  const lists = [];
  for (const [source, id] of ids) {
    if (!id) continue;
    const list = (await tx.query('SELECT * FROM price_list WHERE id = $1', [id])).rows[0];
    const items = (await tx.query('SELECT product_id, min_qty, unit_price FROM price_list_item WHERE price_list_id = $1 AND product_id = $2', [id, q.productId])).rows;
    lists.push({ source, list: list && { ...list, valid_from: list.valid_from && toDay(list.valid_from), valid_to: list.valid_to && toDay(list.valid_to) }, items });
  }
  return resolvePrice({ product, qty: q.qty, currency: q.currency, tenantCurrency, date: q.date, lists });
}
const toDay = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
