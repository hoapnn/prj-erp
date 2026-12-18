// Danh mục đối tác: hồ sơ, người liên hệ, địa chỉ (xuất hoá đơn, giao hàng, văn phòng), tài khoản ngân hàng (0013).
// Không xoá: ngừng giao dịch kèm lý do (partner) hoặc active = false (liên hệ, địa chỉ, tài khoản). Sửa phải gửi version.
import { z } from 'zod';
import type { Ctx, Tx } from '../../db';
import { AppError } from '../../errors';
import { audit, checkVersion, lockRow, levelAtLeast } from '../../platform/core';

const uuid = z.string().uuid();
const roles = z.array(z.enum(['customer', 'supplier'])).min(1).refine((r) => new Set(r).size === r.length, 'Vai trò bị lặp');
const taxCode = z.string().regex(/^(\d{10}(-\d{3})?|\d{12})$/, 'MST gồm 10 số (chi nhánh thêm -NNN) hoặc 12 số CCCD');
const optText = z.string().trim().max(300).nullish();

export const PartnerIn = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(300),
  externalRef: z.string().trim().min(1).max(64).optional(),
  kind: z.enum(['company', 'person']).default('company'),
  taxCode: taxCode.nullish(),
  email: z.string().max(200).nullish(),
  phone: z.string().max(40).nullish(),
  website: z.string().max(200).nullish(),
  paymentTermDays: z.number().int().min(0).max(365).default(30),
  creditLimit: z.number().min(0).nullish(),
  roles: roles.default(['customer']),
});
export const PartnerPatch = z.object({
  version: z.number().int(),
  name: z.string().trim().min(1).max(300).optional(),
  kind: z.enum(['company', 'person']).optional(),
  taxCode: taxCode.nullish(),
  email: z.string().max(200).nullish(),
  phone: z.string().max(40).nullish(),
  website: z.string().max(200).nullish(),
  paymentTermDays: z.number().int().min(0).max(365).optional(),
  creditLimit: z.number().min(0).nullish(),
  roles: roles.optional(),
  active: z.boolean().optional(),
  stoppedReason: z.string().trim().max(300).nullish(),
});
export const ContactIn = z.object({
  name: z.string().trim().min(1).max(200),
  title: z.string().trim().max(120).default(''),
  email: z.string().trim().max(200).nullish(),
  phone: z.string().trim().max(40).nullish(),
  isPrimary: z.boolean().default(false),
  note: z.string().max(1000).default(''),
});
export const ContactPatch = ContactIn.partial().extend({ version: z.number().int(), active: z.boolean().optional() });
export const AddressIn = z.object({
  kind: z.enum(['billing', 'shipping', 'office']),
  label: z.string().trim().max(120).default(''),
  line: z.string().trim().min(1).max(300),
  ward: z.string().trim().max(120).default(''),
  district: z.string().trim().max(120).default(''),
  province: z.string().trim().max(120).default(''),
  country: z.string().length(2).default('VN'),
  contactId: uuid.nullish(),
  isDefault: z.boolean().default(false),
});
export const AddressPatch = AddressIn.omit({ kind: true }).partial().extend({ version: z.number().int(), active: z.boolean().optional() });
export const BankIn = z.object({
  bankName: z.string().trim().min(1).max(120),
  accountNo: z.string().trim().min(4).max(40),
  accountName: z.string().trim().max(200).default(''),
  branch: z.string().trim().max(120).default(''),
  currency: z.string().length(3).default('VND'),
  isDefault: z.boolean().default(false),
});
export const BankPatch = BankIn.omit({ bankName: true, accountNo: true }).partial().extend({ version: z.number().int(), active: z.boolean().optional() });

const MEMBER_MODULES = ['sales', 'finance', 'crm', 'procurement', 'inventory'];
/** Đọc danh mục: người có vai trò trong bất kỳ module dùng đối tác; ghi: thành viên (member) trở lên */
function needMaster(ctx: Ctx, write: boolean) {
  const min = write ? 'member' : 'viewer';
  if (!MEMBER_MODULES.some((m) => levelAtLeast(ctx.access[m], min))) throw new AppError('forbidden', `Cần quyền ${min} ở một module dùng danh mục đối tác`);
}
const blank = (v: string | null | undefined) => (v === undefined ? undefined : v === null || v === '' ? null : v);

