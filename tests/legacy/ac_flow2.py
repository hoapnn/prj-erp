from legacy_shim import SHIM
import sys, asyncio, json
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH, OUT
# usage: ac_flow.py BUILD — role-based interaction checks for the CRM screens
BUILD = sys.argv[1]
U = ERP_URL
results = []
def ok(name, cond, extra=''):
    results.append(cond)
    print(('PASS ' if cond else 'FAIL ') + name + (f'  ({extra})' if extra else ''))

async def fresh(b, view=None, patch=None, w=1512, h=822):
    pg = await b.new_page(viewport={'width': w, 'height': h})
    await pg.add_init_script(SHIM)
    pg.errs = []
    pg.on('console', lambda m: pg.errs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: pg.errs.append(f'pageerror: {e}'))
    await pg.goto(U + '#dashboard')
    await pg.evaluate("localStorage.clear(); localStorage.setItem('vvs-sidebar','true')")
    await pg.reload(); await pg.wait_for_timeout(800)
    await pg.evaluate("""([v, patch]) => {
      if (patch) for (const [id, role] of Object.entries(patch)) window.__vvsDispatch({ type: 'erp/user.access', id, module: 'crm', role });
      if (v) window.__vvsDispatch({ type: 'session/viewAs', userId: v });
    }""", [view, patch])
    await pg.wait_for_timeout(600)
    return pg

