# Đề xuất mức C1/C2/C3 cho 24 dòng (để duyệt nhanh)

> Sinh bởi `tools/propose_levels.py` từ `quality-profile.csv`, `metrics.json` và `evidence/`. **Đề xuất, chưa phải quyết định.** Người chọn mức ghi vào cột `chon` của `quality-profile.csv`; hạ dưới đề xuất ở dòng không phải Sàn thì cần `waivers/Q<n>.md`; dòng Sàn không được hạ. Cột "Hiện đạt?" kiểm số đo thật với điều kiện của mức đề xuất.

| # | Tiêu chí | Sàn | Đề xuất | Hiện đạt? | Còn thiếu số đo | Lý do và hiện trạng |
|---|---|---|---|---|---|---|
| 1 | % yêu cầu có test case đạt | C1 | C2 | Chưa đo | `req_all_pass_pct` | Mục tiêu; số đo cần ma trận REQ→test (chưa có) |
| 2 | Lỗi Critical/High còn mở khi bàn giao | C1 | C2 | Chưa đo | `open_crit_high_bugs` | ERP tài chính/nhân sự: không chấp nhận lỗi Critical/High mở khi bàn giao |
| 3 | p95 thời gian phản hồi ở tải hợp đồng (ms) | deal | C2 | Có | — | C2 (p95 ≤ 1500 ms). Đã đo p95 43 ms ở 100 người dùng ảo (locust, máy phát triển, dữ liệu mẫu nhỏ); cần đo lại ở tải hợp đồng khi khai declared_concurrency |
| 4 | Người dùng đồng thời chịu được / số khai trong hợp đồng | deal | C2 | Chưa đo | `concurrency_ratio` | Cần declared_concurrency trong hợp đồng (chưa có) |
| 5 | Tài liệu API (OpenAPI) và versioning | deal | C2 | Có | — | Có server/openapi.json và tiền tố /api/v1; cần contract test để lên C3 |
| 6 | Nền tảng hỗ trợ (trình duyệt, hệ điều hành) | deal | C2 | Chưa đo | `platforms_supported` | Chưa có ma trận nền tảng đã test |
| 7 | Mức WCAG / ISO/IEC 40500 (0 không, 1 A, 2 AA) | deal | C2 | Chưa đo | `wcag_level` | C2: axe 0 lỗi trên 130 trang (sáng/tối) nhưng chưa kiểm tay, chưa quét điện thoại, nên chưa có số đo wcag_level; xem niches/accessibility.md |
| 8 | % hoàn thành tác vụ khi test người dùng | deal | C2 | Chưa đo | `usability_task_pct` | Chưa có test người dùng |
| 9 | Availability mỗi tháng (%) | deal | C1 | Chưa đo | `availability_pct` | Một máy chủ on-prem, chưa có số đo SLA: không chào mức cao hơn khi hạ tầng chưa chứng minh được |
| 10 | RTO / RPO (giờ) | C1 | C1 | Chưa đo | `rpo_h`, `rto_h` | Backup hằng đêm (RUNBOOK mục 8) → RPO ≈ 24h; chưa diễn tập RTO |
| 11 | Chu kỳ test restore backup (ngày) | C1 | C1 | Chưa đo | `restore_test_interval_days` | Chưa có lịch test restore; đề xuất tối thiểu mỗi quý |
| 12 | Mức OWASP ASVS 5.0 đã kiểm | C1 | C2 | Chưa đo | `asvs_level` | Dữ liệu tài chính/nhân sự; chưa có checklist ASVS 5.0 đã kiểm |
| 13 | Lỗ hổng High/Critical khi bàn giao (SAST, DAST, dependency, secret) | C1 | C2 | Chưa đo | `dast_high` | C2: dependency 0 (Trivy, npm audit), secret 0 (Trivy), SAST 0 sau phân loại (evidence/sast-triage.md); còn thiếu DAST (ZAP cần Java, máy này chưa có) |
| 14 | Pentest (1 tự quét, 2 pentest nội bộ, 3 pentest độc lập) | deal | C2 | Chưa đo | `pentest_level` | Pentest nội bộ; chưa thực hiện |
| 15 | Mã hóa dữ liệu | deal | C2 | Chưa đo | `encrypt_at_rest_sensitive`, `tls_in_transit` | Mã hóa at-rest cho trường nhạy cảm (lương, tài khoản ngân hàng); chưa có ADR về cách làm |
| 16 | Consent lưu và kiểm chứng được thời điểm, nội dung | C1 | C1 | Chưa đo | `consent_verifiable` | Sàn khi có DLCN; chức năng lưu consent cần kiểm |
| 17 | Tách dữ liệu giữa khách (1 logic+test, 2 schema riêng, 3 DB riêng) | C1 | C1 | Có | — | RLS trong một schema + test truy cập chéo tenant = mức 1; schema riêng (mức 2) là tuỳ chọn sau |
| 18 | Unit test coverage (%) | deal | C1 | Chưa đo | `coverage_pct` | Chưa đo coverage; nâng lên C2 khi có số đo |
| 19 | Phân tích tĩnh (C3 tạm thay 'Xếp hạng A' - cần chốt) | C1 | C1 | Có | — | Sàn C1: ESLint 0 lỗi, Opengrep đã phân loại; C2 cần định nghĩa critical/major |
| 20 | Tài liệu kỹ thuật | deal | C2 | Chưa đo | `doc_architecture_adr` | Có README, RUNBOOK; thiếu ADR tập trung |
| 21 | Cách triển khai | deal | C2 | Có | — | Có server/deploy/update-demo.sh và systemd unit; chưa IaC |
| 22 | Số kiểu hạ tầng hỗ trợ (on-prem, cloud, hybrid) | deal | C2 | Chưa đo | `infra_types_supported` | On-prem của VVS và trên máy khách (hai kiểu); C3 cần thêm cloud |
| 23 | Phân tích mối nguy ISO 14971 + biện pháp kiểm soát đã kiểm chứng | — | không áp dụng | — | — | Không áp dụng cho mô hình SaaS |
| 24 | Mô tả sản phẩm và tài liệu người dùng theo ISO/IEC 25051 | — | không áp dụng | — | — | Không áp dụng cho mô hình SaaS |
