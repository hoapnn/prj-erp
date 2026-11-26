# Memory — quy ước làm việc và quyết định của dự án

File này ghi những điều phải nhớ khi tiếp tục dự án: cách người phụ trách muốn làm việc, các quyết định đã chốt, và những cạm bẫy đã gặp. Không chứa thông tin cá nhân của người dùng.

## 1. Quy ước làm việc với người phụ trách

- **Không dùng sub-agent.** Lý do: hết quota nhanh. Làm tuần tự, trực tiếp bằng công cụ.
- **Làm liên tục**, không dừng hỏi giữa chừng. Chỉ báo cáo khi **một module hoàn tất**.
- Báo cáo bằng **tiếng Việt**. Ngắn gọn: đã làm gì, file nào, kiểm thử ra sao, còn gì, và đề xuất module tiếp theo.
- Sau báo cáo, **đề xuất module kế tiếp và chờ chữ "ok"**. Chưa có "ok" thì không bắt đầu module mới.
- Được tự chọn phương án kỹ thuật, miễn là nhanh; không hỏi những việc có thể tự quyết.
- **Thứ tự module đã chốt:** Sales → Finance → HR → Inventory → Purchasing → Projects (đã xong). Tài liệu đã xong (Phase 10). Tiếp theo đề xuất: bản dịch VI/ZH.
- **Git:** làm trên `hoapnn/prj-erp`, nhánh `vanvatso-erp` (PR từ nhánh làm việc vào `vanvatso-erp`). Không ghi đè `main`.
- Khi xuất bản: cập nhật **vào artifact cũ** (không tạo artifact mới), và **gửi file mã nguồn zip** cùng lúc.
- Khi viết lời nhắn cho người dùng, không dùng bảng hay gạch đầu dòng dày đặc nếu không cần.

## 2. Quy tắc kỹ thuật đã chốt

### Giao diện
- Giao diện CRM là chuẩn. **Không đổi phong cách CRM** khi làm trang mới. Trang mới dùng cùng ngôn ngữ thị giác: `PageHeader`, `Card`, `CardTitle`, `Btn`, `Segmented`, `Pill`, `Reveal`, `Modal`, `Drawer`.
- Mỗi màn phải chạy ở 390px và 1512px. Kiểm tra bằng ảnh chụp.
- **Không dùng `layout`/`layoutId` của framer-motion** trong thứ có thể nằm trong modal.
- Topbar do từng module tự xây (theo mẫu của Finance/HR/Inventory): waffle, ngày, tìm kiếm, chuông, nút +.
- Mỗi module có một theme màu riêng trong `platform/themes.js`.

### Routing
- Hash: `#/<module>` là trang chủ; `#/<module>/<page>` là trang con. Ví dụ `#/hr/leave`, `#/inventory/counts`, `#/sales/orders`.
- **Lưu ý khi viết test:** dùng dạng có dấu `/` giữa module và trang. Dạng `#/inventory-moves` không hoạt động và sẽ bị đưa về Home.

### Dữ liệu và store
- Mỗi module dùng zustand persist, khoá localStorage theo tenant: `vvs-<module>-v1:<tenant>`. Ngoại lệ: CRM `vvs-crm-v2:<tenant>`; platform `vvs-platform-v2`.
- **Store phải ghi xuống localStorage ngay khi khởi tạo** (gọi `setState({})` sau `create`), nếu không kiểm thử đọc storage sẽ thấy không có dữ liệu.
- Dữ liệu mẫu do `seed.js` tạo; `reset` đưa về mẫu.
- Thay đổi dữ liệu trong test qua `window.__vvsDispatch(...)` hoặc đổi hash, **không tải lại trang** sau khi ghi.

### Sự kiện và khoá
- **Khoá đánh số phải duy nhất toàn hệ thống.** Đã xảy ra sự cố: Kho dùng `receipt`, trùng với Finance (PT-), làm hỏng số phiếu thu. Kho nay dùng `stock-…`. Không thêm khoá `receipt`, `invoice`, `order`, `delivery` ở module khác. Mua hàng dùng `po`, `po-request`, `po-bill`; Finance phiếu chi `payment-out`; Dự án `project`; Tài liệu `document`.
- Mọi người nghe sự kiện phải kiểm tra `tenantId` trước khi xử lý.
- Dịch vụ nền chạy cho mọi tenant đã bật module, kể cả khi người dùng khác đăng nhập.

