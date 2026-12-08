// API REST /api/v1 (Fastify). Hành động nghiệp vụ là endpoint động từ; client không tự đặt trạng thái (DB Plan v2, mục 3.3).
import { createHash } from 'node:crypto';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { type Ctx, type Db, type Tx, inTenant, todayVN } from './db';
import { AppError, fromPg } from './errors';
import * as bank from './modules/finance/bank';
import * as einvoice from './modules/finance/einvoice';
import * as importer from './modules/finance/importer';
import * as finance from './modules/finance/service';
import * as sales from './modules/sales/service';

export interface AppOptions {
  db: Db;
  /** 'dev': đăng nhập bằng header x-tenant, x-user (mã). Chế độ khác chưa có (Keycloak, DB Plan v2 mục 1.7). */
  auth?: 'dev';
  /** Ngày nghiệp vụ cố định (demo, test); bỏ trống là hôm nay theo giờ Việt Nam */
  today?: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    ctx: Ctx;
  }
}

export function buildApp({ db, auth = 'dev', today }: AppOptions) {
  const app = Fastify({ logger: false });

  app.decorateRequest('ctx', null as unknown as Ctx);
  app.addHook('onRequest', async (req) => {
    const path = req.url.split('?')[0];
    if (!path.startsWith('/api/v1/') || path === '/api/v1/health') return;
    if (auth !== 'dev') throw new AppError('unauthorized', 'Chưa cấu hình đăng nhập');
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

  app.setErrorHandler((err, _req, reply) => {
    const e = err instanceof AppError ? err : err instanceof ZodError ? new AppError('invalid', 'Dữ liệu không hợp lệ', err.issues.map((i) => ({ field: i.path.join('.'), code: i.code, message: i.message }))) : fromPg(err);
    if (e) return reply.status(e.status).send({ code: e.code, message: e.message, details: e.details ?? null });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.status(status).send({ code: 'invalid', message: err.message, details: null });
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

  type P = { Params: { id: string }; Body: Record<string, unknown>; Querystring: Record<string, string> };
  const version = (b: Record<string, unknown> | undefined) => (typeof b?.version === 'number' ? b.version : undefined);

  app.get('/api/v1/health', async () => ({ ok: true }));
  app.get('/api/v1/me', async (req) => req.ctx);

  // Bán hàng
  app.get<P>('/api/v1/sales/orders', (req) => run(req, (tx, ctx) => sales.listOrders(tx, ctx, { status: req.query.status, limit: Number(req.query.limit) || undefined, cursor: req.query.cursor })));
  app.post<P>('/api/v1/sales/orders', (req, reply) => once(req, reply, (tx, ctx) => sales.createOrder(tx, ctx, req.body as never)));
  app.get<P>('/api/v1/sales/orders/:id', (req) => run(req, (tx, ctx) => sales.getOrder(tx, ctx, req.params.id)));
  app.post<P>('/api/v1/sales/orders/:id/confirm', (req) => run(req, (tx, ctx) => sales.confirmOrder(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/sales/orders/:id/cancel', (req) => run(req, (tx, ctx) => sales.cancelOrder(tx, ctx, req.params.id, version(req.body))));
  app.post<P>('/api/v1/sales/orders/:id/deliveries', (req, reply) => once(req, reply, (tx, ctx) => sales.deliver(tx, ctx, req.params.id, req.body as never)));

  // Tài chính
  app.get('/api/v1/finance/invoice-queue', (req) => run(req, (tx, ctx) => finance.listQueue(tx, ctx)));
  app.get<P>('/api/v1/finance/invoices', (req) => run(req, (tx, ctx) => finance.listInvoices(tx, ctx, { status: req.query.status, overdue: req.query.overdue === 'true', partnerId: req.query.partnerId })));
  app.post<P>('/api/v1/finance/invoices', (req, reply) => once(req, reply, (tx, ctx) => finance.invoiceFromOrder(tx, ctx, String(req.body?.orderId || ''))));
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

  return app;
}
