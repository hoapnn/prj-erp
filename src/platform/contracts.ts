// The contract between the ERP shell and a module. Every module exports one manifest built with
// defineModule() (registry.js). A module may live in this repository (static import) or be deployed on
// its own and loaded at runtime with loadRemoteModule(url): the shape is the same.
import type { ComponentType, ReactNode } from 'react';

export type Action = 'view' | 'create' | 'edit' | 'delete' | 'export' | 'manage' | 'approve' | string;

export interface PageDef {
  /** path under #/<module>/ ('' = module home) */
  path?: string;
  component: ComponentType<{ onNavigate: (page: string, params?: unknown) => void; params: unknown; recordId?: string | null }>;
  /** [resource] whose 'view' permission opens the page; omit for pages everyone in the module may open */
  perm?: [string] | [string, Action];
  /** page fills the viewport height (Inbox) instead of scrolling */
  fullHeight?: boolean;
}

export interface NavItem {
  id: string; // page id
  label: string; // i18n key or text
  icon: ComponentType<{ size?: number }>;
  perm?: [string, Action?];
  badge?: string; // key into useBadges()
  children?: string[]; // sub pages highlighted with this item
}

export interface PermissionResource {
  id: string;
  label: string;
  actions: Action[];
}

export interface RoleDef {
  id: string;
  module: string;
  name: string;
  description: string;
  scope: 'own' | 'team' | 'department' | 'all';
  builtIn?: boolean;
  permissions: Record<string, Action[]>;
}

export interface SlotItem {
  id: string;
  label?: string;
  component: ComponentType<Record<string, unknown>>;
  perm?: [string, Action?];
}

export interface TopbarProps {
  page: string;
  onNavigate: (page: string, params?: unknown) => void;
  onMenu: () => void;
  /** host-owned widgets the module places in its own top bar */
  slots: { waffle: ReactNode; bell: ReactNode; account: ReactNode };
}

export interface ModuleManifest {
  id: string;
  name: string;
  description?: string;
  icon: ComponentType<{ size?: number }>;
  /** accent colour (icons, waffle) and the sidebar theme key from platform/themes.js */
  color: string;
  theme: string;
  /** page id opened by #/<module> */
  home: string;
  pages: Record<string, PageDef>;
  nav: NavItem[];
  navBottom?: NavItem[];
  /** wraps the whole app while the module is licensed for the tenant (module store, live events) */
  Provider?: ComponentType<{ children: ReactNode }>;
  /** the module's own top bar; the shell's default bar is used when omitted */
  Topbar?: ComponentType<TopbarProps>;
  /** rendered once next to the pages (the module's modals) */
  Overlay?: ComponentType;
  /** card at the bottom of the sidebar (CRM: quota ring) */
  SidebarCard?: ComponentType<{ expanded: boolean; onNavigate: (page: string) => void }>;
  /** numbers next to nav items, keyed by NavItem.badge */
  useBadges?: () => Record<string, number>;
  /** user-selected sidebar theme (CRM appearance settings) */
  useTheme?: () => { theme: string; radius?: number } | null;
  permissions?: PermissionResource[];
  roles?: RoleDef[];
  /** contributions to other modules' extension points */
  slots?: Record<string, SlotItem[]>;
  /** event subscriptions, active while the module is licensed */
  events?: Record<string, (e: { name: string; payload: unknown }) => void>;
  /** global search results for the ERP home */
  useSearch?: (q: string) => { group: string; label: string; meta?: string; page: string; params?: unknown }[];
  seed?: { notifications?: (tenantId: string) => unknown[] };
  i18n?: string;
}
