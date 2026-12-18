// Dữ liệu mẫu cho môi trường dev, sandbox và test: hai tenant (để kiểm cách ly), người dùng theo vai trò, khách hàng, sản phẩm,
// đánh số chứng từ giống frontend. npm run seed chạy trên DATABASE_URL (xoá dữ liệu nghiệp vụ cũ của hai tenant này).
import { fileURLToPath } from 'node:url';
import { type Db, createPool, migrate } from './db';

export const DEMO = {
  tenants: [
    { code: 'anphu', name: 'Công ty CP An Phú', currency: 'VND' },
    { code: 'minhlong', name: 'Công ty TNHH Minh Long', currency: 'VND' },
  ],
  // mã người dùng → vai trò theo module
  users: [
    { code: 'u-owner', name: 'Nguyễn Văn An', access: { admin: 'admin', sales: 'admin', finance: 'admin', inventory: 'admin', procurement: 'admin', assets: 'admin', crm: 'admin', hr: 'admin', projects: 'admin', docs: 'admin' } },
    { code: 'u-sales', name: 'Trần Thị Bình', access: { sales: 'member', finance: 'viewer', inventory: 'member', procurement: 'member', assets: 'member' } },
    { code: 'u-acct', name: 'Lê Văn Cường', access: { sales: 'viewer', finance: 'manager', procurement: 'manager', assets: 'manager' } },
    { code: 'u-cashier', name: 'Phạm Thị Dung', access: { finance: 'member' } },
    { code: 'u-team', name: 'Đỗ Thanh Hà', access: { crm: 'member', hr: 'member', projects: 'member', docs: 'member' } },
    { code: 'u-guest', name: 'Bùi Quốc Khánh', access: { crm: 'viewer', hr: 'viewer', projects: 'viewer', docs: 'viewer' } },
    { code: 'u-view', name: 'Hoàng Minh Đức', access: { sales: 'viewer', finance: 'viewer', inventory: 'viewer', procurement: 'viewer' } },
  ],
  partners: [
    { code: 'KH-0001', name: 'Công ty TNHH Thương mại Hưng Thịnh', taxCode: '0312345678', province: 'TP. Hồ Chí Minh', term: 30, email: 'ketoan@hungthinh.vn' },
    { code: 'KH-0002', name: 'Công ty CP Xây dựng Đông Á', taxCode: '0109876543', province: 'Hà Nội', term: 15, email: 'finance@donga.vn' },
    { code: 'KH-0003', name: 'Anh Lê Quốc Huy', taxCode: null, province: 'Đà Nẵng', term: 0, email: null },
  ],
  products: [
    { code: 'SP-001', name: 'Phần mềm ERP bản quyền năm', unit: 'Gói', price: 36000000, vat: 'exempt' },
    { code: 'SP-002', name: 'Triển khai và đào tạo', unit: 'Giờ', price: 650000, vat: '8' },
    { code: 'SP-003', name: 'Máy chủ Dell PowerEdge', unit: 'Chiếc', price: 89500000, vat: '10' },
  ],
  sequences: [
    ['order', 'DH-{YYYY}-'],
    ['delivery', 'GH-{YYYY}-'],
    ['stock_move', 'PK-{YYYY}-'],
    ['purchase_order', 'DM-{YYYY}-'],
    ['goods_receipt', 'NH-{YYYY}-'],
    ['vendor_bill', 'HM-{YYYY}-'],
    ['vendor_payment', 'PC-{YYYY}-'],
    ['invoice', 'HD-{YYYY}-'],
    ['receipt', 'PT-{YYYY}-'],
    ['sales_return', 'TH-{YYYY}-'],
    ['purchase_return', 'TM-{YYYY}-'],
    ['asset_maintenance', 'BT-{YYYY}-'],
    ['asset_subscription', 'TB-{YYYY}-'],
    ['sales_contract', 'HDB-{YYYY}-'],
    ['service_ticket', 'TK-{YYYY}-'],
  ],
} as const;

