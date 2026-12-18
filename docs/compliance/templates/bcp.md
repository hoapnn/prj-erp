# Kế hoạch liên tục kinh doanh (ISO 22301)

> **BẢN NHÁP, CHƯA DUYỆT** (18/12/2026). Chuyển thành `bcp/bcp.md` khi duyệt; sau mỗi lần diễn tập thêm `bcp/drill-<ngày>.md`. Không có biên bản diễn tập thì cổng kiểm vẫn FAIL.

## 1. Dịch vụ quan trọng và mục tiêu (cần công ty xác nhận)
| Dịch vụ | RPO hiện tại | RTO hiện tại | Mục tiêu công ty chọn |
|---|---|---|---|
| ERP SaaS (API + CSDL + web) | ≈ 24 giờ (backup `pg_dump` hằng đêm theo RUNBOOK mục 8; chưa có bằng chứng lịch chạy) | chưa đo | `<…>` |

## 2. Kịch bản
| Kịch bản | Tác động | Hướng khôi phục | Người chịu trách nhiệm |
|---|---|---|---|
| Hỏng hoặc mất máy chủ | Mất dịch vụ, có thể mất dữ liệu từ lần backup cuối | Dựng máy mới theo RUNBOOK mục 1–6, `pg_restore` bản backup mới nhất, `update-demo.sh` | `<…>` |
| Mất điện | Dịch vụ dừng | UPS (nếu có), tự khởi động lại `erp-api` bằng systemd | `<…>` |
| Mất mạng hoặc Tunnel lỗi | Người dùng không vào được | Kiểm tra `cloudflared`, đường truyền dự phòng | `<…>` |
| Mất hoặc hỏng dữ liệu | Sai sổ sách | Khôi phục từ backup; nhật ký sự kiện và `audit_log` giúp đối chiếu | `<…>` |
| Sự cố bảo mật, lộ dữ liệu | Pháp lý và uy tín | Quy trình sự cố (`services/incident.md`), thông báo khách và cơ quan chức năng theo luật | `<…>` |

## 3. Việc bắt buộc trước khi tuyên bố
1. Chứng minh backup hằng đêm đang chạy (log cron, file có ngày).
2. Diễn tập khôi phục thật, đo RTO, ghi `bcp/drill-<ngày>.md` (ai làm, các bước, thời gian, kết quả, bài học).
3. Lưu bản backup ở nơi khác máy chủ (chưa có); quyết định có giữ bản ngoài lãnh thổ không (xem `niches/data-localization.md`).
4. Danh sách liên hệ khẩn: `<…>`
