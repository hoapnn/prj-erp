-- Sổ cái kế toán (Q6, Q7 = B, Q8 = C, Q3 = C; E1: TT99 mặc định cho tenant mới). DB Plan v3, Phần D dòng 0009.
-- Nguyên tắc:
--   · Hệ thống tài khoản là dữ liệu: gl_chart + gl_chart_account (TT99, TT200, TT133 nạp từ src/platform/accounting);
--     mỗi tenant có bản gl_account theo chế độ đã chọn, tự mở tài khoản chi tiết (TT99: quy chế mở tài khoản).
--   · Mỗi chứng từ tài chính sinh đúng một bút toán trong cùng giao dịch: cách hạch toán tính ở JS thuần
--     (src/platform/accounting/posting.js), CSDL giữ: bút toán cân, chỉ thêm, ngày trong kỳ mở, tài khoản chi tiết đang dùng,
--     và lúc COMMIT hoá đơn phát hành / huỷ, phiếu thu phải có bút toán tương ứng (không thể quên hạch toán).
--   · Sửa sai = bút toán đảo + bút toán mới. Tiền trên sổ là bigint đơn vị nhỏ nhất của tiền hạch toán.
-- Mã lỗi mới: VV017 bút toán không cân / thiếu bút toán · VV018 tài khoản không hạch toán được

-- ───────────────────────── Hệ thống tài khoản ─────────────────────────
CREATE TABLE gl_chart (
  id text PRIMARY KEY CHECK (id IN ('tt99', 'tt200', 'tt133')),
  name text NOT NULL,
  legal_ref text NOT NULL,
  valid_from date NOT NULL,
  valid_to date
);
INSERT INTO gl_chart (id, name, legal_ref, valid_from, valid_to) VALUES
  ('tt99', 'Chế độ kế toán doanh nghiệp (TT99)', 'Thông tư 99/2025/TT-BTC', '2026-01-01', NULL),
  ('tt200', 'Chế độ kế toán doanh nghiệp (TT200)', 'Thông tư 200/2014/TT-BTC', '2015-01-01', '2025-12-31'),
  ('tt133', 'Chế độ kế toán doanh nghiệp nhỏ và vừa (TT133)', 'Thông tư 133/2016/TT-BTC', '2017-01-01', NULL);

