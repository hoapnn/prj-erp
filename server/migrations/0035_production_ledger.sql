-- 0035: lệnh sản xuất hoàn thành ghi vào sổ cái (Production → Finance). Lệnh sản xuất là bản ghi của phân hệ Sản xuất (0034, m_production_orders);
-- bút toán sinh ra khi người có quyền kế toán bấm ghi sổ, không tự động, vì giá thành chuẩn và thực tế do kế toán xác nhận.
-- Định khoản (tiền hạch toán của tenant):
--   Nợ 154 / Có 152 (nguyên vật liệu xuất thực tế), Nợ 154 / Có 3388 (chi phí chế biến phân bổ theo phút máy × đơn giá trung tâm)
--   Nợ 155 / Có 154 (thành phẩm nhập kho theo giá thành chuẩn × số lượng đạt)
--   Chênh lệch giá thành thực tế so với chuẩn (giá, định mức, hiệu suất): Nợ 632 / Có 154 khi vượt chuẩn, ngược lại khi tiết kiệm.

ALTER TABLE gl_posting_rule DROP CONSTRAINT gl_posting_rule_role_check;
ALTER TABLE gl_posting_rule ADD CONSTRAINT gl_posting_rule_role_check CHECK (role IN
  ('receivable', 'revenue', 'vat_out', 'cash', 'bank', 'cash_fx', 'bank_fx', 'fx_gain', 'fx_loss', 'fx_reval', 'inventory', 'cogs', 'stock_offset', 'stock_gain', 'stock_loss',
   'payable', 'vat_in', 'purchase_expense',
   'dep_expense_fixed', 'dep_expense_tool', 'accum_dep', 'accum_dep_intangible', 'prepaid_expense', 'disposal_expense', 'other_income',
   'raw_material', 'wip', 'finished_goods'));
INSERT INTO gl_posting_rule (chart_id, role, account_code) VALUES
  ('tt99', 'raw_material', '152'), ('tt200', 'raw_material', '152'), ('tt133', 'raw_material', '152'),
  ('tt99', 'wip', '154'), ('tt200', 'wip', '154'), ('tt133', 'wip', '154'),
  ('tt99', 'finished_goods', '155'), ('tt200', 'finished_goods', '155'), ('tt133', 'finished_goods', '155')
ON CONFLICT DO NOTHING;

ALTER TABLE journal_entry DROP CONSTRAINT journal_entry_source_type_check;
ALTER TABLE journal_entry ADD CONSTRAINT journal_entry_source_type_check CHECK (source_type IN
  ('invoice', 'receipt', 'manual', 'fx_revaluation', 'import', 'stock_move', 'vendor_bill', 'vendor_payment', 'asset_run', 'asset_disposal', 'asset_acquisition', 'asset_opening', 'purchase_return', 'asset_maintenance', 'production_order'));
