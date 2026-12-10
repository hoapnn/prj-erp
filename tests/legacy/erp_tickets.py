# Service tickets against the real API: open, assign, reply, resolve with a note, close. Run: run_http.sh erp_tickets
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
        drawer = lambda: pg.locator('aside.shadow-pop')
        wide = lambda: pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
        await go('#/sales/tickets'); await pg.wait_for_timeout(1400)
        ok('tickets screen opens empty', 'No tickets yet' in await main(), (await main())[:200])
        ok('fits the width', await wide())
        await pg.get_by_role('button', name='New ticket').first.click(); await pg.wait_for_timeout(700)
        await dlg().locator('select').first.select_option(index=1)
        await dlg().locator('input').first.fill('Server unreachable')
        await dlg().locator('select').nth(1).select_option('urgent')
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1400)
        ok('ticket listed with SLA on track', await pg.locator('[data-ticket]').count() == 1 and 'On track' in await main() and 'TK-' in await main(), (await main())[:300])
        await pg.locator('[data-ticket]').first.click(); await pg.wait_for_timeout(900)
        ok('drawer shows the ticket', 'Server unreachable' in await drawer().inner_text(), (await drawer().inner_text())[:200])
        await drawer().locator('textarea').first.fill('We are on it'); await drawer().get_by_role('button', name='Send').click(); await pg.wait_for_timeout(1100)
        ok('reply recorded as first response', 'We are on it' in await drawer().inner_text() and 'none yet' not in await drawer().inner_text(), (await drawer().inner_text())[:500])
        await drawer().get_by_role('button', name='Start work').click(); await pg.wait_for_timeout(900)
        await drawer().get_by_role('button', name='Resolved', exact=True).click(); await pg.wait_for_timeout(500)
        await dlg().locator('textarea').fill('Restarted the service'); await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1300)
        ok('resolved within the SLA', 'SLA met' in await drawer().inner_text(), (await drawer().inner_text())[:300])
        await drawer().get_by_role('button', name='Close ticket').click(); await pg.wait_for_timeout(1000)
        ok('closed, no more replies', 'Closed' in await drawer().inner_text() and await drawer().locator('textarea').count() == 0, (await drawer().inner_text())[:300])
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=O + 't_tickets.png')
        ok('no console errors', not [e for e in errs if 'Failed to load resource' not in e], errs[:3])
        await b.close()
    n = sum(res); print(f'{n}/{len(res)} passed')
asyncio.run(main())
