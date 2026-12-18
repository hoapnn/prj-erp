// Job sáng mỗi ngày: lấy bảng tỷ giá VCB, ghi log lần lấy (giờ, nguồn, mã băm nội dung gốc, trạng thái, lỗi) và các dòng
// tỷ giá chung (Q4). Chạy dưới vai trò erp_fx: chỉ ghi được log và tỷ giá chung, không đọc dữ liệu tenant.
// Bảng không đổi so với lần lấy trước (cùng mã băm) thì không ghi lại dòng tỷ giá.
import { createHash } from 'node:crypto';
import type { Db } from '../../db';
import { VCB_URL, parseVcbXml } from './vcb.js';

export interface FxFetchResult {
  status: 'ok' | 'unchanged' | 'error';
  fetchId?: number;
  date?: string;
  rows?: number;
  error?: string;
}

export async function fetchVcbRates(db: Db, { fetchImpl = fetch, url = VCB_URL } = {}): Promise<FxFetchResult> {
  let raw = '';
  let parsed: ReturnType<typeof parseVcbXml> | null = null;
  let error: string | null = null;
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    raw = await res.text();
    parsed = parseVcbXml(raw);
  } catch (e) {
    error = (e as Error).message;
  }
  const sha = raw ? createHash('sha256').update(raw).digest('hex') : null;
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    await c.query('SET LOCAL ROLE erp_fx');
    if (!parsed) {
      const id = (await c.query("INSERT INTO fx_rate_fetch (source, source_url, raw_sha256, status, error) VALUES ('vcb', $1, $2, 'error', $3) RETURNING id", [url, sha, error])).rows[0].id;
      await c.query('COMMIT');
      return { status: 'error', fetchId: Number(id), error: error as string };
    }
    const prev = (await c.query("SELECT id FROM fx_rate_fetch WHERE source = 'vcb' AND status = 'ok' AND raw_sha256 = $1 LIMIT 1", [sha])).rows[0];
    if (prev) {
      await c.query('COMMIT');
      return { status: 'unchanged', fetchId: Number(prev.id), date: parsed.date };
    }
    const id = Number((await c.query(
      "INSERT INTO fx_rate_fetch (source, source_url, rate_time, rate_date, raw_sha256, status, row_count) VALUES ('vcb', $1, $2, $3, $4, 'ok', $5) RETURNING id",
      [url, parsed.time, parsed.date, sha, parsed.rows.length],
    )).rows[0].id);
    for (const r of parsed.rows) {
      await c.query("INSERT INTO fx_rate (currency, date, kind, rate, source, fetch_id) VALUES ($1, $2, $3, $4, 'vcb', $5)", [r.currency, parsed.date, r.kind, r.rate, id]);
    }
    await c.query('COMMIT');
    return { status: 'ok', fetchId: id, date: parsed.date, rows: parsed.rows.length };
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
