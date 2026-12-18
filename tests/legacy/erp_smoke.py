import asyncio, sys
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH, OUT
U = ERP_URL
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1512, 822)
O = OUT
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name, extra)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H})
        errs = []
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U); await pg.evaluate('localStorage.clear()'); await pg.goto(U + '#/home'); await pg.wait_for_timeout(900)
        body = await pg.inner_text('body')
        ok('login page shows', 'Choose an account' in body)
        await pg.screenshot(path=O + 'erp_login.png')
        await pg.get_by_role('button', name='Ava Patel').first.click(); await pg.wait_for_timeout(1200)
        body = await pg.inner_text('main')
        ok('home after login', 'Your apps' in body and 'Good' in body, pg.url)
        await pg.screenshot(path=O + 'erp_home.png')
        await pg.get_by_role('button', name='CRM').first.click(); await pg.wait_for_timeout(1300)
        ok('crm dashboard', '#/crm' in pg.url and 'Ava' in await pg.inner_text('main'), pg.url)
        await pg.screenshot(path=O + 'erp_crm.png')
        await pg.goto(U + '#deals'); await pg.wait_for_timeout(1200)
        ok('legacy #deals redirects', pg.url.endswith('#/crm/deals'), pg.url)
        await pg.goto(U + '#/admin/users'); await pg.wait_for_timeout(1200)
        ok('admin users opens', 'Invite' in await pg.inner_text('main'), pg.url)
        await pg.screenshot(path=O + 'erp_admin.png')
        # sign out → login as CEO (operator) → console
        await pg.evaluate("location.hash='#/account'"); await pg.wait_for_timeout(1000)
        ok('account page', 'Personal info' in await pg.inner_text('main'))
        await pg.screenshot(path=O + 'erp_account.png')
        await pg.get_by_role('button', name='Account').first.click(); await pg.wait_for_timeout(400)
        await pg.get_by_role('button', name='Sign out').first.click(); await pg.wait_for_timeout(800)
        ok('signed out', 'Choose an account' in await pg.inner_text('body'))
        await pg.get_by_role('button', name='Nguyễn Hoàng Minh').first.click(); await pg.wait_for_timeout(1200)
        await pg.evaluate("location.hash='#/console'"); await pg.wait_for_timeout(1200)
        main = await pg.inner_text('main')
        ok('console visible to operator', 'Organizations' in main and 'An Phú Foods' in main)
        await pg.screenshot(path=O + 'erp_console.png')
        await pg.get_by_role('button', name='Open as admin').click(); await pg.wait_for_timeout(1500)
        main = await pg.inner_text('body')
        ok('operating An Phu', 'Managing An Phú Foods JSC' in main, pg.url)
        await pg.screenshot(path=O + 'erp_operate.png')
        await pg.goto(U + '#/crm/contacts'); await pg.wait_for_timeout(1300)
        main = await pg.inner_text('main')
        ok('An Phu CRM has own contacts', 'Bách Hóa Xanh' in main and 'Pinecrest' not in main)
        await pg.screenshot(path=O + 'erp_anphu_crm.png')
        await pg.get_by_role('button', name='Back to console').click(); await pg.wait_for_timeout(1200)
        ok('back to console', '#/console' in pg.url)
        print('errors:', errs[:8])
        await b.close()
    print(f'{sum(res)}/{len(res)} passed')
asyncio.run(main())
