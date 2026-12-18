# Shell error screens (unknown address, module switched off, API down) and approvals against the real API. Run: run_http.sh erp_shell
import asyncio, sys, json
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH, OUT
from legacy_shim import SHIM
U = ERP_URL
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1512, 822)
O = OUT
API = 'http://127.0.0.1:3000/api/v1'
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
        await pg.goto(U + '#/finance'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1600)
        login = lambda u: pg.evaluate("window.__vvsDispatch({ type: 'session/login', tenantId: 'vvs', userId: '%s' })" % u)
        await login('u-trang'); await pg.wait_for_timeout(600)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        main = lambda: pg.inner_text('main')
        wide = lambda: pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
        async def api(user, method, path, body=None):
            return await pg.evaluate("""async ([u, m, p, b, key]) => {
              const r = await fetch('%s' + p, { method: m, headers: { 'x-tenant': 'vvs', 'x-user': u, 'content-type': 'application/json', ...(m === 'POST' ? { 'idempotency-key': key } : {}) }, body: b ? JSON.stringify(b) : undefined });
              const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : null };
            }""" % API, [user, method, path, body, 'shell-' + path.replace('/', '-') + str(len(res)) + 'xxxx'])
        # ---- shell error screens
        await go('#/no-such-place'); await pg.wait_for_timeout(700)
        ok('unknown address shows the not-found screen', await pg.locator('[data-screen=notfound]').count() == 1, (await main())[:160])
        ok('not-found fits the width', await wide())
        await pg.locator('[data-screen=notfound]').get_by_role('button').first.click(); await pg.wait_for_timeout(500)
        ok('its button leads back home', 'notfound' not in await pg.evaluate('location.hash'))
        await go('#/inventory'); await pg.wait_for_timeout(1200)
        await pg.evaluate("window.__vvsDispatch({ type: 'erp/module.update', id: 'inventory', patch: { enabled: false } })"); await pg.wait_for_timeout(800)
        ok('a module switched off shows the module-off screen', await pg.locator('[data-screen=module-off][data-kind=disabled]').count() == 1, (await main())[:160])
        await pg.evaluate("window.__vvsDispatch({ type: 'erp/module.update', id: 'inventory', patch: { enabled: true } })")
        await pg.route('**/api/v1/finance/tax-rates*', lambda r: r.abort())
        await go('#/finance/tax-rates'); await pg.wait_for_timeout(1200)
        ok('API unreachable shows the api-down card', await pg.locator('[data-screen=api-down]').count() == 1, (await main())[:200])
        await pg.unroute('**/api/v1/finance/tax-rates*')
        # ---- approvals
        await go('#/finance/approvals'); await pg.wait_for_timeout(1300)
        ok('approvals inbox opens empty', 'Nothing is waiting for you' in await main(), (await main())[:200])
        ok('inbox fits the width', await wide())
        await pg.get_by_role('button', name='Rules', exact=True).click(); await pg.wait_for_timeout(700)
        await pg.get_by_role('button', name='Add rule').first.click(); await pg.wait_for_timeout(400)
        dlg = pg.locator('[role=dialog]')
        await dlg.locator('input').nth(0).fill('Manager approves invoices')
        await dlg.locator('select').nth(0).select_option(label='Issue invoice')
        await dlg.get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1200)
        ok('rule created from the screen', await pg.locator('[data-rule=invoice_issue]').count() == 1, (await main())[:300])
        await pg.locator('[data-rule=invoice_issue]').get_by_role('button', name='Turn off').click(); await pg.wait_for_timeout(900)
        ok('rule can be turned off', 'Off' in await pg.locator('[data-rule=invoice_issue]').inner_text())
        await pg.screenshot(path=O + 't_rules.png')
        users = (await api('ava', 'GET', '/admin/users'))['body']
        hieu = next(u['id'] for u in users if u['code'] == 'u-hieu')
        r = await api('u-trang', 'POST', '/finance/approval-rules', {'docType': 'journal_post', 'name': 'Big entries', 'minAmount': 100, 'steps': [{'kind': 'user', 'ref': hieu}]})
        ok('rule with a named approver created', r['status'] == 201, r)
        accts = (await api('u-trang', 'GET', '/finance/accounts'))['body']['accounts']
        leaf = lambda pre: next(x['code'] for x in accts if x['code'].startswith(pre) and x['leaf'] and x['active'])
        d = await api('u-trang', 'POST', '/finance/journal-drafts', {'date': '2026-11-10', 'memo': 'Gop von', 'lines': [{'account': leaf('112'), 'debit': 5000}, {'account': leaf('411'), 'credit': 5000}]})
        ok('draft entry created', d['status'] == 201, d)
        draft = d['body']
        p1 = await api('u-trang', 'POST', f"/finance/journal-drafts/{draft['id']}/post", {'version': draft['version']})
        ok('posting is held for approval', p1['status'] == 200 and p1['body'].get('approvalRequired') is True, p1)
        await login('u-hieu'); await pg.wait_for_timeout(500)
        await go('#/finance/approvals'); await pg.wait_for_timeout(1300)
        ok('approver sees the request waiting', 'Post journal entry' in await main() and await pg.get_by_role('button', name='Approve').count() == 1, (await main())[:300])
        await pg.screenshot(path=O + 't_approvals.png')
        await pg.get_by_role('button', name='Approve').click(); await pg.wait_for_timeout(1200)
        ok('approving empties his inbox', 'Nothing is waiting for you' in await main(), (await main())[:200])
        await login('u-trang'); await pg.wait_for_timeout(600)
        await go('#/finance/approvals'); await pg.wait_for_timeout(1200)
        await pg.get_by_role('button', name='All', exact=True).click(); await pg.wait_for_timeout(1200)
        ok('request now shows as approved', 'Approved' in await main(), (await pg.evaluate('location.hash')) + (await main())[:300])
        p2 = await api('u-trang', 'POST', f"/finance/journal-drafts/{draft['id']}/post", {'version': draft['version']})
        ok('after approval the sender posts it', p2['status'] == 200 and p2['body'].get('number'), p2)
        # printed document from the journal drawer (the print frame is created; no dialog needed to see it)
        await go('#/finance/journal'); await pg.wait_for_timeout(1300)
        await pg.locator('main button, main [role=button]', has_text=p2['body']['number']).first.click(); await pg.wait_for_timeout(700)
        ok('journal drawer has a Print button', await pg.get_by_role('button', name='Print').count() >= 1)
        await pg.evaluate("window.print = () => {}")
        # notification center page
        await pg.evaluate("window.__vvsDispatch({ type: 'notif/add', n: { module: 'finance', kind: 'approval', title: 'Approved: E2E request', meta: 'Just now' } })")
        await go('#/notifications'); await pg.wait_for_timeout(900)
        ok('notification center lists the notification', 'Approved: E2E request' in await main() and await pg.locator('[data-notification=unread]').count() >= 1, (await main())[:300])
        await pg.locator('main button', has_text='Unread').first.click(); await pg.wait_for_timeout(300)
        ok('unread filter keeps unread ones', await pg.locator('[data-notification=read]').count() == 0)
        await pg.locator('main button', has_text='Preferences').first.click(); await pg.wait_for_timeout(400)
        await pg.locator('[data-kind=approval] button[role=switch]').first.click(); await pg.wait_for_timeout(300)
        await pg.locator('main button', has_text='Inbox').first.click(); await pg.wait_for_timeout(400)
        ok('switching approvals off in-app hides them', 'Approved: E2E request' not in await main(), (await main())[:200])
        ok('notification center fits the width', await pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'))
        ok('no console errors', not [e for e in errs if 'ERR_FAILED' not in e and 'Failed to load resource' not in e], errs[:3])
        await b.close()
    n = sum(res); print(f'{n}/{len(res)} passed')
asyncio.run(main())
