// Lỗi nghiệp vụ trả về client dạng { code, message, details } (DB Plan v2, mục 3.3)
export type ErrorCode = 'invalid' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'state' | 'idempotency_required' | 'locked' | 'mfa_required';

const STATUS: Record<ErrorCode, number> = { invalid: 400, idempotency_required: 400, unauthorized: 401, forbidden: 403, not_found: 404, conflict: 409, state: 409, locked: 423, mfa_required: 401 };

export class AppError extends Error {
  constructor(public code: ErrorCode, message: string, public details?: unknown) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

/** Lỗi PostgreSQL thường gặp → lỗi nghiệp vụ */
// Lỗi do trigger khoá chặt (migrations/0005_lockdown.sql) ném ra, SQLSTATE lớp 'VV'
const VV: Record<string, ErrorCode> = {
  VV001: 'state', // bất biến sau phát hành
  VV002: 'state', // chuyển trạng thái không hợp lệ
  VV003: 'state', // tổng không khớp (lỗi chương trình, không phải lỗi người dùng)
  VV004: 'state', // kỳ kế toán đã khoá
  VV005: 'state', // cấm xoá
  VV006: 'conflict', // sai version
  VV007: 'state', // hoá đơn đã gửi CQT
  VV008: 'state', // cờ tenant chỉ đổi theo hướng mở rộng
  VV009: 'invalid', // tenant thiếu cấu hình bắt buộc
  VV011: 'invalid', // ngoại tệ chưa bật cho tenant
  VV012: 'invalid', // tỷ giá/thuế suất không khớp danh mục
  VV013: 'conflict', // đơn đã có hoá đơn (một đơn một hoá đơn)
  VV014: 'invalid', // thuế suất không có hiệu lực ở ngày chứng từ
  VV015: 'invalid', // vai trò có sẵn/không hợp lệ
  VV016: 'state', // uỷ quyền phê duyệt chưa bật
  VV017: 'conflict', // bút toán không cân hoặc chứng từ thiếu bút toán
  VV018: 'invalid', // tài khoản không hạch toán được (tổng hợp, ngừng dùng, sai tiền tệ)
  VV019: 'state', // hoá đơn điện tử, điều chỉnh/thay thế, cấn trừ sai quy tắc
  VV020: 'state', // ca bán lẻ POS (chưa bật, đã đóng, khác chi nhánh)
  VV021: 'invalid', // nhập dữ liệu lịch sử sai quy tắc (kỳ chưa khoá, lô sai trạng thái)
  VV022: 'state', // đối soát ngân hàng sai quy tắc
  VV023: 'state', // đối tác đã ngừng giao dịch
  VV024: 'state', // hàng đã ngừng hoặc không được bán
  VV025: 'state', // tồn kho không đủ
  VV026: 'state', // kỳ kho đã chốt giá vốn
  VV027: 'state', // mua hàng: sai trạng thái đơn, nhận/hoá đơn vượt đối chiếu ba bên, đối tác không phải nhà cung cấp
  VV028: 'state', // tài sản: không đổi nguyên giá/kế hoạch, đã thanh lý
  VV010: 'unauthorized', // đăng nhập dev bị tắt
};

export function fromPg(e: unknown): AppError | null {
  const err = e as { code?: string; constraint?: string; detail?: string; message?: string };
  if (err?.code && VV[err.code]) return new AppError(VV[err.code], err.message || 'Vi phạm quy tắc chứng từ', { sqlstate: err.code });
  if (err?.code === '42501') return new AppError('state', 'Trường này không được sửa sau khi tạo');
  if (err?.code === '23505') return new AppError('conflict', 'Bản ghi trùng', { constraint: err.constraint });
  if (err?.code === '23514') return new AppError('invalid', 'Dữ liệu vi phạm ràng buộc', { constraint: err.constraint });
  if (err?.code === '23503') return new AppError('invalid', 'Tham chiếu không tồn tại', { constraint: err.constraint });
  return null;
}
