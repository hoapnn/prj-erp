// API REST /api/v1 (Fastify). Hành động nghiệp vụ là endpoint động từ; client không tự đặt trạng thái (DB Plan v2, mục 3.3).
import * as evlog from './platform/eventlog-api';
import { registerEventLog } from './platform/eventlog-hook';
import type { EventLogger } from './platform/eventlog';
import { createHash } from 'node:crypto';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { type Ctx, type Db, type Tx, inTenant, todayVN } from './db';
import { AppError, fromPg } from './errors';
import * as auth from './modules/auth/service';
import * as assets from './modules/assets/service';
import * as accounting from './modules/finance/accounting';
import * as bank from './modules/finance/bank';
import * as einvoice from './modules/finance/einvoice';
import * as importer from './modules/finance/importer';
import * as finance from './modules/finance/service';
import * as tax from './modules/finance/tax';
import * as vatdata from './modules/finance/vatdata';
import * as treasury from './modules/finance/treasury';
import * as salesReturns from './modules/sales/returns';
import * as approvals from './modules/finance/approvals';
import { createMockAdapter } from '../../src/platform/einvoice/index.js';
import * as partner from './modules/master/partner';
import * as product from './modules/master/product';
import * as purchasing from './modules/purchasing/service';
import * as tickets from './modules/sales/tickets';
import * as contracts from './modules/sales/contracts';
import * as maintenance from './modules/assets/maintenance';
import * as subscription from './modules/assets/subscription';
import * as purchaseReturns from './modules/purchasing/returns';
import * as stock from './modules/inventory/stock';
import * as sales from './modules/sales/service';
import * as records from './platform/records';
import * as crm from './modules/crm';
import { modRoutes } from './modules/mods';
import * as productionLedger from './modules/finance/production';
import * as hr from './modules/hr';
import * as projects from './modules/projects';
import * as docs from './modules/docs';

export interface AppOptions {
  db: Db;
  /** 'dev': header x-tenant, x-user (mã) hoặc Bearer. 'session': chỉ Bearer (đăng nhập thật, migration 0021). */
  auth?: 'dev' | 'session';
  /** Ngày nghiệp vụ cố định (demo, test); bỏ trống là hôm nay theo giờ Việt Nam */
  today?: string;
  /** Nguồn giao diện được gọi API từ trình duyệt (CORS, chỉ dev/demo): danh sách, '*' hoặc 'null' cho file:// */
  corsOrigins?: string[];
  /** Ghi nhật ký sự kiện (event_log). Bỏ trống = không ghi (test cũ, công cụ). */
  eventLog?: EventLogger;
}

declare module 'fastify' {
  interface FastifyRequest {
    ctx: Ctx;
  }
}

const PUBLIC_AUTH = new Set(['/api/v1/auth/login', '/api/v1/auth/forgot', '/api/v1/auth/reset', '/api/v1/auth/sso', '/api/v1/auth/refresh']);

