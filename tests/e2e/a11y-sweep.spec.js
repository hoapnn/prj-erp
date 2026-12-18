/* global axe */
// Accessibility sweep: axe-core (WCAG 2.0/2.1 A and AA) on every page of every module, light and dark.
// Automatic checks catch only part of WCAG; this guards against regressions, it does not prove conformance.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import { freshDemo, go, signIn } from './helpers';
import { PAGES } from './pages';

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

for (const scheme of ['light', 'dark']) {
  for (const [module, pages] of Object.entries(PAGES)) {
    test(`a11y ${scheme}: ${module}`, async ({ page, isMobile }) => {
      test.skip(isMobile, 'desktop layout is enough for the sweep');
      test.setTimeout(120_000);
      await freshDemo(page);
      await page.evaluate((s) => localStorage.setItem('vvs-scheme', s), scheme);
      await page.reload();
      await signIn(page, 'u-minh');
      const found = [];
      for (const p of pages) {
        const hash = `#/${module}${p ? `/${p}` : ''}`;
        await go(page, hash);
        await expect(page.locator('main')).toBeVisible();
        // let page-enter animations finish: axe would otherwise measure half-faded text
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
        await page.waitForTimeout(1200);
        await page.evaluate(axeSource);
        const res = await page.evaluate(
          (tags) => axe.run(document, { runOnly: { type: 'tag', values: tags } }).then((r) => r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 140), why: (n.any[0] || n.all[0] || {}).message })) }))),
          TAGS,
        );
        for (const v of res) found.push({ page: hash, ...v });
      }
      if (process.env.A11Y_REPORT) writeFileSync(`${process.env.A11Y_REPORT}/${scheme}-${module}.json`, JSON.stringify(found, null, 1));
      expect(found, JSON.stringify(found.map((f) => `${f.page} ${f.id}`), null, 1)).toEqual([]);
    });
  }
}
