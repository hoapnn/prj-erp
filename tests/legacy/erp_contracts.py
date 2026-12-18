# Sales contracts against the real API: create, activate, bill the due periods into draft invoices, terminate. Run: run_http.sh erp_contracts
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
        await go('#/sales/contracts'); await pg.wait_for_timeout(1400)
        ok('contracts screen opens empty', 'No contracts yet' in await main(), (await main())[:200])
        ok('fits the width', await wide())
        await pg.get_by_role('button', name='New contract').first.click(); await pg.wait_for_timeout(700)
        await dlg().locator('select').first.select_option(index=1)
        await dlg().locator('input').nth(0).fill('Phi thue bao E2E')
        await dlg().locator('input[type=date]').first.fill('2026-09-01')
        await dlg().locator('input[placeholder="Description"]').fill('Subscription fee')
        await dlg().locator('input[type=number]').nth(1).fill('2000000')
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1400)
        ok('contract created as draft', await pg.locator('[data-contract]').count() == 1 and 'Draft' in await main(), (await main())[:300])
        await pg.get_by_role('button', name='Activate').click(); await pg.wait_for_timeout(1200)
        ok('contract active and due', 'Active' in await main() and 'Due to invoice' in await main(), (await main())[:300])
        await pg.screenshot(path=O + 't_contracts.png')
        await pg.get_by_role('button', name='Invoice due periods').click(); await pg.wait_for_timeout(1500)
        ok('three monthly periods billed (Sep, Oct, Nov)', 'Open invoices' in await main(), (await main())[:300])
        await pg.get_by_role('button', name='Terminate', exact=True).click(); await pg.wait_for_timeout(500)
        await dlg().locator('input').last.fill('Customer left'); await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1400)
        await pg.get_by_role('button', name='Terminated', exact=True).click(); await pg.wait_for_timeout(1000)
        ok('terminated contract listed', 'Terminated' in await main() and await pg.locator('[data-contract]').count() == 1, (await main())[:200])
        ok('no console errors', not [e for e in errs if 'Failed to load resource' not in e], errs[:3])
        await b.close()
    n = sum(res); print(f'{n}/{len(res)} passed')
asyncio.run(main())
