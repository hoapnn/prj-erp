# Các lớp nghiệp vụ và mô hình dữ liệu của Vạn Vật Số ERP {#lop-nghiep-vu}

Hệ thống có **bốn lớp xếp chồng**: Vạn Vật Số vận hành nền tảng, mỗi khách hàng là một tenant được cấp module và seat, quản trị viên của khách hàng tự phân quyền cho người của mình, rồi nhân viên làm việc trong từng phân hệ theo vai trò.

- Vạn Vật Số chỉ quyết định khách hàng được dùng gì (gói, module, số seat, trạng thái), không cấu hình người dùng bên trong.[](source:console)
- Quản trị viên khách hàng quyết định ai làm gì: phòng ban, vai trò theo từng module và phạm vi dữ liệu.[](source:roles)
- Mỗi phân hệ kiểm tra quyền bằng `can(module, tài nguyên, hành động)` rồi lọc dữ liệu theo phạm vi của vai trò.
- Dữ liệu của mọi lớp đều tách theo tenant; mô hình đề xuất dùng cột `tenant_id` trên mọi bảng.

@answer scope="Theo mã nguồn nhánh vanvatso-erp sau phân hệ Tài liệu; mô hình dữ liệu là đề xuất cho backend, hiện dữ liệu nằm trong localStorage theo tenant"
@meta quality_profile=standard locale=vi
@source console title="Console vận hành" path=src/shell/Console.jsx lines=1:20
@source tenants title="Tenant, gói, nhân viên VVS" path=src/platform/data/tenants.js lines=1:30
@source roles title="Quyền, phạm vi và vai trò" path=src/platform/data/erp.js lines=100:135
@source spec title="Đặc tả nghiệp vụ" path=spec.md lines=11:35

## Bốn lớp nằm ở đâu và nối với nhau thế nào? {#cac-lop}

@diagram architecture id=layers source=lop.architecture.json title="Các lớp nghiệp vụ theo đối tượng"

@steps id=onboarding
| s1 | Console vận hành | Nhân viên VVS (vai trò owner) tạo tenant, chọn gói và đặt trạng thái active, trial hoặc suspended. Vai trò support chỉ xem và mở tenant để hỗ trợ. | layers | console |
| s2 | Licence và seat | Bật từng module cho tenant và đặt số seat. Seat không được nhỏ hơn số người đang giữ vai trò trong module đó. | layers | licence |
| s3 | Quản trị viên khách hàng | Người đầu tiên được mời với vai trò `org-admin`. Có thể thêm `user-manager` để lo việc nhân sự và `auditor` để chỉ xem. | layers | org_admin |
| s4 | Người dùng, phòng ban | Dựng cây phòng ban, mời người, bật MFA theo chính sách, đình chỉ khi nghỉ việc. | layers | users |
| s5 | Vai trò và phạm vi | Gán cho mỗi người tối đa một vai trò trong mỗi module; vai trò mang tập quyền và phạm vi own, team, department hoặc all. | layers | roles |
| s6 | 8 phân hệ nghiệp vụ | Nhân viên làm việc trong phân hệ; phê duyệt, số chứng từ và thông báo đi qua dịch vụ dùng chung. | layers | modules |

## Mỗi đối tượng được làm gì? {#doi-tuong}

| Đối tượng | Được làm | Không làm được |
| --- | --- | --- |
| Nhân viên VVS, owner | Tạo và đình chỉ tenant, đổi gói, bật module, cấp seat, mở tenant với quyền quản trị | Sửa dữ liệu nghiệp vụ khi chưa mở tenant |
| Nhân viên VVS, support | Xem tenant và licence, mở tenant để hỗ trợ | Đổi gói, trạng thái, seat {caution:Chỉ xem} |
| Quản trị viên khách hàng (`org-admin`) | Người dùng, phòng ban, vai trò, bảo mật, cấu hình kinh doanh, xuất audit | Vượt số seat hoặc bật module chưa có licence |
| Quản lý người dùng (`user-manager`) | Mời, sửa người dùng, cây phòng ban | Xoá người, đổi vai trò và bảo mật |
| Kiểm toán (`auditor`) | Xem mọi trang quản trị, xuất audit | Mọi thay đổi |
| Quản trị phân hệ (ví dụ `crm-admin`, `finance-admin`) | Toàn bộ chức năng và cài đặt của phân hệ | Quyền ở phân hệ khác |
| Nhân viên nghiệp vụ | Việc của vai trò, trong phạm vi được giao; gửi và duyệt yêu cầu khi được chỉ định | Tự duyệt yêu cầu của mình |