export function buildApp({ db, auth: auth_ = 'dev', today, corsOrigins = [], eventLog }: AppOptions) {
  const app = Fastify({ logger: false });
  if (eventLog) registerEventLog(app, eventLog);

  // CORS cho giao diện chạy ở nguồn khác (vite dev, bản dựng mở bằng file://). Production đặt giao diện cùng nguồn.
  if (corsOrigins.length) {
    app.addHook('onRequest', async (req, reply) => {
      const origin = req.headers.origin;
      if (!origin || !(corsOrigins.includes('*') || corsOrigins.includes(origin))) return;
      reply.header('access-control-allow-origin', origin).header('vary', 'origin')
        .header('access-control-allow-headers', 'content-type, idempotency-key, x-tenant, x-user, authorization')
        .header('access-control-allow-methods', 'GET, POST, PATCH, DELETE, OPTIONS')
        .header('access-control-expose-headers', 'idempotent-replay');
      if (req.method === 'OPTIONS') return reply.status(204).send();
    });
  }

  app.decorateRequest('ctx', null as unknown as Ctx);
  app.addHook('onRequest', async (req) => {
    const path = req.url.split('?')[0];
    if (req.method === 'OPTIONS' || !path.startsWith('/api/v1/') || path === '/api/v1/health' || PUBLIC_AUTH.has(path)) return;
    const bearer = /^Bearer (.+)$/i.exec(String(req.headers.authorization ?? ''))?.[1];
    if (bearer) {
      const s = await auth.resolveBearer(db, bearer);
      if (!s) throw new AppError('unauthorized', 'Phiên đăng nhập đã hết hạn hoặc bị thu hồi', { reason: 'session' });
      req.ctx = { tenantId: s.tenant_id, userId: s.user_id, sessionId: s.session_id, access: s.access, perms: s.perms, scopes: s.scopes, today: today || todayVN() };
      return;
    }
    if (auth_ !== 'dev') throw new AppError('unauthorized', 'Cần đăng nhập', { reason: 'session' });
    const t = req.headers['x-tenant'];
    const u = req.headers['x-user'];
    if (typeof t !== 'string' || typeof u !== 'string') throw new AppError('unauthorized', 'Thiếu x-tenant hoặc x-user');
    const c = await db.connect();
    try {
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE erp_app');
      const s = (await c.query('SELECT * FROM resolve_session($1, $2)', [t, u])).rows[0];
      await c.query('COMMIT');
      if (!s) throw new AppError('unauthorized', 'Không tìm thấy người dùng hoặc tài khoản đang khoá');
      req.ctx = { tenantId: s.tenant_id, userId: s.user_id, access: s.access, perms: s.perms, scopes: s.scopes, today: today || todayVN() };
    } catch (e) {
      // không trả kết nối đang ở giao dịch lỗi về pool
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  });

  app.setErrorHandler((err, req, reply) => {
    (req as unknown as { errInfo?: unknown }).errInfo = { name: (err as Error).name, message: (err as Error).message, stack: ((err as Error).stack ?? '').split('\n').slice(0, 6).join('\n') };
    const e = err instanceof AppError ? err : err instanceof ZodError ? new AppError('invalid', 'Dữ liệu không hợp lệ', err.issues.map((i) => ({ field: i.path.join('.'), code: i.code, message: i.message }))) : fromPg(err);
    if (e) return reply.status(e.status).send({ code: e.code, message: e.message, details: e.details ?? null });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.status(status).send({ code: 'invalid', message: (err as Error).message, details: null });
    if (process.env.ERP_DEBUG) console.error(err);
    reply.status(500).send({ code: 'internal', message: 'Lỗi máy chủ', details: null });
  });

  const run = <T>(req: FastifyRequest, fn: (tx: Tx, ctx: Ctx) => Promise<T>) => inTenant(db, req.ctx, (tx) => fn(tx, req.ctx));

  /** POST tạo chứng từ: Idempotency-Key bắt buộc; gửi lại cùng khoá trả đúng kết quả lần đầu */
  async function once(req: FastifyRequest, reply: FastifyReply, fn: (tx: Tx, ctx: Ctx) => Promise<unknown>, status = 201) {
    const key = req.headers['idempotency-key'];
    if (typeof key !== 'string' || key.length < 8 || key.length > 200) throw new AppError('idempotency_required', 'Cần header Idempotency-Key (8–200 ký tự)');
    // đường dẫn thật (có id), không phải mẫu route: cùng khoá cho hai đơn khác nhau là lỗi của client, không trả nhầm kết quả
    const route = `${req.method} ${req.url.split('?')[0]}`;
    // băm nội dung: cùng khoá mà khác nội dung (hoặc khác người gửi) là lỗi của client, không trả kết quả cũ (0011, Report P1)
    const hash = createHash('sha256').update(JSON.stringify(req.body ?? null)).digest('hex');
    const replay = async () => {
      const r = await run(req, async (tx) => (await tx.query('SELECT route, status, response, user_id, request_hash FROM idempotency WHERE key = $1 AND expires_at > now()', [key])).rows[0]);
      if (r && r.route !== route) throw new AppError('conflict', 'Idempotency-Key đã dùng cho thao tác khác');
      if (r && ((r.user_id && r.user_id !== req.ctx.userId) || (r.request_hash && r.request_hash !== hash))) throw new AppError('conflict', 'Idempotency-Key đã dùng với nội dung hoặc người gửi khác');
      return r;
    };
    const prior = await replay();
    if (prior) return reply.status(prior.status).header('idempotent-replay', 'true').send(prior.response);
    try {
      const out = await run(req, async (tx, ctx) => {
        const res = await fn(tx, ctx);
        // khoá cũ đã hết hạn thì dùng lại được
        await tx.query('DELETE FROM idempotency WHERE key = $1 AND expires_at <= now()', [key]);
        await tx.query('INSERT INTO idempotency (tenant_id, key, route, status, response, user_id, request_hash) VALUES ($1, $2, $3, $4, $5, $6, $7)', [ctx.tenantId, key, route, status, JSON.stringify(res), ctx.userId, hash]);
        return res;
      });
      return reply.status(status).send(out);
    } catch (e) {
      // hai yêu cầu cùng khoá chạy song song: yêu cầu sau trả kết quả của yêu cầu trước
      if ((e as { code?: string; constraint?: string }).constraint === 'idempotency_pkey') {
        const again = await replay();
        if (again) return reply.status(again.status).header('idempotent-replay', 'true').send(again.response);
      }
      throw e;
    }
  }

  /** Đơn theo uuid hoặc theo mã client (external_ref) mà giao diện đang giữ */
  const orderIdOf = async (tx: Tx, ref: string) => (/^[0-9a-f-]{36}$/i.test(ref) ? ref : ((await tx.query('SELECT id FROM sales_order WHERE external_ref = $1', [ref])).rows[0]?.id ?? ref));
  type P = { Params: { id: string }; Body: Record<string, unknown>; Querystring: Record<string, string> };
  const version = (b: Record<string, unknown> | undefined) => (typeof b?.version === 'number' ? b.version : undefined);

  app.get('/api/v1/health', async () => ({ ok: true }));
  app.get('/api/v1/me', async (req) => req.ctx);
  // Danh mục mã ↔ id cho giao diện (adapter http): người dùng, khách hàng, sản phẩm của tenant
  app.get('/api/v1/refs', (req) => run(req, async (tx) => ({
    users: (await tx.query('SELECT id, code, name FROM app_user ORDER BY code')).rows,
    partners: (await tx.query('SELECT id, code, name, payment_term_days, external_ref FROM partner ORDER BY code')).rows,
    products: (await tx.query('SELECT id, code, name, unit, unit_price, vat_code, external_ref FROM product ORDER BY code')).rows,
  })));
  // Danh mục đối tác (0013): hồ sơ, người liên hệ, địa chỉ, tài khoản ngân hàng. POST /partners gửi lại cùng mã trả bản đã có (200)
  app.get<P>('/api/v1/partners', (req) => run(req, (tx, ctx) => partner.listPartners(tx, ctx, { q: req.query.q, role: req.query.role, active: req.query.active === undefined ? undefined : req.query.active === 'true', limit: Number(req.query.limit) || undefined })));
  app.post<P>('/api/v1/partners', (req, reply) => run(req, async (tx, ctx) => {
    const r = await partner.createPartner(tx, ctx, req.body as never);
    reply.status(r.created ? 201 : 200);
    return r.partner;
  }));
  app.get<P>('/api/v1/partners/:id', (req) => run(req, (tx, ctx) => partner.getPartner(tx, ctx, req.params.id)));
  app.patch<P>('/api/v1/partners/:id', (req) => run(req, (tx, ctx) => partner.updatePartner(tx, ctx, req.params.id, req.body as never)));
  type PC = { Params: { id: string; cid: string }; Body: Record<string, unknown> };
  app.post<PC>('/api/v1/partners/:id/contacts', (req, reply) => run(req, async (tx, ctx) => (reply.status(201), partner.addContact(tx, ctx, req.params.id, req.body as never))));
  app.patch<PC>('/api/v1/partners/:id/contacts/:cid', (req) => run(req, (tx, ctx) => partner.updateContact(tx, ctx, req.params.id, req.params.cid, req.body as never)));
  app.post<PC>('/api/v1/partners/:id/addresses', (req, reply) => run(req, async (tx, ctx) => (reply.status(201), partner.addAddress(tx, ctx, req.params.id, req.body as never))));
  app.patch<PC>('/api/v1/partners/:id/addresses/:cid', (req) => run(req, (tx, ctx) => partner.updateAddress(tx, ctx, req.params.id, req.params.cid, req.body as never)));
  app.post<PC>('/api/v1/partners/:id/bank-accounts', (req, reply) => run(req, async (tx, ctx) => (reply.status(201), partner.addBankAccount(tx, ctx, req.params.id, req.body as never))));
  app.patch<PC>('/api/v1/partners/:id/bank-accounts/:cid', (req) => run(req, (tx, ctx) => partner.updateBankAccount(tx, ctx, req.params.id, req.params.cid, req.body as never)));
  app.patch<P>('/api/v1/partners/:id/pricing', (req) => run(req, (tx, ctx) => product.assignPartner(tx, ctx, req.params.id, req.body as never)));

  // Danh mục hàng hoá (0014): hàng, nhóm hàng, quy đổi đơn vị, nhóm đối tác, bảng giá, chọn giá
  app.get<P>('/api/v1/products', (req) => run(req, (tx, ctx) => product.listProducts(tx, ctx, { q: req.query.q, categoryId: req.query.categoryId, kind: req.query.kind, active: req.query.active === undefined ? undefined : req.query.active === 'true', sellable: req.query.sellable === undefined ? undefined : req.query.sellable === 'true', limit: Number(req.query.limit) || undefined })));
  app.post<P>('/api/v1/products', (req, reply) => run(req, async (tx, ctx) => {
    const r = await product.createProduct(tx, ctx, req.body as never);
    reply.status(r.created ? 201 : 200);
    return r.product;
  }));
  app.get<P>('/api/v1/products/:id', (req) => run(req, (tx, ctx) => product.getProduct(tx, ctx, req.params.id)));
  app.patch<P>('/api/v1/products/:id', (req) => run(req, (tx, ctx) => product.updateProduct(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/products/:id/uoms', (req, reply) => run(req, async (tx, ctx) => (reply.status(201), product.addUom(tx, ctx, req.params.id, req.body as never))));
  app.patch<PC>('/api/v1/products/:id/uoms/:cid', (req) => run(req, (tx, ctx) => product.updateUom(tx, ctx, req.params.id, req.params.cid, req.body as never)));
  app.get<P>('/api/v1/product-categories', (req) => run(req, (tx, ctx) => product.listCategories(tx, ctx)));
  app.post<P>('/api/v1/product-categories', (req, reply) => run(req, async (tx, ctx) => (reply.status(201), product.createCategory(tx, ctx, req.body as never))));
  app.patch<P>('/api/v1/product-categories/:id', (req) => run(req, (tx, ctx) => product.updateCategory(tx, ctx, req.params.id, req.body as never)));
  app.get<P>('/api/v1/partner-groups', (req) => run(req, (tx, ctx) => product.listGroups(tx, ctx)));
  app.post<P>('/api/v1/partner-groups', (req, reply) => run(req, async (tx, ctx) => (reply.status(201), product.createGroup(tx, ctx, req.body as never))));
  app.patch<P>('/api/v1/partner-groups/:id', (req) => run(req, (tx, ctx) => product.updateGroup(tx, ctx, req.params.id, req.body as never)));
  app.get<P>('/api/v1/price-lists', (req) => run(req, (tx, ctx) => product.listPriceLists(tx, ctx)));
  app.post<P>('/api/v1/price-lists', (req, reply) => run(req, async (tx, ctx) => (reply.status(201), product.createPriceList(tx, ctx, req.body as never))));
  app.get<P>('/api/v1/price-lists/:id', (req) => run(req, (tx, ctx) => product.getPriceList(tx, ctx, req.params.id)));
  app.patch<P>('/api/v1/price-lists/:id', (req) => run(req, (tx, ctx) => product.updatePriceList(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/price-lists/:id/items', (req, reply) => run(req, async (tx, ctx) => (reply.status(201), product.addPriceItem(tx, ctx, req.params.id, req.body as never))));
  app.patch<PC>('/api/v1/price-lists/:id/items/:cid', (req) => run(req, (tx, ctx) => product.updatePriceItem(tx, ctx, req.params.id, req.params.cid, req.body as never)));
  // chọn giá: ?productId&partnerId&qty&currency&date
  app.get<P>('/api/v1/price', (req) => run(req, async (tx, ctx) => {
    const q = req.query;
    if (!q.productId) throw new AppError('invalid', 'Cần productId', { field: 'productId' });
    const cur = q.currency || (await tx.query('SELECT currency FROM tenant WHERE id = $1', [ctx.tenantId])).rows[0].currency;
    return product.priceFor(tx, ctx, { productId: q.productId, partnerId: q.partnerId, qty: Number(q.qty) || 1, currency: cur, date: q.date || ctx.today });
  }));

  // Bán hàng
  // Kho và tồn kho (0015)
  app.get<P>('/api/v1/warehouses', (req) => run(req, (tx, ctx) => stock.listWarehouses(tx, ctx)));
  app.post<P>('/api/v1/warehouses', (req, reply) => run(req, async (tx, ctx) => (reply.status(201), stock.createWarehouse(tx, ctx, req.body as never))));
  app.patch<P>('/api/v1/warehouses/:id', (req) => run(req, (tx, ctx) => stock.updateWarehouse(tx, ctx, req.params.id, req.body as never)));
  app.get<P>('/api/v1/stock/balances', (req) => run(req, (tx, ctx) => stock.listBalances(tx, ctx, { warehouseId: req.query.warehouseId, productId: req.query.productId })));
  app.get<P>('/api/v1/stock/card', (req) => run(req, (tx, ctx) => stock.stockCard(tx, ctx, req.query.productId ?? '', req.query.warehouseId)));
  app.get<P>('/api/v1/stock/moves', (req) => run(req, (tx, ctx) => stock.listMoves(tx, ctx, { kind: req.query.kind, warehouseId: req.query.warehouseId, productId: req.query.productId, from: req.query.from, to: req.query.to, limit: Number(req.query.limit) || undefined })));
  app.post<P>('/api/v1/stock/moves', (req, reply) => once(req, reply, async (tx, ctx) => stock.getMove(tx, ctx, (await stock.postMove(tx, ctx, req.body as never)).id)));
  app.get<P>('/api/v1/stock/moves/:id', (req) => run(req, (tx, ctx) => stock.getMove(tx, ctx, req.params.id)));
  // Tài sản cố định và công cụ (0019)
  app.get<P>('/api/v1/assets/categories', (req) => run(req, (tx, ctx) => assets.listCategories(tx, ctx)));
  app.post<P>('/api/v1/assets/categories', (req, reply) => once(req, reply, (tx, ctx) => assets.createCategory(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/assets/items', (req) => run(req, (tx, ctx) => assets.listAssets(tx, ctx, { status: req.query.status, kind: req.query.kind })));
  app.post<P>('/api/v1/assets/items', (req, reply) => once(req, reply, (tx, ctx) => assets.createAsset(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/assets/items/:id', (req) => run(req, (tx, ctx) => assets.getAsset(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/assets/items/:id/dispose', (req, reply) => once(req, reply, (tx, ctx) => assets.dispose(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/assets/items/:id/acquire', (req, reply) => once(req, reply, (tx, ctx) => assets.acquire(tx, ctx, req.params.id, req.body as never)));
  app.get<P>('/api/v1/assets/maintenance', (req) => run(req, (tx, ctx) => maintenance.listMaintenance(tx, ctx, { status: req.query.status, assetId: req.query.assetId, dueDays: req.query.dueDays === undefined ? undefined : Number(req.query.dueDays) })));
  app.post<P>('/api/v1/assets/maintenance', (req, reply) => once(req, reply, (tx, ctx) => maintenance.scheduleMaintenance(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/assets/maintenance/:id/start', (req, reply) => once(req, reply, (tx, ctx) => maintenance.startMaintenance(tx, ctx, req.params.id, ver(req))));
  app.post<P>('/api/v1/assets/maintenance/:id/complete', (req, reply) => once(req, reply, (tx, ctx) => maintenance.completeMaintenance(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/assets/maintenance/:id/cancel', (req, reply) => once(req, reply, (tx, ctx) => maintenance.cancelMaintenance(tx, ctx, req.params.id, ver(req))));
  app.get<P>('/api/v1/assets/subscriptions', (req) => run(req, (tx, ctx) => subscription.listSubscriptions(tx, ctx, { status: req.query.status, dueDays: req.query.dueDays === undefined ? undefined : Number(req.query.dueDays) })));
  app.post<P>('/api/v1/assets/subscriptions', (req, reply) => once(req, reply, (tx, ctx) => subscription.createSubscription(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/assets/subscriptions/renew-due', (req, reply) => once(req, reply, (tx, ctx) => subscription.renewDue(tx, ctx)));
  app.get<P>('/api/v1/assets/subscriptions/:id', (req) => run(req, (tx, ctx) => subscription.getSubscription(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/assets/subscriptions/:id/renew', (req, reply) => once(req, reply, (tx, ctx) => subscription.renewSubscription(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/assets/subscriptions/:id/cancel', (req, reply) => once(req, reply, (tx, ctx) => subscription.cancelSubscription(tx, ctx, req.params.id, req.body as never)));
  app.get<P>('/api/v1/assets/runs', (req) => run(req, (tx, ctx) => assets.listRuns(tx, ctx)));
  app.post<P>('/api/v1/assets/runs', (req, reply) => once(req, reply, (tx, ctx) => assets.runPeriod(tx, ctx, String((req.body as { period?: string } | undefined)?.period ?? ''))));
  // Mua hàng (0018)
  const ver = (req: { body?: unknown }) => (req.body as { version?: number } | undefined)?.version;
  app.get<P>('/api/v1/purchasing/orders', (req) => run(req, (tx, ctx) => purchasing.listOrders(tx, ctx, { status: req.query.status, partnerId: req.query.partnerId, limit: Number(req.query.limit) || undefined })));
  app.post<P>('/api/v1/purchasing/orders', (req, reply) => once(req, reply, (tx, ctx) => purchasing.createOrder(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/purchasing/orders/:id', (req) => run(req, (tx, ctx) => purchasing.getOrder(tx, ctx, req.params.id)));
  app.patch<P>('/api/v1/purchasing/orders/:id', (req) => run(req, (tx, ctx) => purchasing.updateOrder(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/purchasing/orders/:id/submit', (req, reply) => once(req, reply, (tx, ctx) => purchasing.submitOrder(tx, ctx, req.params.id, ver(req))));
  app.post<P>('/api/v1/purchasing/orders/:id/decide', (req, reply) => once(req, reply, (tx, ctx) => purchasing.decideOrder(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/purchasing/orders/:id/reopen', (req, reply) => once(req, reply, (tx, ctx) => purchasing.reopenOrder(tx, ctx, req.params.id, ver(req))));
  app.post<P>('/api/v1/purchasing/orders/:id/send', (req, reply) => once(req, reply, (tx, ctx) => purchasing.sendOrder(tx, ctx, req.params.id, ver(req))));
  app.post<P>('/api/v1/purchasing/orders/:id/cancel', (req, reply) => once(req, reply, (tx, ctx) => purchasing.cancelOrder(tx, ctx, req.params.id, ver(req))));
  app.post<P>('/api/v1/purchasing/orders/:id/receipts', (req, reply) => once(req, reply, (tx, ctx) => purchasing.receive(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/purchasing/orders/:id/bills', (req, reply) => once(req, reply, (tx, ctx) => purchasing.recordBill(tx, ctx, req.params.id, req.body as never)));
  app.get<P>('/api/v1/purchasing/bills', (req) => run(req, (tx, ctx) => purchasing.listBills(tx, ctx, { status: req.query.status, overdue: req.query.overdue === 'true' })));
  app.get<P>('/api/v1/purchasing/bills/:id', (req) => run(req, (tx, ctx) => purchasing.getBill(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/purchasing/bills/:id/payments', (req, reply) => once(req, reply, (tx, ctx) => purchasing.pay(tx, ctx, req.params.id, req.body as never)));
  app.get<P>('/api/v1/purchasing/returns', (req) => run(req, (tx, ctx) => purchaseReturns.listPurchaseReturns(tx, ctx, { billId: req.query.billId })));
  app.post<P>('/api/v1/purchasing/returns', (req, reply) => once(req, reply, (tx, ctx) => purchaseReturns.createPurchaseReturn(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/purchasing/returns/:id', (req) => run(req, (tx, ctx) => purchaseReturns.getPurchaseReturn(tx, ctx, req.params.id)));
  app.get<P>('/api/v1/purchasing/payables', (req) => run(req, (tx, ctx) => purchasing.payables(tx, ctx)));
  app.put<P>('/api/v1/purchasing/settings', (req) => run(req, (tx, ctx) => purchasing.setApprovalLimit(tx, ctx, Number((req.body as { approvalLimit?: number } | undefined)?.approvalLimit))));
  app.get<P>('/api/v1/stock/period-close', (req) => run(req, (tx, ctx) => stock.listPeriodCloses(tx, ctx)));
  app.post<P>('/api/v1/stock/period-close', (req, reply) => once(req, reply, (tx, ctx) => stock.closeCostPeriod(tx, ctx, String((req.body as { period?: string } | undefined)?.period ?? ''))));
  app.post<P>('/api/v1/stock/moves/:id/reverse', (req, reply) => once(req, reply, (tx, ctx) => stock.reverseMove(tx, ctx, req.params.id, String((req.body as { reason?: string } | undefined)?.reason ?? ''))));

  app.get<P>('/api/v1/sales/orders', (req) => run(req, (tx, ctx) => sales.listOrders(tx, ctx, { status: req.query.status, limit: Number(req.query.limit) || undefined, cursor: req.query.cursor, full: req.query.full === '1' })));
  app.post<P>('/api/v1/sales/orders', (req, reply) => once(req, reply, (tx, ctx) => sales.createOrder(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/sales/orders/:id', (req) => run(req, (tx, ctx) => sales.getOrder(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/sales/orders/:id/confirm', (req) => run(req, (tx, ctx) => sales.confirmOrder(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/sales/orders/:id/cancel', (req) => run(req, (tx, ctx) => sales.cancelOrder(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/sales/orders/:id/deliveries', (req, reply) => once(req, reply, (tx, ctx) => sales.deliver(tx, ctx, req.params.id, req.body as never)));
  // 0012: sửa/xoá đơn nháp, khách xác nhận đã nhận phiếu giao
  app.patch<P>('/api/v1/sales/orders/:id', (req) => run(req, (tx, ctx) => sales.updateOrder(tx, ctx, req.params.id, req.body as never)));
  app.delete<P>('/api/v1/sales/orders/:id', (req) => run(req, (tx, ctx) => sales.deleteOrder(tx, ctx, req.params.id, Number(req.query.version) || undefined)));
  app.post<{ Params: { id: string; dv: string }; Body: Record<string, unknown> }>('/api/v1/sales/orders/:id/deliveries/:dv/confirm', (req) =>
    run(req, (tx, ctx) => sales.confirmDelivery(tx, ctx, req.params.id, req.params.dv, (req.body ?? {}) as never)));

  // Tài chính
  app.get('/api/v1/finance/invoice-queue', (req) => run(req, (tx, ctx) => finance.listQueue(tx, ctx)));
  app.get<P>('/api/v1/finance/invoices', (req) => run(req, (tx, ctx) => finance.listInvoices(tx, ctx, { status: req.query.status, overdue: req.query.overdue === 'true', partnerId: req.query.partnerId, full: req.query.full === '1' })));
  // có orderId: hoá đơn từ đơn bán; không có: hoá đơn lập tay (0012)
  app.post<P>('/api/v1/finance/invoices', (req, reply) => once(req, reply, async (tx, ctx) => (req.body?.orderId !== undefined
    ? finance.invoiceFromOrder(tx, ctx, await orderIdOf(tx, String(req.body.orderId || '')), { externalRef: typeof req.body.externalRef === 'string' ? req.body.externalRef : undefined })
    : finance.createInvoice(tx, ctx, req.body as never))));
  app.patch<P>('/api/v1/finance/invoices/:id', (req) => run(req, (tx, ctx) => finance.updateInvoice(tx, ctx, req.params.id, req.body as never)));
  app.get<P>('/api/v1/finance/invoices/:id', (req) => run(req, (tx, ctx) => finance.getInvoice(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/finance/invoices/:id/issue', (req) => run(req, (tx, ctx) => finance.issueInvoice(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/finance/invoices/:id/void', (req) => run(req, (tx, ctx) => finance.voidInvoice(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/finance/receipts', (req, reply) => once(req, reply, (tx, ctx) => finance.recordReceipt(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/finance/receipts/:id/reverse', (req, reply) => once(req, reply, (tx, ctx) => finance.reverseReceipt(tx, ctx, req.params.id, req.body as never)));
  // hoá đơn điện tử, điều chỉnh/thay thế, 04/SS, POS (0010)
  app.post<P>('/api/v1/finance/invoices/:id/successors', (req, reply) => once(req, reply, (tx, ctx) => einvoice.createSuccessor(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/finance/einvoice-notices', (req, reply) => once(req, reply, (tx, ctx) => einvoice.createErrorNotice(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/finance/einvoice-notices/:id/send', (req) => run(req, (tx, ctx) => einvoice.sendErrorNotice(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/finance/pos-sessions', (req, reply) => once(req, reply, (tx, ctx) => einvoice.openPosSession(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/finance/pos-sessions/:id/close', (req) => run(req, (tx, ctx) => einvoice.closePosSession(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/finance/pos-sessions/:id/sales', (req, reply) => once(req, reply, (tx, ctx) => einvoice.posSale(tx, ctx, req.params.id, req.body as never)));
  // nhập dữ liệu, ngân hàng, đối soát (0011)
  app.post<P>('/api/v1/imports', (req, reply) => once(req, reply, (tx, ctx) => importer.createBatch(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/imports/:id', (req) => run(req, (tx, ctx) => importer.getBatch(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/imports/:id/validate', (req) => run(req, (tx, ctx) => importer.validateBatch(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/imports/:id/commit', (req) => run(req, (tx, ctx) => importer.commitBatch(tx, ctx, req.params.id, { version: version(req.body) as number, dryRun: !!(req.body as { dryRun?: boolean })?.dryRun })));
  app.get('/api/v1/finance/bank-accounts', (req) => run(req, (tx, ctx) => treasury.listBankAccounts(tx, ctx)));
  app.patch<P>('/api/v1/finance/bank-accounts/:id', (req) => run(req, (tx, ctx) => treasury.updateBankAccount(tx, ctx, req.params.id, req.body as never)));
  app.get<P>('/api/v1/finance/bank-statements', (req) => run(req, (tx, ctx) => treasury.listStatements(tx, ctx, req.query.bankAccountId)));
  app.get<P>('/api/v1/finance/bank-lines/:id/reconciliations', (req) => run(req, (tx, ctx) => treasury.lineReconciliations(tx, ctx, req.params.id)));
  app.get<P>('/api/v1/finance/fx-rates', (req) => run(req, (tx, ctx) => treasury.listFxRates(tx, ctx, { currency: req.query.currency, from: req.query.from, to: req.query.to })));
  app.get('/api/v1/finance/fx-fetches', (req) => run(req, (tx, ctx) => treasury.listFxFetches(tx, ctx)));
  app.post<P>('/api/v1/finance/fx-rates', (req, reply) => once(req, reply, (tx, ctx) => treasury.addManualFxRate(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/finance/approvals', (req) => run(req, (tx, ctx) => approvals.listRequests(tx, ctx, (req.query.scope as 'todo' | 'mine' | 'all') || 'todo', req.query.status)));
  app.post<P>('/api/v1/finance/approvals/:id/decide', (req) => run(req, (tx, ctx) => approvals.decide(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/finance/approvals/:id/cancel', (req) => run(req, (tx, ctx) => approvals.cancelRequest(tx, ctx, req.params.id)));
  app.get<P>('/api/v1/sales/contracts', (req) => run(req, (tx, ctx) => contracts.listContracts(tx, ctx, { status: req.query.status, partnerId: req.query.partnerId })));
  app.post<P>('/api/v1/sales/contracts', (req, reply) => once(req, reply, (tx, ctx) => contracts.createContract(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/sales/contracts/run-due', (req, reply) => once(req, reply, (tx, ctx) => contracts.runDueContracts(tx, ctx)));
  app.get<P>('/api/v1/sales/contracts/:id', (req) => run(req, (tx, ctx) => contracts.getContract(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/sales/contracts/:id/activate', (req, reply) => once(req, reply, (tx, ctx) => contracts.activateContract(tx, ctx, req.params.id, ver(req))));
  app.post<P>('/api/v1/sales/contracts/:id/bill', (req, reply) => once(req, reply, (tx, ctx) => contracts.billContract(tx, ctx, req.params.id, ver(req))));
  app.post<P>('/api/v1/sales/contracts/:id/renew', (req, reply) => once(req, reply, (tx, ctx) => contracts.renewContract(tx, ctx, req.params.id, (req.body ?? {}) as never)));
  app.post<P>('/api/v1/sales/contracts/:id/terminate', (req, reply) => once(req, reply, (tx, ctx) => contracts.terminateContract(tx, ctx, req.params.id, (req.body ?? {}) as never)));
  app.get<P>('/api/v1/service/tickets', (req) => run(req, (tx, ctx) => tickets.listTickets(tx, ctx, { status: req.query.status, assigneeId: req.query.assigneeId, partnerId: req.query.partnerId, open: req.query.open === 'true' })));
  app.post<P>('/api/v1/service/tickets', (req, reply) => once(req, reply, (tx, ctx) => tickets.createTicket(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/service/assignees', (req) => run(req, (tx, ctx) => tickets.listAssignees(tx, ctx)));
  app.get<P>('/api/v1/service/tickets/:id', (req) => run(req, (tx, ctx) => tickets.getTicket(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/service/tickets/:id/assign', (req, reply) => once(req, reply, (tx, ctx) => tickets.assignTicket(tx, ctx, req.params.id, (req.body ?? {}) as never)));
  app.post<P>('/api/v1/service/tickets/:id/comments', (req, reply) => once(req, reply, (tx, ctx) => tickets.commentTicket(tx, ctx, req.params.id, (req.body ?? {}) as never)));
  app.post<P>('/api/v1/service/tickets/:id/start', (req, reply) => once(req, reply, (tx, ctx) => tickets.startTicket(tx, ctx, req.params.id, ver(req))));
  app.post<P>('/api/v1/service/tickets/:id/resolve', (req, reply) => once(req, reply, (tx, ctx) => tickets.resolveTicket(tx, ctx, req.params.id, (req.body ?? {}) as never)));
  app.post<P>('/api/v1/service/tickets/:id/reopen', (req, reply) => once(req, reply, (tx, ctx) => tickets.reopenTicket(tx, ctx, req.params.id, ver(req))));
  app.post<P>('/api/v1/service/tickets/:id/close', (req, reply) => once(req, reply, (tx, ctx) => tickets.closeTicket(tx, ctx, req.params.id, ver(req))));
  app.get<P>('/api/v1/sales/returns', (req) => run(req, (tx, ctx) => salesReturns.listReturns(tx, ctx, { status: req.query.status, invoiceId: req.query.invoiceId })));
  app.post<P>('/api/v1/sales/returns', (req, reply) => once(req, reply, (tx, ctx) => salesReturns.createReturn(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/sales/returns/:id', (req) => run(req, (tx, ctx) => salesReturns.getReturn(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/sales/returns/:id/receive', (req) => run(req, (tx, ctx) => salesReturns.receive(tx, ctx, req.params.id, (req.body ?? {}) as never)));
  app.post<P>('/api/v1/sales/returns/:id/credit', (req) => run(req, (tx, ctx) => salesReturns.credit(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/sales/returns/:id/cancel', (req) => run(req, (tx, ctx) => salesReturns.cancel(tx, ctx, req.params.id, version(req.body))));
  app.get('/api/v1/finance/approval-rules', (req) => run(req, (tx, ctx) => approvals.listRules(tx, ctx)));
  app.post<P>('/api/v1/finance/approval-rules', (req, reply) => once(req, reply, (tx, ctx) => approvals.createRule(tx, ctx, req.body as never)));
  app.patch<P>('/api/v1/finance/approval-rules/:id', (req) => run(req, (tx, ctx) => approvals.setRuleActive(tx, ctx, req.params.id, req.body as never)));
  app.get('/api/v1/finance/org', (req) => run(req, (tx, ctx) => treasury.listOrg(tx, ctx)));
  app.post<P>('/api/v1/finance/legal-entities', (req, reply) => once(req, reply, (tx, ctx) => treasury.createLegalEntity(tx, ctx, req.body as never)));
  app.patch<P>('/api/v1/finance/legal-entities/:id', (req) => run(req, (tx, ctx) => treasury.updateLegalEntity(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/finance/branches', (req, reply) => once(req, reply, (tx, ctx) => treasury.createBranch(tx, ctx, req.body as never)));
  app.patch<P>('/api/v1/finance/branches/:id', (req) => run(req, (tx, ctx) => treasury.updateBranch(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/finance/bank-accounts', (req, reply) => once(req, reply, (tx, ctx) => bank.createBankAccount(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/finance/bank-statements', (req, reply) => once(req, reply, (tx, ctx) => bank.importStatement(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/finance/bank-statements/:id', (req) => run(req, (tx, ctx) => bank.getStatement(tx, ctx, req.params.id)));
  app.get<P>('/api/v1/finance/bank-lines/:id/suggestions', (req) => run(req, (tx, ctx) => bank.suggestFor(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/finance/bank-lines/:id/reconcile', (req, reply) => once(req, reply, (tx, ctx) => bank.reconcile(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/finance/bank-lines/:id/receipt', (req, reply) => once(req, reply, (tx, ctx) => bank.receiptFromLine(tx, ctx, req.params.id, String((req.body as { invoiceId?: string })?.invoiceId || ''))));
  app.post<P>('/api/v1/finance/reconciliations/:id/undo', (req, reply) => once(req, reply, (tx, ctx) => bank.unreconcile(tx, ctx, req.params.id, String((req.body as { reason?: string })?.reason || ''))));
  app.get('/api/v1/finance/receivables', (req) => run(req, (tx, ctx) => finance.receivables(tx, ctx)));

  // Kỳ kế toán (Q9): năm tài chính tuỳ chỉnh, khoá/mở theo tháng
  app.get('/api/v1/finance/periods', (req) => run(req, (tx, ctx) => finance.listPeriods(tx, ctx)));
  app.post<P>('/api/v1/finance/fiscal-years', (req, reply) => once(req, reply, (tx, ctx) => finance.createFiscalYear(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/finance/periods/:id/close', (req) => run(req, (tx, ctx) => finance.closePeriod(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/finance/periods/:id/reopen', (req) => run(req, (tx, ctx) => finance.reopenPeriod(tx, ctx, req.params.id, req.body as never)));


  // Kế toán sổ cái: tài khoản, bút toán thủ công, sổ cái, bảng cân đối phát sinh, năm tài chính
  app.get<P>('/api/v1/finance/accounts', (req) => run(req, (tx, ctx) => accounting.listAccounts(tx, ctx, { active: req.query.active === undefined ? undefined : req.query.active === 'true', q: req.query.q })));
  app.post<P>('/api/v1/finance/accounts', (req, reply) => once(req, reply, (tx, ctx) => accounting.createAccount(tx, ctx, req.body as never)));
  app.patch<{ Params: { code: string }; Body: Record<string, unknown> }>('/api/v1/finance/accounts/:code', (req) => run(req, (tx, ctx) => accounting.updateAccount(tx, ctx, req.params.code, req.body as never)));
  app.get<P>('/api/v1/finance/journal', (req) => run(req, (tx, ctx) => accounting.listEntries(tx, ctx, { from: req.query.from, to: req.query.to, kind: req.query.kind, q: req.query.q, limit: Number(req.query.limit) || undefined })));
  app.get<P>('/api/v1/finance/journal/:id', (req) => run(req, (tx, ctx) => accounting.getEntry(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/finance/journal/:id/reverse', (req, reply) => once(req, reply, (tx, ctx) => accounting.reverseEntry(tx, ctx, req.params.id, req.body as never, ctx.today)));
  app.get<P>('/api/v1/finance/journal-drafts', (req) => run(req, (tx, ctx) => accounting.listDrafts(tx, ctx, req.query.status)));
  app.post<P>('/api/v1/finance/journal-drafts', (req, reply) => once(req, reply, (tx, ctx) => accounting.createDraft(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/finance/journal-drafts/:id', (req) => run(req, (tx, ctx) => accounting.getDraft(tx, ctx, req.params.id)));
  app.patch<P>('/api/v1/finance/journal-drafts/:id', (req) => run(req, (tx, ctx) => accounting.updateDraft(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/finance/journal-drafts/:id/post', (req) => run(req, (tx, ctx) => accounting.postDraft(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/finance/journal-drafts/:id/discard', (req) => run(req, (tx, ctx) => accounting.discardDraft(tx, ctx, req.params.id, version(req.body))));
  app.get<P>('/api/v1/finance/ledger', (req) => run(req, (tx, ctx) => accounting.ledger(tx, ctx, req.query)));
  app.get<P>('/api/v1/finance/trial-balance', (req) => run(req, (tx, ctx) => accounting.trialBalance(tx, ctx, req.query)));
  app.get('/api/v1/finance/fiscal-years', (req) => run(req, (tx, ctx) => accounting.listFiscalYears(tx, ctx)));

  // Hộp thông báo HĐĐT, cấu hình nhà cung cấp, thuế suất, danh sách lô nhập
  app.get<P>('/api/v1/finance/einvoice', (req) => run(req, (tx, ctx) => einvoice.listSubmissions(tx, ctx, { status: req.query.status, limit: Number(req.query.limit) || undefined })));
  app.get('/api/v1/finance/einvoice/counts', (req) => run(req, (tx, ctx) => einvoice.submissionCounts(tx, ctx)));
  app.post<P>('/api/v1/finance/einvoice/:id/retry', (req) => run(req, (tx, ctx) => einvoice.retrySubmission(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/finance/einvoice/:id/process', (req) => run(req, (tx, ctx) => einvoice.processNow(tx, ctx, req.params.id, () => createMockAdapter() as never)));
  app.get('/api/v1/finance/einvoice-configs', (req) => run(req, (tx, ctx) => einvoice.listConfigs(tx, ctx)));
  app.post<P>('/api/v1/finance/einvoice-configs', (req, reply) => once(req, reply, (tx, ctx) => einvoice.createConfig(tx, ctx, req.body as never)));
  app.get('/api/v1/finance/einvoice-notices', (req) => run(req, (tx, ctx) => einvoice.listNotices(tx, ctx)));
  app.get<P>('/api/v1/finance/vat-data', (req) => run(req, (tx, ctx) => vatdata.vatData(tx, ctx, { period: req.query.period })));
  app.get<P>('/api/v1/finance/tax-rates', (req) => run(req, (tx, ctx) => tax.listTaxRates(tx, ctx, { kind: req.query.kind, at: req.query.at })));
  app.post<P>('/api/v1/finance/tax-rates', (req, reply) => once(req, reply, (tx, ctx) => tax.createTaxRate(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/finance/tax-rates/:id/close', (req) => run(req, (tx, ctx) => tax.closeTaxRate(tx, ctx, req.params.id, String((req.body as { validTo?: string } | undefined)?.validTo ?? ''))));
  app.get('/api/v1/imports', (req) => run(req, (tx, ctx) => importer.listBatches(tx, ctx)));

  // ───────── Bản ghi CRM / Nhân sự / Dự án / Tài liệu (0032+): cùng một bộ route CRUD, xem platform/records.ts ─────────
  const crud = (path: string, c: records.Coll) => {
    const v = (req: { query: Record<string, string> }) => (req.query.version === undefined ? undefined : Number(req.query.version));
    app.get<P>(path, (req) => run(req, (tx, ctx) => records.listRecs(tx, ctx, c, req.query)));
    app.get<P>(`${path}/:id`, (req) => run(req, (tx, ctx) => records.getRec(tx, ctx, c, req.params.id)));
    app.post<P>(path, (req, reply) => once(req, reply, (tx, ctx) => records.createRec(tx, ctx, c, req.body as never)));
    app.patch<P>(`${path}/:id`, (req) => run(req, (tx, ctx) => records.patchRec(tx, ctx, c, req.params.id, req.body as never)));
    app.delete<P>(`${path}/:id`, (req) => run(req, (tx, ctx) => records.archiveRec(tx, ctx, c, req.params.id, v(req))));
    app.post<P>(`${path}/:id/restore`, (req) => run(req, (tx, ctx) => records.restoreRec(tx, ctx, c, req.params.id, version(req.body))));
  };
  crud('/api/v1/crm/contacts', crm.contacts);
  crud('/api/v1/crm/deals', crm.deals);
  crud('/api/v1/crm/quotes', crm.quotes);
  crud('/api/v1/crm/tasks', crm.tasks);
  // Lệnh sản xuất hoàn thành ghi vào sổ cái (0035): xem bút toán, ghi sổ, đảo
  app.get<P>('/api/v1/ops/production/orders/:id/ledger', (req) => run(req, (tx, ctx) => productionLedger.productionOrderEntry(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/ops/production/orders/:id/post-ledger', (req, reply) => once(req, reply, (tx, ctx) => productionLedger.postProductionOrder(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/ops/production/orders/:id/reverse-ledger', (req, reply) => once(req, reply, (tx, ctx) => productionLedger.reverseProductionOrder(tx, ctx, req.params.id)));
  for (const [path, c] of modRoutes) crud(path, c);
  crud('/api/v1/hr/profiles', hr.profiles);
  crud('/api/v1/hr/leave', hr.leave);
  crud('/api/v1/hr/attendance', hr.attendance);
  crud('/api/v1/hr/payroll-runs', hr.payrollRuns);
  crud('/api/v1/hr/settings', hr.settings);
  crud('/api/v1/projects/projects', projects.projects);
  crud('/api/v1/projects/milestones', projects.milestones);
  crud('/api/v1/projects/tasks', projects.tasks);
  crud('/api/v1/projects/time', projects.time);
  crud('/api/v1/projects/sheets', projects.sheets);
  crud('/api/v1/projects/expenses', projects.expenses);
  crud('/api/v1/docs/folders', docs.folders);
  crud('/api/v1/docs/documents', docs.documents);

  // ───────── Đăng nhập thật (0021) ─────────
  // ───────── Nhật ký sự kiện (0036-0037): admin tenant xem tenant mình; master xem toàn nền tảng; giao diện gửi sự kiện của nó ─────────
  type EQ = { Querystring: evlog.EventQuery };
  app.get<EQ>('/api/v1/events', (req) => evlog.listEvents(db, req.ctx, req.query));
  app.get<EQ>('/api/v1/events/overview', (req) => evlog.overview(db, req.ctx));
  app.get<EQ>('/api/v1/events/export.csv', async (req, reply) => reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', 'attachment; filename="events.csv"').send(await evlog.exportEvents(db, req.ctx, req.query)));
  app.get<EQ>('/api/v1/platform/events', (req) => evlog.platformEvents(db, req.ctx, req.query));
  app.get('/api/v1/platform/events/overview', (req) => evlog.platformOverview(db, req.ctx));
  app.get<EQ>('/api/v1/platform/events/export.csv', async (req, reply) => reply.header('content-type', 'text/csv; charset=utf-8').header('content-disposition', 'attachment; filename="platform-events.csv"').send(await evlog.platformExport(db, req.ctx, req.query)));
  // sự kiện từ giao diện: chỉ lỗi JS, xuất/in; tối đa 50 mỗi lần, tên hành động bị ép vào danh sách cho phép
  app.post('/api/v1/events/client', async (req, reply) => {
    const body = (req.body ?? {}) as { events?: { action?: string; target?: string; message?: string; meta?: Record<string, unknown> }[] };
    const list = Array.isArray(body.events) ? body.events.slice(0, 50) : [];
    const ALLOWED: Record<string, 'error' | 'view'> = { 'ui.error': 'error', 'ui.unhandled': 'error', 'ui.export': 'view', 'ui.print': 'view' };
    let n = 0;
    for (const e of list) {
      const category = ALLOWED[String(e.action)];
      if (!category || !eventLog) continue;
      eventLog.log({ tenantId: req.ctx.tenantId, actor: req.ctx.userId, category: 'ui', level: category === 'error' ? 'error' : 'info', module: 'ui', action: String(e.action), target: String(e.target ?? '').slice(0, 200), ip: req.ip, userAgent: String(req.headers['user-agent'] ?? ''), requestId: String(req.headers['x-request-id'] ?? ''), meta: { message: String(e.message ?? '').slice(0, 500), ...(e.meta && typeof e.meta === 'object' ? e.meta : {}) } });
      n++;
    }
    return reply.status(202).send({ accepted: n });
  });

  const ua = (req: FastifyRequest) => String(req.headers['user-agent'] ?? '');
  app.post('/api/v1/auth/login', (req) => auth.login(db, req.body as never, ua(req)));
  app.post('/api/v1/auth/forgot', (req) => auth.forgotPassword(db, req.body as never));
  app.post('/api/v1/auth/reset', (req) => auth.resetPassword(db, req.body as never));
  app.post<P>('/api/v1/auth/sso', (req) => auth.ssoCallback(db, String((req.body as { assertion?: string } | undefined)?.assertion ?? ''), ua(req)));
  app.post('/api/v1/auth/refresh', (req) => auth.refresh(db, String((req.body as { refreshToken?: string } | undefined)?.refreshToken ?? '')));
  app.post('/api/v1/auth/logout', (req) => auth.logout(db, req.ctx));
  app.get('/api/v1/auth/me', (req) => run(req, (tx, ctx) => auth.me(tx, ctx)));
  app.get('/api/v1/auth/sessions', (req) => run(req, (tx, ctx) => auth.listSessions(tx, ctx)));
  app.delete<P>('/api/v1/auth/sessions/:id', (req) => run(req, (tx, ctx) => auth.revokeSession(tx, ctx, req.params.id)));
  app.post('/api/v1/auth/password', (req) => run(req, (tx, ctx) => auth.changePassword(tx, ctx, req.body as never)));
  app.post('/api/v1/auth/mfa/setup', (req) => run(req, (tx, ctx) => auth.mfaSetup(tx, ctx)));
  app.post('/api/v1/auth/mfa/enable', (req) => run(req, (tx, ctx) => auth.mfaEnable(tx, ctx, String((req.body as { code?: string })?.code ?? ''))));
  app.post('/api/v1/auth/mfa/disable', (req) => run(req, (tx, ctx) => auth.mfaDisable(tx, ctx, String((req.body as { password?: string })?.password ?? ''), String((req.body as { code?: string })?.code ?? ''))));
  app.get('/api/v1/admin/users', (req) => run(req, (tx, ctx) => auth.listUsers(tx, ctx)));
  app.get('/api/v1/admin/roles', (req) => run(req, (tx, ctx) => auth.listRoles(tx, ctx)));
  app.post<P>('/api/v1/admin/users', (req, reply) => once(req, reply, (tx, ctx) => auth.inviteUser(tx, ctx, req.body as never)));
  app.post<P>('/api/v1/admin/users/:id/invite', (req) => run(req, (tx, ctx) => auth.resendInvite(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/admin/users/:id/role', (req) => run(req, (tx, ctx) => auth.setUserRole(tx, ctx, req.params.id, req.body as never)));
  app.post<P>('/api/v1/admin/users/:id/status', (req) => run(req, (tx, ctx) => auth.setUserStatus(tx, ctx, req.params.id, (req.body as { status: 'active' | 'disabled' }).status)));
  app.post<P>('/api/v1/admin/users/:id/mfa-reset', (req) => run(req, (tx, ctx) => auth.mfaReset(tx, ctx, req.params.id)));

  return app;
}
