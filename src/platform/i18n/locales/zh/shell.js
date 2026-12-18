export default {
  appNames: { crm: '客户关系', sales: '销售', admin: '管理', home: '首页', account: '账号', console: '控制台', finance: '财务', hr: '人事', inventory: '库存', procurement: '采购', projects: '项目', docs: '文档', assets: '资产', portal: 'VVS 门户', shell: 'ERP', production: '生产制造', quality: '质量管理', maintenance: '设备维护与物联网', service: '现场服务', logistics: '物流', marketing: '市场营销', insight: '商业智能 (BI)', controlling: '管理会计' },
  apps: {
    title: '应用', current: '当前', separate: '独立应用', disabled: '已禁用', noAccess: '无权限', manage: '管理模块',
    notLicensed: '不在套餐内', soon: '即将推出', home: '首页', console: '控制台', portal: 'VVS 门户', account: '我的账号', more: 'Vạn Vật Số 更多产品',
  },
  notifications: { title: '通知', labelUnread: '通知,{count} 条未读', markAll: '全部标为已读', all: '全部', empty: '已全部处理。' },
  operator: {
    banner: '正在管理 {tenant}',
    detail: '您通过 Vạn Vật Số 控制台以该组织管理员身份登录({name})。您的所有操作都会记录在其审计日志中。',
    back: '返回控制台',
  },
  account: { language: '语言', appearance: '外观', themeLight: '浅色', themeDark: '深色', menu: '账号', manage: '管理账号', signOut: '退出登录', switch: '切换账号', darkOn: '切换到深色模式', lightOn: '切换到浅色模式' },
  nav: {
    dashboard: '仪表盘', inbox: '收件箱', contacts: '联系人', companies: '公司', deals: '商机', tasks: '任务', calendar: '日历', reports: '报表',
    settings: '设置', help: '帮助中心',
    adminOverview: '概览', adminUsers: '用户', adminOrg: '组织', adminRoles: '角色与权限', adminModules: '模块与许可', adminBusiness: '业务设置', adminIntegrations: '集成', adminSecurity: '安全', adminAudit: '审计日志', adminBilling: '套餐与账单',
  },
  sidebar: { expand: '展开侧边栏', collapse: '收起侧边栏', quota: '第四季度指标', quotaOf: '{won} / {quota}', signOut: '退出登录', switchApp: '切换应用', account: '我的账号' },
  suspended: { banner: '只读:该组织已被停用', detail: '{reason}。您可以查看并导出全部数据;付清发票前暂停创建或修改记录。', pay: '立即支付' },
  preview: { banner: '正在以 {name} 的身份预览', detail: '{role} · 可见范围:{scope}。您所做的更改是真实的。', exit: '退出预览', started: '现在以 {name} 的身份预览', ended: '已恢复为您自己的权限' },
  noAccess: { title: '您无权访问此页面', text: '您在 {module} 中的角色不包含 {page}。如需使用,请联系组织管理员。', go: '前往 {page}', home: '返回首页' },
  page: { home: '首页', account: '账号', console: 'Vạn Vật Số 控制台' },
};
