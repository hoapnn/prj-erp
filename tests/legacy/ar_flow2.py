from legacy_shim import SHIM
"""End-to-end flow for Roles / Modules / Security / Audit. usage: python3 ar_flow.py [W H]"""
import asyncio, sys, json
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH, OUT

U = ERP_URL
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1512, 822)
T = f'{W}'
def ok(name, cond): print(('PASS ' if cond else 'FAIL ') + name)
def S(n): return f'{OUT}ar_flow_{T}_{n}.png'

async def store(pg):
    return await pg.evaluate("__v1()")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H})
        await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        await pg.goto(U + '#admin-roles')
        await pg.evaluate("localStorage.clear();localStorage.setItem('vvs-sidebar','true')")
        await pg.reload(); await pg.wait_for_timeout(1800)
        mobile = W < 640

        # ---- Roles: create from Sales rep
        await pg.get_by_role('button', name='New role').click(); await pg.wait_for_timeout(500)
        dlg = pg.locator('[role=dialog]')
        await dlg.locator('select').nth(1).select_option(label='Sales rep')
        await dlg.locator('input').first.fill('Senior sales rep')
        await pg.screenshot(path=S('newrole'))
        await dlg.get_by_role('button', name='Create role').click(); await pg.wait_for_timeout(800)
        st = await store(pg)
        r = [x for x in st['erp']['roles'] if x['name'] == 'Senior sales rep']
        ok('custom role created', len(r) == 1 and not r[0]['builtIn'] and r[0]['scope'] == 'own')
        rid = r[0]['id']
        ok('copied sales rep perms', r[0]['permissions'].get('contacts') == ['view', 'create', 'edit'])
        # toggle: grant contacts export (auto view) / revoke deals view (clears row) / grant reports export
        if mobile:
            await pg.get_by_role('checkbox', name='Export Contacts').locator('visible=true').click()
            await pg.get_by_role('checkbox', name='View Deals').locator('visible=true').click()
        else:
            await pg.get_by_role('checkbox', name='Export Contacts').click()
            await pg.get_by_role('checkbox', name='View Deals').click()
            await pg.get_by_role('checkbox', name='Toggle Delete for every resource').click()
        await pg.wait_for_timeout(300)
        st = await store(pg)
        perms = [x for x in st['erp']['roles'] if x['id'] == rid][0]['permissions']
        ok('export granted', 'export' in perms.get('contacts', []))
        ok('unchecking view cleared row', 'deals' not in perms or (not mobile and perms['deals'] == ['view', 'delete']))
        if not mobile: ok('column toggle adds delete+view', perms.get('deals') == ['view', 'delete'] and 'delete' in perms.get('tasks', []))
        # empty-row check for a resource without view: cell grant auto-adds view
        if not mobile:
            await pg.get_by_role('checkbox', name='Manage Channels').click(); await pg.wait_for_timeout(200)
            perms = [x for x in (await store(pg))['erp']['roles'] if x['id'] == rid][0]['permissions']
            ok('granting manage auto-grants view', perms.get('channels') == ['view', 'manage'])
        # scope
        await pg.get_by_role('radio', name='Team').first.click(); await pg.wait_for_timeout(300)
        st = await store(pg)
        ok('scope saved', [x for x in st['erp']['roles'] if x['id'] == rid][0]['scope'] == 'team')
        # rename
        name = pg.get_by_label('Role name')
        await name.fill('Senior AE'); await name.press('Enter'); await pg.wait_for_timeout(300)
        st = await store(pg)
        ok('renamed', [x for x in st['erp']['roles'] if x['id'] == rid][0]['name'] == 'Senior AE')
        await pg.screenshot(path=S('editor'), full_page=False)
        # give Lena the role via the store isn't possible from outside: use duplicate+delete path with members of built-in instead
        # compare
        await pg.get_by_role('button', name='Compare').click(); await pg.wait_for_timeout(600)
        ok('compare shows custom role column', await pg.get_by_role('button', name='Senior AE').count() > 0)
        await pg.screenshot(path=S('compare'))
        await pg.get_by_role('button', name='Senior AE').first.click(); await pg.wait_for_timeout(500)
        # delete (no members) → choose fallback
        await pg.get_by_role('button', name='Delete', exact=True).click(); await pg.wait_for_timeout(500)
        await pg.screenshot(path=S('delete'))
        await pg.locator('[role=dialog]').get_by_role('button', name='Delete role').click(); await pg.wait_for_timeout(700)
        st = await store(pg)
        ok('role deleted', not any(x['id'] == rid for x in st['erp']['roles']))
        ok('no stuck overlay', await pg.locator('[role=dialog]').count() == 0)

        # delete WITH members: inject a custom role held by Lena + Diego through localStorage, reload
        await pg.evaluate("""() => {
          window.__vvsDispatch({ type: 'erp/role.add', role: { id: 'r-test', module: 'crm', name: 'Field rep', description: 'x', scope: 'own', builtIn: false, permissions: { dashboard: ['view'] }, basedOn: 'sales-rep' } });
          for (const id of ['lena', 'diego']) window.__vvsDispatch({ type: 'erp/user.access', id, module: 'crm', role: 'r-test' });
          location.hash = '#admin-roles';
        }""")
        await pg.wait_for_timeout(1500)
        await pg.get_by_role('button', name='Field rep').first.click(); await pg.wait_for_timeout(400)
        await pg.get_by_role('button', name='Delete', exact=True).click(); await pg.wait_for_timeout(500)
        sel = pg.locator('[role=dialog] select')
        ok('fallback defaults to basedOn', await sel.input_value() == 'sales-rep')
        await sel.select_option('support-agent')
        await pg.screenshot(path=S('delete_members'))
        await pg.locator('[role=dialog]').get_by_role('button', name='Delete role').click(); await pg.wait_for_timeout(700)
        st = await store(pg)
        acc = {u['id']: u['access'].get('crm') for u in st['erp']['users']}
        ok('members moved to fallback', acc['lena'] == 'support-agent' and acc['diego'] == 'support-agent')

        # ---- Modules
        await pg.goto(U + '#admin-modules'); await pg.wait_for_timeout(1500)
        await pg.get_by_role('switch', name='Turn Finance on or off').click(); await pg.wait_for_timeout(500)
        await pg.screenshot(path=S('module_off_confirm'))
        await pg.locator('[role=dialog]').get_by_role('button', name='Turn off').click(); await pg.wait_for_timeout(600)
        st = await store(pg)
        ok('finance disabled', not [m for m in st['erp']['modules'] if m['id'] == 'finance'][0]['enabled'])
        await pg.get_by_role('switch', name='Turn Finance on or off').click(); await pg.wait_for_timeout(500)
        st = await store(pg)
        ok('finance enabled', [m for m in st['erp']['modules'] if m['id'] == 'finance'][0]['enabled'])
        ok('crm has no switch', await pg.get_by_role('switch', name='Turn CRM on or off').count() == 0)
        seats = pg.get_by_label('Licensed seats for CRM')
        await seats.fill('5'); await seats.press('Enter'); await pg.wait_for_timeout(300)
        ok('below-used rejected', 'Can’t be lower' in await pg.inner_text('main'))
        await seats.fill('15'); await seats.press('Enter'); await pg.wait_for_timeout(500)
        st = await store(pg)
        ok('seats saved', [m for m in st['erp']['modules'] if m['id'] == 'crm'][0]['seats'] == 15)
        ok('near-limit warning', '% used' in await pg.inner_text('main'))
        await pg.screenshot(path=S('modules'))

        # ---- Security
        await pg.goto(U + '#admin-security'); await pg.wait_for_timeout(1500)
        await pg.get_by_role('button', name='Required for everyone').click(); await pg.wait_for_timeout(400)
        st = await store(pg)
        ok('mfa policy all', st['erp']['security']['mfa']['policy'] == 'all')
        ok('blocked count shown', 'would be blocked' in await pg.inner_text('main'))
        await pg.screenshot(path=S('mfa'))
        ipin = pg.get_by_label('New IP range in CIDR notation')
        await ipin.fill('10.0.0.300/8'); await ipin.press('Enter'); await pg.wait_for_timeout(300)
        ok('invalid cidr error', 'Use IPv4 CIDR' in await pg.inner_text('main'))
        await ipin.fill('10.20.0.0/16'); await ipin.press('Enter'); await pg.wait_for_timeout(300)
        st = await store(pg)
        ok('valid cidr added', '10.20.0.0/16' in st['erp']['security']['ip']['ranges'])
        await pg.get_by_role('button', name='Remove 203.0.113.0/24').click(); await pg.wait_for_timeout(300)
        await pg.get_by_role('switch', name='Restrict sign-in to these ranges').click(); await pg.wait_for_timeout(400)
        ok('lockout warning', 'locked out' in await pg.inner_text('main'))
        await pg.screenshot(path=S('ip_lockout'))
        await pg.get_by_role('button', name='Add 203.0.113.24/32').first.click(); await pg.wait_for_timeout(300)
        ok('lockout cleared', 'You’d be locked out' not in await pg.inner_text('main'))
        await pg.get_by_role('button', name='Sign out everyone').click(); await pg.wait_for_timeout(400)
        await pg.locator('[role=dialog]').get_by_role('button', name='Sign everyone out').click(); await pg.wait_for_timeout(500)
        ok('signed out toast', 'Everyone has been signed out' in await pg.inner_text('body'))

        # ---- Audit
        await pg.goto(U + '#admin-audit'); await pg.wait_for_timeout(1500)
        body = await pg.inner_text('main')
        for frag in ['created the role Senior sales rep', 'deleted the role Field rep', 'changed the Finance module', 'changed the two-factor policy', 'changed the IP allowlist']:
            ok('audit has: ' + frag, frag in body)
        await pg.locator('select[aria-label="Action"]').select_option('roles'); await pg.wait_for_timeout(300)
        body = await pg.inner_text('main')
        ok('roles filter', 'created the role' in body and 'signed in' not in body)
        await pg.get_by_role('button', name='Today').click(); await pg.wait_for_timeout(300)
        await pg.get_by_label('Search the audit log').fill('zzzz'); await pg.wait_for_timeout(300)
        ok('empty state', 'No events match' in await pg.inner_text('main'))
        await pg.get_by_role('button', name='Clear filters').first.click(); await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name='Export CSV').click(); await pg.wait_for_timeout(600)
        pre = await pg.locator('[role=dialog] pre').inner_text()
        ok('csv has header + rows', pre.startswith('"Time (UTC)"') and pre.count('\n') > 10)
        await pg.screenshot(path=S('export'))
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500)
        await pg.screenshot(path=S('audit'))
        # target link → roles
        link = pg.locator('main button:has-text("Team lead")').locator('visible=true').first
        if await link.count():
            await link.click(); await pg.wait_for_timeout(1200)
            ok('audit link opens role', (await pg.evaluate('location.hash')) == '#/admin/roles' and 'Team lead' in await pg.inner_text('main'))
        print('errors:', errs[:10])
        await b.close()

asyncio.run(main())