CREATE TABLE gl_chart_account (
  chart_id text NOT NULL REFERENCES gl_chart(id),
  code text NOT NULL CHECK (code ~ '^\d{3,8}$'),
  parent_code text,
  name text NOT NULL,
  name_en text NOT NULL DEFAULT '',
  type text NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'revenue', 'expense', 'summary')),
  normal text NOT NULL CHECK (normal IN ('debit', 'credit', 'none')),
  level int NOT NULL CHECK (level BETWEEN 1 AND 6),
  PRIMARY KEY (chart_id, code),
  FOREIGN KEY (chart_id, parent_code) REFERENCES gl_chart_account(chart_id, code)
);
INSERT INTO gl_chart_account (chart_id, code, parent_code, name, name_en, type, normal, level) VALUES
  ('tt99', '111', NULL, 'Tiền mặt', 'Cash on hand', 'asset', 'debit', 1),
  ('tt99', '112', NULL, 'Tiền gửi không kỳ hạn', 'Demand deposits', 'asset', 'debit', 1),
  ('tt99', '113', NULL, 'Tiền đang chuyển', 'Cash in transit', 'asset', 'debit', 1),
  ('tt99', '121', NULL, 'Chứng khoán kinh doanh', 'Trading securities', 'asset', 'debit', 1),
  ('tt99', '128', NULL, 'Đầu tư nắm giữ đến ngày đáo hạn', 'Held-to-maturity investments', 'asset', 'debit', 1),
  ('tt99', '1281', '128', 'Tiền gửi có kỳ hạn', 'Term deposits', 'asset', 'debit', 2),
  ('tt99', '1282', '128', 'Trái phiếu', 'Bonds', 'asset', 'debit', 2),
  ('tt99', '1283', '128', 'Cho vay', 'Loans', 'asset', 'debit', 2),
  ('tt99', '1288', '128', 'Các khoản đầu tư khác nắm giữ đến ngày đáo hạn', 'Other held-to-maturity investments', 'asset', 'debit', 2),
  ('tt99', '131', NULL, 'Phải thu của khách hàng', 'Receivables from customers', 'asset', 'debit', 1),
  ('tt99', '133', NULL, 'Thuế GTGT được khấu trừ', 'Deductible VAT', 'asset', 'debit', 1),
  ('tt99', '1331', '133', 'Thuế GTGT được khấu trừ của hàng hóa, dịch vụ', 'Deductible VAT on goods and services', 'asset', 'debit', 2),
  ('tt99', '1332', '133', 'Thuế GTGT được khấu trừ của TSCĐ', 'Deductible VAT on fixed assets', 'asset', 'debit', 2),
  ('tt99', '136', NULL, 'Phải thu nội bộ', 'Intra-company receivables', 'asset', 'debit', 1),
  ('tt99', '1361', '136', 'Vốn kinh doanh ở đơn vị trực thuộc', 'Capital in dependent units', 'asset', 'debit', 2),
  ('tt99', '1362', '136', 'Phải thu nội bộ về chênh lệch tỷ giá', 'Intra-company receivables on exchange differences', 'asset', 'debit', 2),
  ('tt99', '1363', '136', 'Phải thu nội bộ về chi phí đi vay đủ điều kiện được vốn hoá', 'Internal receivables for capitalisable borrowing costs', 'asset', 'debit', 2),
  ('tt99', '1368', '136', 'Phải thu nội bộ khác', 'Other intra-company receivables', 'asset', 'debit', 2),
  ('tt99', '138', NULL, 'Phải thu khác', 'Other receivables', 'asset', 'debit', 1),
  ('tt99', '1381', '138', 'Tài sản thiếu chờ xử lý', 'Shortage of assets awaiting resolution', 'asset', 'debit', 2),
  ('tt99', '1383', '138', 'Thuế TTĐB của hàng nhập khẩu', 'Special consumption tax on imports', 'asset', 'debit', 2),
  ('tt99', '1388', '138', 'Phải thu khác', 'Other receivables', 'asset', 'debit', 2),
  ('tt99', '141', NULL, 'Tạm ứng', 'Advances', 'asset', 'debit', 1),
  ('tt99', '151', NULL, 'Hàng mua đang đi đường', 'Goods in transit', 'asset', 'debit', 1),
  ('tt99', '152', NULL, 'Nguyên liệu, vật liệu', 'Raw materials', 'asset', 'debit', 1),
  ('tt99', '153', NULL, 'Công cụ, dụng cụ', 'Tools and supplies', 'asset', 'debit', 1),
  ('tt99', '154', NULL, 'Chi phí sản xuất, kinh doanh dở dang', 'Work in progress', 'asset', 'debit', 1),
  ('tt99', '155', NULL, 'Sản phẩm', 'Products', 'asset', 'debit', 1),
  ('tt99', '156', NULL, 'Hàng hóa', 'Merchandise', 'asset', 'debit', 1),
  ('tt99', '157', NULL, 'Hàng gửi đi bán', 'Goods sent for sale', 'asset', 'debit', 1),
  ('tt99', '158', NULL, 'Nguyên liệu, vật tư tại kho bảo thuế', 'Goods in bonded warehouse', 'asset', 'debit', 1),
  ('tt99', '171', NULL, 'Giao dịch mua, bán lại trái phiếu chính phủ', 'Government bond repurchase transactions', 'asset', 'debit', 1),
  ('tt99', '211', NULL, 'Tài sản cố định hữu hình', 'Tangible fixed assets', 'asset', 'debit', 1),
  ('tt99', '212', NULL, 'Tài sản cố định thuê tài chính', 'Finance-leased fixed assets', 'asset', 'debit', 1),
  ('tt99', '213', NULL, 'Tài sản cố định vô hình', 'Intangible fixed assets', 'asset', 'debit', 1),
  ('tt99', '214', NULL, 'Hao mòn tài sản cố định', 'Accumulated depreciation', 'asset', 'credit', 1),
  ('tt99', '2141', '214', 'Hao mòn TSCĐ hữu hình', 'Of tangible fixed assets', 'asset', 'credit', 2),
  ('tt99', '2142', '214', 'Hao mòn TSCĐ thuê tài chính', 'Of finance-leased assets', 'asset', 'credit', 2),
  ('tt99', '2143', '214', 'Hao mòn TSCĐ vô hình', 'Of intangible fixed assets', 'asset', 'credit', 2),
  ('tt99', '2147', '214', 'Hao mòn BĐSĐT', 'Depreciation of investment property', 'asset', 'credit', 2),
  ('tt99', '215', NULL, 'Tài sản s i nh học', 'Biological assets', 'asset', 'debit', 1),
  ('tt99', '2151', '215', 'Súc vật nuôi cho sản phẩm định kỳ', 'Livestock for recurring produce', 'asset', 'debit', 2),
  ('tt99', '21511', '2151', 'Súc vật nuôi cho sản phẩm định kỳ chưa đạt đến giai đoạn trưởng thành', 'Immature livestock for recurring produce', 'asset', 'debit', 3),
  ('tt99', '21512', '2151', 'Súc vật nuôi cho sản phẩm định kỳ đạt đến giai đoạn trưởng thành', 'Mature livestock for recurring produce', 'asset', 'debit', 3),
  ('tt99', '215121', '21512', 'Nguyên giá', 'Cost', 'asset', 'debit', 4),
  ('tt99', '215122', '21512', 'Giá trị khấu hao lũy kế', 'Accumulated depreciation', 'asset', 'credit', 4),
  ('tt99', '2152', '215', 'Súc vật nuôi lấy sản phẩm một lần', 'Livestock for one-time produce', 'asset', 'debit', 2),
  ('tt99', '2153', '215', 'Cây trồng theo mùa vụ hoặc lấy sản phẩm một lần', 'Seasonal or one-time harvest crops', 'asset', 'debit', 2),
  ('tt99', '217', NULL, 'Bất động sản đầu tư', 'Investment property', 'asset', 'debit', 1),
  ('tt99', '221', NULL, 'Đầu tư vào công ty con', 'Investments in subsidiaries', 'asset', 'debit', 1),
  ('tt99', '222', NULL, 'Đầu tư vào công ty liên doanh, liên kết', 'Investments in joint ventures and associates', 'asset', 'debit', 1),
  ('tt99', '228', NULL, 'Đầu tư khác', 'Other investments', 'asset', 'debit', 1),
  ('tt99', '2281', '228', 'Đầu tư góp vốn vào đơn vị khác', 'Capital contributions to other entities', 'asset', 'debit', 2),
  ('tt99', '2288', '228', 'Đầu tư khác', 'Other investments', 'asset', 'debit', 2),
  ('tt99', '229', NULL, 'Dự phòng tổn thất tài sản', 'Provisions for asset losses', 'asset', 'credit', 1),
  ('tt99', '2291', '229', 'Dự phòng giảm giá chứng khoán kinh doanh', 'For trading securities', 'asset', 'credit', 2),
  ('tt99', '2292', '229', 'Dự phòng tổn thất đầu tư vào đơn vị khác', 'For investments in other entities', 'asset', 'credit', 2),
  ('tt99', '2293', '229', 'Dự phòng phải thu khó đòi', 'For doubtful receivables', 'asset', 'credit', 2),
  ('tt99', '2294', '229', 'Dự phòng giảm giá hàng tồn kho', 'For inventory write-down', 'asset', 'credit', 2),
  ('tt99', '2295', '229', 'Dự phòng tổn thất tài sản sinh học', 'Provision for losses of biological assets', 'asset', 'credit', 2),
  ('tt99', '241', NULL, 'Xây dựng cơ bản dở dang', 'Construction in progress', 'asset', 'debit', 1),
  ('tt99', '2411', '241', 'Mua sắm TSCĐ', 'Fixed asset purchases', 'asset', 'debit', 2),
  ('tt99', '2412', '241', 'Xây dựng cơ bản', 'Construction', 'asset', 'debit', 2),
  ('tt99', '2413', '241', 'Sửa chữa, bảo dưỡng định kỳ TSCĐ', 'Periodic repair and maintenance of fixed assets', 'asset', 'debit', 2),
  ('tt99', '2414', '241', 'Nâng cấp, cải tạo TSCĐ', 'Upgrades and renovations of fixed assets', 'asset', 'debit', 2),
  ('tt99', '242', NULL, 'Chi phí chờ phân bổ', 'Deferred expenses', 'asset', 'debit', 1),
  ('tt99', '243', NULL, 'Tài sản thuế thu nhập hoãn lại', 'Deferred tax assets', 'asset', 'debit', 1),
  ('tt99', '244', NULL, 'Ký quỹ, ký cược', 'Pledges, mortgages and deposits', 'asset', 'debit', 1),
  ('tt99', '331', NULL, 'Phải trả cho người bán', 'Payables to suppliers', 'liability', 'credit', 1),
  ('tt99', '332', NULL, 'Phải trả cổ tức, lợi nhuận', 'Dividends and profits payable', 'liability', 'credit', 1),
  ('tt99', '333', NULL, 'Thuế và các khoản phải nộp Nhà nước', 'Taxes and amounts payable to the State', 'liability', 'credit', 1),
  ('tt99', '3331', '333', 'Thuế giá trị gia tăng phải nộp', 'VAT payable', 'liability', 'credit', 2),
  ('tt99', '33311', '3331', 'Thuế GTGT đầu ra', 'Output VAT', 'liability', 'credit', 3),
  ('tt99', '33312', '3331', 'Thuế GTGT hàng nhập khẩu', 'VAT on imports', 'liability', 'credit', 3),
  ('tt99', '3332', '333', 'Thuế tiêu thụ đặc biệt', 'Special consumption tax', 'liability', 'credit', 2),
  ('tt99', '3333', '333', 'Thuế xuất, nhập khẩu', 'Import and export duties', 'liability', 'credit', 2),
  ('tt99', '3334', '333', 'Thuế thu nhập doanh nghiệp', 'Corporate income tax', 'liability', 'credit', 2),
  ('tt99', '3335', '333', 'Thuế thu nhập cá nhân', 'Personal income tax', 'liability', 'credit', 2),
  ('tt99', '3336', '333', 'Thuế tài nguyên', 'Natural resource tax', 'liability', 'credit', 2),
  ('tt99', '3337', '333', 'Thuế nhà đất, tiền thuê đất', 'Land and housing tax, land rent', 'liability', 'credit', 2),
  ('tt99', '3338', '333', 'Thuế bảo vệ môi trường và các loại thuế khác', 'Environmental protection tax and other taxes', 'liability', 'credit', 2),
  ('tt99', '33381', '3338', 'Thuế bảo vệ môi trường', 'Environmental protection tax', 'liability', 'credit', 3),
  ('tt99', '33382', '3338', 'Các loại thuế khác', 'Other taxes', 'liability', 'credit', 3),
  ('tt99', '3339', '333', 'Phí, lệ phí và các khoản phải nộp khác', 'Fees, charges and other amounts payable', 'liability', 'credit', 2),
  ('tt99', '334', NULL, 'Phải trả người lao động', 'Payables to employees', 'liability', 'credit', 1),
  ('tt99', '335', NULL, 'Chi phí phải trả', 'Accrued expenses', 'liability', 'credit', 1),
  ('tt99', '336', NULL, 'Phải trả nội bộ', 'Intra-company payables', 'liability', 'credit', 1),
  ('tt99', '3361', '336', 'Phải trả nội bộ về vốn kinh doanh', 'On business capital', 'liability', 'credit', 2),
  ('tt99', '3362', '336', 'Phải trả nội bộ về chênh lệch tỷ giá', 'On exchange differences', 'liability', 'credit', 2),
  ('tt99', '3363', '336', 'Phải trả nội bộ về chi phí đi vay đủ điều kiện được vốn hoá', 'Internal payables for capitalisable borrowing costs', 'liability', 'credit', 2),
  ('tt99', '3368', '336', 'Phải trả nội bộ khác', 'Other intra-company payables', 'liability', 'credit', 2),
  ('tt99', '337', NULL, 'Thanh toán theo tiến độ hợp đồng xây dựng', 'Progress billings on construction contracts', 'liability', 'credit', 1),
  ('tt99', '338', NULL, 'Phải trả, phải nộp khác', 'Other payables', 'liability', 'credit', 1),
  ('tt99', '3381', '338', 'Tài sản thừa chờ giải quyết', 'Surplus assets awaiting resolution', 'liability', 'credit', 2),
  ('tt99', '3382', '338', 'Kinh phí công đoàn', 'Trade union fees', 'liability', 'credit', 2),
  ('tt99', '3383', '338', 'Bảo hiểm xã hội', 'Social insurance', 'liability', 'credit', 2),
  ('tt99', '3384', '338', 'Bảo hiểm y tế', 'Health insurance', 'liability', 'credit', 2),
  ('tt99', '3386', '338', 'Bảo hiểm thất nghiệp', 'Unemployment insurance', 'liability', 'credit', 2),
  ('tt99', '3387', '338', 'Doanh thu chờ phân bổ', 'Unearned revenue', 'liability', 'credit', 2),
  ('tt99', '3388', '338', 'Phải trả, phải nộp khác', 'Other payables', 'liability', 'credit', 2),
  ('tt99', '341', NULL, 'Vay và nợ thuê tài chính', 'Borrowings and finance lease liabilities', 'liability', 'credit', 1),
  ('tt99', '3411', '341', 'Các khoản đi vay', 'Borrowings', 'liability', 'credit', 2),
  ('tt99', '3412', '341', 'Nợ thuê tài chính', 'Finance lease liabilities', 'liability', 'credit', 2),
  ('tt99', '343', NULL, 'Trái phiếu phát hành', 'Bonds issued', 'liability', 'credit', 1),
  ('tt99', '3431', '343', 'Trái phiếu thường', 'Ordinary bonds', 'liability', 'credit', 2),
  ('tt99', '3432', '343', 'Trái phiếu chuyển đổi', 'Convertible bonds', 'liability', 'credit', 2),
  ('tt99', '344', NULL, 'Nhận ký quỹ, ký cược', 'Deposits received', 'liability', 'credit', 1),
  ('tt99', '347', NULL, 'Thuế thu nhập hoãn lại phải trả', 'Deferred tax liabilities', 'liability', 'credit', 1),
  ('tt99', '352', NULL, 'Dự phòng phải trả', 'Provisions', 'liability', 'credit', 1),
  ('tt99', '3521', '352', 'Dự phòng bảo hành sản phẩm, hàng hóa', 'For product warranties', 'liability', 'credit', 2),
  ('tt99', '3522', '352', 'Dự phòng bảo hành công trình xây dựng', 'For construction warranties', 'liability', 'credit', 2),
  ('tt99', '3523', '352', 'Dự phòng tái cơ cấu doanh nghiệp', 'For restructuring', 'liability', 'credit', 2),
  ('tt99', '3525', '352', 'Dự phòng phải trả khác', 'Other provisions', 'liability', 'credit', 2),
  ('tt99', '353', NULL, 'Quỹ khen thưởng, phúc lợi', 'Bonus and welfare funds', 'liability', 'credit', 1),
  ('tt99', '3531', '353', 'Quỹ khen thưởng', 'Bonus fund', 'liability', 'credit', 2),
  ('tt99', '3532', '353', 'Quỹ phúc lợi', 'Welfare fund', 'liability', 'credit', 2),
  ('tt99', '3533', '353', 'Quỹ phúc lợi đã hình thành TSCĐ', 'Welfare fund used for fixed assets', 'liability', 'credit', 2),
  ('tt99', '3534', '353', 'Quỹ thưởng ban quản lý điều hành công ty', 'Executive management bonus fund', 'liability', 'credit', 2),
  ('tt99', '356', NULL, 'Quỹ phát triển khoa học và công nghệ', 'Science and technology development fund', 'liability', 'credit', 1),
  ('tt99', '3561', '356', 'Quỹ phát triển khoa học và công nghệ', 'Fund', 'liability', 'credit', 2),
  ('tt99', '3562', '356', 'Quỹ phát triển khoa học và công nghệ đã hình thành tài sản', 'Fund used for fixed assets', 'liability', 'credit', 2),
  ('tt99', '357', NULL, 'Quỹ bình ổn giá', 'Price stabilisation fund', 'liability', 'credit', 1),
  ('tt99', '411', NULL, 'Vốn đầu tư của chủ sở hữu', 'Owners'' invested capital', 'equity', 'credit', 1),
  ('tt99', '4111', '411', 'Vốn góp của chủ sở hữu', 'Contributed capital', 'equity', 'credit', 2),
  ('tt99', '41111', '4111', 'Cổ phiếu phổ thông có quyền biểu quyết', 'Ordinary shares with voting rights', 'equity', 'credit', 3),
  ('tt99', '41112', '4111', 'Cổ phiếu ưu đãi', 'Preferred shares', 'equity', 'credit', 3),
  ('tt99', '4112', '411', 'Thặng dư vốn', 'Share premium', 'equity', 'credit', 2),
  ('tt99', '4113', '411', 'Quyền chọn chuyển đổi trái phiếu', 'Bond conversion options', 'equity', 'credit', 2),
  ('tt99', '4118', '411', 'Vốn khác', 'Other capital', 'equity', 'credit', 2),
  ('tt99', '412', NULL, 'Chênh lệch đánh giá lại tài sản', 'Asset revaluation differences', 'equity', 'credit', 1),
  ('tt99', '413', NULL, 'Chênh lệch tỷ giá hối đoái', 'Foreign exchange differences', 'equity', 'credit', 1),
  ('tt99', '414', NULL, 'Quỹ đầu tư phát triển', 'Development investment fund', 'equity', 'credit', 1),
  ('tt99', '418', NULL, 'Các quỹ khác thuộc vốn chủ sở hữu', 'Other owners'' funds', 'equity', 'credit', 1),
  ('tt99', '419', NULL, 'Cổ phiếu mua lại của chính mình', 'Treasury shares', 'equity', 'debit', 1),
  ('tt99', '421', NULL, 'Lợi nhuận sau thuế chưa phân phối', 'Undistributed profit after tax', 'equity', 'credit', 1),
  ('tt99', '4211', '421', 'Lợi nhuận sau thuế chưa phân phối lũy kế đến cuối năm trước', 'Previous years', 'equity', 'credit', 2),
  ('tt99', '4212', '421', 'Lợi nhuận sau thuế chưa phân phối năm nay', 'Current year', 'equity', 'credit', 2),
  ('tt99', '511', NULL, 'Doanh thu bán hàng và cung cấp dịch vụ', 'Revenue from sales and services', 'revenue', 'credit', 1),
  ('tt99', '515', NULL, 'Doanh thu hoạt động tài chính', 'Financial income', 'revenue', 'credit', 1),
  ('tt99', '521', NULL, 'Các khoản giảm trừ doanh thu', 'Revenue deductions', 'revenue', 'debit', 1),
  ('tt99', '621', NULL, 'Chi phí nguyên liệu, vật liệu trực tiếp', 'Direct materials', 'expense', 'debit', 1),
  ('tt99', '622', NULL, 'Chi phí nhân công trực tiếp', 'Direct labour', 'expense', 'debit', 1),
  ('tt99', '623', NULL, 'Chi phí sử dụng máy thi công', 'Construction machinery costs', 'expense', 'debit', 1),
  ('tt99', '6231', '623', 'Chi phí nhân công', 'Labour costs', 'expense', 'debit', 2),
  ('tt99', '6232', '623', 'Chi phí vật liệu', 'Materials', 'expense', 'debit', 2),
  ('tt99', '6233', '623', 'Chi phí dụng cụ sản xuất', 'Production tools', 'expense', 'debit', 2),
  ('tt99', '6234', '623', 'Chi phí khấu hao máy thi công', 'Depreciation of construction machinery', 'expense', 'debit', 2),
  ('tt99', '6237', '623', 'Chi phí dịch vụ mua ngoài', 'Outsourced services', 'expense', 'debit', 2),
  ('tt99', '6238', '623', 'Chi phí bằng tiền khác', 'Other cash expenses', 'expense', 'debit', 2),
  ('tt99', '627', NULL, 'Chi phí sản xuất chung', 'Production overheads', 'expense', 'debit', 1),
  ('tt99', '6271', '627', 'Chi phí nhân viên phân xưởng', 'Factory staff costs', 'expense', 'debit', 2),
  ('tt99', '6272', '627', 'Chi phí vật liệu', 'Materials', 'expense', 'debit', 2),
  ('tt99', '6273', '627', 'Chi phí dụng cụ sản xuất', 'Production tools', 'expense', 'debit', 2),
  ('tt99', '6274', '627', 'Chi phí khấu hao TSCĐ', 'Depreciation of fixed assets', 'expense', 'debit', 2),
  ('tt99', '6275', '627', 'Thuế, phí, lệ phí', 'Taxes, fees and charges', 'expense', 'debit', 2),
  ('tt99', '6277', '627', 'Chi phí dịch vụ mua ngoài', 'Outsourced services', 'expense', 'debit', 2),
  ('tt99', '6278', '627', 'Chi phí bằng tiền khác', 'Other cash expenses', 'expense', 'debit', 2),
  ('tt99', '632', NULL, 'Giá vốn hàng bán', 'Cost of goods sold', 'expense', 'debit', 1),
  ('tt99', '635', NULL, 'Chi phí tài chính', 'Financial expenses', 'expense', 'debit', 1),
  ('tt99', '641', NULL, 'Chi phí bán hàng', 'Selling expenses', 'expense', 'debit', 1),
  ('tt99', '6411', '641', 'Chi phí nhân viên', 'Staff', 'expense', 'debit', 2),
  ('tt99', '6412', '641', 'Chi phí vật liệu, bao bì', 'Materials and packaging', 'expense', 'debit', 2),
  ('tt99', '6413', '641', 'Chi phí dụng cụ, đồ dùng', 'Tools and supplies', 'expense', 'debit', 2),
  ('tt99', '6414', '641', 'Chi phí khấu hao TSCĐ', 'Depreciation', 'expense', 'debit', 2),
  ('tt99', '6415', '641', 'Thuế, phí, lệ phí', 'Warranty', 'expense', 'debit', 2),
  ('tt99', '6417', '641', 'Chi phí dịch vụ mua ngoài', 'Outside services', 'expense', 'debit', 2),
  ('tt99', '6418', '641', 'Chi phí bằng tiền khác', 'Other cash expenses', 'expense', 'debit', 2),
  ('tt99', '642', NULL, 'Chi phí quản lý doanh nghiệp', 'General and administrative expenses', 'expense', 'debit', 1),
  ('tt99', '6421', '642', 'Chi phí nhân viên quản lý', 'Administrative staff', 'expense', 'debit', 2),
  ('tt99', '6422', '642', 'Chi phí vật liệu quản lý', 'Administrative materials', 'expense', 'debit', 2),
  ('tt99', '6423', '642', 'Chi phí đồ dùng văn phòng', 'Office supplies', 'expense', 'debit', 2),
  ('tt99', '6424', '642', 'Chi phí khấu hao TSCĐ', 'Depreciation', 'expense', 'debit', 2),
  ('tt99', '6425', '642', 'Thuế, phí và lệ phí', 'Taxes, fees and charges', 'expense', 'debit', 2),
  ('tt99', '6426', '642', 'Chi phí dự phòng', 'Provisions', 'expense', 'debit', 2),
  ('tt99', '6427', '642', 'Chi phí dịch vụ mua ngoài', 'Outside services', 'expense', 'debit', 2),
  ('tt99', '6428', '642', 'Chi phí bằng tiền khác', 'Other cash expenses', 'expense', 'debit', 2),
  ('tt99', '711', NULL, 'Thu nhập khác', 'Other income', 'revenue', 'credit', 1),
  ('tt99', '811', NULL, 'Chi phí khác', 'Other expenses', 'expense', 'debit', 1),
  ('tt99', '821', NULL, 'Chi phí thuế thu nhập doanh nghiệp', 'Corporate income tax expense', 'expense', 'debit', 1),
  ('tt99', '8211', '821', 'Chi phí thuế TNDN hiện hành', 'Current', 'expense', 'debit', 2),
  ('tt99', '82111', '8211', 'Chi phí thuế thu nhập doanh nghiệp hiện hành theo quy định của Luật thuế thu nhập doanh nghiệp', 'Current CIT expense under the CIT Law', 'expense', 'debit', 3),
  ('tt99', '82112', '8211', 'Chi phí thuế thu nhập doanh nghiệp bổ sung theo quy định về thuế tối thiểu toàn cầu', 'Top-up CIT expense under global minimum tax rules', 'expense', 'debit', 3),
  ('tt99', '8212', '821', 'Chi phí thuế TNDN hoãn lại', 'Deferred', 'expense', 'debit', 2),
  ('tt99', '911', NULL, 'Xác định kết quả kinh doanh', 'Income summary', 'summary', 'none', 1),
  ('tt200', '111', NULL, 'Tiền mặt', 'Cash on hand', 'asset', 'debit', 1),
  ('tt200', '1111', '111', 'Tiền Việt Nam', 'Vietnamese dong', 'asset', 'debit', 2),
  ('tt200', '1112', '111', 'Ngoại tệ', 'Foreign currency', 'asset', 'debit', 2),
  ('tt200', '1113', '111', 'Vàng tiền tệ', 'Monetary gold', 'asset', 'debit', 2),
  ('tt200', '112', NULL, 'Tiền gửi ngân hàng', 'Cash in bank', 'asset', 'debit', 1),
  ('tt200', '1121', '112', 'Tiền Việt Nam', 'Vietnamese dong', 'asset', 'debit', 2),
  ('tt200', '1122', '112', 'Ngoại tệ', 'Foreign currency', 'asset', 'debit', 2),
  ('tt200', '1123', '112', 'Vàng tiền tệ', 'Monetary gold', 'asset', 'debit', 2),
  ('tt200', '113', NULL, 'Tiền đang chuyển', 'Cash in transit', 'asset', 'debit', 1),
  ('tt200', '1131', '113', 'Tiền Việt Nam', 'Vietnamese dong', 'asset', 'debit', 2),
  ('tt200', '1132', '113', 'Ngoại tệ', 'Foreign currency', 'asset', 'debit', 2),
  ('tt200', '121', NULL, 'Chứng khoán kinh doanh', 'Trading securities', 'asset', 'debit', 1),
  ('tt200', '1211', '121', 'Cổ phiếu', 'Shares', 'asset', 'debit', 2),
  ('tt200', '1212', '121', 'Trái phiếu', 'Bonds', 'asset', 'debit', 2),
  ('tt200', '1218', '121', 'Chứng khoán và công cụ tài chính khác', 'Other securities and financial instruments', 'asset', 'debit', 2),
  ('tt200', '128', NULL, 'Đầu tư nắm giữ đến ngày đáo hạn', 'Held-to-maturity investments', 'asset', 'debit', 1),
  ('tt200', '1281', '128', 'Tiền gửi có kỳ hạn', 'Term deposits', 'asset', 'debit', 2),
  ('tt200', '1282', '128', 'Trái phiếu', 'Bonds', 'asset', 'debit', 2),
  ('tt200', '1283', '128', 'Cho vay', 'Loans', 'asset', 'debit', 2),
  ('tt200', '1288', '128', 'Các khoản đầu tư khác nắm giữ đến ngày đáo hạn', 'Other held-to-maturity investments', 'asset', 'debit', 2),
  ('tt200', '131', NULL, 'Phải thu của khách hàng', 'Receivables from customers', 'asset', 'debit', 1),
  ('tt200', '133', NULL, 'Thuế GTGT được khấu trừ', 'Deductible VAT', 'asset', 'debit', 1),
  ('tt200', '1331', '133', 'Thuế GTGT được khấu trừ của hàng hóa, dịch vụ', 'Deductible VAT on goods and services', 'asset', 'debit', 2),
  ('tt200', '1332', '133', 'Thuế GTGT được khấu trừ của TSCĐ', 'Deductible VAT on fixed assets', 'asset', 'debit', 2),
  ('tt200', '136', NULL, 'Phải thu nội bộ', 'Intra-company receivables', 'asset', 'debit', 1),
  ('tt200', '1361', '136', 'Vốn kinh doanh ở đơn vị trực thuộc', 'Capital in dependent units', 'asset', 'debit', 2),
  ('tt200', '1362', '136', 'Phải thu nội bộ về chênh lệch tỷ giá', 'Intra-company receivables on exchange differences', 'asset', 'debit', 2),
  ('tt200', '1363', '136', 'Phải thu nội bộ về chi phí đi vay đủ điều kiện được vốn hoá', 'Intra-company receivables on capitalised borrowing costs', 'asset', 'debit', 2),
  ('tt200', '1368', '136', 'Phải thu nội bộ khác', 'Other intra-company receivables', 'asset', 'debit', 2),
  ('tt200', '138', NULL, 'Phải thu khác', 'Other receivables', 'asset', 'debit', 1),
  ('tt200', '1381', '138', 'Tài sản thiếu chờ xử lý', 'Shortage of assets awaiting resolution', 'asset', 'debit', 2),
  ('tt200', '1385', '138', 'Phải thu về cổ phần hoá', 'Receivables on equitisation', 'asset', 'debit', 2),
  ('tt200', '1388', '138', 'Phải thu khác', 'Other receivables', 'asset', 'debit', 2),
  ('tt200', '141', NULL, 'Tạm ứng', 'Advances', 'asset', 'debit', 1),
  ('tt200', '151', NULL, 'Hàng mua đang đi đường', 'Goods in transit', 'asset', 'debit', 1),
  ('tt200', '152', NULL, 'Nguyên liệu, vật liệu', 'Raw materials', 'asset', 'debit', 1),
  ('tt200', '153', NULL, 'Công cụ, dụng cụ', 'Tools and supplies', 'asset', 'debit', 1),
  ('tt200', '1531', '153', 'Công cụ, dụng cụ', 'Tools and supplies', 'asset', 'debit', 2),
  ('tt200', '1532', '153', 'Bao bì luân chuyển', 'Reusable packaging', 'asset', 'debit', 2),
  ('tt200', '1533', '153', 'Đồ dùng cho thuê', 'Equipment for rent', 'asset', 'debit', 2),
  ('tt200', '1534', '153', 'Thiết bị, phụ tùng thay thế', 'Spare parts', 'asset', 'debit', 2),
  ('tt200', '154', NULL, 'Chi phí sản xuất, kinh doanh dở dang', 'Work in progress', 'asset', 'debit', 1),
  ('tt200', '155', NULL, 'Thành phẩm', 'Finished goods', 'asset', 'debit', 1),
  ('tt200', '1551', '155', 'Thành phẩm nhập kho', 'Finished goods in stock', 'asset', 'debit', 2),
  ('tt200', '1557', '155', 'Thành phẩm bất động sản', 'Real estate finished goods', 'asset', 'debit', 2),
  ('tt200', '156', NULL, 'Hàng hóa', 'Merchandise', 'asset', 'debit', 1),
  ('tt200', '1561', '156', 'Giá mua hàng hóa', 'Purchase price of merchandise', 'asset', 'debit', 2),
  ('tt200', '1562', '156', 'Chi phí thu mua hàng hóa', 'Purchase costs of merchandise', 'asset', 'debit', 2),
  ('tt200', '1567', '156', 'Hàng hóa bất động sản', 'Real estate merchandise', 'asset', 'debit', 2),
  ('tt200', '157', NULL, 'Hàng gửi đi bán', 'Goods sent for sale', 'asset', 'debit', 1),
  ('tt200', '158', NULL, 'Hàng hoá kho bảo thuế', 'Goods in bonded warehouse', 'asset', 'debit', 1),
  ('tt200', '161', NULL, 'Chi sự nghiệp', 'Non-business expenditure', 'asset', 'debit', 1),
  ('tt200', '1611', '161', 'Chi sự nghiệp năm trước', 'Previous year', 'asset', 'debit', 2),
  ('tt200', '1612', '161', 'Chi sự nghiệp năm nay', 'Current year', 'asset', 'debit', 2),
  ('tt200', '171', NULL, 'Giao dịch mua bán lại trái phiếu Chính phủ', 'Government bond repurchase transactions', 'asset', 'debit', 1),
  ('tt200', '211', NULL, 'Tài sản cố định hữu hình', 'Tangible fixed assets', 'asset', 'debit', 1),
  ('tt200', '2111', '211', 'Nhà cửa, vật kiến trúc', 'Buildings and structures', 'asset', 'debit', 2),
  ('tt200', '2112', '211', 'Máy móc, thiết bị', 'Machinery and equipment', 'asset', 'debit', 2),
  ('tt200', '2113', '211', 'Phương tiện vận tải, truyền dẫn', 'Vehicles and transmission equipment', 'asset', 'debit', 2),
  ('tt200', '2114', '211', 'Thiết bị, dụng cụ quản lý', 'Office equipment', 'asset', 'debit', 2),
  ('tt200', '2115', '211', 'Cây lâu năm, súc vật làm việc và cho sản phẩm', 'Perennial plants and working animals', 'asset', 'debit', 2),
  ('tt200', '2118', '211', 'TSCĐ khác', 'Other tangible fixed assets', 'asset', 'debit', 2),
  ('tt200', '212', NULL, 'Tài sản cố định thuê tài chính', 'Finance-leased fixed assets', 'asset', 'debit', 1),
  ('tt200', '2121', '212', 'TSCĐ hữu hình thuê tài chính', 'Finance-leased tangible assets', 'asset', 'debit', 2),
  ('tt200', '2122', '212', 'TSCĐ vô hình thuê tài chính', 'Finance-leased intangible assets', 'asset', 'debit', 2),
  ('tt200', '213', NULL, 'Tài sản cố định vô hình', 'Intangible fixed assets', 'asset', 'debit', 1),
  ('tt200', '2131', '213', 'Quyền sử dụng đất', 'Land use rights', 'asset', 'debit', 2),
  ('tt200', '2132', '213', 'Quyền phát hành', 'Publishing rights', 'asset', 'debit', 2),
  ('tt200', '2133', '213', 'Bản quyền, bằng sáng chế', 'Copyrights and patents', 'asset', 'debit', 2),
  ('tt200', '2134', '213', 'Nhãn hiệu, tên thương mại', 'Trademarks and trade names', 'asset', 'debit', 2),
  ('tt200', '2135', '213', 'Chương trình phần mềm', 'Software', 'asset', 'debit', 2),
  ('tt200', '2136', '213', 'Giấy phép và giấy phép nhượng quyền', 'Licences and franchises', 'asset', 'debit', 2),
  ('tt200', '2138', '213', 'TSCĐ vô hình khác', 'Other intangible fixed assets', 'asset', 'debit', 2),
  ('tt200', '214', NULL, 'Hao mòn tài sản cố định', 'Accumulated depreciation', 'asset', 'credit', 1),
  ('tt200', '2141', '214', 'Hao mòn TSCĐ hữu hình', 'Of tangible fixed assets', 'asset', 'credit', 2),
  ('tt200', '2142', '214', 'Hao mòn TSCĐ thuê tài chính', 'Of finance-leased assets', 'asset', 'credit', 2),
  ('tt200', '2143', '214', 'Hao mòn TSCĐ vô hình', 'Of intangible fixed assets', 'asset', 'credit', 2),
  ('tt200', '2147', '214', 'Hao mòn bất động sản đầu tư', 'Of investment property', 'asset', 'credit', 2),
  ('tt200', '217', NULL, 'Bất động sản đầu tư', 'Investment property', 'asset', 'debit', 1),
  ('tt200', '221', NULL, 'Đầu tư vào công ty con', 'Investments in subsidiaries', 'asset', 'debit', 1),
  ('tt200', '222', NULL, 'Đầu tư vào công ty liên doanh, liên kết', 'Investments in joint ventures and associates', 'asset', 'debit', 1),
  ('tt200', '228', NULL, 'Đầu tư khác', 'Other investments', 'asset', 'debit', 1),
  ('tt200', '2281', '228', 'Đầu tư góp vốn vào đơn vị khác', 'Equity investments in other entities', 'asset', 'debit', 2),
  ('tt200', '2288', '228', 'Đầu tư khác', 'Other investments', 'asset', 'debit', 2),
  ('tt200', '229', NULL, 'Dự phòng tổn thất tài sản', 'Provisions for asset losses', 'asset', 'credit', 1),
  ('tt200', '2291', '229', 'Dự phòng giảm giá chứng khoán kinh doanh', 'For trading securities', 'asset', 'credit', 2),
  ('tt200', '2292', '229', 'Dự phòng tổn thất đầu tư vào đơn vị khác', 'For investments in other entities', 'asset', 'credit', 2),
  ('tt200', '2293', '229', 'Dự phòng phải thu khó đòi', 'For doubtful receivables', 'asset', 'credit', 2),
  ('tt200', '2294', '229', 'Dự phòng giảm giá hàng tồn kho', 'For inventory write-down', 'asset', 'credit', 2),
  ('tt200', '241', NULL, 'Xây dựng cơ bản dở dang', 'Construction in progress', 'asset', 'debit', 1),
  ('tt200', '2411', '241', 'Mua sắm TSCĐ', 'Fixed asset purchases', 'asset', 'debit', 2),
  ('tt200', '2412', '241', 'Xây dựng cơ bản', 'Construction', 'asset', 'debit', 2),
  ('tt200', '2413', '241', 'Sửa chữa lớn TSCĐ', 'Major repairs', 'asset', 'debit', 2),
  ('tt200', '242', NULL, 'Chi phí trả trước', 'Prepaid expenses', 'asset', 'debit', 1),
  ('tt200', '243', NULL, 'Tài sản thuế thu nhập hoãn lại', 'Deferred tax assets', 'asset', 'debit', 1),
  ('tt200', '244', NULL, 'Cầm cố, thế chấp, ký quỹ, ký cược', 'Pledges, mortgages and deposits', 'asset', 'debit', 1),
  ('tt200', '331', NULL, 'Phải trả cho người bán', 'Payables to suppliers', 'liability', 'credit', 1),
  ('tt200', '333', NULL, 'Thuế và các khoản phải nộp Nhà nước', 'Taxes and amounts payable to the State', 'liability', 'credit', 1),
  ('tt200', '3331', '333', 'Thuế giá trị gia tăng phải nộp', 'VAT payable', 'liability', 'credit', 2),
  ('tt200', '33311', '3331', 'Thuế GTGT đầu ra', 'Output VAT', 'liability', 'credit', 3),
  ('tt200', '33312', '3331', 'Thuế GTGT hàng nhập khẩu', 'VAT on imports', 'liability', 'credit', 3),
  ('tt200', '3332', '333', 'Thuế tiêu thụ đặc biệt', 'Special consumption tax', 'liability', 'credit', 2),
  ('tt200', '3333', '333', 'Thuế xuất, nhập khẩu', 'Import and export duties', 'liability', 'credit', 2),
  ('tt200', '3334', '333', 'Thuế thu nhập doanh nghiệp', 'Corporate income tax', 'liability', 'credit', 2),
  ('tt200', '3335', '333', 'Thuế thu nhập cá nhân', 'Personal income tax', 'liability', 'credit', 2),
  ('tt200', '3336', '333', 'Thuế tài nguyên', 'Natural resource tax', 'liability', 'credit', 2),
  ('tt200', '3337', '333', 'Thuế nhà đất, tiền thuê đất', 'Land and housing tax, land rent', 'liability', 'credit', 2),
  ('tt200', '3338', '333', 'Thuế bảo vệ môi trường và các loại thuế khác', 'Environmental protection tax and other taxes', 'liability', 'credit', 2),
  ('tt200', '3339', '333', 'Phí, lệ phí và các khoản phải nộp khác', 'Fees, charges and other amounts payable', 'liability', 'credit', 2),
  ('tt200', '334', NULL, 'Phải trả người lao động', 'Payables to employees', 'liability', 'credit', 1),
  ('tt200', '3341', '334', 'Phải trả công nhân viên', 'Payables to staff', 'liability', 'credit', 2),
  ('tt200', '3348', '334', 'Phải trả người lao động khác', 'Payables to other workers', 'liability', 'credit', 2),
  ('tt200', '335', NULL, 'Chi phí phải trả', 'Accrued expenses', 'liability', 'credit', 1),
  ('tt200', '336', NULL, 'Phải trả nội bộ', 'Intra-company payables', 'liability', 'credit', 1),
  ('tt200', '3361', '336', 'Phải trả nội bộ về vốn kinh doanh', 'On business capital', 'liability', 'credit', 2),
  ('tt200', '3362', '336', 'Phải trả nội bộ về chênh lệch tỷ giá', 'On exchange differences', 'liability', 'credit', 2),
  ('tt200', '3363', '336', 'Phải trả nội bộ về chi phí đi vay đủ điều kiện được vốn hoá', 'On capitalised borrowing costs', 'liability', 'credit', 2),
  ('tt200', '3368', '336', 'Phải trả nội bộ khác', 'Other intra-company payables', 'liability', 'credit', 2),
  ('tt200', '337', NULL, 'Thanh toán theo tiến độ kế hoạch hợp đồng xây dựng', 'Progress billings on construction contracts', 'liability', 'credit', 1),
  ('tt200', '338', NULL, 'Phải trả, phải nộp khác', 'Other payables', 'liability', 'credit', 1),
  ('tt200', '3381', '338', 'Tài sản thừa chờ giải quyết', 'Surplus assets awaiting resolution', 'liability', 'credit', 2),
  ('tt200', '3382', '338', 'Kinh phí công đoàn', 'Trade union fees', 'liability', 'credit', 2),
  ('tt200', '3383', '338', 'Bảo hiểm xã hội', 'Social insurance', 'liability', 'credit', 2),
  ('tt200', '3384', '338', 'Bảo hiểm y tế', 'Health insurance', 'liability', 'credit', 2),
  ('tt200', '3385', '338', 'Phải trả về cổ phần hoá', 'Payables on equitisation', 'liability', 'credit', 2),
  ('tt200', '3386', '338', 'Bảo hiểm thất nghiệp', 'Unemployment insurance', 'liability', 'credit', 2),
  ('tt200', '3387', '338', 'Doanh thu chưa thực hiện', 'Unearned revenue', 'liability', 'credit', 2),
  ('tt200', '3388', '338', 'Phải trả, phải nộp khác', 'Other payables', 'liability', 'credit', 2),
  ('tt200', '341', NULL, 'Vay và nợ thuê tài chính', 'Borrowings and finance lease liabilities', 'liability', 'credit', 1),
  ('tt200', '3411', '341', 'Các khoản đi vay', 'Borrowings', 'liability', 'credit', 2),
  ('tt200', '3412', '341', 'Nợ thuê tài chính', 'Finance lease liabilities', 'liability', 'credit', 2),
  ('tt200', '343', NULL, 'Trái phiếu phát hành', 'Bonds issued', 'liability', 'credit', 1),
  ('tt200', '3431', '343', 'Trái phiếu thường', 'Ordinary bonds', 'liability', 'credit', 2),
  ('tt200', '3432', '343', 'Trái phiếu chuyển đổi', 'Convertible bonds', 'liability', 'credit', 2),
  ('tt200', '344', NULL, 'Nhận ký quỹ, ký cược', 'Deposits received', 'liability', 'credit', 1),
  ('tt200', '347', NULL, 'Thuế thu nhập hoãn lại phải trả', 'Deferred tax liabilities', 'liability', 'credit', 1),
  ('tt200', '352', NULL, 'Dự phòng phải trả', 'Provisions', 'liability', 'credit', 1),
  ('tt200', '3521', '352', 'Dự phòng bảo hành sản phẩm hàng hóa', 'For product warranties', 'liability', 'credit', 2),
  ('tt200', '3522', '352', 'Dự phòng bảo hành công trình xây dựng', 'For construction warranties', 'liability', 'credit', 2),
  ('tt200', '3523', '352', 'Dự phòng tái cơ cấu doanh nghiệp', 'For restructuring', 'liability', 'credit', 2),
  ('tt200', '3524', '352', 'Dự phòng phải trả khác', 'Other provisions', 'liability', 'credit', 2),
  ('tt200', '353', NULL, 'Quỹ khen thưởng, phúc lợi', 'Bonus and welfare funds', 'liability', 'credit', 1),
  ('tt200', '3531', '353', 'Quỹ khen thưởng', 'Bonus fund', 'liability', 'credit', 2),
  ('tt200', '3532', '353', 'Quỹ phúc lợi', 'Welfare fund', 'liability', 'credit', 2),
  ('tt200', '3533', '353', 'Quỹ phúc lợi đã hình thành TSCĐ', 'Welfare fund used for fixed assets', 'liability', 'credit', 2),
  ('tt200', '3534', '353', 'Quỹ thưởng ban quản lý điều hành công ty', 'Management bonus fund', 'liability', 'credit', 2),
  ('tt200', '356', NULL, 'Quỹ phát triển khoa học và công nghệ', 'Science and technology development fund', 'liability', 'credit', 1),
  ('tt200', '3561', '356', 'Quỹ phát triển khoa học và công nghệ', 'Fund', 'liability', 'credit', 2),
  ('tt200', '3562', '356', 'Quỹ phát triển khoa học và công nghệ đã hình thành TSCĐ', 'Fund used for fixed assets', 'liability', 'credit', 2),
  ('tt200', '357', NULL, 'Quỹ bình ổn giá', 'Price stabilisation fund', 'liability', 'credit', 1),
  ('tt200', '411', NULL, 'Vốn đầu tư của chủ sở hữu', 'Owners'' invested capital', 'equity', 'credit', 1),
  ('tt200', '4111', '411', 'Vốn góp của chủ sở hữu', 'Contributed capital', 'equity', 'credit', 2),
  ('tt200', '4112', '411', 'Thặng dư vốn cổ phần', 'Share premium', 'equity', 'credit', 2),
  ('tt200', '4113', '411', 'Quyền chọn chuyển đổi trái phiếu', 'Bond conversion options', 'equity', 'credit', 2),
  ('tt200', '4118', '411', 'Vốn khác', 'Other capital', 'equity', 'credit', 2),
  ('tt200', '412', NULL, 'Chênh lệch đánh giá lại tài sản', 'Asset revaluation differences', 'equity', 'credit', 1),
  ('tt200', '413', NULL, 'Chênh lệch tỷ giá hối đoái', 'Foreign exchange differences', 'equity', 'credit', 1),
  ('tt200', '4131', '413', 'Chênh lệch tỷ giá do đánh giá lại các khoản mục tiền tệ có gốc ngoại tệ', 'On revaluation of monetary items', 'equity', 'credit', 2),
  ('tt200', '4132', '413', 'Chênh lệch tỷ giá hối đoái trong giai đoạn trước hoạt động', 'In the pre-operating period', 'equity', 'credit', 2),
  ('tt200', '414', NULL, 'Quỹ đầu tư phát triển', 'Development investment fund', 'equity', 'credit', 1),
  ('tt200', '417', NULL, 'Quỹ hỗ trợ sắp xếp doanh nghiệp', 'Enterprise reorganisation support fund', 'equity', 'credit', 1),
  ('tt200', '418', NULL, 'Các quỹ khác thuộc vốn chủ sở hữu', 'Other owners'' funds', 'equity', 'credit', 1),
  ('tt200', '419', NULL, 'Cổ phiếu quỹ', 'Treasury shares', 'equity', 'debit', 1),
  ('tt200', '421', NULL, 'Lợi nhuận sau thuế chưa phân phối', 'Undistributed profit after tax', 'equity', 'credit', 1),
  ('tt200', '4211', '421', 'Lợi nhuận sau thuế chưa phân phối năm trước', 'Previous years', 'equity', 'credit', 2),
  ('tt200', '4212', '421', 'Lợi nhuận sau thuế chưa phân phối năm nay', 'Current year', 'equity', 'credit', 2),
  ('tt200', '441', NULL, 'Nguồn vốn đầu tư xây dựng cơ bản', 'Capital construction funds', 'equity', 'credit', 1),
  ('tt200', '461', NULL, 'Nguồn kinh phí sự nghiệp', 'Non-business funds', 'equity', 'credit', 1),
  ('tt200', '4611', '461', 'Nguồn kinh phí sự nghiệp năm trước', 'Previous year', 'equity', 'credit', 2),
  ('tt200', '4612', '461', 'Nguồn kinh phí sự nghiệp năm nay', 'Current year', 'equity', 'credit', 2),
  ('tt200', '466', NULL, 'Nguồn kinh phí đã hình thành TSCĐ', 'Funds used for fixed assets', 'equity', 'credit', 1),
  ('tt200', '511', NULL, 'Doanh thu bán hàng và cung cấp dịch vụ', 'Revenue from sales and services', 'revenue', 'credit', 1),
  ('tt200', '5111', '511', 'Doanh thu bán hàng hóa', 'Sales of merchandise', 'revenue', 'credit', 2),
  ('tt200', '5112', '511', 'Doanh thu bán các thành phẩm', 'Sales of finished goods', 'revenue', 'credit', 2),
  ('tt200', '5113', '511', 'Doanh thu cung cấp dịch vụ', 'Services', 'revenue', 'credit', 2),
  ('tt200', '5114', '511', 'Doanh thu trợ cấp, trợ giá', 'Subsidies', 'revenue', 'credit', 2),
  ('tt200', '5117', '511', 'Doanh thu kinh doanh bất động sản đầu tư', 'Investment property', 'revenue', 'credit', 2),
  ('tt200', '5118', '511', 'Doanh thu khác', 'Other revenue', 'revenue', 'credit', 2),
  ('tt200', '515', NULL, 'Doanh thu hoạt động tài chính', 'Financial income', 'revenue', 'credit', 1),
  ('tt200', '521', NULL, 'Các khoản giảm trừ doanh thu', 'Revenue deductions', 'revenue', 'debit', 1),
  ('tt200', '5211', '521', 'Chiết khấu thương mại', 'Trade discounts', 'revenue', 'debit', 2),
  ('tt200', '5212', '521', 'Hàng bán bị trả lại', 'Sales returns', 'revenue', 'debit', 2),
  ('tt200', '5213', '521', 'Giảm giá hàng bán', 'Sales allowances', 'revenue', 'debit', 2),
  ('tt200', '611', NULL, 'Mua hàng', 'Purchases', 'expense', 'debit', 1),
  ('tt200', '6111', '611', 'Mua nguyên liệu, vật liệu', 'Raw materials', 'expense', 'debit', 2),
  ('tt200', '6112', '611', 'Mua hàng hóa', 'Merchandise', 'expense', 'debit', 2),
  ('tt200', '621', NULL, 'Chi phí nguyên liệu, vật liệu trực tiếp', 'Direct materials', 'expense', 'debit', 1),
  ('tt200', '622', NULL, 'Chi phí nhân công trực tiếp', 'Direct labour', 'expense', 'debit', 1),
  ('tt200', '623', NULL, 'Chi phí sử dụng máy thi công', 'Construction machinery costs', 'expense', 'debit', 1),
  ('tt200', '627', NULL, 'Chi phí sản xuất chung', 'Production overheads', 'expense', 'debit', 1),
  ('tt200', '631', NULL, 'Giá thành sản xuất', 'Cost of production', 'expense', 'debit', 1),
  ('tt200', '632', NULL, 'Giá vốn hàng bán', 'Cost of goods sold', 'expense', 'debit', 1),
  ('tt200', '635', NULL, 'Chi phí tài chính', 'Financial expenses', 'expense', 'debit', 1),
  ('tt200', '641', NULL, 'Chi phí bán hàng', 'Selling expenses', 'expense', 'debit', 1),
  ('tt200', '6411', '641', 'Chi phí nhân viên', 'Staff', 'expense', 'debit', 2),
  ('tt200', '6412', '641', 'Chi phí nguyên vật liệu, bao bì', 'Materials and packaging', 'expense', 'debit', 2),
  ('tt200', '6413', '641', 'Chi phí dụng cụ, đồ dùng', 'Tools and supplies', 'expense', 'debit', 2),
  ('tt200', '6414', '641', 'Chi phí khấu hao TSCĐ', 'Depreciation', 'expense', 'debit', 2),
  ('tt200', '6415', '641', 'Chi phí bảo hành', 'Warranty', 'expense', 'debit', 2),
  ('tt200', '6417', '641', 'Chi phí dịch vụ mua ngoài', 'Outside services', 'expense', 'debit', 2),
  ('tt200', '6418', '641', 'Chi phí bằng tiền khác', 'Other cash expenses', 'expense', 'debit', 2),
  ('tt200', '642', NULL, 'Chi phí quản lý doanh nghiệp', 'General and administrative expenses', 'expense', 'debit', 1),
  ('tt200', '6421', '642', 'Chi phí nhân viên quản lý', 'Administrative staff', 'expense', 'debit', 2),
  ('tt200', '6422', '642', 'Chi phí vật liệu quản lý', 'Administrative materials', 'expense', 'debit', 2),
  ('tt200', '6423', '642', 'Chi phí đồ dùng văn phòng', 'Office supplies', 'expense', 'debit', 2),
  ('tt200', '6424', '642', 'Chi phí khấu hao TSCĐ', 'Depreciation', 'expense', 'debit', 2),
  ('tt200', '6425', '642', 'Thuế, phí và lệ phí', 'Taxes, fees and charges', 'expense', 'debit', 2),
  ('tt200', '6426', '642', 'Chi phí dự phòng', 'Provisions', 'expense', 'debit', 2),
  ('tt200', '6427', '642', 'Chi phí dịch vụ mua ngoài', 'Outside services', 'expense', 'debit', 2),
  ('tt200', '6428', '642', 'Chi phí bằng tiền khác', 'Other cash expenses', 'expense', 'debit', 2),
  ('tt200', '711', NULL, 'Thu nhập khác', 'Other income', 'revenue', 'credit', 1),
  ('tt200', '811', NULL, 'Chi phí khác', 'Other expenses', 'expense', 'debit', 1),
  ('tt200', '821', NULL, 'Chi phí thuế thu nhập doanh nghiệp', 'Corporate income tax expense', 'expense', 'debit', 1),
  ('tt200', '8211', '821', 'Chi phí thuế TNDN hiện hành', 'Current', 'expense', 'debit', 2),
  ('tt200', '8212', '821', 'Chi phí thuế TNDN hoãn lại', 'Deferred', 'expense', 'debit', 2),
  ('tt200', '911', NULL, 'Xác định kết quả kinh doanh', 'Income summary', 'summary', 'none', 1),
  ('tt133', '111', NULL, 'Tiền mặt', 'Cash on hand', 'asset', 'debit', 1),
  ('tt133', '1111', '111', 'Tiền Việt Nam', 'Vietnamese dong', 'asset', 'debit', 2),
  ('tt133', '1112', '111', 'Ngoại tệ', 'Foreign currency', 'asset', 'debit', 2),
  ('tt133', '1113', '111', 'Vàng tiền tệ', 'Monetary gold', 'asset', 'debit', 2),
  ('tt133', '112', NULL, 'Tiền gửi ngân hàng', 'Cash in bank', 'asset', 'debit', 1),
  ('tt133', '1121', '112', 'Tiền Việt Nam', 'Vietnamese dong', 'asset', 'debit', 2),
  ('tt133', '1122', '112', 'Ngoại tệ', 'Foreign currency', 'asset', 'debit', 2),
  ('tt133', '1123', '112', 'Vàng tiền tệ', 'Monetary gold', 'asset', 'debit', 2),
  ('tt133', '121', NULL, 'Chứng khoán kinh doanh', 'Trading securities', 'asset', 'debit', 1),
  ('tt133', '128', NULL, 'Đầu tư nắm giữ đến ngày đáo hạn', 'Held-to-maturity investments', 'asset', 'debit', 1),
  ('tt133', '1281', '128', 'Tiền gửi có kỳ hạn', 'Term deposits', 'asset', 'debit', 2),
  ('tt133', '1288', '128', 'Các khoản đầu tư khác nắm giữ đến ngày đáo hạn', 'Other held-to-maturity investments', 'asset', 'debit', 2),
  ('tt133', '131', NULL, 'Phải thu của khách hàng', 'Receivables from customers', 'asset', 'debit', 1),
  ('tt133', '133', NULL, 'Thuế GTGT được khấu trừ', 'Deductible VAT', 'asset', 'debit', 1),
  ('tt133', '1331', '133', 'Thuế GTGT được khấu trừ của hàng hóa, dịch vụ', 'Deductible VAT on goods and services', 'asset', 'debit', 2),
  ('tt133', '1332', '133', 'Thuế GTGT được khấu trừ của TSCĐ', 'Deductible VAT on fixed assets', 'asset', 'debit', 2),
  ('tt133', '136', NULL, 'Phải thu nội bộ', 'Intra-company receivables', 'asset', 'debit', 1),
  ('tt133', '1361', '136', 'Vốn kinh doanh ở đơn vị trực thuộc', 'Capital in dependent units', 'asset', 'debit', 2),
  ('tt133', '1368', '136', 'Phải thu nội bộ khác', 'Other intra-company receivables', 'asset', 'debit', 2),
  ('tt133', '138', NULL, 'Phải thu khác', 'Other receivables', 'asset', 'debit', 1),
  ('tt133', '1381', '138', 'Tài sản thiếu chờ xử lý', 'Shortage of assets awaiting resolution', 'asset', 'debit', 2),
  ('tt133', '1386', '138', 'Cầm cố, thế chấp, ký quỹ, ký cược', 'Pledges, mortgages and deposits', 'asset', 'debit', 2),
  ('tt133', '1388', '138', 'Phải thu khác', 'Other receivables', 'asset', 'debit', 2),
  ('tt133', '141', NULL, 'Tạm ứng', 'Advances', 'asset', 'debit', 1),
  ('tt133', '151', NULL, 'Hàng mua đang đi đường', 'Goods in transit', 'asset', 'debit', 1),
  ('tt133', '152', NULL, 'Nguyên liệu, vật liệu', 'Raw materials', 'asset', 'debit', 1),
  ('tt133', '153', NULL, 'Công cụ, dụng cụ', 'Tools and supplies', 'asset', 'debit', 1),
  ('tt133', '154', NULL, 'Chi phí sản xuất, kinh doanh dở dang', 'Work in progress', 'asset', 'debit', 1),
  ('tt133', '155', NULL, 'Thành phẩm', 'Finished goods', 'asset', 'debit', 1),
  ('tt133', '156', NULL, 'Hàng hóa', 'Merchandise', 'asset', 'debit', 1),
  ('tt133', '157', NULL, 'Hàng gửi đi bán', 'Goods sent for sale', 'asset', 'debit', 1),
  ('tt133', '211', NULL, 'Tài sản cố định', 'Fixed assets', 'asset', 'debit', 1),
  ('tt133', '2111', '211', 'TSCĐ hữu hình', 'Tangible fixed assets', 'asset', 'debit', 2),
  ('tt133', '2112', '211', 'TSCĐ thuê tài chính', 'Finance-leased fixed assets', 'asset', 'debit', 2),
  ('tt133', '2113', '211', 'TSCĐ vô hình', 'Intangible fixed assets', 'asset', 'debit', 2),
  ('tt133', '214', NULL, 'Hao mòn tài sản cố định', 'Accumulated depreciation', 'asset', 'credit', 1),
  ('tt133', '2141', '214', 'Hao mòn TSCĐ hữu hình', 'Of tangible fixed assets', 'asset', 'credit', 2),
  ('tt133', '2142', '214', 'Hao mòn TSCĐ thuê tài chính', 'Of finance-leased assets', 'asset', 'credit', 2),
  ('tt133', '2143', '214', 'Hao mòn TSCĐ vô hình', 'Of intangible fixed assets', 'asset', 'credit', 2),
  ('tt133', '2147', '214', 'Hao mòn bất động sản đầu tư', 'Of investment property', 'asset', 'credit', 2),
  ('tt133', '217', NULL, 'Bất động sản đầu tư', 'Investment property', 'asset', 'debit', 1),
  ('tt133', '228', NULL, 'Đầu tư góp vốn vào đơn vị khác', 'Equity investments in other entities', 'asset', 'debit', 1),
  ('tt133', '2281', '228', 'Đầu tư vào công ty liên doanh, liên kết', 'In joint ventures and associates', 'asset', 'debit', 2),
  ('tt133', '2288', '228', 'Đầu tư khác', 'Other investments', 'asset', 'debit', 2),
  ('tt133', '229', NULL, 'Dự phòng tổn thất tài sản', 'Provisions for asset losses', 'asset', 'credit', 1),
  ('tt133', '2291', '229', 'Dự phòng giảm giá chứng khoán kinh doanh', 'For trading securities', 'asset', 'credit', 2),
  ('tt133', '2292', '229', 'Dự phòng tổn thất đầu tư vào đơn vị khác', 'For investments in other entities', 'asset', 'credit', 2),
  ('tt133', '2293', '229', 'Dự phòng phải thu khó đòi', 'For doubtful receivables', 'asset', 'credit', 2),
  ('tt133', '2294', '229', 'Dự phòng giảm giá hàng tồn kho', 'For inventory write-down', 'asset', 'credit', 2),
  ('tt133', '241', NULL, 'Xây dựng cơ bản dở dang', 'Construction in progress', 'asset', 'debit', 1),
  ('tt133', '2411', '241', 'Mua sắm TSCĐ', 'Fixed asset purchases', 'asset', 'debit', 2),
  ('tt133', '2412', '241', 'Xây dựng cơ bản', 'Construction', 'asset', 'debit', 2),
  ('tt133', '2413', '241', 'Sửa chữa lớn TSCĐ', 'Major repairs', 'asset', 'debit', 2),
  ('tt133', '242', NULL, 'Chi phí trả trước', 'Prepaid expenses', 'asset', 'debit', 1),
  ('tt133', '331', NULL, 'Phải trả cho người bán', 'Payables to suppliers', 'liability', 'credit', 1),
  ('tt133', '333', NULL, 'Thuế và các khoản phải nộp Nhà nước', 'Taxes and amounts payable to the State', 'liability', 'credit', 1),
  ('tt133', '3331', '333', 'Thuế giá trị gia tăng phải nộp', 'VAT payable', 'liability', 'credit', 2),
  ('tt133', '33311', '3331', 'Thuế GTGT đầu ra', 'Output VAT', 'liability', 'credit', 3),
  ('tt133', '33312', '3331', 'Thuế GTGT hàng nhập khẩu', 'VAT on imports', 'liability', 'credit', 3),
  ('tt133', '3332', '333', 'Thuế tiêu thụ đặc biệt', 'Special consumption tax', 'liability', 'credit', 2),
  ('tt133', '3333', '333', 'Thuế xuất, nhập khẩu', 'Import and export duties', 'liability', 'credit', 2),
  ('tt133', '3334', '333', 'Thuế thu nhập doanh nghiệp', 'Corporate income tax', 'liability', 'credit', 2),
  ('tt133', '3335', '333', 'Thuế thu nhập cá nhân', 'Personal income tax', 'liability', 'credit', 2),
  ('tt133', '3336', '333', 'Thuế tài nguyên', 'Natural resource tax', 'liability', 'credit', 2),
  ('tt133', '3337', '333', 'Thuế nhà đất, tiền thuê đất', 'Land and housing tax, land rent', 'liability', 'credit', 2),
  ('tt133', '3338', '333', 'Thuế bảo vệ môi trường và các loại thuế khác', 'Environmental protection tax and other taxes', 'liability', 'credit', 2),
  ('tt133', '3339', '333', 'Phí, lệ phí và các khoản phải nộp khác', 'Fees, charges and other amounts payable', 'liability', 'credit', 2),
  ('tt133', '334', NULL, 'Phải trả người lao động', 'Payables to employees', 'liability', 'credit', 1),
  ('tt133', '335', NULL, 'Chi phí phải trả', 'Accrued expenses', 'liability', 'credit', 1),
  ('tt133', '336', NULL, 'Phải trả nội bộ', 'Intra-company payables', 'liability', 'credit', 1),
  ('tt133', '3361', '336', 'Phải trả nội bộ về vốn kinh doanh', 'On business capital', 'liability', 'credit', 2),
  ('tt133', '3368', '336', 'Phải trả nội bộ khác', 'Other intra-company payables', 'liability', 'credit', 2),
  ('tt133', '338', NULL, 'Phải trả, phải nộp khác', 'Other payables', 'liability', 'credit', 1),
  ('tt133', '3381', '338', 'Tài sản thừa chờ giải quyết', 'Surplus assets awaiting resolution', 'liability', 'credit', 2),
  ('tt133', '3382', '338', 'Kinh phí công đoàn', 'Trade union fees', 'liability', 'credit', 2),
  ('tt133', '3383', '338', 'Bảo hiểm xã hội', 'Social insurance', 'liability', 'credit', 2),
  ('tt133', '3384', '338', 'Bảo hiểm y tế', 'Health insurance', 'liability', 'credit', 2),
  ('tt133', '3385', '338', 'Bảo hiểm thất nghiệp', 'Unemployment insurance', 'liability', 'credit', 2),
  ('tt133', '3386', '338', 'Nhận ký quỹ, ký cược', 'Deposits received', 'liability', 'credit', 2),
  ('tt133', '3387', '338', 'Doanh thu chưa thực hiện', 'Unearned revenue', 'liability', 'credit', 2),
  ('tt133', '3388', '338', 'Phải trả, phải nộp khác', 'Other payables', 'liability', 'credit', 2),
  ('tt133', '341', NULL, 'Vay và nợ thuê tài chính', 'Borrowings and finance lease liabilities', 'liability', 'credit', 1),
  ('tt133', '3411', '341', 'Các khoản đi vay', 'Borrowings', 'liability', 'credit', 2),
  ('tt133', '3412', '341', 'Nợ thuê tài chính', 'Finance lease liabilities', 'liability', 'credit', 2),
  ('tt133', '352', NULL, 'Dự phòng phải trả', 'Provisions', 'liability', 'credit', 1),
  ('tt133', '3521', '352', 'Dự phòng bảo hành sản phẩm hàng hóa', 'For product warranties', 'liability', 'credit', 2),
  ('tt133', '3522', '352', 'Dự phòng bảo hành công trình xây dựng', 'For construction warranties', 'liability', 'credit', 2),
  ('tt133', '3524', '352', 'Dự phòng phải trả khác', 'Other provisions', 'liability', 'credit', 2),
  ('tt133', '353', NULL, 'Quỹ khen thưởng, phúc lợi', 'Bonus and welfare funds', 'liability', 'credit', 1),
  ('tt133', '3531', '353', 'Quỹ khen thưởng', 'Bonus fund', 'liability', 'credit', 2),
  ('tt133', '3532', '353', 'Quỹ phúc lợi', 'Welfare fund', 'liability', 'credit', 2),
  ('tt133', '3533', '353', 'Quỹ phúc lợi đã hình thành TSCĐ', 'Welfare fund used for fixed assets', 'liability', 'credit', 2),
  ('tt133', '3534', '353', 'Quỹ thưởng ban quản lý điều hành công ty', 'Management bonus fund', 'liability', 'credit', 2),
  ('tt133', '356', NULL, 'Quỹ phát triển khoa học và công nghệ', 'Science and technology development fund', 'liability', 'credit', 1),
  ('tt133', '3561', '356', 'Quỹ phát triển khoa học và công nghệ', 'Fund', 'liability', 'credit', 2),
  ('tt133', '3562', '356', 'Quỹ phát triển khoa học và công nghệ đã hình thành TSCĐ', 'Fund used for fixed assets', 'liability', 'credit', 2),
  ('tt133', '411', NULL, 'Vốn đầu tư của chủ sở hữu', 'Owners'' invested capital', 'equity', 'credit', 1),
  ('tt133', '4111', '411', 'Vốn góp của chủ sở hữu', 'Contributed capital', 'equity', 'credit', 2),
  ('tt133', '4112', '411', 'Thặng dư vốn cổ phần', 'Share premium', 'equity', 'credit', 2),
  ('tt133', '4118', '411', 'Vốn khác', 'Other capital', 'equity', 'credit', 2),
  ('tt133', '413', NULL, 'Chênh lệch tỷ giá hối đoái', 'Foreign exchange differences', 'equity', 'credit', 1),
  ('tt133', '418', NULL, 'Các quỹ thuộc vốn chủ sở hữu', 'Owners'' funds', 'equity', 'credit', 1),
  ('tt133', '419', NULL, 'Cổ phiếu quỹ', 'Treasury shares', 'equity', 'debit', 1),
  ('tt133', '421', NULL, 'Lợi nhuận sau thuế chưa phân phối', 'Undistributed profit after tax', 'equity', 'credit', 1),
  ('tt133', '4211', '421', 'Lợi nhuận sau thuế chưa phân phối năm trước', 'Previous years', 'equity', 'credit', 2),
  ('tt133', '4212', '421', 'Lợi nhuận sau thuế chưa phân phối năm nay', 'Current year', 'equity', 'credit', 2),
  ('tt133', '511', NULL, 'Doanh thu bán hàng và cung cấp dịch vụ', 'Revenue from sales and services', 'revenue', 'credit', 1),
  ('tt133', '5111', '511', 'Doanh thu bán hàng hóa', 'Sales of merchandise', 'revenue', 'credit', 2),
  ('tt133', '5112', '511', 'Doanh thu bán thành phẩm', 'Sales of finished goods', 'revenue', 'credit', 2),
  ('tt133', '5113', '511', 'Doanh thu cung cấp dịch vụ', 'Services', 'revenue', 'credit', 2),
  ('tt133', '5118', '511', 'Doanh thu khác', 'Other revenue', 'revenue', 'credit', 2),
  ('tt133', '515', NULL, 'Doanh thu hoạt động tài chính', 'Financial income', 'revenue', 'credit', 1),
  ('tt133', '611', NULL, 'Mua hàng', 'Purchases', 'expense', 'debit', 1),
  ('tt133', '631', NULL, 'Giá thành sản xuất', 'Cost of production', 'expense', 'debit', 1),
  ('tt133', '632', NULL, 'Giá vốn hàng bán', 'Cost of goods sold', 'expense', 'debit', 1),
  ('tt133', '635', NULL, 'Chi phí tài chính', 'Financial expenses', 'expense', 'debit', 1),
  ('tt133', '642', NULL, 'Chi phí quản lý kinh doanh', 'Operating expenses', 'expense', 'debit', 1),
  ('tt133', '6421', '642', 'Chi phí bán hàng', 'Selling expenses', 'expense', 'debit', 2),
  ('tt133', '6422', '642', 'Chi phí quản lý doanh nghiệp', 'General and administrative expenses', 'expense', 'debit', 2),
  ('tt133', '711', NULL, 'Thu nhập khác', 'Other income', 'revenue', 'credit', 1),
  ('tt133', '811', NULL, 'Chi phí khác', 'Other expenses', 'expense', 'debit', 1),
  ('tt133', '821', NULL, 'Chi phí thuế thu nhập doanh nghiệp', 'Corporate income tax expense', 'expense', 'debit', 1),
  ('tt133', '911', NULL, 'Xác định kết quả kinh doanh', 'Income summary', 'summary', 'none', 1);