async def go(pg, page):
    # in-app navigation (no reload): a reload right after a write can read stale storage in Chrome
    await pg.evaluate("(p) => { location.hash = p; }", page); await pg.wait_for_timeout(1300)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])

        # ---- Lena (sales rep, own scope) ----
        pg = await fresh(b, 'lena')
        await go(pg, 'inbox')
        await pg.get_by_text('Trần Thu Hà').first.click(); await pg.wait_for_timeout(400)
        await pg.fill('textarea', 'Chào chị, em gửi báo giá ngay ạ.'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1200)
        st = await pg.evaluate("__v1().conversations.find(c => c.name === 'Trần Thu Hà').assignee")
        ok('Lena: replying to an unassigned conversation assigns it to Lena', st == 'lena', st)
        await pg.get_by_role('button', name='Mine', exact=True).click(); await pg.wait_for_timeout(400)
        ok('Lena: Mine lists her conversations', 'Trần Thu Hà' in await pg.inner_text('[aria-label="Conversation list"]'))
        await go(pg, 'deals')
        await pg.get_by_role('button', name='New deal').click(); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/dbg_lena_deal.png'); print('BANNER', 'Previewing' in await pg.inner_text('body'), pg.url)
        opts = await pg.evaluate("[...document.querySelectorAll('[role=dialog] select')].pop() && [...[...document.querySelectorAll('[role=dialog] select')].pop().options].map(o => o.text)")
        ok('Lena: New deal owner options are only herself', opts == ['Lena Okafor'], opts)
        await pg.fill('[role=dialog] input[placeholder^="e.g."]', 'Expansion seats'); await pg.fill('[role=dialog] input[type=number]', '12')
        await pg.get_by_role('button', name='Create deal').click(); await pg.wait_for_timeout(900)
        ok('Lena: created deal shows on her board', 'Expansion seats' in await pg.inner_text('main'))
        await go(pg, 'preferences')
        print('PREFS', pg.url, 'Previewing' in await pg.inner_text('body')); await pg.screenshot(path='/tmp/dbg_lena_prefs.png')
        body = await pg.inner_text('main')
        ok('Lena: no Channels & integrations card', 'Channels & integrations' not in body)
        locked = await pg.evaluate("[...document.querySelectorAll('[title=\"Your role can’t change CRM settings\"]')].length")
        ok('Lena: CRM settings rows locked', locked >= 7, locked)
        await pg.get_by_role('button', name='Ocean').click(); await pg.wait_for_timeout(300)
        th = await pg.evaluate("__v1().settings.theme")
        ok('Lena: theme still editable', th == 'ocean', th)
        q0 = await pg.evaluate("__v1().settings.quota")
        await pg.evaluate("document.querySelector('[aria-label=\"Quarterly quota in thousands\"]').closest('[inert]') ? 1 : 0")
        ok('Lena: quota input is inert', await pg.evaluate("!!document.querySelector('[aria-label=\"Quarterly quota in thousands\"]').closest('[inert]')"))
        ok('Lena: Reset demo data disabled', await pg.get_by_role('button', name='Reset demo data').is_disabled())
        await go(pg, 'integrations')
        ok('Lena: Channels page blocked (no channels permission)', 'Channels' not in (await pg.inner_text('main h1') if await pg.locator('main h1').count() else ''))
        print('lena console:', pg.errs); await pg.close()

        # ---- Viewer (read-only, all) ----
        pg = await fresh(b, 'u-vy')
        await go(pg, 'deals')
        ok('Viewer: no New deal / Add deal', await pg.get_by_role('button', name='New deal').count() == 0 and await pg.get_by_role('button', name='Add deal').count() == 0)
        ok('Viewer: deal cards not draggable', await pg.locator('[draggable=true]').count() == 0)
        # top bar "+" → New deal must not open the form
        await pg.click('button[aria-label="Create"]'); await pg.wait_for_timeout(300)
        await pg.locator('header').get_by_role('button', name='New deal').click(); await pg.wait_for_timeout(700)
        ok('Viewer: "+ New deal" opens no dialog', await pg.locator('[role=dialog]').count() == 0)
        toasts = await pg.evaluate("[...document.querySelectorAll('[role=status]')].map(e => e.innerText).join(' | ')")
        ok('Viewer: and shows a toast', 'Your role can’t create deals' in toasts, toasts)
        # command palette "Add a task"
        await pg.keyboard.press('Control+k'); await pg.wait_for_timeout(300)
        await pg.keyboard.type('Add a task'); await pg.wait_for_timeout(200); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(700)
        ok('Viewer: palette "Add a task" opens no form', await pg.locator('[role=dialog]').count() == 0)
        await go(pg, 'contacts')
        await pg.get_by_text('Chloe Martin').locator('visible=true').first.click(); await pg.wait_for_timeout(700)
        aside = pg.locator('aside')
        ok('Viewer: drawer Log call disabled', await aside.get_by_role('button', name='Log call').is_disabled())
        ok('Viewer: drawer Message disabled', await aside.get_by_role('button', name='Message', exact=True).first.is_disabled())
        ok('Viewer: drawer has no "+ Add" deal', await aside.get_by_role('button', name='+ Add').count() == 0)
        tip = await pg.evaluate("document.querySelector('aside button[disabled]')?.closest('[title]')?.title")
        ok('Viewer: disabled control explains why', bool(tip and tip.startswith('Your role can’t')), tip)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(400)
        await go(pg, 'tasks')
        ok('Viewer: no quick-add form', await pg.locator('input[aria-label="New task title"]').count() == 0)
        ok('Viewer: no delete buttons', await pg.locator('button[aria-label^="Delete"]').count() == 0)
        before = await pg.evaluate("__v1().tasks.filter(t => t.done).length")
        await pg.locator('button[aria-label^="Mark"]').first.click(force=True); await pg.wait_for_timeout(400)
        after = await pg.evaluate("__v1().tasks.filter(t => t.done).length")
        ok('Viewer: checking off does nothing', before == after)
        await go(pg, 'inbox')
        ok('Viewer: no composer', await pg.locator('textarea').count() == 0)
        ok('Viewer: Close disabled', await pg.get_by_role('button', name='Close conversation').is_disabled())
        print('viewer console:', pg.errs); await pg.close()

        # ---- Sales manager (channels view only) — Marcus promoted for this test ----
        pg = await fresh(b, 'marcus', {'marcus': 'sales-manager'})
        await go(pg, 'preferences')
        ok('Sales manager: Channels & integrations card shown', 'Channels & integrations' in await pg.inner_text('main'))
        await go(pg, 'integrations')
        ok('Sales manager: Connect disabled', all([await x.is_disabled() for x in await pg.get_by_role('button', name='Connect', exact=True).all()]) and await pg.get_by_role('button', name='Connect', exact=True).count() > 0)
        ok('Sales manager: no Manage buttons', await pg.get_by_role('button', name='Manage', exact=True).count() == 0)
        ok('Sales manager: verify token hidden', 'Verify token' not in await pg.inner_text('main'))
        await pg.get_by_role('button', name='Details').first.click(); await pg.wait_for_timeout(600)
        dlg = pg.locator('[role=dialog]')
        t = await dlg.inner_text()
        ok('Sales manager: Details is read-only', 'Disconnect' not in t and 'Send test' not in t and 'A CRM admin connects' in t)
        await dlg.get_by_role('button', name='Done').click(); await pg.wait_for_timeout(500)
        await go(pg, 'reports')
        ok('Sales manager: Export enabled', not await pg.get_by_role('button', name='Export').is_disabled())
        print('manager console:', pg.errs); await pg.close()

        # ---- Support agent ----
        pg = await fresh(b, 'u-linh')
        await go(pg, 'inbox')
        opts = await pg.evaluate("[...document.querySelector('select[aria-label=Assignee]').options].map(o => o.text)")
        ok('Support agent: can assign within the support team', opts == ['Unassigned', 'Đặng Minh Khoa', 'Đỗ Anh Tuấn', 'Ngô Thùy Linh'] or set(opts) == {'Unassigned', 'Đặng Minh Khoa', 'Đỗ Anh Tuấn', 'Ngô Thùy Linh'}, opts)
        ok('Support agent: Create contact disabled', await pg.get_by_role('button', name='Create contact').is_disabled())
        await go(pg, 'tasks')
        ok('Support agent: can add tasks', await pg.locator('input[aria-label="New task title"]').count() == 1)
        print('support console:', pg.errs); await pg.close()

        # ---- Ava (admin) unchanged behaviours ----
        pg = await fresh(b, None)
        await go(pg, 'inbox')
        await pg.get_by_text('Trần Thu Hà').first.click(); await pg.wait_for_timeout(400)
        opts = await pg.evaluate("[...document.querySelector('select[aria-label=Assignee]').options].map(o => o.text)")
        ok('Ava: assign list from the ERP', 'Marcus Chen' in opts and 'Ngô Thùy Linh' in opts, opts)
        await pg.fill('textarea', 'Hello!'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1200)
        st = await pg.evaluate("__v1().conversations.find(c => c.name === 'Trần Thu Hà').assignee")
        ok('Ava: reply assigns to Ava', st == 'ava', st)
        await go(pg, 'deals')
        await pg.get_by_role('button', name='New deal').click(); await pg.wait_for_timeout(500)
        val = await pg.evaluate("[...document.querySelectorAll('[role=dialog] select')].pop().value")
        ok('Ava: New deal owner defaults to Ava', val == 'ava', val)
        await pg.get_by_role('button', name='Cancel').click(); await pg.wait_for_timeout(600)
        # drag a deal from Lead to Qualified
        before = await pg.evaluate("__v1().deals.filter(d => d.stage === 'qualified').length")
        src = pg.locator('[draggable=true]', has_text='Enterprise license')
        dst = pg.locator('main .grid.grid-cols-5 > div').nth(1)
        await src.drag_to(dst); await pg.wait_for_timeout(800)
        after = await pg.evaluate("__v1().deals.filter(d => d.stage === 'qualified').length")
        ok('Ava: drag and drop still moves deals', after == before + 1, f'{before} -> {after}')
        print('ava console:', pg.errs); await pg.close()
        await b.close()
    print(f'{sum(results)}/{len(results)} passed')
asyncio.run(main())