const BUSINESS_TABLES = ['service_ticket_comment', 'service_ticket', 'sales_contract_billing', 'sales_contract_line', 'sales_contract', 'asset_subscription_term', 'asset_subscription', 'asset_maintenance', 'purchase_return_line', 'purchase_return', 'sales_return_line', 'sales_return', 'asset_acquisition', 'asset_disposal', 'asset_run_line', 'asset_run', 'fixed_asset', 'asset_category', 'vendor_payment', 'vendor_bill_line', 'vendor_bill', 'goods_receipt_line', 'goods_receipt', 'purchase_order_line', 'purchase_order', 'stock_period_close', 'stock_balance', 'stock_ledger', 'stock_move_line', 'stock_move', 'warehouse', 'price_list_item', 'price_list', 'uom_conversion', 'partner_group', 'product_category', 'invoice_party', 'partner_bank_account', 'partner_address', 'partner_contact', 'reconciliation', 'bank_statement_line', 'bank_statement', 'bank_account', 'import_row_map', 'import_row', 'import_batch', 'einvoice_error_notice_line', 'einvoice_error_notice', 'einvoice_submission', 'einvoice_field_map', 'einvoice_config', 'invoice_credit', 'pos_session', 'journal_draft', 'journal_line', 'journal_entry', 'fx_revaluation', 'gl_export_batch', 'gl_export_profile', 'analytic_value', 'analytic_dimension', 'gl_account', 'custom_field_def', 'business_settings', 'branch', 'legal_entity', 'fiscal_period', 'fiscal_year', 'receipt', 'invoice_queue', 'invoice_line', 'invoice', 'delivery_line', 'delivery', 'sales_order_line', 'sales_order', 'processed_event', 'event_outbox', 'idempotency', 'audit_log', 'doc_sequence', 'doc_sequence_setting', 'product', 'partner', 'user_module_role', 'user_department', 'approval_delegation', 'approval_step', 'approval_rule', 'department', 'auth_token', 'auth_session', 'app_user', 'tenant'];