CREATE TABLE gl_account (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  code text NOT NULL CHECK (code ~ '^\d{3,10}$'),
  chart_id text NOT NULL REFERENCES gl_chart(id),
  parent_code text,
  name text NOT NULL,
  name_en text NOT NULL DEFAULT '',
  type text NOT NULL,
  normal text NOT NULL,
  level int NOT NULL,
  currency char(3),                          -- tài khoản chi tiết theo ngoại tệ (ví dụ 1122-USD); null = mọi tiền tệ
  active boolean NOT NULL DEFAULT true,
  custom boolean NOT NULL DEFAULT false,     -- tenant tự mở (không có trong chế độ)
  PRIMARY KEY (tenant_id, code),
  FOREIGN KEY (tenant_id, parent_code) REFERENCES gl_account(tenant_id, code),
  CHECK (parent_code IS NULL OR (code LIKE parent_code || '%' AND code <> parent_code))
);

/** Bản tài khoản của tenant theo chế độ kế toán đang chọn (xoá bản cũ: chỉ gọi khi chưa có bút toán) */
CREATE FUNCTION init_gl_accounts(p_tenant uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE regime text;
BEGIN
  SELECT accounting_regime INTO regime FROM business_settings WHERE tenant_id = p_tenant;
  DELETE FROM gl_posting_rule WHERE tenant_id = p_tenant;
  DELETE FROM gl_account WHERE tenant_id = p_tenant;
  INSERT INTO gl_account (tenant_id, code, chart_id, parent_code, name, name_en, type, normal, level)
  SELECT p_tenant, code, chart_id, parent_code, name, name_en, type, normal, level FROM gl_chart_account WHERE chart_id = regime ORDER BY level, code;
END $$;
REVOKE ALL ON FUNCTION init_gl_accounts(uuid) FROM PUBLIC;

-- ───────────────────────── Chiều phân tích tuỳ chỉnh (Q8 = C, tối đa 5) ─────────────────────────
CREATE TABLE analytic_dimension (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  slot int NOT NULL CHECK (slot BETWEEN 1 AND 5),
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (tenant_id, slot)
);
CREATE TABLE analytic_value (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  slot int NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, slot, code),
  UNIQUE (tenant_id, id, slot),
  FOREIGN KEY (tenant_id, slot) REFERENCES analytic_dimension(tenant_id, slot)
);

