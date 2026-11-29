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
F = "JSON.parse(localStorage['vvs-finance-v1:vvs']).state"
C = "JSON.parse(localStorage['vvs-crm-commission-v1:vvs']).state"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H}); await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U + '#/finance'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1500)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        login = lambda u: pg.evaluate(f"window.__vvsDispatch({{ type: 'session/login', tenantId: 'vvs', userId: '{u}' }})")
        main = await pg.inner_text('main')
        ok('overview: owed and overdue', 'Finance overview' in main and '$40,030' in main and '$27,050' in main and '$34,400' in main, main[:300])
        ok('viewer (Ava): no Record payment', await pg.get_by_role('button', name='Record payment').count() == 0)
        await pg.screenshot(path=O + 'f_dashboard.png')
        # CRM commission from Finance's snapshot
        await go('#/crm/commission'); await pg.wait_for_timeout(1300)
        txt = await pg.inner_text('main')
        ok('commission page: Ava 5% of collected net', 'Ava Patel' in txt and '$1,445.50' in txt and 'Diego Ruiz' in txt, txt[:400])
        await pg.screenshot(path=O + 'f_commission.png')
        # Ava delivers DH-2026-0003 in Sales → Finance queue
        await go('#/sales/orders'); await pg.wait_for_timeout(1200)
        await pg.get_by_role('cell', name='DH-2026-0003').click(); await pg.wait_for_timeout(600)
        await pg.get_by_role('button', name='Ship remaining').click(); await pg.wait_for_timeout(400)
        await pg.get_by_role('button', name='Mark delivered').click(); await pg.wait_for_timeout(600)
        q = await pg.evaluate(f"Object.keys({F}.queue)")
        ok('delivered order queued for invoicing', q == ['so3'], q)
        await pg.keyboard.press('Escape')
        # chief accountant
        await login('u-trang'); await pg.wait_for_timeout(500)
        await go('#/finance'); await pg.wait_for_timeout(1300)
        ok('ready to invoice list', 'DH-2026-0003' in await pg.inner_text('main'))
        await pg.get_by_role('button', name='Create invoice').click(); await pg.wait_for_timeout(900)
        ok('draft invoice opened', '#/finance/invoices' in pg.url and 'Issue invoice' in await pg.inner_text('body'))
        await pg.get_by_role('button', name='Issue invoice').first.click(); await pg.wait_for_timeout(600)
        inv = await pg.evaluate(f"{F}.invoices.find(i => i.order === 'so3')")
        ok('issued as HD-2026-0005 with the rep', inv['number'] == 'HD-2026-0005' and inv['owner'] == 'marcus' and inv['status'] == 'issued', inv['number'])
        await pg.screenshot(path=O + 'f_invoice.png')
        await pg.get_by_role('button', name='Record payment').first.click(); await pg.wait_for_timeout(500)
        amt = pg.get_by_label('Amount'); v = await amt.input_value()
        ok('payment prefilled with the balance', v == '15150', v)
        await amt.fill('99999'); await pg.wait_for_timeout(200)
        ok('overpayment blocked', 'More than the balance' in await pg.inner_text('[role=dialog]'))
        await amt.fill(v)
        await pg.locator('[role=dialog]').get_by_role('button', name='Record payment').click(); await pg.wait_for_timeout(700)
        pays = await pg.evaluate(f"{F}.payments.map(p => p.number)")
        ok('receipt PT-2026-0004', 'PT-2026-0004' in pays, pays)
        com = await pg.evaluate(f"{C}.collections.find(c => c.number === 'PT-2026-0004')")
        ok('CRM got the payment for Marcus (net of VAT)', com and com['owner'] == 'marcus' and abs(com['net'] - 14820) < 0.01, com)
        ok('invoice shows Paid', 'Paid' in await pg.inner_text('aside[aria-label="HD-2026-0005"]'))
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        # sales order shows its invoice
        await go('#/sales/orders?order=so3'); await pg.wait_for_timeout(300)
        await go('#/sales/orders'); await pg.wait_for_timeout(1200)
        await pg.get_by_role('cell', name='DH-2026-0003').click(); await pg.wait_for_timeout(600)
        ok('sales order links invoice', 'Invoice HD-2026-0005 · Paid' in await pg.inner_text('aside[aria-label="DH-2026-0003"]'))
        await pg.keyboard.press('Escape')
        # partial payment for Harbor from the Payments page
        await go('#/finance/payments'); await pg.wait_for_timeout(1200)
        await pg.get_by_role('button', name='Record payment').click(); await pg.wait_for_timeout(500)
        sel = pg.locator('[role=dialog] select').first
        await sel.select_option(label='HD-2026-0003 · Harbor Logistics · $20,750'); await pg.wait_for_timeout(200)
        await pg.get_by_label('Amount').fill('10000')
        await pg.locator('[role=dialog]').get_by_role('button', name='Record payment').click(); await pg.wait_for_timeout(700)
        ok('payments list has PT-2026-0005', 'PT-2026-0005' in await pg.inner_text('main'))
        await pg.screenshot(path=O + 'f_payments.png')
        # receivables
        await go('#/finance/receivables'); await pg.wait_for_timeout(1200)
        txt = await pg.inner_text('main')
        ok('receivables by age', 'Harbor Logistics' in txt and '$10,750' in txt and 'Lumen Health' in txt and 'Northwind' not in txt, txt[:300])
        await pg.screenshot(path=O + 'f_receivables.png')
        # CRM company: Finance section
        await go('#/crm/companies'); await pg.wait_for_timeout(1200)
        await pg.get_by_role('row', name='Harbor Logistics').first.click(); await pg.wait_for_timeout(600)
        txt = (await pg.inner_text('aside[aria-label="Harbor Logistics"]')).upper()
        ok('company shows Finance section', 'FINANCE' in txt and 'HD-2026-0003' in txt and '$10,750' in txt, txt[-300:])
        await pg.screenshot(path=O + 'f_company.png')
        await pg.keyboard.press('Escape')
        # draft → delete, issue → void
        await go('#/finance/invoices'); await pg.wait_for_timeout(1200)
        await pg.get_by_role('button', name='New invoice').first.click(); await pg.wait_for_timeout(500)
        await pg.locator('[role=dialog] select').first.select_option(label=await pg.locator('[role=dialog] select').first.locator('option').nth(1).inner_text())
        await pg.get_by_role('button', name='Save draft').click(); await pg.wait_for_timeout(700)
        n = await pg.evaluate(f"{F}.invoices.filter(i => i.status === 'draft').length")
        ok('manual draft saved', n == 1, n)
        await pg.get_by_role('button', name='Issue invoice').first.click(); await pg.wait_for_timeout(500)
        await pg.get_by_role('button', name='Void').click(); await pg.wait_for_timeout(300)
        await pg.get_by_label('Why is it void?').fill('Wrong customer')
        await pg.locator('aside').get_by_role('button', name='Void').last.click(); await pg.wait_for_timeout(500)
        inv = await pg.evaluate(f"{F}.invoices.find(i => i.number === 'HD-2026-0006')")
        ok('issued then voided HD-2026-0006', inv and inv['status'] == 'void', inv and inv['status'])
        await pg.keyboard.press('Escape')
        # delete a payment → CRM drops it
        await go('#/finance/invoices'); await pg.wait_for_timeout(1000)
        await pg.get_by_role('cell', name='HD-2026-0003').click(); await pg.wait_for_timeout(600)
        await pg.get_by_role('button', name='Delete PT-2026-0005').click(); await pg.wait_for_timeout(500)
        ok('payment deleted in CRM too', not await pg.evaluate(f"{C}.collections.some(c => c.number === 'PT-2026-0005')"))
        await pg.keyboard.press('Escape')
        # home search
        await go('#/home'); await pg.wait_for_timeout(1200)
        await pg.get_by_label('Search across your apps: customers, deals…').fill('HD-2026'); await pg.wait_for_timeout(500)
        ok('home search finds invoices', 'FINANCE · INVOICES' in (await pg.inner_text('main')).upper())
        # Lena: no finance; commission only her own
        await login('lena'); await pg.wait_for_timeout(500)
        await go('#/finance'); await pg.wait_for_timeout(1200)
        ok('Lena: no Finance access', 'You don’t have access' in await pg.inner_text('main'))
        await go('#/crm/commission'); await pg.wait_for_timeout(1200)
        txt = await pg.inner_text('main')
        ok('Lena sees no one else’s commission', 'Ava Patel' not in txt and 'Marcus' not in txt, txt[:200])
        audit = await pg.evaluate("JSON.parse(localStorage['vvs-platform-v2']).data.vvs.audit.slice(0, 30).map(a => a.action)")
        ok('finance audit lines', all(a in audit for a in ['invoice.issued', 'payment.recorded', 'invoice.voided', 'payment.deleted']), audit[:10])
        print('errors:', errs[:6])
        await b.close()
    print(f'{sum(res)}/{len(res)} passed')
asyncio.run(main())
