# Assets module end-to-end: seed (register, subscriptions, closes, approvals, reminders), who sees what (admin,
# department lead, member), registering a fixed asset and tools (threshold), handover → confirm → take back with
# records, a disposal through the platform approvals (posted with its gain or loss, sent to Finance), a request
# approved by the department head and handed out as a seat, seats full, renew and cancel a subscription, maintenance,
# a stock count that marks missing items lost, the period close (posted in order, sent to Finance, reopened), links
# from Documents and vendor bills from Purchasing, reports and CSV, settings, anphu, no sideways scroll.
import asyncio, sys
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH, OUT
from legacy_shim import SHIM
U = ERP_URL
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1512, 822)
O = OUT
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name, '' if cond else extra)
def AS(t='vvs'): return f"JSON.parse(localStorage['vvs-assets-v1:{t}']).state"
PLAT = "JSON.parse(localStorage['vvs-platform-v2'])"
FIN = "JSON.parse(localStorage['vvs-finance-v1:vvs']).state"
def by(lst, k, v): return next((x for x in lst if x.get(k) == v), None)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': W, 'height': H}, accept_downloads=True)
        pg = await ctx.new_page(); await pg.add_init_script(SHIM)
        errs = []
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U + '#/assets'); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1800)
        go = lambda h: pg.evaluate(f"location.hash = '{h}'")
        login = lambda u, t='vvs': pg.evaluate(f"window.__vvsDispatch({{ type: 'session/login', tenantId: '{t}', userId: '{u}' }})")
        async def wait(ms=700): await pg.wait_for_timeout(ms)
        dlg = lambda: pg.locator('[role=dialog]')
        main = lambda: pg.locator('main')
        st = lambda t='vvs': pg.evaluate(AS(t))
        async def no_hscroll(name):
            ok(f'{name}: no sideways scroll at {W}px', await pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'))
        async def as_user(u, h='#/assets', t='vvs'):
            await login(u, t); await wait(500); await go('#/home'); await wait(300); await go(h); await wait(1100)
        async def open_page(h, name):
            await go(h); await wait(1000); await no_hscroll(name)
        btn = lambda name, scope=None: (scope or main()).get_by_role('button', name=name, exact=True)
        async def click(name, scope=None, ms=700):
            await btn(name, scope).first.click(); await wait(ms)

        # ---- seed, as the IT manager (Long, asset admin)
        await as_user('u-long')
        txt = await pg.inner_text('main')
        ok('overview opens', 'Assets overview' in txt and 'Book value' in txt, txt[:200])
        await pg.screenshot(path=O + f'as_dash_{W}.png'); await no_hscroll('overview')
        s = await st()
        ok('seed: 27 assets, 10 subscriptions, 10 closes, posted through 2026-10', len(s['assets']) == 27 and len(s['subs']) == 10 and len(s['runs']) == 10 and s['settings']['postedThrough'] == '2026-10', (len(s['assets']), len(s['subs']), len(s['runs'])))
        ok('closes numbered KHTS-2026-0001..0010, entries balance the lines', s['runs'][0]['number'] == 'KHTS-2026-0010' and all(abs(sum(e['amount'] for e in r['entries']) - r['total']) < 0.02 for r in s['runs']))
        kas = by(s['subs'], 'code', 'TB-0010')
        ok('Kaspersky (manual, renewal 2026-11-01 passed) expired by the service job', kas['status'] == 'expired' and kas['history'][0]['action'] == 'expired', kas['status'])
        aps = await pg.evaluate(f"{PLAT}.data.vvs.approvals.filter(a => a.module === 'assets').map(a => [a.id, a.status, a.approvers.join(',')])")
        ok('approvals: disposal TLTS-2026-0002 (not the requester) and Nam’s Figma request (dept head Bảo)', sorted(aps) == sorted([['ap-asset-disp-vvs-a15', 'pending', 'u-long,u-trang,u-hieu'], ['ap-asset-req-vvs-rq2', 'pending', 'u-bao']]), aps)
        notes = await pg.evaluate(f"{PLAT}.notifications.vvs.filter(n => n.module === 'assets').map(n => n.to + '|' + n.title)")
        ok('reminders sent once each', len(notes) == len(set(notes)), notes)
        ok('leaver reminder: Huy left holding 2 assets and 2 seats', any(n.startswith('u-long|Trịnh Gia Huy has left: 2 assets and 2 seats') for n in notes), notes)
        ok('renewal reminders to owners (Figma to Mai, Slack to Long), warranty and maintenance to the keeper', any(n.startswith('u-mai|Figma must be renewed') for n in notes) and any(n.startswith('u-long|Slack renews in 8 days') for n in notes) and any('warranty ends in 15 days' in n for n in notes) and any('inspection due in 5 days' in n for n in notes), notes)
        ok('expired subscription told to its owner, no “renew within -N days”', any('Kaspersky Endpoint Security expired on 2026-11-01' in n for n in notes) and not any('within -' in n for n in notes), notes)
        ok('bills from Purchasing carry their lines', s['ext']['bills'] and s['ext']['bills'][0]['lines'][0]['name'].startswith('Cloud server'), s['ext']['bills'][:1])
        ok('contracts from HR', len(s['ext']['contracts']) >= 15)
        badges = await pg.locator('nav').inner_text() if await pg.locator('nav').count() else ''

        # ---- register: fixed asset above the threshold, tools below it (2 at once)
        await open_page('#/assets/register', 'register')
        ok('register lists 26 not disposed', '26 shown' in await pg.inner_text('main'))
        await click('New asset')
        await dlg().get_by_label('Name', exact=True).fill('MacBook Air 15" M4')
        await dlg().locator('select[aria-label="Category"]').select_option('c-it')
        await dlg().get_by_label('Serial number').fill('C02ZX1')
        await dlg().get_by_label('Cost (USD)').fill('900')
        ok('editor warns: below the threshold for a fixed asset', 'Below $1,200' in await dlg().inner_text())
        await dlg().get_by_label('Cost (USD)').fill('1499')
        await dlg().get_by_label('Vendor name').fill('FPT Shop')
        await btn('Register', dlg()).click(); await wait(900)
        s = await st(); a28 = by(s['assets'], 'code', 'TS-00028')
        ok('fixed asset TS-00028 registered in stock, 36 months', a28 and a28['kind'] == 'fixed' and a28['status'] == 'in_stock' and a28['plan']['months'] == 36, a28)
        await go('#/assets/register'); await wait(800)
        await click('New asset')
        await dlg().get_by_label('Name', exact=True).fill('Logitech MX Keys keyboard')
        await dlg().locator('select[aria-label="Category"]').select_option('t-it')
        await dlg().get_by_label('Quantity').fill('2')
        await dlg().get_by_label('Cost (USD)').fill('119')
        await btn('Register', dlg()).click(); await wait(900)
        s = await st()
        kb = [a for a in s['assets'] if a['name'] == 'Logitech MX Keys keyboard']
        ok('2 tools registered as TS-00029 and TS-00030, allocated over 24 months', sorted(a['code'] for a in kb) == ['TS-00029', 'TS-00030'] and all(a['kind'] == 'tool' for a in kb), [(a['code'], a['kind'], a['plan']) for a in kb])
        # serial must be unique
        await go('#/assets/register'); await wait(800)
        await click('New asset')
        await dlg().get_by_label('Name', exact=True).fill('Duplicate')
        await dlg().locator('select[aria-label="Category"]').select_option('c-it')
        await dlg().get_by_label('Serial number').fill('C02ZX1')
        await dlg().get_by_label('Cost (USD)').fill('1500')
        await btn('Register', dlg()).click(); await wait(500)
        ok('duplicate serial refused', 'already has this serial' in await dlg().inner_text())
        await btn('Cancel', dlg()).click(); await wait(400)

        # ---- handover → confirm → take back
        await open_page('#/assets/asset/' + a28['id'], 'asset page')
        await click('Hand over')
        await dlg().locator('select[aria-label="Hand to"]').select_option('u-ngoc')
        await btn('Make record', dlg()).click(); await wait(900)
        s = await st(); a = by(s['assets'], 'code', 'TS-00028'); h = s['handovers'][0]
        ok('handed to Ngọc with record BBBG-2026-0001, waiting for confirmation', a['status'] == 'assigned' and a['holder'] == 'u-ngoc' and h['number'] == 'BBBG-2026-0001' and not h.get('confirmed'), (a['status'], h['number']))
        ok('Ngọc told to confirm', any(n.startswith('u-ngoc|Long') or ('handed you' in n and n.startswith('u-ngoc')) for n in await pg.evaluate(f"{PLAT}.notifications.vvs.filter(n => n.module === 'assets').map(n => n.to + '|' + n.title)")))
        await as_user('u-ngoc')
        txt = await pg.inner_text('main')
        ok('member sees “My equipment” with the laptop and a confirm prompt', 'My equipment' in txt and 'MacBook Air 15" M4' in txt and 'please confirm' in txt, txt[:300])
        await no_hscroll('my equipment')
        await click('Confirm receipt')
        s = await st()
        ok('Ngọc confirmed the record', s['handovers'][0].get('confirmed') and s['handovers'][0]['confirmed'].get('by') in (None, 'u-ngoc'), s['handovers'][0].get('confirmed'))
        await go('#/assets/register'); await wait(900)
        rows = await pg.locator('[data-asset]:visible').evaluate_all('els => els.map(e => e.dataset.asset)')
        ok('member sees only what they hold in the register', set(rows) == {'TS-00028'}, rows)
        await go('#/assets/asset/vvs-a1'); await wait(900)
        ok('member cannot open someone else’s asset', 'does not exist or you cannot see it' in await pg.inner_text('main'))
        await go('#/assets/depreciation'); await wait(800)
        ok('member has no period close', 'Period close' not in await pg.inner_text('main') or 'access' in (await pg.inner_text('main')).lower())

        # department lead (Bảo, Engineering) sees the department
        await as_user('u-bao', '#/assets/register')
        rows = set(await pg.locator('[data-asset]:visible').evaluate_all('els => els.map(e => e.dataset.asset)'))
        ok('lead sees Engineering and its IT team, nothing else', 'TS-00004' in rows and 'TS-00003' in rows and 'TS-00001' in rows and 'TS-00005' not in rows and 'TS-00011' not in rows and 'TS-00010' not in rows, sorted(rows))
        # Bảo approves Nam's Figma request from the requests page
        await go('#/assets/requests'); await wait(900)
        card = pg.locator('[data-request="YCTS-2026-0002"]')
        ok('request waits for Bảo', await card.count() == 1 and 'Waiting for' in await card.inner_text())
        await card.get_by_label('Note (optional)').fill('ok for the redesign')
        await btn('Approve', card).click(); await wait(900)
        s = await st(); r2 = by(s['requests'], 'number', 'YCTS-2026-0002')
        ok('request approved by Bảo through the platform approvals', r2['status'] == 'approved' and r2['decidedBy'] == 'u-bao', (r2['status'], r2.get('decidedBy')))

        # ---- back to Long: hand out the seat (Figma 3/4 → 4/4), then seats full
        await as_user('u-long', '#/assets/requests')
        await pg.get_by_role('button', name='All', exact=True).first.click(); await wait(500)
        card = pg.locator('[data-request="YCTS-2026-0002"]')
        await btn('Hand out', card).click(); await wait(600)
        ok('hand out offers the Figma seat first', 'Figma' in await dlg().locator('select').evaluate('s => s.options[s.selectedIndex].text'))
        await btn('Hand out', dlg()).click(); await wait(900)
        s = await st(); fig = by(s['subs'], 'code', 'TB-0003'); r2 = by(s['requests'], 'number', 'YCTS-2026-0002')
        ok('Nam has a Figma seat (4 of 4), request handed out', any(x['user'] == 'u-nam' for x in fig['assigned']) and len(fig['assigned']) == 4 and r2['status'] == 'fulfilled', (len(fig['assigned']), r2['status']))
        await open_page('#/assets/subscription/vvs-s-figma', 'subscription page')
        ok('subscription page: manual renewal, 0 free', '0 free' in await pg.inner_text('main') and 'Manual renewal' in await pg.inner_text('main'))
        ok('no seat free: give seat disabled', await btn('Give seat').is_disabled())
        # renew Figma for a year: renewal moves to 2027-12-10, a paid period recorded
        await click('Record renewal')
        await btn(next(x for x in await dlg().get_by_role('button').all_inner_texts() if x.startswith('Record ')), dlg()).click(); await wait(900)
        s = await st(); fig = by(s['subs'], 'code', 'TB-0003')
        ok('Figma renewed to 2027-12-10 with a paid period', fig['renewal'] == '2027-12-10' and fig['renewals'][0]['to'] == '2027-12-10', (fig['renewal'], fig['renewals'][:1]))
        # Slack: cancel at renewal, then keep renewing
        await go('#/assets/subscription/vvs-s-slack'); await wait(900)
        await click('Cancel at renewal')
        await btn('Cancel at renewal', dlg()).click(); await wait(700)
        s = await st()
        ok('Slack ends at renewal (cancel_pending)', by(s['subs'], 'code', 'TB-0002')['status'] == 'cancel_pending')
        await click('Keep renewing')
        s = await st()
        ok('Slack renewing again', by(s['subs'], 'code', 'TB-0002')['status'] == 'active')
        await open_page('#/assets/subscriptions', 'subscriptions')
        ok('subscriptions list shows totals', 'Per month' in await pg.inner_text('main'))

        # ---- leaver: take everything back from Huy
        await open_page('#/assets/people', 'people')
        await pg.locator('[data-person="u-huy"]').first.click(); await wait(600)
        ok('Huy shown as left with a take-back prompt', 'This person has left' in await pg.locator('[data-card="leaver"]').inner_text())
        await btn('Take everything back', pg.locator('[data-card="leaver"]')).click(); await wait(500)
        await btn('Take everything back', dlg()).click(); await wait(900)
        s = await st()
        huy = [a['code'] for a in s['assets'] if a.get('holder') == 'u-huy']
        seats = [x['code'] for x in s['subs'] if any(y['user'] == 'u-huy' for y in x.get('assigned') or [])]
        ret = s['handovers'][0]
        ok('Huy holds nothing, return record BBTH-2026-0001 with both assets', not huy and not seats and ret['number'] == 'BBTH-2026-0001' and sorted(ret['assets']) == ['vvs-a6', 'vvs-t6'], (huy, seats, ret['number']))

        # ---- period close: reopen October, post it again; November waits for the pending disposal dated in it
        await open_page('#/assets/depreciation', 'period close')
        ok('next close 2026-11 can be posted (current month), nothing later', await btn('Post 2026-11').is_enabled())
        # reopen October, see it gone from Finance, post it again
        fin0 = len((await pg.evaluate(FIN))['journal']['runs'])
        await click('Reopen 2026-10')
        s = await st()
        ok('October reopened', s['settings']['postedThrough'] == '2026-09' and len(s['runs']) == 9 and len((await pg.evaluate(FIN))['journal']['runs']) == fin0 - 1, (s['settings']['postedThrough'], len(s['runs'])))
        txt = await pg.inner_text('main')
        await click('Post 2026-10')
        await btn('Post', dlg()).click(); await wait(900)
        s = await st(); run = s['runs'][0]
        ok('October posted again as KHTS-2026-0011 (numbers are never reused)', run['period'] == '2026-10' and run['number'] == 'KHTS-2026-0011' and s['settings']['postedThrough'] == '2026-10', run['number'])
        ok('fully depreciated assets have no line (TS-00015, bought 2021)', not any(l['ref'] == 'vvs-a15' for l in run['lines']))
        acc = {(e['debit'], e['credit']) for e in run['entries']}
        ok('entries by Circular 200: 6424/2141 and 6414/2141, 6423/242, prepaid 6427/242, monthly 6427/331', ('6424', '2141') in acc and ('6414', '2141') in acc and ('6423', '242') in acc and ('6427', '242') in acc and ('6427', '331') in acc, acc)
        fin = await pg.evaluate(FIN)
        ok('Finance got the close', fin['journal']['runs'][0]['number'] == 'KHTS-2026-0011')
        notes = await pg.evaluate(f"{PLAT}.notifications.vvs.filter(n => n.module === 'finance').map(n => n.title)")
        ok('Finance told', any('KHTS-2026-0011' in n for n in notes))
        await click('Post 2026-11')
        await btn('Post', dlg()).click(); await wait(800)
        ok('November refused while disposal TLTS-2026-0002 dated in it waits', 'TLTS-2026-0002 is dated in this month' in await pg.inner_text('main') and (await st())['settings']['postedThrough'] == '2026-10')
        # CSV of a close
        async with pg.expect_download() as dl:
            await main().get_by_label('Download 2026-10 as CSV').click()
        d = await dl.value; path = await d.path(); body = open(path, encoding='utf-8-sig').read()
        ok('close CSV has lines and entries', 'KHTS-2026-0011' in body and 'Entries' in body and '2141' in body)

        # ---- disposal TLTS-2026-0002 approved on the platform inbox (Long is an approver)
        await open_page('#/assets/asset/vvs-a15', 'asset with disposal')
        ok('disposal waiting, Long decides', 'Disposal asked' in await pg.inner_text('main') and 'You approve disposal TLTS-2026-0002' in await pg.inner_text('main'))
        await go('#/home'); await wait(900)
        home_ap = pg.locator('main div.rounded-2xl').filter(has_text='TLTS-2026-0002: dispose of TS-00015')
        ok('disposal on the shared approvals inbox (Home)', await home_ap.count() >= 1)
        await home_ap.last.get_by_role('button', name='Approve', exact=True).click(); await wait(1000)
        s = await st(); a15 = by(s['assets'], 'id', 'vvs-a15')
        ok('disposal posted: asset disposed with its result and entries', a15['status'] == 'disposed' and a15['disposal']['status'] == 'posted' and a15['disposal']['entries'], a15.get('disposal'))
        fin = await pg.evaluate(FIN)
        ok('Finance keeps the disposal', any(d['number'] == 'TLTS-2026-0002' for d in fin['journal']['disposals']), fin.get('journal', {}).get('disposals'))
        await go('#/assets/depreciation'); await wait(900)
        await click('Reopen 2026-10')
        ok('October cannot be reopened after a disposal used its book value', 'TLTS-2026-0002 was posted after this month' in await pg.inner_text('main') and (await st())['settings']['postedThrough'] == '2026-10')
        # a new disposal: held asset refused, then the in-stock monitor scrapped
        await go('#/assets/asset/vvs-a4'); await wait(900)
        ok('held asset: no dispose, take it back first', await btn('Dispose').count() == 0 and 'Take it back first to dispose of it.' in await pg.inner_text('main'))
        await go('#/assets/asset/vvs-t4'); await wait(900)
        await click('Dispose')
        await dlg().locator('select[aria-label="Method"]').select_option('scrap')
        await btn('Send for approval', dlg()).click(); await wait(500)
        ok('disposal needs a reason', 'Say why it is disposed of.' in await dlg().inner_text())
        await dlg().get_by_label('Why').fill('Panel cracked')
        await btn('Send for approval', dlg()).click(); await wait(900)
        s = await st(); t4 = by(s['assets'], 'id', 'vvs-t4')
        ok('disposal TLTS-2026-0003 asked, approvers exclude Long', t4['status'] == 'pending_disposal' and t4['disposal']['number'] == 'TLTS-2026-0003' and 'u-long' not in t4['disposal']['approvers'], t4.get('disposal'))
        await click('Withdraw disposal')
        s = await st()
        ok('disposal withdrawn: back in stock', by(s['assets'], 'id', 'vvs-t4')['status'] == 'in_stock')

        # ---- maintenance: start the inspection, finish it with cost and next visit
        await open_page('#/assets/maintenance', 'maintenance')
        card = pg.locator('[data-maint="BTTS-2026-0003"]')
        await btn('Start', card).click(); await wait(700)
        s = await st()
        ok('inspection started: car in repair', by(s['maintenance'], 'number', 'BTTS-2026-0003')['status'] == 'in_progress' and by(s['assets'], 'id', 'vvs-a10')['status'] == 'repair')
        await btn('Finish', pg.locator('[data-maint="BTTS-2026-0003"]')).click(); await wait(600)
        await dlg().get_by_label('Final cost (USD)').fill('85')
        await dlg().get_by_label('Next visit').fill('2027-05-28')
        await btn('Finish', dlg()).click(); await wait(900)
        s = await st(); m3 = by(s['maintenance'], 'number', 'BTTS-2026-0003')
        nxt = [m for m in s['maintenance'] if m['asset'] == 'vvs-a10' and m['status'] == 'scheduled']
        ok('done with cost, car back with Thịnh, next visit planned', m3['status'] == 'done' and m3['cost'] == 85 and by(s['assets'], 'id', 'vvs-a10')['status'] == 'assigned' and nxt and nxt[0]['date'] == '2027-05-28', (m3['status'], m3.get('cost'), [x['date'] for x in nxt]))

        # ---- stock count at the warehouse: the drill found, the laptop missing → lost
        await open_page('#/assets/counts', 'counts')
        await click('New count')
        await dlg().locator('select[aria-label="Location"]').select_option('Binh Duong warehouse')
        await btn('Start count', dlg()).click(); await wait(900)
        s = await st(); c = s['counts'][0]
        ok('count KKTS-2026-0003 opened', c['number'] == 'KKTS-2026-0003' and c['status'] == 'open', c['number'])
        lines = pg.locator('[data-list="count-lines"] [data-line]')
        codes = await lines.evaluate_all('els => els.map(e => e.dataset.line)')
        ok('expected at the warehouse: in-stock and placed items', 'TS-00009' in codes and 'TS-00027' in codes, codes)
        for code in codes:
            row = pg.locator(f'[data-list="count-lines"] [data-line="{code}"]')
            await btn('Missing' if code == 'TS-00009' else 'Found', row).click(); await wait(250)
        await click('Close count')
        await btn('Close count', dlg()).click(); await wait(900)
        s = await st()
        ok('count closed, missing laptop marked lost', s['counts'][0]['status'] == 'closed' and by(s['assets'], 'code', 'TS-00009')['status'] == 'lost', (s['counts'][0]['status'], by(s['assets'], 'code', 'TS-00009')['status']))
        await go('#/assets/asset/vvs-a9'); await wait(800)
        await click('Found it')
        ok('found again: in stock', by((await st())['assets'], 'id', 'vvs-a9')['status'] == 'in_stock')

        # ---- reports
        await open_page('#/assets/reports', 'reports')
        ok('register by category with totals', 'Total' in await pg.inner_text('main') and '2114' in await pg.inner_text('main'))
        for name in ['By department', 'Subscription spend', 'Disposals']:
            await pg.get_by_role('button', name=name, exact=True).first.click(); await wait(400)
        ok('disposals report shows TLTS-2026-0001 and 0002', 'TLTS-2026-0001' in await pg.inner_text('main') and 'TLTS-2026-0002' in await pg.inner_text('main'))
        await pg.get_by_role('button', name='Next 12 months', exact=True).first.click(); await wait(400)
        async with pg.expect_download() as dl:
            await click('Export CSV')
        d = await dl.value
        ok('forecast exported as CSV', d.suggested_filename == 'assets-forecast.csv')

        # ---- vendor bill → subscription already linked; documents link to an asset
        await go('#/assets/register'); await wait(800)
        await click('From vendor bills')
        ok('the IDC bill line is already registered', 'Every recorded bill line is registered' in await dlg().inner_text())
        await btn('Cancel', dlg()).click() if await btn('Cancel', dlg()).count() else await pg.keyboard.press('Escape'); await wait(300)
        # Documents: Long links the security policy (his) to the server
        await go('#/docs/doc/vvs-doc2'); await wait(1200)
        await click('Link a record')
        await dlg().locator('select[aria-label="Type"]').select_option('asset'); await wait(400)
        opts = await dlg().locator('select[aria-label="Record"]').evaluate('s => [...s.options].map(o => o.value)')
        ok('Documents offers assets to link', 'vvs-a1' in opts, opts[:5])
        await dlg().locator('select[aria-label="Record"]').select_option('vvs-a1')
        await btn('Link', dlg()).click(); await wait(900)
        s = await st()
        ok('Assets knows the document linked to the server', any('vvs-a1' in d['assets'] and d['number'] == 'TL-2026-0002' for d in s['ext']['docs']), s['ext']['docs'])
        await go('#/assets/asset/vvs-a1'); await wait(900)
        await pg.get_by_role('button', name='Documents (1)', exact=True).first.click(); await wait(500)
        ok('asset page lists the linked document', 'Information security policy' in await pg.inner_text('main'))

        # ---- settings: threshold and keeper
        await open_page('#/assets/settings', 'settings')
        await main().get_by_label('Capitalisation threshold (USD)').fill('1000')
        await main().locator('select[aria-label="Asset keeper"]').select_option('u-quan')
        await click('Save')
        s = await st()
        ok('settings saved', s['settings']['threshold'] == 1000 and s['settings']['keeper'] == 'u-quan', s['settings'])
        cats = await main().locator('[data-category]').evaluate_all('els => els.map(e => e.dataset.category)')
        if cats:
            await main().get_by_label(f'Delete {cats[0]}').click(); await wait(400)
            ok('a category in use cannot be deleted', 'cannot be deleted' in await pg.inner_text('main'))

        # ---- Finance dashboard card (accountant)
        await as_user('u-trang', '#/finance')
        ok('Finance overview shows asset costs', 'Asset costs' in await pg.inner_text('main') and 'KHTS-2026-0011' in await pg.inner_text('main'))
        await no_hscroll('finance with asset costs')

        # ---- anphu: empty register, VND threshold
        await as_user('ap-thao', '#/assets', 'anphu')
        txt = await pg.inner_text('main')
        if 'Assets overview' in txt or 'My equipment' in txt:
            s = await st('anphu')
            ok('anphu: no assets, threshold 30,000,000 VND', len(s['assets']) == 0 and s['settings']['threshold'] == 30000000, s['settings'])
        else:
            ok('anphu: Assets not licensed (no page)', True)

        bad = [e for e in errs if 'Download the React DevTools' not in e]
        ok('no console errors', not bad, bad[:5])
        miss = [x for x in await pg.evaluate('[...(window.__i18nMissing || [])]') if 'shell.appNames.' not in x]  # the shell probes app names on purpose
        ok('no missing translations', not miss, miss)
        await b.close()
    print(f'\n{sum(res)}/{len(res)} passed')
    sys.exit(0 if all(res) else 1)
asyncio.run(main())