-- ───────────────────────── Quy tắc hạch toán ─────────────────────────
-- tenant_id null = mặc định theo chế độ; tenant ghi đè bằng dòng riêng (ví dụ doanh thu dịch vụ 5113)
CREATE TABLE gl_posting_rule (
  tenant_id uuid REFERENCES tenant(id),
  chart_id text NOT NULL REFERENCES gl_chart(id),
  role text NOT NULL CHECK (role IN ('receivable', 'revenue', 'vat_out', 'cash', 'bank', 'cash_fx', 'bank_fx', 'fx_gain', 'fx_loss', 'fx_reval')),
  account_code text NOT NULL,
  UNIQUE NULLS NOT DISTINCT (tenant_id, chart_id, role)
);
INSERT INTO gl_posting_rule (chart_id, role, account_code) VALUES
  ('tt99', 'receivable', '131'), ('tt99', 'revenue', '511'), ('tt99', 'vat_out', '33311'), ('tt99', 'cash', '111'), ('tt99', 'bank', '112'),
  ('tt99', 'cash_fx', '111'), ('tt99', 'bank_fx', '112'), ('tt99', 'fx_gain', '515'), ('tt99', 'fx_loss', '635'), ('tt99', 'fx_reval', '413'),
  ('tt200', 'receivable', '131'), ('tt200', 'revenue', '5111'), ('tt200', 'vat_out', '33311'), ('tt200', 'cash', '1111'), ('tt200', 'bank', '1121'),
  ('tt200', 'cash_fx', '1112'), ('tt200', 'bank_fx', '1122'), ('tt200', 'fx_gain', '515'), ('tt200', 'fx_loss', '635'), ('tt200', 'fx_reval', '4131'),
  ('tt133', 'receivable', '131'), ('tt133', 'revenue', '5111'), ('tt133', 'vat_out', '33311'), ('tt133', 'cash', '1111'), ('tt133', 'bank', '1121'),
  ('tt133', 'cash_fx', '1112'), ('tt133', 'bank_fx', '1122'), ('tt133', 'fx_gain', '515'), ('tt133', 'fx_loss', '635'), ('tt133', 'fx_reval', '413');

