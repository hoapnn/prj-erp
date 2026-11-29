// Lỗi nghiệp vụ trả về client dạng { code, message, details } (DB Plan v2, mục 3.3)
export type ErrorCode = 'invalid' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'state' | 'idempotency_required';

const STATUS: Record<ErrorCode, number> = { invalid: 400, idempotency_required: 400, unauthorized: 401, forbidden: 403, not_found: 404, conflict: 409, state: 409 };

export class AppError extends Error {
  constructor(public code: ErrorCode, message: string, public details?: unknown) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

/** Lỗi PostgreSQL thường gặp → lỗi nghiệp vụ */
export function fromPg(e: unknown): AppError | null {
  const err = e as { code?: string; constraint?: string; detail?: string };
  if (err?.code === '23505') return new AppError('conflict', 'Bản ghi trùng', { constraint: err.constraint });
  if (err?.code === '23514') return new AppError('invalid', 'Dữ liệu vi phạm ràng buộc', { constraint: err.constraint });
  if (err?.code === '23503') return new AppError('invalid', 'Tham chiếu không tồn tại', { constraint: err.constraint });
  return null;
}
