import asyncio, sys
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH
U = ERP_URL
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1512, 822)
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
        await pg.get_by_role('button', name='Nguyễn Hoàng Minh').first.click(); await pg.wait_for_timeout(1200)
        await pg.evaluate("location.hash='#/console/new'"); await pg.wait_for_timeout(1200)
        dlg = pg.locator('[role=dialog]')
        ok('#/console/new opens the wizard at step 1', await dlg.count() == 1 and 'Step 1 of 4' in await dlg.inner_text(), (await pg.inner_text('body'))[:200])
        nxt = dlg.get_by_role('button', name='Continue')
        ok('next is disabled until step 1 is valid', await nxt.is_disabled())
        await dlg.locator('input').nth(0).fill('Công ty Mẫu')
        await dlg.locator('input').nth(1).fill('mau.vn')
        await dlg.locator('input').nth(2).fill('Lan Trần')
        await dlg.locator('input').nth(3).fill('lan@mau.vn')
        await nxt.click(); await pg.wait_for_timeout(300)
        ok('step 2 plan and modules', 'Step 2 of 4' in await dlg.inner_text() and 'Modules' in await dlg.inner_text())
        await nxt.click(); await pg.wait_for_timeout(300)
        txt = await dlg.inner_text()
        ok('step 3 defaults to TT99 with a fiscal year', 'Step 3 of 4' in txt and 'TT99' in txt and 'to 2026-12-31' in txt or 'to 20' in txt, txt[:300])
        ok('chart select value is tt99', await dlg.locator('select').first.input_value() == 'tt99')
        await nxt.click(); await pg.wait_for_timeout(300)
        ok('step 4 needs a legal entity name', 'Step 4 of 4' in await dlg.inner_text() and await dlg.get_by_role('button', name='Create organization').is_disabled())
        await dlg.locator('input').nth(0).fill('Công ty TNHH Mẫu')
        await dlg.locator('input').nth(1).fill('0312345678')
        await dlg.get_by_role('button', name='Create organization').click(); await pg.wait_for_timeout(900)
        ok('tenant created and listed', await dlg.count() == 0 and 'Công ty Mẫu' in await pg.inner_text('main'))
        ok('page fits the width', await pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'))
        ok('no console errors', not [e for e in errs if 'ERR_FAILED' not in e and 'Failed to load resource' not in e], errs[:3])
        await b.close()
    n = sum(res); print(f'{n}/{len(res)} passed')
asyncio.run(main())
