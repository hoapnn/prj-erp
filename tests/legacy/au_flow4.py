from legacy_shim import SHIM
import asyncio, sys
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH, OUT
U = ERP_URL
O = OUT
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1512, 822)
TAG = f"{W}"
results = []
def ok(name, cond):
    results.append(cond)
    print(('PASS ' if cond else 'FAIL ') + name)

DRAWER = 'aside[aria-label="User details"]'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H})
        await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: errs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        await pg.goto(U + '#admin-users')
        await pg.evaluate("localStorage.clear();localStorage.setItem('vvs-sidebar','true')")
        await pg.reload(); await pg.wait_for_timeout(1700)
        mobile = W < 640

        async def go(page):
            await pg.evaluate(f"location.hash = '#{page}'")
            await pg.wait_for_timeout(1100)

        async def open_user(name):
            if mobile:
                await pg.click(f'li button[aria-label="Open {name}"]')
            else:
                await pg.click(f'tr[aria-label="Open {name}"] td:nth-child(2)')
            await pg.wait_for_timeout(500)

        async def close_drawer():
            await pg.click(f'{DRAWER} button[aria-label="Close"]'); await pg.wait_for_timeout(450)

        async def toast_text():
            return await pg.inner_text('div[role=status][aria-live=polite]')

        # ---------- 1. invite two people ----------
        await pg.get_by_role('button', name='Invite people').click(); await pg.wait_for_timeout(500)
        dlg = pg.locator('[role=dialog]')
        inp = dlg.locator('input[aria-labelledby="inv-emails"]')
        await inp.fill('an.nguyen@vanvatso.vn,')
        await inp.type('somebody@gmail.com ')
        await pg.wait_for_timeout(150)
        ok('external address flagged', 'Must end with @vanvatso.vn' in await dlg.inner_text())
        await dlg.locator('button[aria-label="Remove somebody@gmail.com"]').click()
        await inp.type('binh.tran@vanvatso.vn')
        await inp.press('Enter')
        await inp.type('bad-address')
        await inp.press('Enter')
        ok('invalid format flagged', 'Not a valid email address' in await dlg.inner_text())
        await dlg.locator('button[aria-label="Remove bad-address"]').click()
        ok('single-invite name field hidden for 2 emails', await dlg.get_by_text('Full name').count() == 0)
        await dlg.locator('select').nth(0).select_option('d-sales-hn')
        await dlg.get_by_role('button', name='Sales rep').click()
        await dlg.locator('input[placeholder="e.g. Account Executive"]').fill('Account Executive')
        crm_val = await dlg.locator('select[aria-label="Role in CRM"]').input_value()
        ok('preset filled CRM role', crm_val == 'sales-rep')
        hr_val = await dlg.locator('select[aria-label="Role in People & HR"]').input_value()
        ok('default HR self-service kept', hr_val == 'hr-self')
        mgr = await dlg.locator('select').nth(1).input_value()
        ok('manager defaults to dept head (Lena)', mgr == 'lena')
        await pg.screenshot(path=f'{O}au_invite_{TAG}.png')
        await dlg.get_by_role('button', name='Send 2 invites').click(); await pg.wait_for_timeout(600)
        ok('toast Invited 2 people', 'Invited 2 people' in await toast_text())
        body = await pg.inner_text('main')
        ok('new invitees listed', 'an.nguyen@vanvatso.vn' in body or 'An Nguyen' in body)
        ok('pending count 4', 'Invited 4' in body)
        ok('expires line shown', 'expires in 7 days' in body)
        await pg.screenshot(path=f'{O}au_after_invite_{TAG}.png')

        # ---------- 2. change Lena's CRM role → Viewer ----------
        await open_user('Lena Okafor')
        ok('drawer open', await pg.locator(DRAWER).count() == 1)
        await pg.locator(DRAWER).get_by_role('button', name='Access', exact=True).click(); await pg.wait_for_timeout(300)
        await pg.locator(f'{DRAWER} select[aria-label="Role in CRM"]').select_option('crm-viewer'); await pg.wait_for_timeout(300)
        ok('access toast', 'Viewer' in await toast_text())
        ok('scope badge Everyone', 'Everyone' in await pg.inner_text(DRAWER))
        await pg.screenshot(path=f'{O}au_drawer_access_{TAG}.png')
        # preview as Lena with Viewer
        await pg.locator(DRAWER).get_by_role('button', name='Preview as').click(); await pg.wait_for_timeout(1200)
        banner = await pg.inner_text('main [role=status]')
        ok('preview banner (viewer)', 'Previewing as Lena Okafor' in banner and 'Viewer' in banner)
        ok('landed on dashboard', (await pg.evaluate('location.hash')) == '#/crm')
        await go('contacts')
        n_view = await pg.locator('tr[aria-label^="Open "]').count() if not mobile else await pg.locator('ul[aria-label=Contacts] > li').count()
        await pg.get_by_role('button', name='Exit preview').click(); await pg.wait_for_timeout(500)
        # back to Sales rep, preview again: only her records
        await go('admin-users')
        await open_user('Lena Okafor')
        await pg.locator(DRAWER).get_by_role('button', name='Access', exact=True).click(); await pg.wait_for_timeout(250)
        await pg.locator(f'{DRAWER} select[aria-label="Role in CRM"]').select_option('sales-rep'); await pg.wait_for_timeout(250)
        await pg.locator(DRAWER).get_by_role('button', name='Preview as').click(); await pg.wait_for_timeout(1200)
        banner = await pg.inner_text('main [role=status]')
        ok('preview banner (sales rep, own)', 'Sales rep' in banner and 'own' in banner.lower())
        await pg.screenshot(path=f'{O}au_preview_lena_{TAG}.png')
        await go('contacts')
        n_own = await pg.locator('tr[aria-label^="Open "]').count() if not mobile else await pg.locator('ul[aria-label=Contacts] > li').count()
        owners = await pg.evaluate("""(() => { const s = __v1(); return s.contacts.length; })()""")
        print('contacts: viewer sees', n_view, '· sales rep sees', n_own, '· total', owners)
        ok('viewer sees every contact', n_view == owners)
        ok('sales rep sees only her records', 0 < n_own < owners)
        await pg.screenshot(path=f'{O}au_preview_lena_contacts_{TAG}.png')
        await go('admin-users')
        ok('admin hidden while previewing Lena', 'have access' in (await pg.inner_text('main')).lower() or 'access to this page' in (await pg.inner_text('main')))
        await pg.get_by_role('button', name='Exit preview').click(); await pg.wait_for_timeout(1300)

        # ---------- 3. suspend + reactivate Diego ----------
        await go('admin-users')
        await open_user('Diego Ruiz')
        await pg.locator(DRAWER).get_by_role('button', name='Suspend', exact=True).click(); await pg.wait_for_timeout(300)
        ok('suspend confirm shown', 'lose access to every module' in await pg.inner_text(DRAWER))
        await pg.screenshot(path=f'{O}au_drawer_suspend_{TAG}.png')
        await pg.locator(f'{DRAWER} [role=alertdialog] button[data-confirm]').click(); await pg.wait_for_timeout(400)
        ok('Diego suspended', 'Suspended' in await pg.inner_text(f'{DRAWER} > div >> nth=0'))
        st = await pg.evaluate("__v1().erp.users.find(u=>u.id==='diego').status")
        ok('store says suspended', st == 'suspended')
        await pg.locator(DRAWER).get_by_role('button', name='Reactivate').click(); await pg.wait_for_timeout(400)
        st = await pg.evaluate("__v1().erp.users.find(u=>u.id==='diego').status")
        ok('Diego reactivated', st == 'active')
        await pg.locator(DRAWER).get_by_role('button', name='Activity', exact=True).click(); await pg.wait_for_timeout(300)
        act = await pg.inner_text(DRAWER)
        ok('activity shows suspend + reactivate', 'Suspended' in act and 'Reactivated' in act)
        await pg.screenshot(path=f'{O}au_drawer_activity_{TAG}.png')
        await close_drawer()

        # self guards (Ava)
        await open_user('Ava Patel')
        d = await pg.inner_text(DRAWER)
        ok('self: no preview, suspend disabled + note', 'can’t suspend, delete or demote' in d and await pg.locator(DRAWER).get_by_role('button', name='Preview as').count() == 0)
        await pg.locator(DRAWER).get_by_role('button', name='Access', exact=True).click(); await pg.wait_for_timeout(250)
        ok('self: admin role locked', await pg.locator(f'{DRAWER} select[aria-label="Role in Administration"]').count() == 0 and 'own administration role' in await pg.inner_text(DRAWER))
        await pg.screenshot(path=f'{O}au_drawer_self_{TAG}.png')
        await close_drawer()

        # bulk: select two, grant Projects member
        if not mobile:
            await pg.click('tr[aria-label="Open Marcus Chen"] input[type=checkbox]')
            await pg.click('tr[aria-label="Open Diego Ruiz"] input[type=checkbox]')
        else:
            await pg.click('input[aria-label="Select Marcus Chen"]')
            await pg.click('input[aria-label="Select Diego Ruiz"]')
        await pg.wait_for_timeout(250)
        ok('bulk bar visible', '2 selected' in await pg.inner_text('main'))
        await pg.screenshot(path=f'{O}au_bulk_{TAG}.png')
        await pg.get_by_role('button', name='Grant module role').click(); await pg.wait_for_timeout(400)
        dlg = pg.locator('[role=dialog]')
        await dlg.locator('select').nth(0).select_option('projects')
        await dlg.locator('select').nth(1).select_option('projects-member')
        await dlg.get_by_role('button', name='Apply').click(); await pg.wait_for_timeout(500)
        ok('bulk grant toast', 'granted to 2 people' in await toast_text())
        acc = await pg.evaluate("__v1().erp.users.filter(u=>['marcus','diego'].includes(u.id)).map(u=>u.access.projects)")
        ok('bulk grant stored', acc == ['projects-member', 'projects-member'])

        # tiles filter
        await pg.locator('button[aria-pressed]:has-text("Without 2FA")').click(); await pg.wait_for_timeout(300)
        rows = await (pg.locator('tbody tr').count() if not mobile else pg.locator('li button[aria-label^="Open "]').count())
        ok('without-2FA tile filters', rows >= 5)
        await pg.get_by_role('button', name='Clear filters').click(); await pg.wait_for_timeout(250)

        # ---------- 4. org: move a person, add + delete department ----------
        await go('admin-org')
        await pg.screenshot(path=f'{O}au_org_main_{TAG}.png')
        await pg.locator('[role=treeitem]:has-text("Hanoi")').first.click(); await pg.wait_for_timeout(400)
        ok('Sales · Hanoi selected', 'Sales · Hanoi' in await pg.inner_text('main h2'))
        await pg.locator('select[aria-label="Move Lena Okafor to another department"]').select_option('d-sales-hcm'); await pg.wait_for_timeout(400)
        ok('move toast', 'Moved Lena Okafor to Sales · Ho Chi Minh City' in await toast_text())
        dept = await pg.evaluate("__v1().erp.users.find(u=>u.id==='lena').dept")
        ok('Lena moved in store', dept == 'd-sales-hcm')
        # keyboard: focus selected item, ArrowUp to Ho Chi Minh City, Enter
        await pg.locator('[role=treeitem][aria-selected=true]').focus()
        await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400)
        ok('keyboard select works', 'Ho Chi Minh City' in await pg.inner_text('main h2'))
        ok('Lena now listed under HCM', 'Lena Okafor' in await pg.inner_text('main'))
        await pg.screenshot(path=f'{O}au_org_moved_{TAG}.png')
        # add department under Sales
        await pg.locator('[role=treeitem]:has-text("Sales")').first.click(); await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name='Add department').click(); await pg.wait_for_timeout(450)
        dlg = pg.locator('[role=dialog]')
        await dlg.locator('input').nth(0).fill('Partnerships')
        code = await dlg.locator('input').nth(1).input_value()
        ok('code suggested', code == 'PAR')
        par = await dlg.locator('select').nth(0).input_value()
        ok('parent defaults to selected (Sales)', par == 'd-sales')
        await dlg.locator('select').nth(1).select_option('ava')
        await pg.screenshot(path=f'{O}au_org_add_{TAG}.png')
        await dlg.get_by_role('button', name='Create department').click(); await pg.wait_for_timeout(500)
        ok('department created + selected', 'Partnerships' in await pg.inner_text('main h2'))
        ok('created toast', 'Partnerships created' in await toast_text())
        # move Diego into it, then delete it: Diego goes back to Sales
        await pg.locator('[role=treeitem]:has-text("Ho Chi Minh City")').first.click(); await pg.wait_for_timeout(300)
        new_id = await pg.evaluate("__v1().erp.departments.find(d=>d.name==='Partnerships').id")
        await pg.locator('select[aria-label="Move Diego Ruiz to another department"]').select_option(new_id); await pg.wait_for_timeout(300)
        await pg.locator('[role=treeitem]:has-text("Partnerships")').first.click(); await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name='Delete department').click(); await pg.wait_for_timeout(300)
        ok('delete confirm explains move', '1 person and 0 sub-departments move to Sales' in await pg.inner_text('main'))
        await pg.screenshot(path=f'{O}au_org_delete_{TAG}.png')
        await pg.locator('[role=alertdialog] button[data-confirm]').click(); await pg.wait_for_timeout(500)
        gone = await pg.evaluate("!__v1().erp.departments.some(d=>d.name==='Partnerships')")
        dd = await pg.evaluate("__v1().erp.users.find(u=>u.id==='diego').dept")
        ok('department deleted, Diego moved to parent', gone and dd == 'd-sales')
        ok('parent selected after delete', (await pg.inner_text('main h2')).strip().startswith('Sales'))
        # root can't be deleted
        await pg.locator('[role=treeitem]').first.click(); await pg.wait_for_timeout(300)
        ok('root delete disabled', await pg.get_by_role('button', name='Delete department').is_disabled())
        # inline edit location
        await pg.locator('button[aria-label="Edit Location"]').click()
        await pg.locator('input[aria-label="Location"]').fill('Hồ Chí Minh')
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
        loc = await pg.evaluate("__v1().erp.departments.find(d=>d.id==='d-exec').location")
        ok('inline edit saved', loc == 'Hồ Chí Minh')
        # chart view
        await pg.get_by_role('button', name='Chart', exact=True).click(); await pg.wait_for_timeout(700)
        await pg.screenshot(path=f'{O}au_org_chart_{TAG}.png')
        await pg.locator('button[aria-pressed]:has-text("Marketing")').first.click(); await pg.wait_for_timeout(400)
        ok('chart card selects', 'Marketing' in await pg.inner_text('main h2'))

        # ---------- 5. read-only: preview as Bùi Ngọc Hân (user-manager) ----------
        await go('admin-users')
        await open_user('Bùi Ngọc Hân')
        await pg.locator(DRAWER).get_by_role('button', name='Preview as').click(); await pg.wait_for_timeout(1300)
        h = await pg.evaluate('location.hash'); print('hash', h); ok('Hân lands on admin overview', h in ('#/admin', '#/hr'))
        await go('admin-users')
        main = await pg.inner_text('main')
        ok('Hân: users page opens with Invite', 'Invite people' in main)
        await open_user('Trịnh Gia Huy')
        d = await pg.inner_text(DRAWER)
        ok('Hân: no Delete / Preview on suspended user', await pg.locator(DRAWER).get_by_role('button', name='Delete').count() == 0 and await pg.locator(DRAWER).get_by_role('button', name='Preview as').count() == 0)
        ok('Hân: can reactivate', await pg.locator(DRAWER).get_by_role('button', name='Reactivate').count() == 1)
        ok('Hân: profile editable', await pg.locator(f'{DRAWER} input[aria-label="Job title"]').count() == 1)
        await pg.locator(DRAWER).get_by_role('button', name='Access', exact=True).click(); await pg.wait_for_timeout(250)
        ok('Hân: admin roles locked (no roles:edit)', 'Only people who can edit roles' in await pg.inner_text(DRAWER))
        await pg.screenshot(path=f'{O}au_han_drawer_{TAG}.png')
        await close_drawer()
        if not mobile:
            await pg.click('tr[aria-label="Open Lena Okafor"] button[aria-haspopup=menu]'); await pg.wait_for_timeout(300)
            await pg.screenshot(path='/tmp/au_dbg.png'); print('MENUS', await pg.locator('[role=menu]').count(), await pg.locator('tr[aria-label="Open Lena Okafor"] button[aria-haspopup=menu]').count())
            menu = await pg.inner_text('[role=menu]', timeout=3000)
            ok('Hân: row menu has no Preview/Delete', 'Preview' not in menu and 'Delete' not in menu and 'Suspend' in menu)
            await pg.screenshot(path=f'{O}au_han_menu_{TAG}.png')
            await pg.keyboard.press('Escape')
        await go('admin-org')
        ok('Hân: org editable', await pg.get_by_role('button', name='Add department').count() == 1)
        await pg.get_by_role('button', name='Exit preview').click(); await pg.wait_for_timeout(1300)

        # ---------- 6. auditor read-only (Nguyễn Hoàng Minh) ----------
        await go('admin-users')
        await open_user('Nguyễn Hoàng Minh')
        await pg.locator(DRAWER).get_by_role('button', name='Preview as').click(); await pg.wait_for_timeout(1300)
        await go('admin-users')
        main = await pg.inner_text('main')
        ok('auditor: read-only note, no invite, no checkboxes', 'can’t change it' in main and 'Invite people' not in main and await pg.locator('main input[type=checkbox]').count() == 0)
        await open_user('Diego Ruiz')
        ok('auditor: drawer read-only', await pg.locator(f'{DRAWER} input, {DRAWER} select').count() == 0 and 'can’t change it' in await pg.inner_text(DRAWER))
        await pg.screenshot(path=f'{O}au_auditor_{TAG}.png')
        await close_drawer()
        await go('admin-org')
        ok('auditor: org read-only', await pg.get_by_role('button', name='Add department').count() == 0 and await pg.locator('main select').count() == 0)
        await pg.get_by_role('button', name='Exit preview').click(); await pg.wait_for_timeout(1000)

        print('i18n missing:', await pg.evaluate("[...(window.__i18nMissing||[])]"))
        print('errors:', errs[:12])
        print(f'{sum(results)}/{len(results)} passed')
        await b.close()
asyncio.run(main())