/** Đối tác kèm mã client; giao diện đọc theo `external_ref` hoặc mã */
const PARTNER_COLS = 'id, code, name, kind, tax_code, email, phone, website, address, roles, payment_term_days, credit_limit, active, stopped_reason, external_ref, version, created_at, updated_at';

export async function createPartner(tx: Tx, ctx: Ctx, input: z.input<typeof PartnerIn>) {
  needMaster(ctx, true);
  const b = PartnerIn.parse(input);
  const r = await tx.query(
    `INSERT INTO partner (tenant_id, code, name, kind, tax_code, email, phone, website, payment_term_days, credit_limit, roles, external_ref, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $13) ON CONFLICT (tenant_id, code) DO NOTHING RETURNING ${PARTNER_COLS}`,
    [ctx.tenantId, b.code, b.name, b.kind, b.taxCode ?? null, blank(b.email) ?? null, blank(b.phone) ?? null, blank(b.website) ?? null, b.paymentTermDays, b.creditLimit ?? null, b.roles, b.externalRef ?? null, ctx.userId],
  );
  if (r.rows[0]) {
    await audit(tx, ctx, 'master', 'partner.created', b.code);
    return { created: true, partner: r.rows[0] };
  }
  // gửi lại cùng mã: trả bản đã có (giao diện thêm khách theo mã, chạy lại không trùng)
  return { created: false, partner: (await tx.query(`SELECT ${PARTNER_COLS} FROM partner WHERE code = $1`, [b.code])).rows[0] };
}