/** Xoá rồi nạp lại dữ liệu mẫu (chạy với quyền chủ CSDL, ngoài RLS). Trả về id theo mã. */
export async function seedDemo(db: Db) {
  // TRUNCATE … CASCADE theo khoá ngoại tới tenant cũng xoá danh mục chung (thuế suất, tỷ giá ngân hàng, vai trò có sẵn): giữ lại rồi nạp lại
  const shared = ['fx_rate_fetch', 'fx_rate', 'tax_rate', 'role', 'role_permission', 'gl_posting_rule'];
  await db.query(`BEGIN;
    ${shared.map((t) => `CREATE TEMP TABLE keep_${t} ON COMMIT DROP AS SELECT * FROM ${t}${t === 'fx_rate_fetch' ? '' : ' WHERE tenant_id IS NULL'};`).join('\n')}
    TRUNCATE ${BUSINESS_TABLES.join(', ')}, ${shared.join(', ')} RESTART IDENTITY CASCADE;
    ${shared.map((t) => `INSERT INTO ${t} SELECT * FROM keep_${t};${['fx_rate_fetch', 'fx_rate', 'tax_rate'].includes(t) ? ` SELECT setval(pg_get_serial_sequence('${t}', 'id'), coalesce((SELECT max(id) FROM ${t}), 0) + 1, false);` : ''}`).join('\n')}
    COMMIT;`);
  const ids: Record<string, { id: string; users: Record<string, string>; partners: Record<string, string>; products: Record<string, string> }> = {};
  for (const t of DEMO.tenants) {
    // tenant + pháp nhân mặc định + trụ sở + cờ nghiệp vụ + năm tài chính dương lịch 2026 (12 kỳ tháng đang mở), một giao dịch
    const tenantId = (await db.query("SELECT create_tenant($1, $2, '2026-01-01', $3) AS id", [t.code, t.name, t.currency])).rows[0].id;
    const x = { id: tenantId, users: {} as Record<string, string>, partners: {} as Record<string, string>, products: {} as Record<string, string> };
    for (const u of DEMO.users) {
      const uid = (await db.query('INSERT INTO app_user (tenant_id, code, name) VALUES ($1, $2, $3) RETURNING id', [tenantId, u.code, u.name])).rows[0].id;
      x.users[u.code] = uid;
      for (const [m, role] of Object.entries(u.access)) await db.query('SELECT grant_module_level($1, $2, $3, $4)', [tenantId, uid, m, role]);
    }
    for (const p of DEMO.partners) {
      x.partners[p.code] = (await db.query('INSERT INTO partner (tenant_id, code, name, tax_code, address, email, payment_term_days) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id', [tenantId, p.code, p.name, p.taxCode, JSON.stringify({ province: p.province }), p.email, p.term])).rows[0].id;
    }
    for (const p of DEMO.products) {
      x.products[p.code] = (await db.query('INSERT INTO product (tenant_id, code, name, unit, unit_price, vat_code) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id', [tenantId, p.code, p.name, p.unit, p.price, p.vat])).rows[0].id;
    }
    for (const [key, prefix] of DEMO.sequences) await db.query('INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) VALUES ($1, $2, $3, 4)', [tenantId, key, prefix]);
    ids[t.code] = x;
  }
  // dữ liệu demo đăng nhập bằng mã (x-tenant, x-user); CSDL không chạy seed thì tắt
  await db.query("UPDATE system_setting SET value = 'true', updated_at = now() WHERE key = 'dev_login'");
  return ids;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = createPool();
  await migrate(db);
  // seedDemo TRUNCATE toàn bộ dữ liệu nghiệp vụ: không chạy trên CSDL đã có tenant thật
  const real = (await db.query("SELECT code FROM tenant WHERE code NOT IN ('anphu', 'minhlong', 'vvs')")).rows.map((r) => r.code);
  if (real.length && process.env.ERP_SEED_FORCE !== '1') {
    console.error(`Từ chối nạp dữ liệu mẫu: CSDL có tenant ngoài bộ demo (${real.join(', ')}); seed sẽ xoá sạch. Đặt ERP_SEED_FORCE=1 nếu cố ý.`);
    process.exit(1);
  }
  const ids = await seedDemo(db);
  // dữ liệu nghiệp vụ demo: tenant vvs khớp giao diện (adapter http) + vài tháng mua bán cho anphu/minhlong
  const { seedPartnerDetails, seedProductCatalog, seedPurchasingAssets, seedStock, seedVietnam, seedVvs } = await import('./seed-demo');
  const vvs = await seedVvs(db);
  const { seedRecordsVvs, seedRecordsVietnam } = await import('./seed-records');
  console.log('Dữ liệu CRM/Nhân sự/Dự án/Tài liệu (vvs):', await seedRecordsVvs(db, vvs.id, vvs.users));
  const vn = await seedVietnam(db, ids, process.env.ERP_TODAY || '2026-11-23');
  console.log('Dữ liệu CRM/Nhân sự/Dự án/Tài liệu (anphu):', await seedRecordsVietnam(db, ids.anphu.id, ids.anphu.users));
  const { seedOpsVietnam } = await import('./seed-records');
  console.log('Dữ liệu 8 phân hệ vận hành (anphu):', await seedOpsVietnam(db, ids.anphu.id, ids.anphu.users));
  await seedPartnerDetails(db);
  await seedProductCatalog(db);
  await seedStock(db);
  await seedPurchasingAssets(db);
  const { seedFull } = await import('./seed-full');
  console.log('Dữ liệu đầy đủ (anphu):', await seedFull(db));
  // Đăng nhập thật cho mọi người dùng demo (app mobile, giao diện): chung một mật khẩu demo, đổi ngay khi dùng thật
  const { hashPassword } = await import('./modules/auth/service');
  const { DEMO_PASSWORD } = await import('./seed-demo');
  await db.query('UPDATE app_user SET password_hash = $1, password_changed_at = now() WHERE password_hash IS NULL', [await hashPassword(DEMO_PASSWORD)]);
  console.log(`Đã nạp tenant demo: ${[...Object.keys(ids), 'vvs'].join(', ')}`, vn);
  await db.end();
}
