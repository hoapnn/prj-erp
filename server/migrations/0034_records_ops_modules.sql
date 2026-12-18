-- 0034: 8 phân hệ vận hành (Sản xuất, Chất lượng, Bảo trì, Dịch vụ, Logistics, Marketing, Insight, Controlling) trên khung bản ghi 0032.
-- Mỗi danh sách có id của store giao diện là một bảng bản ghi (m_<module>_<tên>); phần còn lại của store (cài đặt, chuỗi số liệu, bộ đếm)
-- là một bản ghi kv cho mỗi khoá (m_<module>_kv, id = tên khoá, data.value). Danh sách khớp src/platform/sync/modCollections.js.
-- Quyền: <module>.records.view/create/edit/delete; vai trò có sẵn <module>-viewer/member/manager/admin như các phân hệ trước.

INSERT INTO module (id, name) VALUES
  ('production', 'Production'),
  ('quality', 'Quality'),
  ('maintenance', 'Maintenance & IoT'),
  ('service', 'Field service'),
  ('logistics', 'Logistics'),
  ('marketing', 'Marketing'),
  ('insight', 'Insight'),
  ('controlling', 'Controlling');
INSERT INTO permission (id, module_id, resource, action) VALUES
  ('production.records.view', 'production', 'records', 'view'),
  ('production.records.create', 'production', 'records', 'create'),
  ('production.records.edit', 'production', 'records', 'edit'),
  ('production.records.delete', 'production', 'records', 'delete'),
  ('quality.records.view', 'quality', 'records', 'view'),
  ('quality.records.create', 'quality', 'records', 'create'),
  ('quality.records.edit', 'quality', 'records', 'edit'),
  ('quality.records.delete', 'quality', 'records', 'delete'),
  ('maintenance.records.view', 'maintenance', 'records', 'view'),
  ('maintenance.records.create', 'maintenance', 'records', 'create'),
  ('maintenance.records.edit', 'maintenance', 'records', 'edit'),
  ('maintenance.records.delete', 'maintenance', 'records', 'delete'),
  ('service.records.view', 'service', 'records', 'view'),
  ('service.records.create', 'service', 'records', 'create'),
  ('service.records.edit', 'service', 'records', 'edit'),
  ('service.records.delete', 'service', 'records', 'delete'),
  ('logistics.records.view', 'logistics', 'records', 'view'),
  ('logistics.records.create', 'logistics', 'records', 'create'),
  ('logistics.records.edit', 'logistics', 'records', 'edit'),
  ('logistics.records.delete', 'logistics', 'records', 'delete'),
  ('marketing.records.view', 'marketing', 'records', 'view'),
  ('marketing.records.create', 'marketing', 'records', 'create'),
  ('marketing.records.edit', 'marketing', 'records', 'edit'),
  ('marketing.records.delete', 'marketing', 'records', 'delete'),
  ('insight.records.view', 'insight', 'records', 'view'),
  ('insight.records.create', 'insight', 'records', 'create'),
  ('insight.records.edit', 'insight', 'records', 'edit'),
  ('insight.records.delete', 'insight', 'records', 'delete'),
  ('controlling.records.view', 'controlling', 'records', 'view'),
  ('controlling.records.create', 'controlling', 'records', 'create'),
  ('controlling.records.edit', 'controlling', 'records', 'edit'),
  ('controlling.records.delete', 'controlling', 'records', 'delete');
INSERT INTO role (module_id, code, name, level, scope)
SELECT m.id, l.code, l.name, l.code, 'all'
FROM module m CROSS JOIN (VALUES ('viewer', 'Chỉ xem'), ('member', 'Thành viên'), ('manager', 'Quản lý'), ('admin', 'Quản trị')) AS l(code, name)
WHERE m.id IN ('production', 'quality', 'maintenance', 'service', 'logistics', 'marketing', 'insight', 'controlling');
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p ON p.module_id = r.module_id
WHERE r.tenant_id IS NULL AND r.module_id IN ('production', 'quality', 'maintenance', 'service', 'logistics', 'marketing', 'insight', 'controlling') AND level_allows(r.level, p.action);