export async function listPartners(tx: Tx, ctx: Ctx, q: { q?: string; role?: string; active?: boolean; limit?: number }) {
  needMaster(ctx, false);
  const params: unknown[] = [];
  const where: string[] = [];
  if (q.q) {
    const like = `%${q.q.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push(`(lower(name) LIKE $${params.push(like)} OR lower(code) LIKE $${params.length} OR tax_code LIKE $${params.length})`);
  }
  if (q.role) where.push(`$${params.push(q.role)} = ANY(roles)`);
  if (q.active !== undefined) where.push(`active = $${params.push(q.active)}`);
  const limit = Math.min(500, Math.max(1, q.limit || 100));
  return (await tx.query(`SELECT ${PARTNER_COLS} FROM partner ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY lower(name) LIMIT ${limit}`, params)).rows;
}

export async function getPartner(tx: Tx, ctx: Ctx, id: string) {
  needMaster(ctx, false);
  if (!uuid.safeParse(id).success) throw new AppError('not_found', 'Đối tác không tồn tại');
  const p = (await tx.query(`SELECT ${PARTNER_COLS} FROM partner WHERE id = $1`, [id])).rows[0];
  if (!p) throw new AppError('not_found', 'Đối tác không tồn tại');
  const contacts = (await tx.query('SELECT * FROM partner_contact WHERE partner_id = $1 ORDER BY is_primary DESC, active DESC, lower(name)', [id])).rows;
  const addresses = (await tx.query('SELECT * FROM partner_address WHERE partner_id = $1 ORDER BY kind, is_default DESC, active DESC, created_at', [id])).rows;
  const bankAccounts = (await tx.query('SELECT * FROM partner_bank_account WHERE partner_id = $1 ORDER BY currency, is_default DESC, active DESC, created_at', [id])).rows;
  return { ...p, contacts, addresses, bankAccounts };
}

export async function updatePartner(tx: Tx, ctx: Ctx, id: string, input: z.input<typeof PartnerPatch>) {
  needMaster(ctx, true);
  const v = PartnerPatch.parse(input);
  const p = await lockRow<{ id: string; version: number; active: boolean; code: string; [k: string]: unknown }>(tx, 'partner', id, 'Đối tác');
  checkVersion(p, v.version);
  const active = v.active ?? p.active;
  if (!active && !(v.stoppedReason ?? (p.stopped_reason as string | null))) throw new AppError('invalid', 'Ngừng giao dịch cần lý do', { field: 'stoppedReason' });
  const pick = <T>(x: T | undefined, cur: unknown) => (x === undefined ? cur : x);
  await tx.query(
    `UPDATE partner SET name = $2, kind = $3, tax_code = $4, email = $5, phone = $6, website = $7, payment_term_days = $8, credit_limit = $9, roles = $10,
       active = $11, stopped_reason = $12, version = version + 1, updated_at = now(), updated_by = $13 WHERE id = $1`,
    [id, pick(v.name, p.name), pick(v.kind, p.kind), pick(v.taxCode, p.tax_code), pick(blank(v.email), p.email), pick(blank(v.phone), p.phone), pick(blank(v.website), p.website),
      pick(v.paymentTermDays, p.payment_term_days), pick(v.creditLimit, p.credit_limit), pick(v.roles, p.roles), active, active ? null : pick(v.stoppedReason, p.stopped_reason), ctx.userId],
  );
  await audit(tx, ctx, 'master', active ? 'partner.updated' : 'partner.stopped', p.code);
  return getPartner(tx, ctx, id);
}

async function ownPartner(tx: Tx, partnerId: string) {
  if (!uuid.safeParse(partnerId).success) throw new AppError('not_found', 'Đối tác không tồn tại');
  const p = (await tx.query('SELECT id, code FROM partner WHERE id = $1', [partnerId])).rows[0];
  if (!p) throw new AppError('not_found', 'Đối tác không tồn tại');
  return p as { id: string; code: string };
}
async function ownChild<T extends { version: number }>(tx: Tx, table: string, id: string, partnerId: string, what: string) {
  if (!uuid.safeParse(id).success) throw new AppError('not_found', `${what} không tồn tại`);
  const r = (await tx.query(`SELECT * FROM ${table} WHERE id = $1 AND partner_id = $2 FOR UPDATE`, [id, partnerId])).rows[0] as T | undefined;
  if (!r) throw new AppError('not_found', `${what} không tồn tại`);
  return r;
}

// ── người liên hệ ──
export async function addContact(tx: Tx, ctx: Ctx, partnerId: string, input: z.input<typeof ContactIn>) {
  needMaster(ctx, true);
  const c = ContactIn.parse(input);
  const p = await ownPartner(tx, partnerId);
  const first = !(await tx.query('SELECT 1 FROM partner_contact WHERE partner_id = $1 AND active', [partnerId])).rowCount;
  const primary = c.isPrimary || first; // liên hệ đầu tiên là liên hệ chính
  if (primary) await tx.query('UPDATE partner_contact SET is_primary = false, version = version + 1, updated_at = now(), updated_by = $2 WHERE partner_id = $1 AND is_primary', [partnerId, ctx.userId]);
  const r = await tx.query(
    `INSERT INTO partner_contact (tenant_id, partner_id, name, title, email, phone, is_primary, note, created_by, updated_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9) RETURNING *`,
    [ctx.tenantId, partnerId, c.name, c.title, blank(c.email) ?? null, blank(c.phone) ?? null, primary, c.note, ctx.userId],
  );
  await audit(tx, ctx, 'master', 'partner.contact.added', p.code, { contact: c.name });
  return r.rows[0];
}
export async function updateContact(tx: Tx, ctx: Ctx, partnerId: string, id: string, input: z.input<typeof ContactPatch>) {
  needMaster(ctx, true);
  const v = ContactPatch.parse(input);
  const p = await ownPartner(tx, partnerId);
  const c = await ownChild<Record<string, unknown> & { version: number }>(tx, 'partner_contact', id, partnerId, 'Liên hệ');
  checkVersion(c, v.version);
  const active = v.active ?? (c.active as boolean);
  const primary = active && (v.isPrimary ?? (c.is_primary as boolean));
  if (primary && !c.is_primary) await tx.query('UPDATE partner_contact SET is_primary = false, version = version + 1, updated_at = now(), updated_by = $2 WHERE partner_id = $1 AND is_primary', [partnerId, ctx.userId]);
  const pick = <T>(x: T | undefined, cur: unknown) => (x === undefined ? cur : x);
  const r = await tx.query(
    `UPDATE partner_contact SET name = $2, title = $3, email = $4, phone = $5, is_primary = $6, active = $7, note = $8, version = version + 1, updated_at = now(), updated_by = $9 WHERE id = $1 RETURNING *`,
    [id, pick(v.name, c.name), pick(v.title, c.title), pick(blank(v.email), c.email), pick(blank(v.phone), c.phone), primary, active, pick(v.note, c.note), ctx.userId],
  );
  await audit(tx, ctx, 'master', 'partner.contact.updated', p.code, { contact: r.rows[0].name });
  return r.rows[0];
}

// ── địa chỉ ──
export async function addAddress(tx: Tx, ctx: Ctx, partnerId: string, input: z.input<typeof AddressIn>) {
  needMaster(ctx, true);
  const a = AddressIn.parse(input);
  const p = await ownPartner(tx, partnerId);
  if (a.contactId && !(await tx.query('SELECT 1 FROM partner_contact WHERE id = $1 AND partner_id = $2', [a.contactId, partnerId])).rowCount) throw new AppError('invalid', 'Liên hệ không thuộc đối tác', { field: 'contactId' });
  const first = !(await tx.query('SELECT 1 FROM partner_address WHERE partner_id = $1 AND kind = $2 AND active', [partnerId, a.kind])).rowCount;
  const isDefault = a.isDefault || first;
  if (isDefault) await tx.query('UPDATE partner_address SET is_default = false, version = version + 1, updated_at = now(), updated_by = $3 WHERE partner_id = $1 AND kind = $2 AND is_default', [partnerId, a.kind, ctx.userId]);
  const r = await tx.query(
    `INSERT INTO partner_address (tenant_id, partner_id, kind, label, line, ward, district, province, country, contact_id, is_default, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12) RETURNING *`,
    [ctx.tenantId, partnerId, a.kind, a.label, a.line, a.ward, a.district, a.province, a.country, a.contactId ?? null, isDefault, ctx.userId],
  );
  await syncMainAddress(tx, partnerId);
  await audit(tx, ctx, 'master', 'partner.address.added', p.code, { kind: a.kind });
  return r.rows[0];
}
export async function updateAddress(tx: Tx, ctx: Ctx, partnerId: string, id: string, input: z.input<typeof AddressPatch>) {
  needMaster(ctx, true);
  const v = AddressPatch.parse(input);
  const p = await ownPartner(tx, partnerId);
  const a = await ownChild<Record<string, unknown> & { version: number }>(tx, 'partner_address', id, partnerId, 'Địa chỉ');
  checkVersion(a, v.version);
  const active = v.active ?? (a.active as boolean);
  const isDefault = active && (v.isDefault ?? (a.is_default as boolean));
  if (isDefault && !a.is_default) await tx.query('UPDATE partner_address SET is_default = false, version = version + 1, updated_at = now(), updated_by = $3 WHERE partner_id = $1 AND kind = $2 AND is_default', [partnerId, a.kind, ctx.userId]);
  const pick = <T>(x: T | undefined, cur: unknown) => (x === undefined ? cur : x);
  const r = await tx.query(
    `UPDATE partner_address SET label = $2, line = $3, ward = $4, district = $5, province = $6, country = $7, contact_id = $8, is_default = $9, active = $10,
       version = version + 1, updated_at = now(), updated_by = $11 WHERE id = $1 RETURNING *`,
    [id, pick(v.label, a.label), pick(v.line, a.line), pick(v.ward, a.ward), pick(v.district, a.district), pick(v.province, a.province), pick(v.country, a.country), pick(v.contactId, a.contact_id) ?? null, isDefault, active, ctx.userId],
  );
  await syncMainAddress(tx, partnerId);
  await audit(tx, ctx, 'master', 'partner.address.updated', p.code, { kind: a.kind });
  return r.rows[0];
}
/** `partner.address` (dạng cũ, giao diện và hoá đơn điện tử đọc) = địa chỉ xuất hoá đơn mặc định, nếu chưa có thì địa chỉ văn phòng mặc định */
async function syncMainAddress(tx: Tx, partnerId: string) {
  const a = (await tx.query(`SELECT line, ward, district, province FROM partner_address WHERE partner_id = $1 AND is_default AND kind IN ('billing', 'office') ORDER BY (kind = 'billing') DESC LIMIT 1`, [partnerId])).rows[0];
  if (a) await tx.query('UPDATE partner SET address = $2, version = version + 1, updated_at = now() WHERE id = $1', [partnerId, JSON.stringify({ line: a.line, ward: a.ward, district: a.district, province: a.province })]);
}

// ── tài khoản ngân hàng ──
export async function addBankAccount(tx: Tx, ctx: Ctx, partnerId: string, input: z.input<typeof BankIn>) {
  needMaster(ctx, true);
  const b = BankIn.parse(input);
  const p = await ownPartner(tx, partnerId);
  const first = !(await tx.query('SELECT 1 FROM partner_bank_account WHERE partner_id = $1 AND currency = $2 AND active', [partnerId, b.currency])).rowCount;
  const isDefault = b.isDefault || first;
  if (isDefault) await tx.query('UPDATE partner_bank_account SET is_default = false, version = version + 1, updated_at = now(), updated_by = $3 WHERE partner_id = $1 AND currency = $2 AND is_default', [partnerId, b.currency, ctx.userId]);
  const r = await tx.query(
    `INSERT INTO partner_bank_account (tenant_id, partner_id, bank_name, account_no, account_name, branch, currency, is_default, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9) RETURNING *`,
    [ctx.tenantId, partnerId, b.bankName, b.accountNo, b.accountName, b.branch, b.currency, isDefault, ctx.userId],
  );
  await audit(tx, ctx, 'master', 'partner.bank.added', p.code, { bank: b.bankName });
  return r.rows[0];
}
export async function updateBankAccount(tx: Tx, ctx: Ctx, partnerId: string, id: string, input: z.input<typeof BankPatch>) {
  needMaster(ctx, true);
  const v = BankPatch.parse(input);
  const p = await ownPartner(tx, partnerId);
  const a = await ownChild<Record<string, unknown> & { version: number }>(tx, 'partner_bank_account', id, partnerId, 'Tài khoản');
  checkVersion(a, v.version);
  const currency = v.currency ?? (a.currency as string);
  const active = v.active ?? (a.active as boolean);
  const isDefault = active && (v.isDefault ?? (a.is_default as boolean));
  if (isDefault && (!a.is_default || currency !== a.currency)) await tx.query('UPDATE partner_bank_account SET is_default = false, version = version + 1, updated_at = now(), updated_by = $3 WHERE partner_id = $1 AND currency = $2 AND is_default AND id <> $4', [partnerId, currency, ctx.userId, id]);
  const pick = <T>(x: T | undefined, cur: unknown) => (x === undefined ? cur : x);
  const r = await tx.query(
    `UPDATE partner_bank_account SET account_name = $2, branch = $3, currency = $4, is_default = $5, active = $6, version = version + 1, updated_at = now(), updated_by = $7 WHERE id = $1 RETURNING *`,
    [id, pick(v.accountName, a.account_name), pick(v.branch, a.branch), currency, isDefault, active, ctx.userId],
  );
  await audit(tx, ctx, 'master', 'partner.bank.updated', p.code, { bank: a.bank_name });
  return r.rows[0];
}

/** Chụp thông tin người mua lúc phát hành hoá đơn (invoice_party, chỉ thêm): tên, MST, địa chỉ xuất hoá đơn, email, liên hệ */
export async function snapshotBuyer(tx: Tx, ctx: Ctx, invoiceId: string, partnerId: string, contactName: string) {
  const p = (await tx.query('SELECT name, tax_code, email, address FROM partner WHERE id = $1', [partnerId])).rows[0];
  const addr = (await tx.query(`SELECT line, ward, district, province, country FROM partner_address WHERE partner_id = $1 AND kind = 'billing' AND is_default`, [partnerId])).rows[0];
  const contact = contactName
    ? { name: contactName }
    : (await tx.query('SELECT name, email, phone FROM partner_contact WHERE partner_id = $1 AND is_primary', [partnerId])).rows[0] ?? null;
  const buyer = { name: p.name, tax_code: p.tax_code, email: contact?.email ?? p.email, address: addr ?? p.address, contact };
  await tx.query('INSERT INTO invoice_party (tenant_id, invoice_id, buyer) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [ctx.tenantId, invoiceId, JSON.stringify(buyer)]);
}
