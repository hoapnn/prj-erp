# Chuỗi cung ứng phần mềm: SBOM, giấy phép, lỗ hổng

Bằng chứng sinh ngày 18/12/2026 trong `evidence/`:

| File | Nội dung |
|---|---|
| `sbom.cdx.json` | SBOM CycloneDX gộp web + máy chủ, **69 thành phần** của bản chạy thật (`sbom-web.cdx.json`, `sbom-server.cdx.json` là bản riêng) |
| `licenses-summary.json` | MIT 59, ISC 5, BSD-3-Clause 3, OFL-1.1 1, 0BSD 1; **không có giấy phép cần rà** (không GPL/AGPL/không rõ) |
| `npm-audit-*.json`, `npm-audit-summary.json` | Kết quả `npm audit` web và máy chủ |

**Lỗ hổng (npm audit), cập nhật 18/12/2026 sau khi nâng gói:**

| Phạm vi | Mức | Gói | Ghi chú |
|---|---|---|---|
| Máy chủ, bản chạy thật | trước: 2 High | `fastify` 5.2.1 → 5.12.10; `zod` 3.24.1 → 4.6.7 | **Đã xử lý**; `npm audit --omit=dev` = 0 lỗ hổng. Zod 4 cần sửa 3 chỗ `z.record` (phải khai kiểu khoá) và một chỗ kiểu `err` |
| Web, bản chạy thật | — | không có | |
| Chỉ công cụ phát triển (web + máy chủ) | 3 Critical | `vite`, `vitest`, `tinypool` | Không vào bản chạy thật; còn lại, nâng `vitest` 5.1.2 / `vite` 8.4.4 khi tiện |

**Kiểm sau khi nâng:** `tsc --noEmit` sạch; 332/332 test máy chủ qua (CSDL PostgreSQL 18 tạm trong thư mục scratch, trước và sau khi nâng đều 332/332); `openapi.json` sinh lại không đổi.

**Chưa có:** quét secret, SAST (Opengrep), DAST (ZAP). Gate yêu cầu `sast_high`, `dast_high`, `secrets` ở dòng 13.