## Quyền được tính thế nào trong một phân hệ? {#quyen}

| Phạm vi | Người dùng thấy |
| --- | --- |
| `own` | Bản ghi của chính mình (ví dụ Sales rep, Requester) |
| `team` | Bản ghi của tuyến báo cáo bên dưới mình |
| `department` | Bản ghi của phòng ban mình và các phòng con |
| `all` | Toàn bộ bản ghi của tenant |

@callout level=note title="Ba lớp kiểm tra nối tiếp"
Licence quyết định module có hiện ra hay không. Vai trò quyết định hành động nào được phép. Phạm vi quyết định bản ghi nào được thấy. Thao tác cần duyệt còn phải qua hộp phê duyệt chung: chỉ người có quyền `approve` và nằm trong danh sách người duyệt mới quyết định được.

## Mô hình dữ liệu nền tảng: VVS, tenant, tổ chức, phân quyền {#du-lieu-nen-tang}

@diagram erd id=platform-model source=erd-nen-tang.erd.json title="Dữ liệu nền tảng"

Bảng `tenant_module` là licence: một dòng cho mỗi module được cấp, kèm số seat. Bảng `user_module_role` giữ đúng quy tắc hiện tại: mỗi người có tối đa một vai trò trong mỗi module. Vai trò có sẵn để `tenant_id` trống; vai trò tuỳ chỉnh thuộc một tenant. Cột `department.parent_id` và `app_user.manager_id` trỏ về chính bảng đó để dựng cây phòng ban và tuyến báo cáo.

## Mô hình dữ liệu bán hàng, tài chính, kho, mua hàng {#du-lieu-mua-ban}

@diagram erd id=trade-model source=erd-mua-ban.erd.json title="Dữ liệu mua bán"

Tồn kho không lưu thành cột: nó được cộng từ các dòng của `stock_move` đã ghi sổ. Một lần nhận hàng (`po_receipt`) sinh đúng một phiếu nhập trong `stock_move`; một đơn bán giao đủ sinh đúng một phiếu xuất. Hóa đơn mua có thể gắn một dự án qua `project_id`.

## Mô hình dữ liệu nhân sự, dự án, tài liệu {#du-lieu-noi-bo}

@diagram erd id=internal-model source=erd-nhan-su-du-an-tai-lieu.erd.json title="Dữ liệu nhân sự, dự án, tài liệu"

Các cột trỏ ra ngoài nhóm này không vẽ đường nối để sơ đồ dễ đọc: `user_id`, `owner_id`, `manager_id`, `assignee_id` trỏ tới `app_user`; `approval_id` trỏ tới `approval`; `partner_id` trỏ tới `partner`; `deal_id` trỏ tới `deal`. Liên kết tài liệu (`doc_link`) và chia sẻ (`doc_share`) dùng cặp loại và id để trỏ tới khách hàng, deal, dự án, đơn bán, hợp đồng, phòng ban, vai trò hoặc người.

## Quy ước chung khi đưa mô hình lên backend {#quy-uoc}

@list id=conventions
Mọi bảng nghiệp vụ có `tenant_id` và chính sách row level security theo tenant; số chứng từ là duy nhất trong cặp (`tenant_id`, `number`).
Bộ đếm số chứng từ nằm trong `doc_sequence` và tăng bằng `UPDATE … RETURNING` ở server, không tăng ở trình duyệt.
Sự kiện giữa các phân hệ ghi vào `event_outbox` cùng giao dịch với chứng từ, rồi mới phát ra hàng đợi.
Tiền VND lưu số nguyên đồng; tiền tệ khác lưu `numeric` kèm mã tiền tệ và tỷ giá lúc ghi.
Lương và người phụ thuộc chỉ nằm ở `employee` và `payslip`; phân hệ Tài liệu chỉ nhận loại hợp đồng và ngày hết hạn.
