// Administration module: the tenant's users, organization, roles, module licences, security and audit log.
import { Activity, Boxes, Briefcase, ClipboardCheck, Database, CreditCard, KeyRound, LayoutDashboard, Network, Plug, ScrollText, ShieldCheck, UserCog, Users } from 'lucide-react';
import UsersServer from '../../platform/auth/UsersServer';
import EventViewer from '../../platform/events/EventViewer';
import { defineModule } from '../../platform/registry';
import './messages.more';
import './messages.mdm';
import Access from './pages/Access';
import Audit from './pages/Audit';
import Billing from './pages/Billing';
import Business from './pages/Business';
import Mdm from './pages/Mdm';
import Integrations from './pages/Integrations';
import Modules from './pages/Modules';
import Org from './pages/Org';
import Overview from './pages/Overview';
import Roles from './pages/Roles';
import Security from './pages/Security';
import UsersPage from './pages/Users';

export default defineModule({
  id: 'admin',
  name: 'Administration',
  description: 'Users, organization, roles and security',
  icon: ShieldCheck,
  color: '#3f4bb8',
  theme: 'indigo',
  home: 'admin',
  pages: {
    admin: { path: '', component: Overview, perm: ['users'] },
    'admin-users': { path: 'users', component: UsersPage, perm: ['users'] },
    'admin-users-server': { path: 'users-server', component: UsersServer, perm: ['users'] },
    'admin-org': { path: 'organization', component: Org, perm: ['org'] },
    'admin-roles': { path: 'roles', component: Roles, perm: ['roles'] },
    'admin-modules': { path: 'modules', component: Modules, perm: ['modules'] },
    'admin-billing': { path: 'billing', component: Billing, perm: ['modules'] },
    'admin-business': { path: 'business', component: Business, perm: ['org'] },
    'admin-integrations': { path: 'integrations', component: Integrations },
    'admin-security': { path: 'security', component: Security, perm: ['security'] },
    'admin-audit': { path: 'audit', component: Audit, perm: ['audit'] },
    'admin-access': { path: 'access', component: Access, perm: ['access'] },
    'admin-mdm': { path: 'mdm', component: Mdm, perm: ['mdm'] },
    'admin-events': { path: 'events', component: EventViewer, perm: ['audit'] },
  },
  nav: [
    { id: 'admin', label: 'shell.nav.adminOverview', icon: LayoutDashboard, perm: ['users'] },
    { id: 'admin-users', label: 'shell.nav.adminUsers', icon: Users, perm: ['users'] },
    { id: 'admin-users-server', label: 'auth.users.title', icon: UserCog, perm: ['users'], server: true },
    { id: 'admin-org', label: 'shell.nav.adminOrg', icon: Network, perm: ['org'] },
    { id: 'admin-roles', label: 'shell.nav.adminRoles', icon: KeyRound, perm: ['roles'] },
    { id: 'admin-modules', label: 'shell.nav.adminModules', icon: Boxes, perm: ['modules'] },
    { id: 'admin-billing', label: 'shell.nav.adminBilling', icon: CreditCard, perm: ['modules'] },
    { id: 'admin-business', label: 'shell.nav.adminBusiness', icon: Briefcase, perm: ['org'] },
    { id: 'admin-integrations', label: 'shell.nav.adminIntegrations', icon: Plug },
    { id: 'admin-security', label: 'shell.nav.adminSecurity', icon: ShieldCheck, perm: ['security'] },
    { id: 'admin-audit', label: 'shell.nav.adminAudit', icon: ScrollText, perm: ['audit'] },
    { id: 'admin-access', label: 'adminAccess.nav', icon: ClipboardCheck, perm: ['access'] },
    { id: 'admin-mdm', label: 'mdm.nav', icon: Database, perm: ['mdm'] },
    { id: 'admin-events', label: 'events.nav', icon: Activity, perm: ['audit'], server: true },
  ],
});