### Quyền
- `perm` của trang là `[resource, action]`, mặc định action là `view`. Ví dụ `perm: ['stock']` nghĩa là `stock.view`.
- Kho dùng `scope: 'all'` cho mọi vai trò vì hàng hoá là tài sản toàn công ty; vai trò quản lý của module khác (ví dụ Procurement) đang dùng `department`.
- Người dùng đã có sẵn `access.inventory = 'inventory-admin'` (Thịnh) và `'inventory-member'` (Quân) trong dữ liệu gốc: giữ nguyên.

### Phê duyệt
- Yêu cầu có `approvers` thì chỉ những người đó quyết định được.
- Module phải tự tạo lại yêu cầu còn thiếu khi khởi động (idempotent).
- Quyết định phải được xử lý ở `platform.approval.decided` để chứng từ đổi trạng thái.

### Tài sản
- Một hành động lấy nhiều số cùng lúc (ghi nhiều CCDC) không gọi `takeCode` nhiều lần trong một lần render: bộ đếm chỉ tăng sau khi render lại. Tự đánh số `next + i` và bump từng lần.
- Nhắc việc phải idempotent: kiểm tra `handled`, hộp thông báo và tập `sent` trong phiên. Thông báo "đã kết thúc" của thuê bao được sinh từ trạng thái (endedOn trong 30 ngày), không phát lúc cập nhật trạng thái (lần render đầu có thể mất).
- Thanh lý không cho người đề nghị tự duyệt; dữ liệu mẫu cho phê duyệt chờ u-long và u-bao để không đụng các test bấm Approve trên Home.

### Thu phí tenant
- Hoá đơn VVS gửi tenant dùng bộ đếm riêng `vvs.sequence` (`VVS-YYYY-00001`), không dùng `takeCode` của tenant; khoá chống trùng `inv-<tenant>-<ngày đầu kỳ>`.
- Ngày tính phí `vvs.asOf` chỉ tiến lên; job thu phí phải idempotent. Khoá do thu phí (`suspendedBy: 'billing'`) tự mở khi trả đủ; khoá tay của VVS thì không.
- Tenant bị khoá vẫn đăng nhập, xem, xuất và thanh toán được; server (G2) phải chặn ghi giống `access.can`.

### Tiền tệ, số, ngày
- VND: không có phần thập phân, dùng `toLocaleString('vi-VN')` và ký hiệu ₫.
- USD: hai số lẻ khi cần; `fmtMoney` tự xử lý.
- Ngày hôm nay của demo: **Thứ Hai 23/11/2026** (`TODAY_ISO`). Mọi tính toán quá hạn, phép, công nợ dựa trên ngày này.

### Lương Việt Nam 2026
- Các mức (BHXH 8/BHYT 1,5/BHTN 1, trần 50,6 và 106,2 triệu, giảm trừ 15,5 và 6,2 triệu, ngày công 22, phép năm 12 + 1/5 năm) nằm trong `RULES`, chỉnh được ở giao diện.
- Pháp luật thay đổi: khi có nghị định mới, người phụ trách phải cập nhật lại `RULES`. Không hard-code thêm.

## 3. Cạm bẫy đã gặp

1. **Trùng khoá đánh số** (Kho và Finance) — xem mục trên.
2. **Test đọc storage khi chưa có dữ liệu** — `JSON.parse(undefined)` lỗi. Khắc phục: ghi store ngay khi tạo.
3. **Locator trùng nhãn:** `get_by_role('button', name='Approve')` khớp cả tab "Approved"; `get_by_label('Name')` khớp nhiều ô; nút "New document" có ở topbar và trang. Dùng `exact=True`, `.first` hoặc khoanh vùng trong `[role=dialog]`.
4. **Sau đăng nhập, hash chưa đổi kịp** — test chụp nhầm trang Sales. Khắc phục: chờ, rồi điều hướng lại.
5. **`ok()` trong test nhận 2 tham số** — đừng truyền thêm đối số thứ ba.
6. **`modules.remote.json` không do build sinh ra** — phải liệt kê đủ module khi thử MFE.
7. **Vai trò quản lý trong test:** Lena và Marcus là trưởng nhóm (`hr-lead`), có quyền duyệt đơn của nhóm mình; test phải xét đúng quan hệ báo cáo.

