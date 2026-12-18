# Server-backed master data screens (partners, products and price lists, warehouses and stock) against the real API.
# Run through tests/legacy/run_http.sh erp_master (needs the backend; the screens are hidden for browser-only tenants).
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
        pg.on('response', lambda r: r.status >= 400 and errs.append(f'{r.status} {r.url}'))
        await pg.goto(U + '#/sales/partners'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1600)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        main = lambda: pg.inner_text('main')
        dlg = lambda: pg.locator('[role=dialog]')
        drawer = lambda: pg.locator('aside:has(h2)')
        tab = lambda n: pg.locator('main').get_by_role('button', name=n, exact=True).first
        # partners
        txt = await main()
        ok('partners list from the server', 'Partner records' in txt and 'Pinecrest' in txt, txt[:120])
        await pg.screenshot(path=O + 'm_partners.png')
        await pg.get_by_role('button', name='New partner').first.click(); await pg.wait_for_timeout(400)
        await dlg().locator('input').nth(0).fill('KH-E2E'); await dlg().locator('input').nth(1).fill('Công ty Kiểm thử E2E')
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1200)
        ok('new partner saved and opened', await drawer().count() == 1 and 'Công ty Kiểm thử E2E' in await drawer().inner_text())
        await drawer().get_by_role('button', name='Add').first.click(); await pg.wait_for_timeout(400)
        await dlg().locator('input').nth(0).fill('Chị Lan'); await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1000)
        aside = await drawer().inner_text()
        ok('first contact is the primary one', 'Chị Lan' in aside and 'Primary' in aside, aside[-200:])
        await pg.screenshot(path=O + 'm_partner_detail.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        # products
        await go('#/sales/catalog'); await pg.wait_for_timeout(1200)
        txt = await main()
        ok('catalogue from the server', 'Products and prices' in txt and 'ERP platform licence' in txt, txt[:120])
        await pg.get_by_role('button', name='New product').first.click(); await pg.wait_for_timeout(400)
        await dlg().locator('input').nth(0).fill('E2E-1'); await dlg().locator('input').nth(1).fill('Thiết bị kiểm thử'); await dlg().locator('input').nth(2).fill('cái'); await dlg().locator('input').nth(3).fill('150')
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1200)
        ok('new product saved', 'Thiết bị kiểm thử' in await drawer().inner_text())
        await pg.screenshot(path=O + 'm_product.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        await tab('Price lists').click(); await pg.wait_for_timeout(800)
        ok('price lists tab', 'Retail price list' in await main() or 'BG-LE' in await main() or 'Bảng giá bán lẻ' in await main(), (await main())[:160])
        # warehouses and stock
        await go('#/inventory/warehouses'); await pg.wait_for_timeout(1400)
        txt = await main()
        ok('stock balances from the server', 'Warehouses and stock' in txt and 'ERP platform licence' not in txt and 'KHO-01' in txt, txt[:160])
        await pg.screenshot(path=O + 'm_stock.png')
        await tab('Documents').click(); await pg.wait_for_timeout(800)
        ok('opening documents listed', 'PK-2026-0001' in await main())
        await pg.get_by_role('button', name='New stock document').click(); await pg.wait_for_timeout(500)
        sel = dlg().locator('select')
        await sel.nth(2).select_option(index=1); await dlg().locator('input[type=number]').nth(0).fill('7'); await dlg().locator('input[type=number]').nth(1).fill('100')
        await pg.screenshot(path=O + 'm_move_form.png')
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1300)
        ok('receipt posted', 'PK-2026-' in await drawer().inner_text() and 'Receipt' in await drawer().inner_text())
        await drawer().get_by_role('button', name='Reverse').click(); await pg.wait_for_timeout(400)
        await dlg().locator('textarea').fill('Nhập nhầm'); await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1200)
        ok('receipt reversed', 'Reversed by' in await drawer().inner_text())
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        await tab('Warehouses').click(); await pg.wait_for_timeout(600)
        ok('warehouse list', 'KHO-02' in await main())
        await tab('Cost close').click(); await pg.wait_for_timeout(600)
        ok('cost close tab', 'No period closed yet' in await main() and 'Close cost period' in await main(), (await main())[:120])
        # vietnamese
        await pg.evaluate("localStorage.setItem('vvs-locale','vi')"); 
        ok('no console errors', not errs, errs[:3])
        await b.close()
    n = sum(res); print(f'{n}/{len(res)} passed')
asyncio.run(main())
