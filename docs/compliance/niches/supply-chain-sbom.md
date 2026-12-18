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
| Công cụ phát triển (web + máy chủ) | trước: 3 Critical | `vite` 5.4 → 8.4.4, `vitest` 2.1.9 → 5.1.2, `@vitejs/plugin-react` 6, `vite-plugin-singlefile` | **Đã xử lý**; còn 2 mức low (web) và 2 mức moderate (máy chủ), không có High/Critical. Máy chủ phải cài với `--legacy-peer-deps` vì peer tùy chọn của vitest 5 đòi `@types/node` khác |

**Kiểm sau khi nâng:** `tsc --noEmit` sạch; 332/332 test máy chủ qua (CSDL PostgreSQL 18 tạm trong thư mục scratch, trước và sau khi nâng đều 332/332); `openapi.json` sinh lại không đổi.

**Chưa có:** quét secret, SAST (Opengrep), DAST (ZAP). Gate yêu cầu `sast_high`, `dast_high`, `secrets` ở dòng 13.

**Quét bằng công cụ chuyên dụng (18/12/2026):** Trivy 0.77.0 (`evidence/trivy.json`): 0 lỗ hổng, 0 bí mật trong `package-lock.json` của web và máy chủ (phụ thuộc chạy thật). Opengrep 2.2.0 với quy tắc tự viết `tools/sast-rules/erp.yml` (`evidence/sast.sarif`, phân loại ở `evidence/sast-triage.md`): 65 phát hiện thô, 0 xác nhận. ESLint: 0 lỗi (`evidence/eslint.json`). Kiểm tải Locust 2.48 (`tools/loadtest/locustfile.py`): p95 15 ms ở 20, 43 ms ở 100, 26 ms ở 300 người dùng ảo, 0 lỗi, trên API tạm với dữ liệu mẫu nhỏ (không phải tải hợp đồng). **DAST (ZAP) chưa chạy**: máy này không có Java. Công cụ được tải về thư mục tạm, không cài vào hệ thống; bản tải chưa kiểm chữ ký sigstore.
