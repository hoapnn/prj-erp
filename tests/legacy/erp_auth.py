# Real sign-in against the API: password sign-in, lockout message, MFA (TOTP) setup and use, user invitation and reset link,
# session expiry. Needs the build with VITE_ERP_AUTH=session (run_http.sh erp_auth builds it).
import asyncio, base64, hashlib, hmac, struct, sys, time
from playwright.async_api import async_playwright
from legacy_env import ERP_URL, LAUNCH, OUT
from legacy_shim import SHIM
U = ERP_URL
W, H = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (1512, 822)
O = OUT
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name, extra)
def totp(secret):
    key = base64.b32decode(secret + '=' * ((8 - len(secret) % 8) % 8))
    h = hmac.new(key, struct.pack('>Q', int(time.time() // 30)), hashlib.sha1).digest()
    o = h[-1] & 15
    return str((struct.unpack('>I', h[o:o + 4])[0] & 0x7fffffff) % 10 ** 6).zfill(6)
PW = 'Demo-VVS-2026'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**LAUNCH, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': W, 'height': H}); await pg.add_init_script(SHIM)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U + '#/login'); await pg.evaluate('localStorage.clear(); sessionStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(1500)
        await pg.evaluate("window.__vvsDispatch({ type: 'session/logout' })"); await pg.wait_for_timeout(600)
        body = lambda: pg.inner_text('body')
        wide = lambda: pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')
        await pg.get_by_role('button', name='Vạn Vật Số', exact=False).first.click(); await pg.wait_for_timeout(400)
        ok('real sign-in form replaces the person picker', await pg.locator('form[data-auth=signin]').count() == 1, (await body())[:160])
        ok('login fits the width', await wide())
        await pg.screenshot(path=O + 'a_login.png')
        login = pg.locator('form[data-auth] input').nth(0); pw = pg.locator('form[data-auth] input[type=password]')
        await login.fill('ava'); await pw.fill('sai-mat-khau-1'); await pg.get_by_role('button', name='Sign in').click(); await pg.wait_for_timeout(900)
        ok('wrong password shows the generic error', 'Sai tên đăng nhập hoặc mật khẩu' in await body(), (await body())[-200:])
        await pw.fill(PW); await pg.get_by_role('button', name='Sign in').click(); await pg.wait_for_timeout(1800)
        ok('signed in with the password', await pg.locator('form[data-auth]').count() == 0, (await body())[:160])
        # security: turn on two-step verification
        await pg.evaluate("location.hash = '#/account'"); await pg.wait_for_timeout(800)
        await pg.get_by_role('button', name='Security').first.click(); await pg.wait_for_timeout(900)
        panel = pg.locator('[data-testid=server-security]')
        ok('server security panel shown', await panel.count() == 1)
        await panel.get_by_role('button', name='Turn on').click(); await pg.wait_for_timeout(700)
        secret = await pg.locator('[data-testid=mfa-secret]').inner_text()
        await panel.get_by_label('6-digit code').fill(totp(secret)); await panel.get_by_role('button', name='Confirm').click(); await pg.wait_for_timeout(1000)
        ok('two-step verification on', 'Two-step verification is on' in await body() or await panel.get_by_text('On', exact=True).count() >= 1, (await panel.inner_text())[:200])
        await pg.screenshot(path=O + 'a_security.png')
        # sign out, sign in again: asks for the code
        await pg.evaluate("window.__vvsDispatch({ type: 'session/logout' })"); await pg.wait_for_timeout(900)
        await pg.get_by_role('button', name='Vạn Vật Số', exact=False).first.click(); await pg.wait_for_timeout(300)
        await login.fill('ava'); await pw.fill(PW); await pg.get_by_role('button', name='Sign in').click(); await pg.wait_for_timeout(900)
        ok('MFA asks for the 6-digit code', await pg.locator('form[data-auth=otp]').count() == 1, (await body())[-200:])
        await pg.get_by_label('6-digit code').fill('000000'); await pg.get_by_role('button', name='Sign in').click(); await pg.wait_for_timeout(800)
        ok('wrong code refused', 'Mã xác thực không đúng' in await body(), (await body())[-200:])
        await pg.get_by_label('6-digit code').fill(totp(secret)); await pg.get_by_role('button', name='Sign in').click(); await pg.wait_for_timeout(1800)
        ok('signed in with the code', await pg.locator('form[data-auth]').count() == 0)
        # users and roles on the server; invite → link
        await pg.evaluate("location.hash = '#/admin/users-server'"); await pg.wait_for_timeout(1300)
        ok('users page lists people with role pickers', 'Users and roles' in await body() and await pg.locator('select[aria-label*="ava finance"]').count() == 1, (await body())[:160])
        ok('users page fits the width', await wide())
        await pg.get_by_role('button', name='Invite user').first.click(); await pg.wait_for_timeout(400)
        dlg = pg.locator('[role=dialog]')
        await dlg.locator('input').nth(0).fill('khach.moi'); await dlg.locator('input').nth(1).fill('Khách Mới'); await dlg.locator('input').nth(2).fill('khach.moi@vvs.vn')
        await dlg.get_by_role('button', name='Save').click(); await pg.wait_for_timeout(1300)
        link_text = await pg.locator('[data-testid=invite-link]').inner_text()
        ok('invite shows the activation link in dev mode', '#/invite?tenant=vvs&token=' in link_text, link_text[:120])
        await pg.screenshot(path=O + 'a_users.png')
        link = link_text.split(': ', 1)[1].strip()
        hashpart = link[link.index('#'):]
        # set the link first, then sign out: the sign-in screen mounts with the link in the address (no reload, so no race with saving)
        await pg.evaluate(f"location.hash = '{hashpart}'"); await pg.wait_for_timeout(300)
        await pg.evaluate("window.__vvsDispatch({ type: 'session/logout' })"); await pg.wait_for_timeout(1200)
        ok('invite link opens the activation form', await pg.locator('form[data-auth=reset]').count() == 1, (await body())[:160])
        pws = pg.locator('form[data-auth=reset] input[type=password]')
        await pws.nth(0).fill('abc'); await pws.nth(1).fill('abc'); await pg.get_by_role('button', name='Save password').click(); await pg.wait_for_timeout(700)
        ok('weak password refused', 'ít nhất 10 ký tự' in await body(), (await body())[-200:])
        await pws.nth(0).fill('Mat-khau-moi-2026'); await pws.nth(1).fill('Mat-khau-moi-2026'); await pg.get_by_role('button', name='Save password').click(); await pg.wait_for_timeout(1200)
        ok('password set, back to sign in', 'Password set' in await body() and await pg.locator('form[data-auth=signin]').count() == 1, (await body())[:200])
        await pg.locator('form[data-auth] input').nth(0).fill('khach.moi'); await pg.locator('form[data-auth] input[type=password]').fill('Mat-khau-moi-2026'); await pg.get_by_role('button', name='Sign in').click(); await pg.wait_for_timeout(1200)
        ok('invited person is signed in by the server but not yet in the workspace', 'not in the organization' in await body(), (await body())[-220:])
        # session expiry: an unknown token sends the person back to sign in
        await pg.evaluate("location.hash = '#/login'"); await pg.reload(); await pg.wait_for_timeout(1200)
        await pg.evaluate("window.__vvsDispatch({ type: 'session/logout' })"); await pg.wait_for_timeout(500)
        await pg.get_by_role('button', name='Vạn Vật Số', exact=False).first.click(); await pg.wait_for_timeout(300)
        await pg.locator('form[data-auth] input').nth(0).fill('ava'); await pg.locator('form[data-auth] input[type=password]').fill(PW); await pg.get_by_role('button', name='Sign in').click(); await pg.wait_for_timeout(900)
        await pg.get_by_label('6-digit code').fill(totp(secret)); await pg.get_by_role('button', name='Sign in').click(); await pg.wait_for_timeout(1500)
        await pg.evaluate("sessionStorage.setItem('vvs.token.vvs', 'het-han')"); await pg.evaluate("location.hash = '#/finance/accounts'"); await pg.wait_for_timeout(1800)
        ok('expired session returns to sign in with a notice', await pg.locator('form[data-auth]').count() == 1, (await body())[:200])
        ok('no page errors', not errs, errs[:3])
        await b.close()
    n = sum(res); print(f'{n}/{len(res)} passed')
asyncio.run(main())
