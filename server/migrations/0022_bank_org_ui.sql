-- Màn hình ngân hàng / tỷ giá / pháp nhân: cho phép đổi tên, bật tắt, đặt mặc định tài khoản ngân hàng (mỗi lần tăng version 1)
GRANT UPDATE (account_name, is_default, active, version) ON bank_account TO erp_app;
