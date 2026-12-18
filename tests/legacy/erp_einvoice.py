# E-invoice inbox, tax rates and Import Center against the real API. Run through tests/legacy/run_http.sh erp_einvoice.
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
CSV = 'code,name,taxcode,email,province,paymenttermdays,roles\nKH-E2E1,Cong ty Thu Nghiem,,e2e@example.vn,Ha Noi,15,customer\nKH-E2E2,Cong ty Hai,,,,0,supplier\n'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H}); await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('response', lambda r: r.status >= 400 and errs.append(f'{r.status} {r.url}'))
        await pg.goto(U + '#/finance'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1600)
        await pg.evaluate("window.__vvsDispatch({ type: 'session/login', tenantId: 'vvs', userId: 'u-trang' })"); await pg.wait_for_timeout(600)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        main = lambda: pg.inner_text('main')
        dlg = lambda: pg.locator('[role=dialog]')
        wide = lambda: pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
        # e-invoice inbox
        await go('#/finance/einvoice'); await pg.wait_for_timeout(1300)
        txt = await main()
        ok('e-invoice inbox opens with its tabs', 'E-invoices' in txt and 'Providers' in txt and 'Error notices' in txt, txt[:160])
        ok('e-invoice page fits the width', await wide())
        await pg.get_by_role('button', name='Providers').click(); await pg.wait_for_timeout(700)
        ok('provider config listed', 'C26TAA' in await main(), (await main())[:200])
        await pg.get_by_role('button', name='Add config').first.click(); await pg.wait_for_timeout(400)
        await dlg().locator('input').nth(1).fill('K26TBB')
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(300)
        await pg.wait_for_timeout(900)
        ok('second provider config saved', 'K26TBB' in await main(), (await pg.inner_text('body'))[-300:])
        await pg.screenshot(path=O + 'e_einvoice.png')
        await pg.get_by_role('button', name='Error notices').click(); await pg.wait_for_timeout(600)
        ok('error notices tab', 'No error notices' in await main() or '04/SS' in await main(), (await main())[:200])
        # tax rates
        await go('#/finance/tax-rates'); await pg.wait_for_timeout(1300)
        txt = await main()
        ok('tax rates listed from the shared catalogue', 'Tax rates' in txt and 'Shared list' in txt, txt[:200])
        ok('tax rates fit the width', await wide())
        await pg.get_by_role('button', name='Add tax rate').first.click(); await pg.wait_for_timeout(400)
        await dlg().locator('input').nth(0).fill('E2E5')
        await dlg().locator('input').nth(1).fill('Thue thu nghiem')
        await dlg().locator('input').nth(2).fill('7')
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1300)
        ok('own tax rate added', 'E2E5' in await main(), (await main())[:200])
        await pg.screenshot(path=O + 'e_tax.png')
        # import center: partner CSV, check, dry run, commit
        await go('#/finance/imports'); await pg.wait_for_timeout(1200)
        ok('import center opens', 'Import Center' in await main(), (await main())[:160])
        ok('import page fits the width', await wide())
        await pg.get_by_role('button', name='File', exact=False).first.click(); await pg.wait_for_timeout(300)
        await pg.locator('input[type=file]').set_input_files(files=[{'name': 'kh.csv', 'mimeType': 'text/csv', 'buffer': CSV.encode()}]); await pg.wait_for_timeout(500)
        ok('file read: two rows', '2 rows read' in await main(), (await main())[:240])
        await pg.get_by_role('button', name='Check', exact=True).click(); await pg.wait_for_timeout(1500)
        txt = await main()
        ok('rows validated', 'Valid: 2' in txt, txt[:260])
        await pg.get_by_role('button', name='Confirm', exact=False).first.click(); await pg.wait_for_timeout(400)
        await pg.get_by_role('button', name='Dry run').click(); await pg.wait_for_timeout(1500)
        ok('dry run reports 2 rows, saves nothing', '2 rows would be written' in await main(), (await main())[:300])
        await pg.get_by_role('button', name='Commit').click(); await pg.wait_for_timeout(1800)
        ok('commit imported 2 rows', '2 rows imported' in await main(), (await main())[:300])
        await pg.screenshot(path=O + 'e_import.png')
        # same file again → skipped, not duplicated
        await pg.get_by_role('button', name='Import more').click(); await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name='File', exact=False).first.click(); await pg.wait_for_timeout(300)
        await pg.locator('input[type=file]').set_input_files(files=[{'name': 'kh2.csv', 'mimeType': 'text/csv', 'buffer': CSV.encode()}]); await pg.wait_for_timeout(500)
        await pg.get_by_role('button', name='Check', exact=True).click(); await pg.wait_for_timeout(1500)
        ok('re-import is skipped, not duplicated', 'Skipped (already imported): 2' in await main(), (await main())[:300])
        # successor page without an invoice shows the hint
        await go('#/finance/einvoice/successor'); await pg.wait_for_timeout(900)
        ok('successor page asks to pick an invoice', 'Pick an invoice' in await main(), (await main())[:200])
        ok('no console errors', not errs, errs[:3])
        await b.close()
    n = sum(res); print(f'{n}/{len(res)} passed')
asyncio.run(main())
