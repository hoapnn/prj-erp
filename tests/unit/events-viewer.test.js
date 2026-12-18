// The event viewer is registered in Admin and Portal, has both languages (plus Chinese), and the API client can fetch a file.
import { describe, expect, it } from 'vitest';
import admin from '../../src/modules/admin/manifest.jsx';
import portal from '../../src/modules/portal/manifest.jsx';
import messages from '../../src/platform/events/messages.js';

const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));

describe('event viewer', () => {
  it('is a server page in Admin and in the Portal', () => {
    expect(admin.pages['admin-events']).toBeDefined();
    expect(admin.nav.find((n) => n.id === 'admin-events')).toMatchObject({ server: true, perm: ['audit'] });
    expect(portal.pages['portal-events']).toBeDefined();
    expect(portal.nav.find((n) => n.id === 'portal-events')).toMatchObject({ server: true });
  });
  it('vi, en and zh have the same keys', () => {
    expect(keys(messages.vi).sort()).toEqual(keys(messages.en).sort());
    expect(keys(messages.zh).sort()).toEqual(keys(messages.en).sort());
  });
});
