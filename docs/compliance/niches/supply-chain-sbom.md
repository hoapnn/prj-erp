# Chuỗi cung ứng phần mềm: SBOM, giấy phép, lỗ hổng

Bằng chứng sinh ngày 18/12/2026 trong `evidence/`:

| File | Nội dung |
|---|---|
| `sbom.cdx.json` | SBOM CycloneDX gộp web + máy chủ, **69 thành phần** của bản chạy thật (`sbom-web.cdx.json`, `sbom-server.cdx.json` là bản riêng) |
| `licenses-summary.json` | MIT 59, ISC 5, BSD-3-Clause 3, OFL-1.1 1, 0BSD 1; **không có giấy phép cần rà** (không GPL/AGPL/không rõ) |
| `npm-audit-*.json`, `npm-audit-summary.json` | Kết quả `npm audit` web và máy chủ |

**Lỗ hổng (npm audit):**

| Phạm vi | Mức | Gói | Ghi chú |
|---|---|---|---|
| Máy chủ, **bản chạy thật** | High | `fastify` (parse content-type sai, DoS bộ nhớ) | Bản sửa: fastify 5.12.10 |
| Máy chủ, **bản chạy thật** | High | `zod` (cạn bộ nhớ khi kiểm dữ liệu quá lớn) | Bản sửa: zod 4.6.7 (nhảy phiên bản chính: cần thử) |
| Chỉ công cụ phát triển (web + máy chủ) | Critical | `vite`, `vitest`, `tinypool` | Không vào bản chạy thật; nâng `vitest` 5.1.2 / `vite` 8.4.4 |
| Web bản chạy thật | — | không có | |

**Việc cần làm (chưa làm, vì cần chạy lại bộ test máy chủ trên CSDL test):** nâng `fastify` và `zod`, rồi chạy `npm test` ở `server/`; nâng công cụ dev khi tiện. Đặt chu kỳ quét: mỗi PR (Trivy/npm audit) và hằng tuần.

**Chưa có:** quét secret, SAST (Opengrep), DAST (ZAP). Gate yêu cầu `sast_high`, `dast_high`, `secrets` ở dòng 13.
