// Sinh OpenAPI 3.0 từ chính src/app.ts (đọc các dòng app.get/post/patch/put/delete('/api/v1/...')) nên không lệch route.
// npm run openapi   → ghi server/openapi.json;  test/openapi.test.ts so khớp file đã commit với kết quả sinh ra.
// Lược đồ chi tiết cho nhóm lõi (đăng nhập, lỗi, phân trang); các thân yêu cầu/đáp ứng còn lại để object, xem docs/ trong ERP-VVS-API_Report.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const APP = join(here, '..', 'src', 'app.ts');
const PUBLIC = new Set(['/api/v1/health', '/api/v1/auth/login', '/api/v1/auth/forgot', '/api/v1/auth/reset', '/api/v1/auth/sso', '/api/v1/auth/refresh']);
const TAGS: Record<string, string> = {
  auth: 'Đăng nhập & tài khoản', admin: 'Quản trị người dùng', sales: 'Bán hàng', service: 'Hỗ trợ khách hàng', finance: 'Tài chính & kế toán', purchasing: 'Mua hàng',
  stock: 'Kho', warehouses: 'Kho', assets: 'Tài sản & công cụ', partners: 'Danh mục: đối tác', products: 'Danh mục: hàng hoá', 'product-categories': 'Danh mục: hàng hoá', 'price-lists': 'Danh mục: hàng hoá',
  'partner-groups': 'Danh mục: đối tác', price: 'Danh mục: hàng hoá', imports: 'Nhập dữ liệu', refs: 'Danh mục: đối tác', health: 'Hệ thống', me: 'Hệ thống', crm: 'CRM', hr: 'Nhân sự', projects: 'Dự án', docs: 'Tài liệu',
};

export interface Route { method: string; path: string; idempotent: boolean; handler: string }

