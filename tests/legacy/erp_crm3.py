# Phase 3 checks: quotes, discount approval, partner directory, business settings, integrations, shared tasks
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
P = "JSON.parse(localStorage['vvs-platform-v2']).data.vvs"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H}); await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U + '#/crm'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1200)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")

        # 1. open Pinecrest deal → quote BG-2026-0001 → accept → deal value 52
        await go('#/crm/deals'); await pg.wait_for_timeout(1300)
        await pg.get_by_role('button', name='Open Pinecrest Bank · Core platform expansion').click(); await pg.wait_for_timeout(700)
        drawer = await pg.inner_text('aside[aria-label="Pinecrest Bank deal"]')
        ok('deal drawer lists the quote', 'BG-2026-0001' in drawer and 'In the ERP partner directory' in drawer)
        await pg.screenshot(path=O + 'p3_deal_drawer.png')
        await pg.get_by_role('button', name='BG-2026-0001').click(); await pg.wait_for_timeout(700)
        dlg = await pg.inner_text('[role=dialog]')
        ok('quote opens with totals', 'Quote BG-2026-0001' in dlg and '$52,400' in dlg and 'Exempt' in dlg, dlg[:0])
        await pg.screenshot(path=O + 'p3_quote.png')
        await pg.get_by_role('button', name='Customer accepted').click(); await pg.wait_for_timeout(500)
        st = await pg.evaluate(f"JSON.parse(localStorage['vvs-crm-v2:vvs']).quotes.find(q => q.id === 'q1').status")
        val = await pg.evaluate(f"JSON.parse(localStorage['vvs-crm-v2:vvs']).deals.find(d => d.id === 'd1').value")
        ok('quote accepted, deal value follows net', st == 'accepted' and val == 52, (st, val))
        await pg.get_by_role('button', name='Mark deal as won').click(); await pg.wait_for_timeout(600)
        stage = await pg.evaluate("JSON.parse(localStorage['vvs-crm-v2:vvs']).deals.find(d => d.id === 'd1').stage")
        ok('deal moved to won', stage == 'won', stage)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(400)

        # 2. lead company won → added to the partner directory
        before = await pg.evaluate(f"{P}.partners.length")
        await pg.evaluate("window.__vvsDispatch && 0")
        await pg.get_by_label('Move Quantum Dynamics deal').select_option('won'); await pg.wait_for_timeout(700)
        after = await pg.evaluate(f"{P}.partners.some(x => x.name === 'Quantum Dynamics')")
        ok('won lead becomes a partner', after, before)

        # 3. Lena asks for a 20% discount → pending; Ava approves on Home
        await pg.evaluate("window.__vvsDispatch({ type: 'session/viewAs', userId: 'lena' })"); await pg.wait_for_timeout(600)
        await go('#/crm/deals'); await pg.wait_for_timeout(1200)
        await pg.get_by_role('button', name='Open Lumen Health · ').first.click(); await pg.wait_for_timeout(600)
        await pg.get_by_role('button', name='New quote').click(); await pg.wait_for_timeout(600)
        await pg.get_by_label('Quantity').first.fill('600'); await pg.get_by_label('Discount percent').first.fill('20'); await pg.wait_for_timeout(300)
        dlg = await pg.inner_text('[role=dialog]')
        ok('discount above limit needs approval', 'above your organization’s 15% limit' in dlg and await pg.get_by_role('button', name='Ask for approval').count() == 1)
        await pg.get_by_role('button', name='Ask for approval').click(); await pg.wait_for_timeout(700)
        q = await pg.evaluate("JSON.parse(localStorage['vvs-crm-v2:vvs']).quotes.find(q => q.company === 'Lumen Health')")
        ok('quote pending approval', q and q['status'] == 'pending' and q['number'] == 'BG-2026-0003', q and (q['status'], q['number']))
        aps = await pg.evaluate(f"{P}.approvals.filter(a => a.status === 'pending' && a.module === 'crm').length")
        ok('approval request stored', aps == 1, aps)
        await pg.evaluate("window.__vvsDispatch({ type: 'session/viewAs', userId: null })"); await pg.wait_for_timeout(500)
        await go('#/home'); await pg.wait_for_timeout(1300)
        main = await pg.inner_text('main')
        ok('Ava sees the approval on Home', 'Waiting for your approval' in main and '20% discount on BG-2026-0003' in main)
        await pg.screenshot(path=O + 'p3_home_approval.png')
        await pg.get_by_role('button', name='Approve', exact=True).click(); await pg.wait_for_timeout(700)
        q = await pg.evaluate("JSON.parse(localStorage['vvs-crm-v2:vvs']).quotes.find(q => q.company === 'Lumen Health').status")
        ok('approval updates the quote', q == 'approved', q)
        ok('Your tasks card on Home', 'Your tasks' in await pg.inner_text('main'))

        # 4. Companies: tax code validation and save
        await go('#/crm/companies'); await pg.wait_for_timeout(1300)
        main = await pg.inner_text('main')
        ok('companies lists partners and leads', 'Pinecrest Bank' in main and 'Lead · CRM only' in main and 'Quantum Dynamics' in main)
        await pg.screenshot(path=O + 'p3_companies.png')
        await pg.get_by_role('row', name='Pinecrest Bank').first.click(); await pg.wait_for_timeout(700)
        await pg.get_by_label('Tax code').fill('12345'); await pg.wait_for_timeout(200)
        ok('invalid tax code blocks save', await pg.get_by_role('button', name='Save changes').is_disabled())
        await pg.get_by_label('Tax code').fill('0312345678'); await pg.get_by_label('Province / city').select_option('Outside Vietnam'); await pg.get_by_label('Country').fill('United States')
        await pg.get_by_role('button', name='Save changes').click(); await pg.wait_for_timeout(500)
        tc = await pg.evaluate(f"{P}.partners.find(x => x.name === 'Pinecrest Bank').taxCode")
        ok('partner saved to the shared directory', tc == '0312345678', tc)
        await pg.screenshot(path=O + 'p3_company_drawer.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)

        # 5. Admin business settings + integrations
        await go('#/admin/business'); await pg.wait_for_timeout(1300)
        inp = pg.get_by_label('Discount that needs approval above')
        await inp.fill('25'); await inp.press('Enter'); await pg.wait_for_timeout(400)
        th = await pg.evaluate(f"{P}.business.discountApproval")
        ok('discount threshold saved', th == 25, th)
        await pg.screenshot(path=O + 'p3_business.png')
        await go('#/admin/integrations'); await pg.wait_for_timeout(1300)
        ok('integrations shows CRM channels', 'Zalo' in await pg.inner_text('main'))
        audit = await pg.evaluate(f"{P}.audit.slice(0, 12).map(a => a.action)")
        ok('audit has quote/approval/partner lines', 'approval.approved' in audit and 'partner.created' in audit and 'quote.created' in audit, audit)
        print('errors:', errs[:6])
        await b.close()
    print(f'{sum(res)}/{len(res)} passed')
asyncio.run(main())