## 4. Người dùng demo và tài khoản thử nghiệm

Dùng `legacy_shim.py` (`SHIM`) để đăng nhập nhanh; `session/login` nhận `tenantId` và `userId`.

| Tenant | Người dùng thường dùng | Vai trò chính |
|---|---|---|
| vvs | ava | Trưởng bán hàng; HR team lead; inventory-viewer |
| vvs | u-minh | CEO; duyệt bảng lương |
| vvs | u-han | HR admin |
| vvs | u-thinh | Trưởng vận hành; inventory-admin (duyệt kiểm kê); procurement-admin |
| vvs | u-quan | Thủ kho; inventory-member; procurement-requester |
| vvs | u-trang | Kế toán trưởng; finance-admin; procurement-manager (duyệt đơn mua vượt ngưỡng) |
| vvs | u-mai, u-vy | projects-manager (quản lý NWS/ATL/SUM và WEB; duyệt giờ của dự án mình) |
| vvs | u-bao | projects-admin (đơn giá giờ mặc định) |
| vvs | u-nam, u-khoa, u-ngoc, ava | projects-member (chỉ thấy dự án mình tham gia) |
| vvs | u-minh | projects-viewer |
| anphu | ap-thao / ap-quang / ap-dung, ap-tai | projects-admin / projects-manager (TET) / projects-member |
| vvs | u-tuan | Nhân viên hỗ trợ (đang nghỉ 23/11) |
| vvs | lena, marcus | Trưởng nhóm CRM/Sales |
| anphu | ap-dung | Nhân viên bán hàng (so-member) |
| anphu | ap-tai | Trưởng kho (inventory-admin, procurement-member) |

## 5. Đường dẫn và công cụ

- Repo: `/home/claude/vanvatso-erp` (nhánh `main`, không có remote).
- Test: `/home/claude/tools/` — chạy bằng `python3 <file>.py [W H]`; Chrome ở `/usr/bin/google-chrome`.
- Zip mã nguồn: `git archive -o /home/claude/vanvatso-erp-source.zip HEAD`.
- Build artifact demo: `npx vite build --mode single` → `dist-single/`. **Không** ghi vào `dist` khi làm việc thử.
- Artifact đã đăng: slug `d7e1ccef-e172-446e-8a08-ee32687411ee`, đường dẫn `https://claude.ai/artifact/TfAdJDrBXxYrVQgGfoTPbs`. Cập nhật bằng `publish_files` với `base_version` là phiên bản hiện hành (lấy từ `get_artifact`).
- Plan gốc (artifact khác): `https://claude.ai/artifact/Sr9tvM8Kzgh2yuHFHUFk1K`.

## 6. Quy ước commit

- Mỗi module một commit, thông điệp mô tả nội dung chính.
- Kết thúc thông điệp bằng hai dòng:
  ```
  Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01UdSSrZmBuGZegBAmtt5kFc
  ```
  Các commit trước dùng `Claude Sonnet 5.5`; giữ nguyên lịch sử cũ.
- Không commit file bí mật. `dist`, `dist-single`, `node_modules` đã nằm trong `.gitignore`.

## 7. Điều chưa rõ / cần hỏi người phụ trách khi tiếp tục

- Mua hàng (Purchasing) có làm trước Dự án và Tài liệu không? Đề xuất: có.
- Có cần bản dịch tiếng Việt/tiếng Trung ngay không, hay để sau khi đủ module?
- Khi chuyển sang tài khoản mới, artifact cũ thuộc tài khoản cũ. Cần quyết định có giữ link cũ không.
