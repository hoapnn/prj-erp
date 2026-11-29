# CRM leads end-to-end: leads list (filters, search), lead record (stage bar, rating, several emails, Do not call,
# company profile, activity log, filters, search), convert with a deal (prospect, partner, converted tab), disqualify and
# reopen, delete (blocked with history, allowed for a fresh lead), sales rep limits, contact drawer link, This quarter, 390px.
import asyncio, sys
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH, OUT
from legacy_shim import SHIM
import os
U = ERP_URL
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1512, 822)
O = OUT
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name, extra)
CRM = "JSON.parse(localStorage['vvs-crm-v2:vvs'])"
def contact(cid): return f"{CRM}.contacts.find(c => c.id === '{cid}')"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H}); await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U + '#/crm'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1500)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        async def wait(ms=600): await pg.wait_for_timeout(ms)
        main = lambda: pg.locator('main')
        dlg = lambda: pg.locator('[role=dialog]')
        async def no_hscroll(name):
            ok(f'{name}: no sideways scroll at {W}px', await pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'))
        async def open_lead(cid):
            await go(f'#/crm/lead/{cid}'); await wait(1200)

        # ---- leads list
        await go('#/crm/leads'); await wait(1300)
        txt = await pg.inner_text('main')
        ok('leads list opens with open leads', 'Leads' in txt and '6 open leads, 1 qualified' in txt and 'Elena Petrova' in txt, txt[:160])
        await no_hscroll('leads list')
        await pg.screenshot(path=O + f'ld_list_{W}.png')
        await main().get_by_label('Search name, company, email').fill('ironclad'); await wait(400)
        rows = await pg.locator('[data-lead-row]:visible').count()
        ok('search narrows the list', rows == 1, rows)
        await main().get_by_label('Search name, company, email').fill(''); await wait(300)
        await main().locator('select[aria-label="Stage"]').select_option('qualified'); await wait(400)
        txt = await pg.inner_text('main')
        ok('stage filter shows the qualified lead', 'Ethan Wright' in txt and 'Elena Petrova' not in txt)
        await main().locator('select[aria-label="Stage"]').select_option('all'); await wait(300)
        await pg.locator('[data-lead-row="c12"]:visible').click(); await wait(1200)
        ok('row opens the lead record', '/crm/lead' in await pg.evaluate('location.hash') and await pg.locator('[data-lead="c12"]').count() == 1)

        # ---- record
        txt = await pg.inner_text('main')
        ok('record shows stage bar with progress', '60%' in txt and 'Attempted contact' in txt and 'Nurturing' in txt)
        ok('record shows contact card, more information and activity', 'elena.petrova@quantumdyn.com' in await main().evaluate("m => [...m.querySelectorAll('input')].map(i => i.value).join(' ')") and 'More information' in txt and 'Demo of CRM and approvals' in txt)
        await pg.screenshot(path=O + f'ld_record_{W}.png')
        await no_hscroll('lead record')
        await main().locator('[data-stagebar] button', has_text='Nurturing').click(); await wait(500)
        st = await pg.evaluate(contact('c12'))
        ok('clicking a stage moves the lead and logs it', st.get('leadStage') == 'nurturing' and any(a['kind'] == 'system' and 'Nurturing' in a['text'] for a in st.get('activities', [])))
        ok('progress follows the stage', '80%' in await pg.inner_text('[data-stagebar]'))
        await main().get_by_role('button', name='Warm', exact=True).click(); await wait(300)
        ok('rating saves', (await pg.evaluate(contact('c12'))).get('rating') == 'warm')
        # several emails
        await main().get_by_role('button', name='Add email').click(); await wait(200)
        await main().get_by_label('Email 3').fill('elena@personal.example'); await main().get_by_label('Email 3').press('Enter'); await wait(400)
        st = await pg.evaluate(contact('c12'))
        ok('extra email saved', st.get('email') == 'elena@quantumdyn.com' and 'elena@personal.example' in st.get('emails', []), st.get('emails'))
        # company profile
        await main().get_by_label('Employees').fill('350'); await main().get_by_label('Employees').press('Enter'); await wait(300)
        await main().get_by_label('Industry').fill('Software'); await main().get_by_label('Industry').press('Enter'); await wait(300)
        st = await pg.evaluate(contact('c12'))
        ok('company profile saves', st.get('employees') == 350 and st.get('industry') == 'Software' and st.get('updated'), (st.get('employees'), st.get('industry')))
        # activity log
        comp = main().locator('[data-composer]')
        await comp.get_by_role('button', name='Call', exact=True).click(); await wait(200)
        await comp.get_by_label('Call').fill('Talked pricing for 120 seats'); await comp.get_by_role('button', name='Save').click(); await wait(500)
        st = await pg.evaluate(contact('c12'))
        ok('call logged on the timeline', st['activities'][0]['kind'] == 'call' and 'Talked pricing' in await pg.inner_text('main') and st['lastContact'] == '2026-11-23')
        await main().get_by_role('tab', name='Calls 2').click(); await wait(300)
        n = await main().locator('[data-activity]').count()
        ok('kind filter shows only calls', n == 2 and await main().locator('[data-activity="call"]').count() == 2, n)
        await main().get_by_role('tab', name='All', exact=False).first.click(); await wait(200)
        await main().get_by_label('Search activity').fill('spreadsheets'); await wait(300)
        n = await main().locator('[data-activity]').count()
        ok('activity search', n == 1, n)
        await main().get_by_label('Search activity').fill(''); await wait(200)
        # Do not call
        await main().locator('[data-card="contact"]').get_by_text('Do not call').click(); await wait(300)
        ok('Do not call saves', (await pg.evaluate(contact('c12'))).get('doNotCall') is True)
        await comp.get_by_role('button', name='Call', exact=True).click(); await wait(200)
        ok('calls are blocked while Do not call is on', await comp.get_by_label('Call').is_disabled() and 'marked Do not call' in await comp.inner_text())
        await main().locator('[data-card="contact"]').get_by_text('Do not call').click(); await wait(300)

        # ---- convert with a deal
        n_deals = await pg.evaluate(f"{CRM}.deals.length")
        await main().get_by_role('button', name='Convert', exact=True).click(); await wait(500)
        await dlg().get_by_label('Deal name').fill('Company-wide CRM'); await dlg().get_by_label('Value ($K)').fill('84')
        await dlg().get_by_role('button', name='Convert', exact=True).click(); await wait(900)
        st = await pg.evaluate(contact('c12'))
        d = await pg.evaluate(f"{CRM}.deals.find(d => d.contact === 'c12' && d.name === 'Company-wide CRM')")
        ok('convert makes a prospect and a deal', st['status'] == 'prospect' and st['converted']['deal'] == (d or {}).get('id') and d['value'] == 84 and d['stage'] == 'qualified' and await pg.evaluate(f"{CRM}.deals.length") == n_deals + 1)
        partner = await pg.evaluate("JSON.parse(localStorage['vvs-platform-v2']).data.vvs.partners.some(p => p.name === 'Quantum Dynamics')")
        ok('company joins the partner directory', partner)
        txt = await pg.inner_text('main')
        ok('converted tab lists contact, company and deal', 'Converted on' in txt and 'Company-wide CRM' in txt and 'Open deals' in txt)
        ok('converted record is read-only', await main().get_by_label('Industry').is_disabled() and await main().get_by_role('button', name='Convert', exact=True).count() == 0)
        await pg.screenshot(path=O + f'ld_converted_{W}.png')
        await main().get_by_role('button', name='Open deals').click(); await wait(1200)
        ok('deal link opens the deal', '/crm/deals' in await pg.evaluate('location.hash'))

        # ---- disqualify, reopen
        await open_lead('c22')
        await main().get_by_role('button', name='Disqualify', exact=True).click(); await wait(500)
        await dlg().get_by_label('Reason').select_option('budget'); await dlg().get_by_label('Note (optional)').fill('Next year maybe')
        await dlg().get_by_role('button', name='Disqualify', exact=True).click(); await wait(600)
        st = await pg.evaluate(contact('c22'))
        ok('disqualified with reason', st['disqualified']['reason'] == 'budget' and 'Disqualified on' in await pg.inner_text('main'))
        await go('#/crm/leads'); await wait(1000)
        ok('disqualified lead leaves the open list', 'Mia Johansson' not in await pg.inner_text('main'))
        await main().get_by_role('button', name='Disqualified 1').click(); await wait(400)
        ok('disqualified filter shows it', 'Mia Johansson' in await pg.inner_text('main'))
        await open_lead('c22')
        await main().get_by_role('button', name='Reopen').click(); await wait(500)
        ok('reopen', not (await pg.evaluate(contact('c22'))).get('disqualified'))

        # ---- delete
        await open_lead('c17')
        await main().get_by_role('button', name='Delete', exact=True).click(); await wait(500)
        ok('delete blocked for a lead with deals', await dlg().get_by_role('button', name='Delete', exact=True).is_disabled() and 'Disqualify it instead' in await dlg().inner_text())
        await pg.keyboard.press('Escape'); await wait(400)
        await go('#/crm/leads'); await wait(1000)
        await main().get_by_role('button', name='New lead').click(); await wait(500)
        await dlg().get_by_label('Full name').fill('Test Lead'); await dlg().get_by_label('Company').fill('Testco')
        await dlg().get_by_role('button', name='Add contact').click(); await wait(700)
        cid = await pg.evaluate(f"{CRM}.contacts.find(c => c.name === 'Test Lead')?.id")
        ok('new lead appears on the list', cid and 'Test Lead' in await pg.inner_text('main'), cid)
        await open_lead(cid)
        ok('new lead starts at New 20%', '20%' in await pg.inner_text('[data-stagebar]'))
        await main().get_by_role('button', name='Delete', exact=True).click(); await wait(500)
        await dlg().get_by_role('button', name='Delete', exact=True).click(); await wait(1200)
        ok('fresh lead deleted', not await pg.evaluate(f"{CRM}.contacts.some(c => c.id === '{cid}')") and '/crm/leads' in await pg.evaluate('location.hash'))
        audit = await pg.evaluate("JSON.stringify(JSON.parse(localStorage['vvs-platform-v2']).data.vvs.audit.slice(0, 8))")
        ok('delete is in the audit log', 'contact.deleted' in audit and 'Test Lead' in audit)

        # ---- contact drawer
        await go('#/crm/contacts'); await wait(1000)
        await main().get_by_placeholder('Search name, company, email').fill('Lucas'); await wait(400)
        await pg.locator('button:visible, tr:visible', has_text='Lucas Becker').first.click(); await wait(700)
        dr = await pg.locator('aside').last.inner_text()
        ok('contact drawer shows Do not call and the lead link', 'Do not call' in dr and 'Open lead record' in dr)
        ok('drawer Log call is blocked for Do not call', await pg.locator('aside').last.get_by_role('button', name='Log call').is_disabled())
        await pg.locator('aside').last.get_by_role('button', name='Open lead record').click(); await wait(1200)
        ok('drawer link opens the lead record', await pg.locator('[data-lead="c21"]').count() == 1)

        # ---- This quarter
        await go('#/crm/quarter'); await wait(1300)
        txt = await pg.inner_text('main')
        ok('quarter page shows won, leads and closing', 'This quarter' in txt and 'Won this quarter' in txt and 'Leads this quarter' in txt and 'Opportunities closing this quarter' in txt)
        ok('quarter counts the converted lead', '1 converted' in txt and 'Company-wide CRM' in txt, '')
        await pg.screenshot(path=O + f'ld_quarter_{W}.png')
        await no_hscroll('quarter')
        await main().locator('[data-quarter="leads"]').get_by_role('button', name='All leads').click(); await wait(900)
        ok('quarter links to leads', '/crm/leads' in await pg.evaluate('location.hash'))

        # ---- sales rep (Lena): own leads only, no delete
        await pg.evaluate("window.__vvsDispatch({ type: 'session/login', tenantId: 'vvs', userId: 'lena' })"); await wait(500)
        await go('#/home'); await wait(300); await go('#/crm/leads'); await wait(1200)
        txt = await pg.inner_text('main')
        ok('sales rep sees only own leads', 'Fatima Zahra' in txt and 'Lucas Becker' not in txt and 'Ethan Wright' not in txt)
        await open_lead('c20')
        ok('sales rep can convert but not delete', await main().get_by_role('button', name='Convert', exact=True).is_enabled() and await main().get_by_role('button', name='Delete', exact=True).is_disabled())
        await open_lead('c21')
        ok('lead outside the scope is not shown', 'isn’t in your view' in await pg.inner_text('main'))

        ok('no console errors', not errs, errs[:3])
        print(f'{sum(res)}/{len(res)} passed')
        await b.close()
asyncio.run(main())
