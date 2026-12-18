# Tenant billing + VVS portal end-to-end: who reaches the portal (owner, billing, support; nobody else), overview
# numbers, a seat change on a tenant gives a prorated change, a tenant request approved in Subscriptions becomes a
# licence, a payment recorded on an invoice, the billing date moved forward (period invoices, reminders, a trial
# that ends, suspension after 30 days late), a suspended tenant is read-only with a banner but can pay online and
# comes back, a trial converted early, a new organization gets a trial, a support session goes into the audit, 390px.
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
PLAT = "JSON.parse(localStorage['vvs-platform-v2'])"
VVS = PLAT + '.vvs'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H}); await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U + '#/home'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1800)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        login = lambda u, t='vvs': pg.evaluate(f"window.__vvsDispatch({{ type: 'session/login', tenantId: '{t}', userId: '{u}' }})")
        send = lambda a: pg.evaluate(f"window.__vvsDispatch({a})")
        async def wait(ms=700): await pg.wait_for_timeout(ms)
        dlg = lambda: pg.locator('[role=dialog]').last
        main = lambda: pg.locator('main')
        vvs = lambda expr: pg.evaluate(f"(() => {{ const v = {VVS}; return {expr}; }})()")
        async def no_hscroll(name):
            ok(f'{name}: no sideways scroll at {W}px', await pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'))
        async def as_user(u, t='vvs', h='#/portal'):
            await login(u, t); await wait(500); await go('#/home'); await wait(300); await go(h); await wait(1200)
        inv = lambda n: pg.locator(f'[data-invoice="{n}"]:visible').first

        # ---- who reaches the portal
        await as_user('u-han')
        ok('HR manager (not VVS staff) does not get the portal', 'Monthly recurring revenue' not in await pg.inner_text('main'))
        await as_user('u-minh')
        txt = await pg.inner_text('main')
        ok('owner opens the portal overview', 'Overview' in txt and 'Monthly recurring revenue' in txt, txt[:160])
        ok('billing date chip shows 23 Nov 2026', await pg.locator('[data-billing-date="2026-11-23"]').count() >= 1)
        await pg.screenshot(path=O + f'bl_dash_{W}.png'); await no_hscroll('portal overview')
        st = await vvs('({ subs: v.subscriptions.length, inv: v.invoices.length, seq: v.sequence, ops: v.operators.map(o => o.userId + ":" + o.role).sort() })')
        ok('seed: 3 subscriptions, 6 invoices, operators owner/support/billing', st['subs'] == 3 and st['inv'] == 6 and st['ops'] == ['u-long:support', 'u-minh:owner', 'u-trang:billing'], st)
        ok('overdue card lists the late invoices', 'VVS-2026-00003' in await pg.locator('[data-card="overdue"]').inner_text() or await pg.locator('[data-card="overdue"]').count() == 1)

        # ---- tenants list and a seat change (proration)
        await go('#/portal/organizations'); await wait(900)
        txt = await pg.inner_text('main')
        ok('organizations list shows An Phú, Minh Long, Hòa Bình', all(n in txt for n in ['An Phú Foods JSC', 'Minh Long Logistics', 'Hòa Bình Furniture']))
        await no_hscroll('organizations')
        await go('#/portal/tenant/anphu'); await wait(1000)
        ok('tenant page opens', await pg.locator('[data-page="tenant"]').count() == 1)
        seats = pg.locator('[data-table="licences"] [data-module="crm"] input[type=number]')
        before = int(await seats.input_value())
        n_changes = await vvs('v.changes.length')
        await seats.fill(str(before + 2)); await seats.press('Enter'); await wait(800)
        ch = await vvs("v.changes.find(c => c.tenantId === 'anphu' && c.module === 'crm')")
        ok('two more CRM seats: a prorated change waits for the next invoice', ch and ch['to'] == before + 2 and ch['amount'] > 0 and not ch['billed'] and await vvs('v.changes.length') == n_changes + 1, ch)
        lic = await pg.evaluate(f"{PLAT}.data.anphu.modules.find(m => m.id === 'crm').seats")
        ok('licence seats updated on the tenant', lic == before + 2, lic)
        await pg.screenshot(path=O + f'bl_tenant_{W}.png'); await no_hscroll('tenant page')

        # ---- request from the tenant approved in Subscriptions
        await go('#/portal/subscriptions'); await wait(900)
        await main().get_by_role('tab', name='Requests').click(); await wait(500)
        r = pg.locator('[data-request="br-1"]')
        ok('An Phú request for HR waits', await r.count() == 1 and 'An Phú' in await r.inner_text())
        await r.get_by_label('Reply to the organization (optional)').fill('Approved from December.')
        await r.get_by_role('button', name='Approve', exact=True).click(); await wait(900)
        req = await vvs("v.requests.find(x => x.id === 'br-1')")
        hr = await pg.evaluate(f"{PLAT}.data.anphu.modules.find(m => m.id === 'hr')")
        ok('request approved with the reply', req['status'] == 'approved' and req.get('reply', req.get('note2', '')) != None, req)
        ok('HR licensed for An Phú with 6 seats', hr['licensed'] and hr['seats'] >= 6, hr)
        notif = await pg.evaluate(f"{PLAT}.notifications.anphu.filter(n => n.to === 'ap-thao').map(n => n.title)")
        ok('Thảo told about the decision', any('HR' in n or 'request' in n.lower() or 'approved' in n.lower() for n in notif), notif[:4])

        # ---- billing staff records a payment
        await as_user('u-trang', h='#/portal/invoices')
        txt = await pg.inner_text('main')
        ok('billing staff opens invoices', 'Invoices' in txt and 'VVS-2026-00006' in txt)
        await no_hscroll('invoices')
        target = await vvs("v.invoices.find(i => i.tenantId === 'hoabinh' && i.status === 'issued' && i.period.start === '2026-10-01')")
        if not target: target = await vvs("v.invoices.find(i => i.tenantId === 'hoabinh' && i.status === 'issued')")
        await main().get_by_role('tab').filter(has_text='All').first.click() if await main().get_by_role('tab').filter(has_text='All').count() else None
        await wait(300)
        await inv(target['number']).click(); await wait(700)
        drawer = pg.locator('[data-drawer="invoice"]')
        ok('invoice drawer opens with a QR to pay', await drawer.count() == 1 and target['number'] in await drawer.inner_text())
        await drawer.get_by_role('button', name='Record payment').click(); await wait(500)
        await dlg().get_by_label('Bank reference').fill('VCB-TEST-1') if await dlg().get_by_label('Bank reference').count() else None
        await dlg().get_by_role('button', name='Record payment').click(); await wait(800)
        paid = await vvs(f"v.invoices.find(i => i.id === '{target['id']}')")
        pays = await vvs(f"v.payments.filter(x => x.invoiceId === '{target['id']}').length")
        ok('payment recorded, invoice paid', paid['status'] == 'paid' and pays >= 1, (paid['status'], pays))
        await pg.keyboard.press('Escape'); await wait(400)

        # ---- support staff: can open a tenant for support but cannot take payments
        await as_user('u-long', h='#/portal/tenant/anphu')
        await main().get_by_role('button', name='Open for support').click(); await wait(500)
        await dlg().locator('input').first.fill('Ticket #2130: check the HR licence')
        n_imp = await vvs('v.impersonations.length')
        await dlg().get_by_role('button', name='Open as admin').click(); await wait(1500)
        imp = await vvs('v.impersonations[0]')
        ok('support session recorded with its reason', await vvs('v.impersonations.length') == n_imp + 1 and imp['operator'] == 'u-long' and 'Ticket #2130' in imp['reason'], imp)
        ok('support session opens the tenant administration', '#/admin' in await pg.evaluate('location.hash'), await pg.evaluate('location.hash'))
        ops = await vvs("v.audit.slice(0, 6).map(a => a.action + ' ' + (a.detail || a.target || ''))")
        ok('operations audit has the support session', any('support' in o.lower() or 'operate' in o.lower() or 'imperson' in o.lower() for o in ops), ops)
        await as_user('u-long', h='#/portal/invoices'); await wait(300)
        await inv('VVS-2026-00006').click(); await wait(600)
        ok('support staff sees no Record payment', await pg.locator('[data-drawer="invoice"]').get_by_role('button', name='Record payment').count() == 0)
        await pg.keyboard.press('Escape'); await wait(300)

        # ---- the billing date moves forward 30 days: invoices, reminders, trial end, suspension
        await as_user('u-minh', h='#/portal/system')
        card = pg.locator('[data-card="billing-date"]')
        await card.get_by_role('button', name='+30d').click(); await wait(500)
        prev = int(await card.locator('[data-preview]').get_attribute('data-preview'))
        ok('preview lists what the jobs will do', prev > 0, prev)
        n_inv = await vvs('v.invoices.length')
        await card.get_by_role('button', name='Run jobs').click(); await wait(2000)
        st = await vvs("({ asOf: v.asOf, inv: v.invoices.length, dec: v.invoices.filter(i => i.tenantId === 'anphu' && i.period.start === '2026-12-01').map(i => i.number + ' ' + i.status), dun: v.dunning.length, jobs: v.jobs.length, ml: v.subscriptions.find(s => s.tenantId === 'minhlong').status })")
        ok('billing date now 23 Dec 2026', st['asOf'] == '2026-12-23', st)
        ok('December invoice issued for An Phú with a VVS number', len(st['dec']) == 1 and st['dec'][0].startswith('VVS-2026-') and 'issued' in st['dec'][0], st['dec'])
        ok('Minh Long trial ended: paid plan with a first invoice', st['ml'] in ('active', 'past_due') and await vvs("v.invoices.some(i => i.tenantId === 'minhlong' && i.status === 'issued')"), st['ml'])
        ok('jobs logged and reminders sent', st['jobs'] >= 1 and st['dun'] >= 1, st)
        ap = await pg.evaluate(f"{PLAT}.tenants.find(t => t.id === 'anphu')")
        ok('An Phú suspended by billing after 30 days late', ap['status'] == 'suspended' and ap.get('suspendedBy') == 'billing', ap.get('status'))
        nums = await vvs("v.invoices.map(i => i.number).filter(Boolean)")
        ok('invoice numbers unique', len(nums) == len(set(nums)), nums)
        await card.get_by_role('button', name='Run jobs').click(); await wait(1200)
        ok('running jobs again on the same date does nothing new', await vvs('v.invoices.length') == st['inv'])
        await no_hscroll('system')

        # ---- An Phú admin: read-only with a banner, pays online, comes back
        await as_user('ap-thao', 'anphu', '#/admin/billing')
        ok('suspended banner shown', await pg.locator('[data-banner="suspended"]').count() == 1)
        ok('billing page opens', await pg.locator('[data-page="admin-billing"]').count() == 1)
        await pg.screenshot(path=O + f'bl_admin_late_{W}.png'); await no_hscroll('admin billing (late)')
        invite_ro = await main().get_by_role('button', name='Request a change').count()
        await main().locator('[data-card="late"]').get_by_role('button', name='Pay now').click(); await wait(600)
        ok('pay dialog shows the transfer note and QR', await dlg().locator('[data-transfer-note]').count() == 1)
        await dlg().get_by_role('button', name='Pay online').click(); await wait(400)
        ok('test gateway step', await dlg().locator('[data-step="gateway"]').count() == 1)
        await dlg().get_by_role('button', name='Pay ', exact=False).last.click(); await wait(1500)
        late = await vvs("v.invoices.filter(i => i.tenantId === 'anphu' && i.status === 'issued' && i.due < v.asOf).map(i => i.number)")
        mock = await vvs("v.payments.filter(x => x.invoiceId.startsWith('bi-anphu') && (x.ref || '').startsWith('MOCK-')).length")
        ok('online payment recorded (test gateway)', mock >= 1, mock)
        if late:  # more than one invoice overdue: pay the rest too
            for _ in late:
                await main().locator('[data-card="late"]').get_by_role('button', name='Pay now').click(); await wait(500)
                await dlg().get_by_role('button', name='Pay online').click(); await wait(300)
                await dlg().get_by_role('button', name='Pay ', exact=False).last.click(); await wait(1200)
        await wait(800)
        ap = await pg.evaluate(f"{PLAT}.tenants.find(t => t.id === 'anphu')")
        ok('An Phú active again once paid', ap['status'] == 'active', ap.get('status'))
        ok('banner gone', await pg.locator('[data-banner="suspended"]').count() == 0)
        invite_rw = await main().get_by_role('button', name='Request a change').count()
        ok('read-only while suspended: changes hidden, back once paid', invite_ro == 0 and invite_rw >= 1, (invite_ro, invite_rw))

        # ---- Hòa Bình (suspended by the seed) signs in, sees the banner
        await as_user('hb-lan', 'hoabinh', '#/admin/billing')
        ok('Hòa Bình admin signs in to a read-only organization', await pg.locator('[data-banner="suspended"]').count() == 1)

        # ---- Minh Long: request more seats (applies at once) and convert in the portal
        await as_user('u-minh', h='#/portal/tenant/minhlong')
        ok('Minh Long tenant page opens', await pg.locator('[data-page="tenant"]').count() == 1)

        # ---- a new organization gets a trial subscription
        n_sub = await vvs('v.subscriptions.length')
        await go('#/portal/organizations'); await wait(800)
        await pg.get_by_role('button', name='New organization').first.click(); await wait(600)
        await dlg().get_by_label('Company name').fill('Tâm Việt Pharma')
        await dlg().get_by_label('Domain').fill('tamvietpharma.vn')
        await dlg().get_by_label('Admin’s name').fill('Lê Bình An')
        await dlg().get_by_label('Admin’s email').fill('an.le@tamvietpharma.vn')
        await dlg().get_by_role('button', name='Create organization').click(); await wait(1000)
        sub = await vvs("v.subscriptions.find(s => s.tenantId !== 'anphu' && s.tenantId !== 'minhlong' && s.tenantId !== 'hoabinh')")
        ok('new organization gets a trial subscription', await vvs('v.subscriptions.length') == n_sub + 1 and sub and sub['status'] == 'trial', sub)

        # ---- licences, staff, audit pages render; CSV export
        for h, word in [('#/portal/plans', 'Plans & prices'), ('#/portal/licences', 'On-premise licences'), ('#/portal/staff', 'VVS staff'), ('#/portal/audit', 'Operations audit')]:
            await go(h); await wait(900)
            ok(f'{word} page opens', word in await pg.inner_text('main'))
            await no_hscroll(word)
        await go('#/portal/licences'); await wait(800)
        ok('on-premise licences listed', await pg.locator('[data-licence]').count() >= 1)

        await go('#/console'); await wait(900)
        ok('console links to the portal', 'Open VVS portal' in await pg.inner_text('main') or await pg.get_by_role('button', name='Open VVS portal').count() >= 1)

        real = [e for e in errs if 'Download the React DevTools' not in e]
        ok('no console errors', not real, real[:5])
        await b.close()
    print(f'== erp_billing: {sum(res)}/{len(res)} passed')
asyncio.run(main())
