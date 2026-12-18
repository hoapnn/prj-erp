// Shared admin vocabulary. Page-specific strings live in their own namespace files (adminUsers.js, adminRoles.js, …).
export default {
  eyebrow: 'Administration',
  modules: { crm: 'CRM', admin: 'Administration', sales: 'Sales', hr: 'People & HR', finance: 'Finance', inventory: 'Inventory', procurement: 'Purchasing', projects: 'Projects', docs: 'Documents', assets: 'Assets', production: 'Production', quality: 'Quality', maintenance: 'Maintenance & IoT', service: 'Field Service', logistics: 'Logistics', marketing: 'Marketing', insight: 'Insight (BI)', controlling: 'Controlling' },
  actions: { view: 'View', create: 'Create', edit: 'Edit', delete: 'Delete', export: 'Export', reply: 'Reply', assign: 'Assign', close: 'Close', manage: 'Manage', invite: 'Invite', suspend: 'Suspend', impersonate: 'Preview as', approve: 'Approve', share: 'Share' },
  status: { active: 'Active', invited: 'Invited', suspended: 'Suspended' },
  mfa: { on: '2FA on', off: '2FA off' },
  noRole: 'No access',
  builtIn: 'Built-in',
  custom: 'Custom',
  readOnly: 'You can view this page but your role can’t change it.',
};