/** Vai trò → số hiệu tài khoản cho tenant hiện tại (ghi đè của tenant thắng mặc định của chế độ) */
CREATE FUNCTION gl_accounts_map() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT coalesce(jsonb_object_agg(role, account_code), '{}'::jsonb) FROM (
    SELECT DISTINCT ON (r.role) r.role, r.account_code
      FROM gl_posting_rule r JOIN business_settings s ON s.accounting_regime = r.chart_id
     WHERE r.tenant_id IS NULL OR r.tenant_id = s.tenant_id
     ORDER BY r.role, (r.tenant_id IS NULL)) x
$$;

-- ───────────────────────── Bút toán ─────────────────────────
CREATE TABLE journal_entry (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  number text NOT NULL,
  date date NOT NULL,
  legal_entity_id uuid,
  branch_id uuid,
  kind text NOT NULL CHECK (kind IN ('auto', 'manual', 'reversal', 'closing', 'fx_reval', 'opening')),
  source_type text CHECK (source_type IN ('invoice', 'receipt', 'manual', 'fx_revaluation', 'import')),
  source_id uuid,
  reversal_of uuid,
  memo text NOT NULL DEFAULT '',
  imported boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, number),
  FOREIGN KEY (tenant_id, legal_entity_id) REFERENCES legal_entity(tenant_id, id),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id),
  FOREIGN KEY (tenant_id, reversal_of) REFERENCES journal_entry(tenant_id, id),
  CHECK ((kind = 'reversal') = (reversal_of IS NOT NULL)),
  CHECK ((source_type IS NULL) = (source_id IS NULL))
);
-- Một chứng từ sinh đúng một bút toán gốc và nhiều nhất một bút toán đảo; một bút toán chỉ bị đảo một lần
CREATE UNIQUE INDEX journal_entry_source ON journal_entry (tenant_id, source_type, source_id, kind) WHERE source_id IS NOT NULL;
CREATE UNIQUE INDEX journal_entry_reversed_once ON journal_entry (tenant_id, reversal_of) WHERE reversal_of IS NOT NULL;
CREATE INDEX journal_entry_date ON journal_entry (tenant_id, date);

