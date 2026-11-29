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
S = "JSON.parse(localStorage['vvs-sales-v1:vvs']).state.orders"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H}); await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U + '#/sales'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1400)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        main = await pg.inner_text('main')
        ok('sales overview', 'Sales overview' in main and 'Needs action' in main and 'DH-2026-0003' in main)
        await pg.screenshot(path=O + 's_dashboard.png')
        await go('#/sales/orders'); await pg.wait_for_timeout(1200)
        txt = await pg.inner_text('main')
        ok('orders list', all(n in txt for n in ['DH-2026-0001', 'DH-2026-0004']))
        await pg.get_by_role('cell', name='DH-2026-0003').click(); await pg.wait_for_timeout(600)
        await pg.screenshot(path=O + 's_order.png')
        await pg.get_by_role('button', name='Ship remaining').click(); await pg.wait_for_timeout(500)
        o = await pg.evaluate(f"{S}.find(o => o.id === 'so3')")
        ok('shipping creates GH-2026-0003', o['status'] == 'delivering' and o['deliveries'][0]['number'] == 'GH-2026-0003', o['status'])
        await pg.get_by_role('button', name='Mark delivered').click(); await pg.wait_for_timeout(500)
        ok('fully delivered', await pg.evaluate(f"{S}.find(o => o.id === 'so3').status") == 'delivered')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        # CRM hand-over: accept Pinecrest quote, win the deal, create the order from the deal panel
        await go('#/crm/deals'); await pg.wait_for_timeout(1300)
        print('TOP', await pg.evaluate("(() => { const c = document.querySelector('[aria-label=\"Open Pinecrest Bank · Core platform expansion\"]'); const r = c.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width/2, r.y + 20); return e.outerHTML.slice(0, 200) + ' | ' + JSON.stringify(r); })()"))
        await pg.get_by_role('button', name='Open Pinecrest Bank · Core platform expansion').click(timeout=4000, force=True); await pg.wait_for_timeout(600)
        await pg.get_by_role('button', name='BG-2026-0001').click(); await pg.wait_for_timeout(600)
        await pg.get_by_role('button', name='Customer accepted').click(); await pg.wait_for_timeout(400)
        await pg.get_by_role('button', name='Mark deal as won').click(); await pg.wait_for_timeout(700)
        await pg.get_by_role('button', name='Open Pinecrest Bank · Core platform expansion').click(timeout=4000, force=True); await pg.wait_for_timeout(600)
        ok('deal panel offers a sales order', await pg.get_by_role('button', name='Create sales order').count() == 1)
        await pg.get_by_role('button', name='Create sales order').click(); await pg.wait_for_timeout(600)
        dlg = await pg.inner_text('[role=dialog]')
        ok('order prefilled from the quote', 'From quote BG-2026-0001' in dlg and 'ERP platform licence' in await pg.locator('[role=dialog]').evaluate("e => [...e.querySelectorAll('input')].map(i => i.value).join('|')"))
        await pg.screenshot(path=O + 's_from_quote.png')
        await pg.get_by_role('button', name='Confirm order').click(); await pg.wait_for_timeout(900)
        o = await pg.evaluate(f"{S}.find(o => o.number === 'DH-2026-0005')")
        ok('order DH-2026-0005 confirmed with quote lines', o and o['status'] == 'confirmed' and o['quoteNumber'] == 'BG-2026-0001' and len(o['lines']) == 2, o and o['status'])
        ok('landed on the order', '#/sales/orders' in pg.url)
        await go('#/crm/deals'); await pg.wait_for_timeout(1200)
        await pg.get_by_role('button', name='Open Pinecrest Bank · Core platform expansion').click(timeout=4000, force=True); await pg.wait_for_timeout(600)
        ok('deal panel links the order', 'Sales order DH-2026-0005' in await pg.inner_text('aside[aria-label="Pinecrest Bank deal"]'))
        await pg.keyboard.press('Escape')
        # company panel shows the orders
        await go('#/crm/companies'); await pg.wait_for_timeout(1200)
        await pg.get_by_role('row', name='Pinecrest Bank').first.click(); await pg.wait_for_timeout(600)
        txt = (await pg.inner_text('aside[aria-label="Pinecrest Bank"]')).upper()
        ok('company shows Sales orders section', 'SALES ORDERS' in txt and 'DH-2026-0005' in txt)
        await pg.keyboard.press('Escape')
        # won by drag without quote → notification + handoff
        await go('#/crm/deals'); await pg.wait_for_timeout(1200)
        await pg.get_by_label('Move Quantum Dynamics deal').select_option('won'); await pg.wait_for_timeout(700)
        await go('#/sales'); await pg.wait_for_timeout(1300)
        ok('won deal waits in Sales', 'Won in the CRM, no order yet' in await pg.inner_text('main') and 'Quantum Dynamics' in await pg.inner_text('main'))
        # price list
        await go('#/sales/price-list'); await pg.wait_for_timeout(1200)
        inp = pg.get_by_label('On-site training price'); await inp.fill('650'); await inp.press('Tab'); await pg.wait_for_timeout(300)
        pr = await pg.evaluate("JSON.parse(localStorage['vvs-platform-v2']).data.vvs.products.find(p => p.name === 'On-site training').price")
        ok('price saved to the shared catalogue', pr == 650, pr)
        # home search across modules
        await go('#/home'); await pg.wait_for_timeout(1200)
        await pg.get_by_label('Search across your apps: customers, deals…').fill('DH-2026'); await pg.wait_for_timeout(500)
        ok('home search finds orders', 'SALES · ORDERS' in (await pg.inner_text('main')).upper())
        # roles: viewer has no New order; Lena (own scope) sees no orders
        await pg.evaluate("window.__vvsDispatch({ type: 'session/viewAs', userId: 'u-trang' })"); await pg.wait_for_timeout(500)
        await go('#/sales/orders'); await pg.wait_for_timeout(1200)
        ok('viewer: no New order', await pg.get_by_role('button', name='New order').count() == 0 and 'DH-2026-0001' in await pg.inner_text('main'))
        await pg.evaluate("window.__vvsDispatch({ type: 'session/viewAs', userId: 'lena' })"); await pg.wait_for_timeout(700)
        await go('#/sales/orders'); await pg.wait_for_timeout(1200)
        ok('Lena sees only her own orders', 'DH-2026-0001' not in await pg.inner_text('main'))
        await pg.evaluate("window.__vvsDispatch({ type: 'session/viewAs', userId: 'u-linh' })"); await pg.wait_for_timeout(700)
        await go('#/sales'); await pg.wait_for_timeout(1200)
        ok('no Sales role: no access page', 'You don’t have access' in await pg.inner_text('main'))
        audit = await pg.evaluate("JSON.parse(localStorage['vvs-platform-v2']).data.vvs.audit.slice(0, 20).map(a => a.action)")
        ok('sales audit lines', 'order.confirmed' in audit and 'delivery.delivered' in audit and 'order.created' in audit, audit[:8])
        print('errors:', errs[:6])
        await b.close()
    print(f'{sum(res)}/{len(res)} passed')
asyncio.run(main())
