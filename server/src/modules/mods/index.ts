// 8 phân hệ vận hành (0034): mỗi danh sách của store giao diện là một bộ sưu tập bản ghi; phần còn lại là bản ghi kv theo khoá.
// Nghiệp vụ (MRP, kiểm tra ngân sách, cầu nối giữa phân hệ) vẫn chạy ở giao diện; server giữ dữ liệu, quyền, khoá lạc quan và lưu trữ.
import type { Coll } from '../../platform/records';
import { MOD_COLLECTIONS, kebab, modTable } from '../../../../src/platform/sync/modCollections.js';

const mk = (module: string, resource: string, table: string, what: string): Coll => ({
  table, module, resource, what, cols: [],
  perm: { view: `${module}.records.view`, create: `${module}.records.create`, edit: `${module}.records.edit`, delete: `${module}.records.delete` },
});

export const MODULES = Object.keys(MOD_COLLECTIONS as Record<string, string[]>);

/** [đường dẫn, bộ sưu tập] cho mọi module: /api/v1/<module>/<tên-kebab> và /api/v1/<module>/kv */
export const modRoutes: Array<[string, Coll]> = Object.entries(MOD_COLLECTIONS as Record<string, string[]>).flatMap(([m, list]) => [
  ...list.map((c): [string, Coll] => [`/api/v1/ops/${m}/${kebab(c)}`, mk(m, c, modTable(m, c), `${m}/${c}`)]),
  [`/api/v1/ops/${m}/kv`, mk(m, 'kv', `m_${m}_kv`, `${m}/kv`)] as [string, Coll],
]);
export const collOf = (module: string, name: string) => modRoutes.find(([p]) => p === `/api/v1/ops/${module}/${name === 'kv' ? 'kv' : kebab(name)}`)![1];