-- Q30: journal_line là bảng lớn nhất; partition theo tháng làm khi vượt vài chục triệu dòng (khoá (tenant, entry, line_no) giữ được)
CREATE TABLE journal_line (
  tenant_id uuid NOT NULL,
  entry_id uuid NOT NULL,
  line_no int NOT NULL CHECK (line_no >= 1),
  account_code text NOT NULL,
  debit bigint NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit bigint NOT NULL DEFAULT 0 CHECK (credit >= 0),
  currency char(3),                          -- nguyên tệ (null = tiền hạch toán)
  amount_cur numeric(18,2),
  fx_rate numeric(18,6),
  -- chiều cố định (Q8)
  branch_id uuid,
  department_id uuid,
  project_id uuid,                           -- bảng dự án chưa có ở server: khoá ngoại thêm khi có
  partner_id uuid,
  item_id uuid,
  -- chiều tuỳ chỉnh (Q8 = C)
  dim1_id uuid, dim2_id uuid, dim3_id uuid, dim4_id uuid, dim5_id uuid,
  dim1_slot int GENERATED ALWAYS AS (1) STORED,          -- để khoá ngoại kiểm đúng slot
  dim2_slot int GENERATED ALWAYS AS (2) STORED,          -- để khoá ngoại kiểm đúng slot
  dim3_slot int GENERATED ALWAYS AS (3) STORED,          -- để khoá ngoại kiểm đúng slot
  dim4_slot int GENERATED ALWAYS AS (4) STORED,          -- để khoá ngoại kiểm đúng slot
  dim5_slot int GENERATED ALWAYS AS (5) STORED,          -- để khoá ngoại kiểm đúng slot
  memo text NOT NULL DEFAULT '',
  PRIMARY KEY (tenant_id, entry_id, line_no),
  FOREIGN KEY (tenant_id, entry_id) REFERENCES journal_entry(tenant_id, id),
  FOREIGN KEY (tenant_id, account_code) REFERENCES gl_account(tenant_id, code),
  FOREIGN KEY (tenant_id, branch_id) REFERENCES branch(tenant_id, id),
  FOREIGN KEY (tenant_id, department_id) REFERENCES department(tenant_id, id),
  FOREIGN KEY (tenant_id, partner_id) REFERENCES partner(tenant_id, id),
  FOREIGN KEY (tenant_id, item_id) REFERENCES product(tenant_id, id),
  FOREIGN KEY (tenant_id, dim1_id, dim1_slot) REFERENCES analytic_value(tenant_id, id, slot),
  FOREIGN KEY (tenant_id, dim2_id, dim2_slot) REFERENCES analytic_value(tenant_id, id, slot),
  FOREIGN KEY (tenant_id, dim3_id, dim3_slot) REFERENCES analytic_value(tenant_id, id, slot),
  FOREIGN KEY (tenant_id, dim4_id, dim4_slot) REFERENCES analytic_value(tenant_id, id, slot),
  FOREIGN KEY (tenant_id, dim5_id, dim5_slot) REFERENCES analytic_value(tenant_id, id, slot),
  CHECK ((debit = 0) <> (credit = 0)),
  CHECK ((currency IS NULL) = (amount_cur IS NULL))
);
CREATE INDEX journal_line_account ON journal_line (tenant_id, account_code);
CREATE INDEX journal_line_partner ON journal_line (tenant_id, partner_id) WHERE partner_id IS NOT NULL;

