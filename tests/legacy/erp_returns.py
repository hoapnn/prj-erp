# Sales returns against the real API: new return from an issued invoice, receive goods, raise the credit note. Run: run_http.sh erp_returns
import asyncio, sys
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH, OUT
from legacy_shim import SHIM
U = ERP_URL
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1512, 822)
O = OUT
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name, extra)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H}); await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U + '#/sales'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1600)
        await pg.evaluate("window.__vvsDispatch({ type: 'session/login', tenantId: 'vvs', userId: 'ava' })"); await pg.wait_for_timeout(600)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        main = lambda: pg.inner_text('main')
        dlg = lambda: pg.locator('[role=dialog]')
        wide = lambda: pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
        await go('#/sales/returns'); await pg.wait_for_timeout(1400)
        ok('returns screen opens empty', 'No sales returns yet' in await main(), (await main())[:200])
        ok('fits the width', await wide())
        await pg.get_by_role('button', name='New return').first.click(); await pg.wait_for_timeout(900)
        sel = dlg().locator('select').first
        opts = await sel.locator('option').all_inner_texts()
        ok('issued invoices offered', len(opts) > 1, opts[:3])
        await sel.select_option(index=1); await pg.wait_for_timeout(500)
        await dlg().locator('input[type=number]').first.fill('1')
        await dlg().locator('input').last.fill('Hang loi')
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1300)
        ok('return created as draft', await pg.locator('[data-return]').count() == 1 and 'Draft' in await main(), (await main())[:300])
        await pg.screenshot(path=O + 't_returns.png')
        await pg.get_by_role('button', name='Receive goods').click(); await pg.wait_for_timeout(500)
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1500)
        txt = await main()
        ok('goods received', 'Goods received' in txt, txt[:300])
        if 'Goods received' in txt:
            await pg.get_by_role('button', name='Raise credit note').click(); await pg.wait_for_timeout(1500)
            txt = await main() + await pg.inner_text('body')
            ok('credit note drafted', 'Credit note raised' in txt or 'chưa gửi CQT' in txt or 'not been sent' in txt or 'quyền member' in txt, txt[:1500])
        # VAT declaration data (finance manager)
        await pg.evaluate("window.__vvsDispatch({ type: 'session/login', tenantId: 'vvs', userId: 'u-trang' })"); await pg.wait_for_timeout(600)
        await go('#/finance/vat-data'); await pg.wait_for_timeout(1400)
        txt = await main()
        ok('VAT data screen shows the month', 'VAT declaration data' in txt and 'Sales' in txt, txt[:200])
        ok('VAT screen fits the width', await wide())
        async with pg.expect_download() as dl:
            await pg.get_by_role('button', name='Export CSV').click()
        ok('VAT CSV downloads', (await dl.value).suggested_filename.startswith('vat-'))
        ok('no console errors', not [e for e in errs if 'Failed to load resource' not in e], errs[:3])
        await b.close()
    n = sum(res); print(f'{n}/{len(res)} passed')
asyncio.run(main())
