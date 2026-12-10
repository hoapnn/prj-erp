# Accounting screens against the real API: chart of accounts, journal (draft → post → reverse), ledger, trial balance,
# statements, fiscal periods. Run through tests/legacy/run_http.sh erp_books (the screens are hidden for browser-only tenants).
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
        await pg.goto(U + '#/finance'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1600)
        await pg.evaluate("window.__vvsDispatch({ type: 'session/login', tenantId: 'vvs', userId: 'u-trang' })"); await pg.wait_for_timeout(600)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        main = lambda: pg.inner_text('main')
        dlg = lambda: pg.locator('[role=dialog]')
        drawer = lambda: pg.locator('aside:has(h2)')
        wide = lambda: pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
        # chart of accounts
        await go('#/finance/accounts'); await pg.wait_for_timeout(1300)
        txt = await main()
        ok('chart of accounts from the server', 'Chart of accounts' in txt and 'Customer receivable' in txt and '131' in txt, txt[:140])
        ok('accounts page fits the width', await wide())
        await pg.screenshot(path=O + 'b_accounts.png')
        # manual journal entry: draft, post, reverse
        await go('#/finance/journal'); await pg.wait_for_timeout(1200)
        ok('journal lists automatic entries', 'Journal entries' in await main() and 'Automatic' in await main(), (await main())[:140])
        await pg.get_by_role('button', name='New entry').first.click(); await pg.wait_for_timeout(600)
        await dlg().get_by_label('Account 1').fill('112'); await dlg().get_by_label('Debit 1').fill('250000')
        await dlg().get_by_label('Account 2').fill('4112'); await dlg().get_by_label('Credit 2').fill('250000')
        await dlg().get_by_label('Description').fill('Góp vốn E2E')
        await pg.screenshot(path=O + 'b_journal_editor.png')
        ok('editor shows it is balanced', 'Balanced' in await dlg().inner_text(), (await dlg().inner_text())[:200])
        await dlg().get_by_role('button', name='Post').click(); await pg.wait_for_timeout(1400)
        aside = await drawer().inner_text()
        ok('entry posted and opened', 'Manual' in aside and 'Góp vốn E2E' in aside and ('250,000' in aside or '250.000' in aside), aside[:200])
        await pg.screenshot(path=O + 'b_journal_entry.png')
        await drawer().get_by_role('button', name='Reverse entry').click(); await pg.wait_for_timeout(400)
        await dlg().get_by_label('Reason').fill('Nhập nhầm'); await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1300)
        ok('entry reversed', 'Reversed by' in await drawer().inner_text())
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        await pg.get_by_role('button', name='New entry').first.click(); await pg.wait_for_timeout(500)
        await dlg().get_by_label('Account 1').fill('112'); await dlg().get_by_label('Debit 1').fill('100')
        ok('post stays disabled while unbalanced', await dlg().get_by_role('button', name='Post').is_disabled())
        await dlg().get_by_role('button', name='Save draft').click(); await pg.wait_for_timeout(1000)
        await pg.get_by_role('button', name='Drafts', exact=False).first.click(); await pg.wait_for_timeout(500)
        ok('draft listed', 'Off by' in await main(), (await main())[:160])
        # ledger
        await go('#/finance/ledger'); await pg.wait_for_timeout(1000)
        await pg.locator('main select').first.select_option('131'); await pg.wait_for_timeout(1200)
        txt = await main()
        ok('ledger shows balances', 'Opening balance' in txt and 'Closing balance' in txt, txt[:160])
        ok('ledger table scrolls inside its card at this width', await wide())
        await pg.screenshot(path=O + 'b_ledger.png')
        # trial balance and statements
        await go('#/finance/trial-balance'); await pg.wait_for_timeout(1400)
        txt = await main()
        ok('trial balance balances', 'Trial balance' in txt and 'Balanced' in txt and 'Out of balance' not in txt, txt[:200])
        ok('trial balance fits the width', await wide())
        await pg.screenshot(path=O + 'b_tb.png')
        await go('#/finance/statements'); await pg.wait_for_timeout(1400)
        txt = await main()
        ok('balance sheet balances', 'Total assets' in txt and 'Assets equal liabilities and equity' in txt, txt[:200])
        await pg.get_by_role('button', name='Income statement').click(); await pg.wait_for_timeout(500)
        ok('income statement', 'Net revenue' in await main() or 'Doanh thu thuần' in await main() or 'Lợi nhuận sau thuế' in await main(), (await main())[:200])
        await pg.get_by_role('button', name='Cash flow').click(); await pg.wait_for_timeout(500)
        ok('cash flow reconciles to cash', 'Matches the change in cash' in await main(), (await main())[:200])
        await pg.screenshot(path=O + 'b_statements.png')
        # periods
        await go('#/finance/periods'); await pg.wait_for_timeout(1200)
        txt = await main()
        ok('periods listed with close buttons', 'Fiscal years and periods' in txt and 'Close period' in txt, txt[:160])
        await pg.get_by_role('button', name='New fiscal year').first.click(); await pg.wait_for_timeout(400)
        await dlg().locator('input').nth(0).fill('FY2099'); await dlg().locator('input').nth(1).fill('2099-01-01')
        await dlg().get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1300)
        ok('new fiscal year created', 'FY2099' in await main() or 'Fiscal year created' in await pg.inner_text('body'), (await main())[-200:])
        await pg.screenshot(path=O + 'b_periods.png')
        ok('no console errors', not errs, errs[:3])
        await b.close()
    n = sum(res); print(f'{n}/{len(res)} passed')
asyncio.run(main())