/** Bút toán chỉ thêm; ngày trong kỳ mở (trừ bút toán lịch sử nhập qua hàm import, 0011) */
CREATE FUNCTION guard_journal_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE o journal_entry;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Bút toán không sửa, không xoá: lập bút toán đảo' USING ERRCODE = 'VV005'; END IF;
  IF NOT NEW.imported THEN PERFORM assert_period_open(NEW.tenant_id, NEW.date, 'Bút toán'); END IF;
  IF NEW.reversal_of IS NOT NULL THEN
    SELECT * INTO o FROM journal_entry WHERE tenant_id = NEW.tenant_id AND id = NEW.reversal_of;
    IF o.kind = 'reversal' THEN RAISE EXCEPTION 'Không đảo một bút toán đảo' USING ERRCODE = 'VV002'; END IF;
    IF NEW.date < o.date THEN RAISE EXCEPTION 'Ngày bút toán đảo trước ngày bút toán gốc' USING ERRCODE = 'VV001'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER journal_entry_guard BEFORE INSERT OR UPDATE OR DELETE ON journal_entry FOR EACH ROW EXECUTE FUNCTION guard_journal_entry();

/** Dòng bút toán: chỉ thêm, cùng giao dịch với bút toán; tài khoản chi tiết (không có tài khoản con), đang dùng, đúng tiền tệ */
CREATE FUNCTION guard_journal_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a gl_account; created timestamptz;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Dòng bút toán không sửa, không xoá' USING ERRCODE = 'VV005'; END IF;
  SELECT created_at INTO created FROM journal_entry WHERE tenant_id = NEW.tenant_id AND id = NEW.entry_id;
  IF created <> now() THEN RAISE EXCEPTION 'Chỉ thêm dòng cho bút toán trong cùng giao dịch tạo nó' USING ERRCODE = 'VV001'; END IF;
  SELECT * INTO a FROM gl_account WHERE tenant_id = NEW.tenant_id AND code = NEW.account_code;
  IF NOT a.active THEN RAISE EXCEPTION 'Tài khoản % đã ngừng dùng', NEW.account_code USING ERRCODE = 'VV018'; END IF;
  IF EXISTS (SELECT 1 FROM gl_account c WHERE c.tenant_id = NEW.tenant_id AND c.parent_code = NEW.account_code) THEN
    RAISE EXCEPTION 'Tài khoản % có tài khoản chi tiết: hạch toán vào tài khoản chi tiết', NEW.account_code USING ERRCODE = 'VV018';
  END IF;
  IF a.currency IS NOT NULL AND a.currency IS DISTINCT FROM NEW.currency THEN
    RAISE EXCEPTION 'Tài khoản % chỉ theo dõi %', a.code, a.currency USING ERRCODE = 'VV018';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER journal_line_guard BEFORE INSERT OR UPDATE OR DELETE ON journal_line FOR EACH ROW EXECUTE FUNCTION guard_journal_line();