export function readRoutes(src = readFileSync(APP, 'utf8')): Route[] {
  const out: Route[] = [];
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    // crud('/api/v1/x/y', coll) → 6 route chuẩn của bản ghi (platform/records.ts)
    const cr = /^\s*crud\('(\/api\/v1[^']*)'/.exec(lines[i]);
    if (cr) {
      const b = cr[1];
      for (const [method, path, idem, handler] of [['get', b, false, 'records.list'], ['post', b, true, 'records.create'], ['get', `${b}/:id`, false, 'records.get'], ['patch', `${b}/:id`, false, 'records.patch'], ['delete', `${b}/:id`, false, 'records.archive'], ['post', `${b}/:id/restore`, false, 'records.restore']] as const) out.push({ method, path, idempotent: idem, handler });
      continue;
    }
    const m = /app\.(get|post|patch|put|delete)\b[^\n]*?\('(\/api\/v1[^']*)'/.exec(lines[i]);
    if (!m) continue;
    // phần thân của route: từ dòng này đến trước dòng `app.` kế tiếp (route có thể trải nhiều dòng)
    let j = i + 1;
    while (j < lines.length && j < i + 6 && !/^\s*app\./.test(lines[j])) j++;
    const body = lines.slice(i, j).join(' ');
    const h = /\b((?:[a-zA-Z]+)\.(?:[a-zA-Z]+))\(tx, ctx/.exec(body)?.[1] ?? /\b(auth\.[a-zA-Z]+)\(db/.exec(body)?.[1] ?? '';
    out.push({ method: m[1], path: m[2], idempotent: /\bonce\(req, reply/.test(body), handler: h });
  }
  return out;
}

const human = (h: string) => (h ? h.replace('.', ' · ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase() : '');

export function buildSpec(routes = readRoutes()) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of routes) {
    const p = r.path.replace(/:([A-Za-z]+)/g, '{$1}');
    const tag = TAGS[r.path.split('/')[3]] ?? 'Khác';
    const params: unknown[] = [...r.path.matchAll(/:([A-Za-z]+)/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: 'string' } }));
    if (r.idempotent) params.push({ $ref: '#/components/parameters/IdempotencyKey' });
    const hasBody = ['post', 'patch', 'put'].includes(r.method);
    (paths[p] ??= {})[r.method] = {
      tags: [tag],
      summary: human(r.handler) || `${r.method.toUpperCase()} ${p}`,
      operationId: `${r.method}_${p.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}`,
      ...(params.length ? { parameters: params } : {}),
      ...(hasBody ? { requestBody: { required: false, content: { 'application/json': { schema: { type: 'object', additionalProperties: true } } } } } : {}),
      ...(PUBLIC.has(r.path) ? { security: [] } : {}),
      responses: {
        [r.method === 'post' && r.idempotent ? '201' : '200']: { description: 'Thành công', content: { 'application/json': { schema: {} } } },
        '400': { $ref: '#/components/responses/Invalid' }, '401': { $ref: '#/components/responses/Unauthorized' }, '403': { $ref: '#/components/responses/Forbidden' },
        '409': { $ref: '#/components/responses/Conflict' },
      },
    };
  }
  const err = (d: string) => ({ description: d, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } });
  return {
    openapi: '3.0.3',
    info: {
      title: 'Vạn Vật Số ERP API', version: '1.0.0',
      description: 'REST /api/v1 cho giao diện web và app mobile. Đăng nhập POST /auth/login nhận token và refreshToken, gửi Authorization: Bearer <token>. Hết hạn thì POST /auth/refresh {refreshToken} đổi cặp token mới (xoay vòng, dùng lại token cũ bị thu hồi phiên). POST tạo chứng từ cần header Idempotency-Key. Sinh tự động từ server/src/app.ts (npm run openapi).',
    },
    servers: [{ url: 'http://localhost:3000', description: 'Dev' }, { url: 'https://erp.example.vn', description: 'Production (thay bằng domain thật)' }],
    security: [{ bearer: [] }],
    tags: [...new Set(Object.values(TAGS))].map((name) => ({ name })),
    paths: Object.fromEntries(Object.entries(paths).sort(([a], [b]) => a.localeCompare(b))),
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer', description: 'Token từ POST /api/v1/auth/login (hết hạn tuyệt đối 12 giờ, hết hạn nhàn rỗi 120 phút)' } },
      parameters: { IdempotencyKey: { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', minLength: 8, maxLength: 200 }, description: 'Khoá duy nhất cho mỗi thao tác tạo (UUID). Gửi lại cùng khoá + cùng nội dung trả đúng kết quả lần đầu (header idempotent-replay: true).' } },
      schemas: {
        Error: {
          type: 'object', required: ['code', 'message'],
          properties: {
            code: { type: 'string', enum: ['invalid', 'unauthorized', 'forbidden', 'not_found', 'conflict', 'state', 'idempotency_required', 'locked', 'mfa_required', 'internal'] },
            message: { type: 'string', description: 'Tiếng Việt, hiển thị được cho người dùng' },
            details: { nullable: true, description: 'invalid: mảng { field, code, message }; state/conflict: { sqlstate } hoặc { constraint }; locked: { minutes }' },
          },
        },
        LoginRequest: { type: 'object', required: ['tenant', 'login', 'password'], properties: { tenant: { type: 'string', example: 'anphu' }, login: { type: 'string', description: 'Mã người dùng hoặc email', example: 'u-owner' }, password: { type: 'string' }, otp: { type: 'string', description: 'Mã TOTP 6 số khi tài khoản bật MFA' } } },
        LoginResponse: { type: 'object', properties: { token: { type: 'string' }, expiresAt: { type: 'string', format: 'date-time' }, user: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, code: { type: 'string' }, name: { type: 'string' }, email: { type: 'string', nullable: true } } } } },
        Page: { type: 'object', properties: { items: { type: 'array', items: { type: 'object' } }, next: { type: 'string', nullable: true, description: 'cursor cho trang sau (truyền vào ?cursor=), null khi hết' } }, description: 'Chỉ GET /sales/orders phân trang bằng cursor; các danh sách khác trả mảng (có thể dùng ?limit=)' },
      },
      responses: {
        Invalid: err('Dữ liệu không hợp lệ (code invalid / idempotency_required)'), Unauthorized: err('Thiếu hoặc hết hạn token (unauthorized, mfa_required)'),
        Forbidden: err('Không đủ quyền trong module (forbidden)'), Conflict: err('Sai version, trùng bản ghi hoặc sai trạng thái (conflict, state)'),
      },
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const spec = buildSpec();
  writeFileSync(join(here, '..', 'openapi.json'), `${JSON.stringify(spec, null, 2)}\n`);
  console.log(`openapi.json: ${Object.values(spec.paths).reduce((n, p) => n + Object.keys(p).length, 0)} thao tác, ${Object.keys(spec.paths).length} đường dẫn`);
}