SELECT create_record_table('m_production_items', 'ref text', 'ref');
SELECT create_record_table('m_production_boms', 'ref text', 'ref');
SELECT create_record_table('m_production_ecns', 'ref text', 'ref');
SELECT create_record_table('m_production_work_centers', 'ref text', 'ref');
SELECT create_record_table('m_production_routings', 'ref text', 'ref');
SELECT create_record_table('m_production_demands', 'ref text', 'ref');
SELECT create_record_table('m_production_orders', 'ref text', 'ref');
SELECT create_record_table('m_production_downtime', 'ref text', 'ref');
SELECT create_record_table('m_production_kv', 'ref text', 'ref');
SELECT create_record_table('m_quality_plans', 'ref text', 'ref');
SELECT create_record_table('m_quality_lots', 'ref text', 'ref');
SELECT create_record_table('m_quality_inspections', 'ref text', 'ref');
SELECT create_record_table('m_quality_spc', 'ref text', 'ref');
SELECT create_record_table('m_quality_ncrs', 'ref text', 'ref');
SELECT create_record_table('m_quality_capas', 'ref text', 'ref');
SELECT create_record_table('m_quality_kv', 'ref text', 'ref');
SELECT create_record_table('m_maintenance_equipment', 'ref text', 'ref');
SELECT create_record_table('m_maintenance_devices', 'ref text', 'ref');
SELECT create_record_table('m_maintenance_rules', 'ref text', 'ref');
SELECT create_record_table('m_maintenance_work_orders', 'ref text', 'ref');
SELECT create_record_table('m_maintenance_pm_plans', 'ref text', 'ref');
SELECT create_record_table('m_maintenance_parts', 'ref text', 'ref');
SELECT create_record_table('m_maintenance_kv', 'ref text', 'ref');
SELECT create_record_table('m_service_units', 'ref text', 'ref');
SELECT create_record_table('m_service_contracts', 'ref text', 'ref');
SELECT create_record_table('m_service_techs', 'ref text', 'ref');
SELECT create_record_table('m_service_tickets', 'ref text', 'ref');
SELECT create_record_table('m_service_kv', 'ref text', 'ref');
SELECT create_record_table('m_logistics_locations', 'ref text', 'ref');
SELECT create_record_table('m_logistics_stock', 'ref text', 'ref');
SELECT create_record_table('m_logistics_moves', 'ref text', 'ref');
SELECT create_record_table('m_logistics_orders', 'ref text', 'ref');
SELECT create_record_table('m_logistics_shipments', 'ref text', 'ref');
SELECT create_record_table('m_logistics_vehicles', 'ref text', 'ref');
SELECT create_record_table('m_logistics_kv', 'ref text', 'ref');
SELECT create_record_table('m_marketing_leads', 'ref text', 'ref');
SELECT create_record_table('m_marketing_segments', 'ref text', 'ref');
SELECT create_record_table('m_marketing_rules', 'ref text', 'ref');
SELECT create_record_table('m_marketing_campaigns', 'ref text', 'ref');
SELECT create_record_table('m_marketing_kv', 'ref text', 'ref');
SELECT create_record_table('m_insight_customers', 'ref text', 'ref');
SELECT create_record_table('m_insight_etl', 'ref text', 'ref');
SELECT create_record_table('m_insight_kv', 'ref text', 'ref');
SELECT create_record_table('m_controlling_centres', 'ref text', 'ref');
SELECT create_record_table('m_controlling_budgets', 'ref text', 'ref');
SELECT create_record_table('m_controlling_postings', 'ref text', 'ref');
SELECT create_record_table('m_controlling_profit', 'ref text', 'ref');
SELECT create_record_table('m_controlling_products', 'ref text', 'ref');
SELECT create_record_table('m_controlling_pools', 'ref text', 'ref');
SELECT create_record_table('m_controlling_kv', 'ref text', 'ref');