/** Lúc COMMIT: bút toán có ít nhất hai dòng, tổng Nợ = tổng Có > 0 */
CREATE FUNCTION check_journal_entry(p_tenant uuid, p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE s record; n text;
BEGIN
  SELECT count(*) AS lines, coalesce(sum(debit), 0) AS dr, coalesce(sum(credit), 0) AS cr INTO s FROM journal_line WHERE tenant_id = p_tenant AND entry_id = p_id;
  IF s.lines < 2 OR s.dr <> s.cr OR s.dr = 0 THEN
    SELECT number INTO n FROM journal_entry WHERE tenant_id = p_tenant AND id = p_id;
    RAISE EXCEPTION 'Bút toán %: % dòng, Nợ % ≠ Có % (hoặc bằng 0)', n, s.lines, s.dr, s.cr USING ERRCODE = 'VV017';
  END IF;
END $$;
CREATE FUNCTION check_journal_trg() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'journal_entry' THEN PERFORM check_journal_entry(NEW.tenant_id, NEW.id);
  ELSE PERFORM check_journal_entry(NEW.tenant_id, NEW.entry_id);
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER journal_entry_balanced AFTER INSERT ON journal_entry DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_journal_trg();
CREATE CONSTRAINT TRIGGER journal_line_balanced AFTER INSERT ON journal_line DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_journal_trg();

/** Tài khoản: mở thêm tài khoản chi tiết dưới tài khoản chưa có phát sinh; không đổi số hiệu; không xoá */
CREATE FUNCTION guard_gl_account() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM journal_line WHERE tenant_id = OLD.tenant_id AND account_code = OLD.code) THEN
      RAISE EXCEPTION 'Tài khoản % đã có phát sinh, không xoá được', OLD.code USING ERRCODE = 'VV005';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND (NEW.tenant_id, NEW.code, NEW.chart_id, NEW.parent_code, NEW.type, NEW.normal) IS DISTINCT FROM (OLD.tenant_id, OLD.code, OLD.chart_id, OLD.parent_code, OLD.type, OLD.normal) THEN
    RAISE EXCEPTION 'Không đổi số hiệu, cấp trên, tính chất tài khoản' USING ERRCODE = 'VV001';
  END IF;
  IF TG_OP = 'INSERT' AND NEW.parent_code IS NOT NULL AND EXISTS (SELECT 1 FROM journal_line WHERE tenant_id = NEW.tenant_id AND account_code = NEW.parent_code) THEN
    RAISE EXCEPTION 'Tài khoản % đã có phát sinh: kết chuyển số dư trước khi mở tài khoản chi tiết', NEW.parent_code USING ERRCODE = 'VV018';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER gl_account_guard BEFORE INSERT OR UPDATE OR DELETE ON gl_account FOR EACH ROW EXECUTE FUNCTION guard_gl_account();

/** Tài khoản tenant tự mở: cấp, tính chất lấy theo tài khoản cấp trên */
CREATE FUNCTION fill_gl_account() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p gl_account;
BEGIN
  IF NEW.custom THEN
    SELECT * INTO p FROM gl_account WHERE tenant_id = NEW.tenant_id AND code = NEW.parent_code;
    IF p.code IS NULL THEN RAISE EXCEPTION 'Tài khoản chi tiết cần tài khoản cấp trên' USING ERRCODE = 'VV018'; END IF;
    NEW.chart_id := p.chart_id; NEW.type := p.type; NEW.normal := p.normal; NEW.level := p.level + 1;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER a_gl_account_fill BEFORE INSERT ON gl_account FOR EACH ROW EXECUTE FUNCTION fill_gl_account();

-- ───────────────────────── Chứng từ phải có bút toán (lúc COMMIT) ─────────────────────────
CREATE FUNCTION base_minor(p_tenant uuid, p_amount numeric) RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT (p_amount * power(10::numeric, base_precision(p_tenant)))::bigint
$$;

/** Hoá đơn phát hành → bút toán gốc Nợ = tổng quy đổi; hoá đơn huỷ sau phát hành → bút toán đảo. Phiếu thu → bút toán (gốc hoặc đảo). */
CREATE FUNCTION check_doc_posted() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dr bigint; want bigint; k text;
BEGIN
  IF TG_TABLE_NAME = 'invoice' THEN
    IF NEW.status = 'issued' AND OLD.status = 'draft' THEN k := 'auto'; want := base_minor(NEW.tenant_id, NEW.total_base);
    ELSIF NEW.status = 'void' AND OLD.status = 'issued' THEN k := 'reversal'; want := base_minor(NEW.tenant_id, NEW.total_base);
    ELSE RETURN NULL;
    END IF;
  ELSE
    k := CASE WHEN NEW.kind = 'reversal' THEN 'reversal' ELSE 'auto' END;
    want := base_minor(NEW.tenant_id, abs(NEW.amount_base));
  END IF;
  SELECT sum(l.debit) INTO dr FROM journal_entry e JOIN journal_line l ON l.tenant_id = e.tenant_id AND l.entry_id = e.id
   WHERE e.tenant_id = NEW.tenant_id AND e.source_type = TG_TABLE_NAME AND e.source_id = NEW.id AND e.kind = k;
  IF dr IS NULL THEN
    RAISE EXCEPTION '% % chưa có bút toán (%)', TG_TABLE_NAME, NEW.number, k USING ERRCODE = 'VV017';
  END IF;
  -- phiếu thu có thể có thêm dòng chênh lệch tỷ giá: tổng Nợ ≥ số tiền quy đổi; hoá đơn: đúng bằng
  IF (TG_TABLE_NAME = 'invoice' AND dr <> want) OR dr < want THEN
    RAISE EXCEPTION '% %: bút toán Nợ % khác số quy đổi %', TG_TABLE_NAME, NEW.number, dr, want USING ERRCODE = 'VV017';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER invoice_posted AFTER UPDATE OF status ON invoice DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_doc_posted();
CREATE CONSTRAINT TRIGGER receipt_posted AFTER INSERT ON receipt DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_doc_posted();

-- ───────────────────────── Đánh giá lại ngoại tệ cuối kỳ (Q3 = C) và cổng xuất (Q7) ─────────────────────────
CREATE TABLE fx_revaluation (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  fiscal_period_id uuid NOT NULL,
  currency char(3) NOT NULL,
  fx_rate_id bigint NOT NULL REFERENCES fx_rate(id),
  rate numeric(18,6) NOT NULL,
  journal_entry_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, fiscal_period_id, currency),
  FOREIGN KEY (tenant_id, fiscal_period_id) REFERENCES fiscal_period(tenant_id, id),
  FOREIGN KEY (tenant_id, journal_entry_id) REFERENCES journal_entry(tenant_id, id)
);
CREATE FUNCTION guard_fx_revaluation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Đánh giá lại tỷ giá không sửa, không xoá' USING ERRCODE = 'VV005'; END IF;
  IF (SELECT fx_mode FROM business_settings WHERE tenant_id = NEW.tenant_id) <> 'multi_reval' THEN
    RAISE EXCEPTION 'Tenant chưa bật đánh giá lại ngoại tệ (fx_mode = multi_reval)' USING ERRCODE = 'VV011';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fx_revaluation_guard BEFORE INSERT OR UPDATE OR DELETE ON fx_revaluation FOR EACH ROW EXECUTE FUNCTION guard_fx_revaluation();

-- Khung xuất sổ sang phần mềm khác (MISA, Fast, Excel…): chưa có adapter, chỉ lưu cấu hình và lịch sử xuất
CREATE TABLE gl_export_profile (
  tenant_id uuid NOT NULL REFERENCES tenant(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  target text NOT NULL CHECK (target IN ('misa', 'fast', 'excel', 'other')),
  name text NOT NULL,
  mapping jsonb NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (tenant_id, id)
);
CREATE TABLE gl_export_batch (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL,
  date_from date NOT NULL,
  date_to date NOT NULL,
  file_name text NOT NULL,
  file_sha256 text NOT NULL CHECK (file_sha256 ~ '^[0-9a-f]{64}$'),
  row_count int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, profile_id) REFERENCES gl_export_profile(tenant_id, id),
  CHECK (date_to >= date_from)
);
CREATE TRIGGER gl_export_batch_append_only BEFORE UPDATE OR DELETE ON gl_export_batch FOR EACH ROW EXECUTE FUNCTION guard_append_only();

-- ───────────────────────── Khoá chế độ kế toán theo sổ cái, khởi tạo tenant ─────────────────────────
CREATE OR REPLACE FUNCTION tenant_has_posted_docs(p_tenant uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM journal_entry WHERE tenant_id = p_tenant)
      OR EXISTS (SELECT 1 FROM invoice WHERE tenant_id = p_tenant AND status NOT IN ('draft', 'cancelled'))
      OR EXISTS (SELECT 1 FROM sales_order WHERE tenant_id = p_tenant AND status <> 'draft')
$$;

/** Đổi chế độ kế toán (chỉ được khi chưa có chứng từ, 0006) → dựng lại bản tài khoản */
CREATE FUNCTION regime_changed() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM init_gl_accounts(NEW.tenant_id);
  RETURN NULL;
END $$;
CREATE TRIGGER business_settings_regime AFTER UPDATE OF accounting_regime ON business_settings FOR EACH ROW
  WHEN (NEW.accounting_regime IS DISTINCT FROM OLD.accounting_regime) EXECUTE FUNCTION regime_changed();

CREATE OR REPLACE FUNCTION create_tenant(
  p_code text, p_name text, p_fy_start date,
  p_currency char(3) DEFAULT 'VND', p_tax_code text DEFAULT NULL, p_fy_months int DEFAULT 12,
  p_regime text DEFAULT 'tt99', p_fy_code text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE t uuid; le uuid;
BEGIN
  INSERT INTO tenant (code, name, currency) VALUES (p_code, p_name, p_currency) RETURNING id INTO t;
  INSERT INTO legal_entity (tenant_id, code, name, tax_code, is_default) VALUES (t, 'LE-01', p_name, p_tax_code, true) RETURNING id INTO le;
  INSERT INTO branch (tenant_id, legal_entity_id, code, name, is_head) VALUES (t, le, 'HO', 'Trụ sở chính', true);
  INSERT INTO business_settings (tenant_id, accounting_regime) VALUES (t, p_regime);
  PERFORM create_fiscal_year(t, coalesce(p_fy_code, 'FY' || extract(year FROM p_fy_start)::text), p_fy_start, p_fy_months);
  PERFORM init_gl_accounts(t);
  INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) VALUES (t, 'journal', 'BT-{YYYY}-', 5);
  RETURN t;
END $$;

-- Tenant có sẵn: bản tài khoản theo chế độ đã lưu, bộ đếm số bút toán
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id FROM tenant LOOP
    PERFORM init_gl_accounts(r.id);
    INSERT INTO doc_sequence_setting (tenant_id, key, prefix, pad) VALUES (r.id, 'journal', 'BT-{YYYY}-', 5) ON CONFLICT DO NOTHING;
  END LOOP;
END $$;

-- ───────────────────────── RLS và quyền ─────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['gl_account', 'analytic_dimension', 'analytic_value', 'journal_entry', 'journal_line', 'fx_revaluation', 'gl_export_profile', 'gl_export_batch'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_setting('app.tenant_id', true)::uuid) WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid)$p$, t);
  END LOOP;
END $$;
ALTER TABLE gl_posting_rule ENABLE ROW LEVEL SECURITY;
ALTER TABLE gl_posting_rule FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON gl_posting_rule FOR SELECT USING (tenant_id IS NULL OR tenant_id = current_setting('app.tenant_id', true)::uuid);
CREATE POLICY tenant_write ON gl_posting_rule FOR INSERT WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);
CREATE POLICY tenant_update ON gl_posting_rule FOR UPDATE USING (tenant_id = current_setting('app.tenant_id', true)::uuid);

GRANT SELECT ON gl_chart, gl_chart_account TO erp_app, erp_readonly;
GRANT SELECT, INSERT ON gl_account TO erp_app;
GRANT UPDATE (name, name_en, active, currency) ON gl_account TO erp_app;
GRANT SELECT, INSERT ON analytic_dimension, analytic_value TO erp_app;
GRANT UPDATE (name, active) ON analytic_dimension, analytic_value TO erp_app;
GRANT SELECT, INSERT, UPDATE (account_code) ON gl_posting_rule TO erp_app;
-- erp_app không ghi được cột imported (chỉ hàm import ở 0011)
GRANT SELECT, INSERT (tenant_id, id, number, date, legal_entity_id, branch_id, kind, source_type, source_id, reversal_of, memo, created_by) ON journal_entry TO erp_app;
GRANT SELECT, INSERT ON journal_line TO erp_app;
GRANT SELECT, INSERT ON fx_revaluation, gl_export_profile, gl_export_batch TO erp_app;
GRANT UPDATE (name, mapping, active) ON gl_export_profile TO erp_app;
GRANT EXECUTE ON FUNCTION gl_accounts_map() TO erp_app;
GRANT SELECT ON gl_posting_rule, gl_account, analytic_dimension, analytic_value, journal_entry, journal_line, fx_revaluation, gl_export_profile, gl_export_batch TO erp_readonly;
