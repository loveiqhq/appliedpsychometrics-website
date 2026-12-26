// End-to-end check of the site in real browsers. Exits non-zero on any failure.
//
//   cd tools && npm install && npx playwright install chromium webkit firefox
//   node check.mjs                                  # against a local copy of ../public
//   node check.mjs https://appliedpsychometrics.org # against the live site
//   node check.mjs --browsers=chromium              # one engine only
//
// 1. static: the CSP hash in vercel.json matches the inline script; every local link and asset exists
// 2. layout: no horizontal scroll, nothing escaping the viewport, no text overflowing its box and
//    no overlapping text, at 20 widths from 320px to 2560px
// 3. motion: one-shot animations wait until scrolled into view, reduced motion shows every final
//    state, the page still animates without JavaScript, hover states apply, the phone menu opens
// 4. accessibility: axe-core, WCAG 2.2 AA plus best practices
// 5. the Libido test's pages: a pick on the landing page's sample question reaches no recorder, campaign
//    tags (or the site that sent the visit) go along to the test, everything shows without JavaScript,
//    and the methodology page's list at the side marks the section being read; a challenge page sends its
//    own name along as the campaign, and the glossary's search finds a term by its words
// 6. consent: the real cookie banner shows and passes axe, nothing loads before a choice, GA4,
//    PostHog and Clarity send after "Accept all" and on the next page, Clarity sets no advertising
//    cookies, withdrawing removes its cookies, and nothing loads after "Reject all"
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AxeBuilder } from '@axe-core/playwright';
import * as pw from 'playwright';
import { revealAll } from './layout.mjs';
import { SAMPLES } from './library.mjs';
import { relay, serve } from './serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const browsers = (args.find((a) => a.startsWith('--browsers='))?.split('=')[1] ?? 'chromium,webkit,firefox').split(',');
let base = args.find((a) => !a.startsWith('--'));
let server;
if (!base) {
  server = await serve(0); // any free port
  base = `http://localhost:${server.address().port}`;
}
base = base.replace(/\/$/, '');

const failures = [];
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`);
  if (!ok) failures.push(msg);
};
// The Libido test itself, answered by loveiq's app on the same address, not by this repo.
const APP = ['/libido-blueprint'];
const PAGES = ['/', '/libido-test', '/libido-test/methodology', '/manifesto', '/imprint', '/privacy', '/cookie-settings', '/terms', '/terms-of-use', '/subscription-terms', '/disclaimer', ...SAMPLES];
// CookieYes draws its banner only on the registered domain, and a banner over the page would hide
// what sections 2-4 look at, so they get an empty stand-in. Section 6 uses the real banner.
const noBanner = (target) => target.route('https://cdn-cookieyes.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
// The real banner reports every load to CookieYes as a pageview (5,000 a month on our plan) and
// every choice as a consent record. Answered here, so checks use neither.
const noCookieYesLog = (target) => target.route('https://log.cookieyes.com/**', (r) => r.fulfill({ status: 204 }));
const SITE = 'https://appliedpsychometrics.org';
const STAGING = 'https://staging.appliedpsychometrics.org';
const TRACKERS = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com|www\.google\.[a-z.]+\/g\/|posthog\.com|clarity\.ms|c\.bing\.com/;
const SENDS = /\/g\/collect|posthog\.com\/(i\/v0\/e|e|batch|s)\//;
// Clarity's uploads are answered instead: aborted, its beacons log errors in WebKit and Firefox.
const CLARITY_SENDS = /clarity\.ms\/collect/;
const clarityOk = (route) =>
  route.fulfill({
    status: 204,
    headers: {
      'access-control-allow-origin': SITE,
      'access-control-allow-credentials': 'true',
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': route.request().headers()['access-control-request-headers'] ?? 'content-type',
    },
  });
const CHROME_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36';
const WIDTHS = [320, 360, 375, 390, 412, 430, 600, 768, 820, 834, 900, 1024, 1100, 1180, 1280, 1366, 1440, 1536, 1920, 2560];

// ---------- 1. static ----------
{
  const index = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const script = index.match(/<script>([\s\S]*?)<\/script>/)[1];
  const hash = `'sha256-${crypto.createHash('sha256').update(script).digest('base64')}'`;
  const csp = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'))
    .headers.flatMap((r) => r.headers)
    .find((h) => h.key === 'Content-Security-Policy').value;
  check(csp.includes(`script-src ${hash}`), `CSP allows the inline script (${hash})`);
  for (const file of fs.readdirSync(path.join(ROOT, 'public'), { recursive: true }).filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(ROOT, 'public', file), 'utf8');
    for (const [, ref] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      if (APP.includes(ref)) continue;
      const target = path.join(ROOT, 'public', ref === '/' ? 'index.html' : path.extname(ref) ? ref : `${ref}.html`);
      check(fs.existsSync(target), `${file}: ${ref} exists`);
    }
  }
}

// ---------- 2-4. in each browser ----------
for (const name of browsers) {
  const browser = await pw[name].launch();

  for (const w of WIDTHS) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    await noBanner(page);
    const errors = [];
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + '/', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    // Entrances start offset (the offer card 40px to the right): the page must not scroll sideways
    // before they run, and every box is measured where it comes to rest.
    const early = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await revealAll(page);
    // Firefox, and WebKit on a busy machine, deliver the observer's callbacks late: wait until every entrance the
    // CSS hides has been revealed (the chart is never hidden) and two looks 300ms apart find no transition.
    for (let quiet = 0, t = 0; quiet < 2 && t < 40; t++) {
      await page.waitForTimeout(300);
      quiet = (await page.evaluate(() => !!document.querySelector('[data-reveal]:not(.in,.chart)') || document.getAnimations().some((a) => a instanceof CSSTransition))) ? 0 : quiet + 1;
    }
    const issues = await page.evaluate(() => {
      const out = [];
      const vw = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth > vw) out.push(`page is ${document.documentElement.scrollWidth}px wide`);
      const shown = (el) => el.checkVisibility() && el.getClientRects().length; // not a closed answer
      const clipped = (el) => {
        for (let p = el.parentElement; p; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true;
        return false;
      };
      const label = (el) => `${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).trim().replace(/\s+/g, '.')}`;
      for (const el of document.querySelectorAll('body *')) {
        // decoration hidden from assistive tech (the bubbles' trailing dots) isn't content; the page-width
        // check still catches it pushing the page sideways
        if (!shown(el) || (el.closest('svg') && el.tagName !== 'svg') || el.closest('[aria-hidden="true"]')) continue;
        const b = el.getBoundingClientRect();
        if ((b.right > vw + 0.5 || b.left < -0.5) && !clipped(el)) out.push(`${label(el)} escapes the viewport`);
        const inline = ['svg', 'a', 'span', 'b', 'i', 'em'].includes(el.tagName.toLowerCase());
        if (!inline && getComputedStyle(el).overflowX === 'visible' && el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          out.push(`${label(el)} content is wider than its box`);
      }
      // Text hidden from assistive tech is decoration (the hero's thought bubbles take turns in one spot).
      const texts = [...document.querySelectorAll('h1,h2,h3,p,li,span.m,a.btn,address,.chip,.v,text')]
        .filter((el) => shown(el) && !el.closest('[aria-hidden="true"]'))
        .map((el) => ({ el, rs: [...el.getClientRects()].filter((r) => r.width > 1 && r.height > 1) }));
      for (let i = 0; i < texts.length; i++)
        for (let j = i + 1; j < texts.length; j++) {
          const A = texts[i];
          const B = texts[j];
          if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
          // Firefox reports the full ascent-to-descent box for SVG text, so allow a little slack there.
          const slack = A.el.tagName === 'text' && B.el.tagName === 'text' ? 3.5 : 2;
          for (const a of A.rs)
            for (const b of B.rs) {
              const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (ox > 2 && oy > slack) out.push(`"${A.el.textContent.trim().slice(0, 20)}" overlaps "${B.el.textContent.trim().slice(0, 20)}"`);
            }
        }
      return [...new Set(out)];
    });
    if (early > 0) issues.unshift(`page is ${early}px too wide before the entrances run`);
    check(!issues.length && !errors.length, `${name} ${w}px layout${issues.length || errors.length ? ': ' + [...issues, ...errors].slice(0, 6).join('; ') : ''}`);
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await noBanner(page);
    await page.goto(base + '/', { waitUntil: 'load' });
    await page.waitForTimeout(300);
    const line = '.chart-d .ap-draw';
    const s = await page.evaluate((line) => ({
      js: document.documentElement.classList.contains('js'),
      bubble: getComputedStyle(document.querySelector('.hq-text')).animationPlayState,
      chart: getComputedStyle(document.querySelector(line)).animationPlayState,
      section: getComputedStyle(document.querySelector('.pros-card')).opacity,
    }), line);
    check(s.js && s.bubble === 'running', `${name} motion: the hero's thought bubbles run on load`);
    check(s.chart === 'paused' && s.section === '0', `${name} motion: lower sections wait until they are scrolled to (${JSON.stringify(s)})`);
    // The hero video fades in over the still once playing. A browser build without H.264 never fetches it.
    let vid;
    for (let t = 0; t < 40; t++) {
      vid = await page.evaluate(() => {
        const v = document.querySelector('.hero-video');
        return { h264: !!v.canPlayType('video/mp4; codecs="avc1.64001F"'), src: !!v.currentSrc, on: v.classList.contains('on'), t: v.currentTime };
      });
      if (!vid.h264 || (vid.on && vid.t > 0)) break;
      await page.waitForTimeout(250);
    }
    check(vid.h264 ? vid.on && vid.t > 0 : !vid.src,
      `${name} motion: ${vid.h264 ? 'the hero video plays over the still' : 'without H.264 the hero video is never fetched'} (${JSON.stringify(vid)})`);
    await page.locator('.chart-d').scrollIntoViewIfNeeded();
    // Polled: the lines take 3.5s to draw, longer on a busy CI machine.
    let offset = 1;
    for (let t = 0; t < 60 && offset > 0.001; t++) {
      await page.waitForTimeout(250);
      offset = await page.evaluate((line) => parseFloat(getComputedStyle(document.querySelector(line)).strokeDashoffset), line);
    }
    check(offset <= 0.001, `${name} motion: the chart draws its lines once visible (offset ${offset})`);
    await page.locator('.pros-card').scrollIntoViewIfNeeded();
    let shown = '0';
    for (let t = 0; t < 30 && shown !== '1'; t++) {
      await page.waitForTimeout(100);
      shown = await page.evaluate(() => getComputedStyle(document.querySelector('.pros-card')).opacity);
    }
    check(shown === '1', `${name} motion: a section fades in once scrolled to`);
    const card = page.locator('.card-live').first();
    await card.scrollIntoViewIfNeeded();
    await page.mouse.move(2, 2);
    await page.waitForTimeout(400);
    await card.hover();
    // Polled, not a fixed wait: on a busy CI machine the 0.3s lift can still be under way at 500ms.
    let lift = '';
    for (let t = 0; t < 30 && !lift.includes('-4'); t++) {
      await page.waitForTimeout(100);
      lift = await card.evaluate((e) => getComputedStyle(e).transform);
    }
    check(lift.includes('-4'), `${name} motion: cards lift on hover (${lift})`);
    await page.close();
  }
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await noBanner(page);
    await page.goto(base + '/', { waitUntil: 'load' });
    const menu = page.locator('#menu');
    const button = page.locator('.menu-btn');
    const closed = await menu.isHidden();
    await button.click();
    const open = (await menu.isVisible()) && (await button.getAttribute('aria-expanded')) === 'true';
    await page.keyboard.press('Escape');
    const shut = (await menu.isHidden()) && (await button.getAttribute('aria-expanded')) === 'false';
    check(closed && open && shut, `${name} phone menu: the button opens the nav and Escape closes it`);
    await page.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await noBanner(ctx);
    const page = await ctx.newPage();
    await page.goto(base + '/', { waitUntil: 'load' });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      running: document.getAnimations().length,
      line: getComputedStyle(document.querySelector('.chart-d .ap-draw')).strokeDashoffset,
      cards: getComputedStyle(document.querySelector('.chart-d .ap-bub')).opacity,
      bubble: getComputedStyle(document.querySelector('.hq-still .hq-text')).opacity,
      section: getComputedStyle(document.querySelector('.pros-card')).opacity,
      video: document.querySelector('.hero-video').currentSrc,
    }));
    check(r.running === 0 && ['0', '0px'].includes(r.line) && r.cards === '1' && r.bubble === '1' && r.section === '1' && r.video === '',
      `${name} reduced motion: nothing moves, the hero video isn't fetched and every final state shows (${JSON.stringify(r)})`);
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(base + '/', { waitUntil: 'load' });
    await page.waitForTimeout(2000);
    const r = await page.evaluate(() => ({
      line: parseFloat(getComputedStyle(document.querySelector('.chart-d .ap-draw')).strokeDashoffset),
      section: getComputedStyle(document.querySelector('.pros-card')).opacity,
    }));
    check(r.line < 1 && r.section === '1', `${name} without JavaScript: everything shows and the chart still draws (${JSON.stringify(r)})`);
    await ctx.close();
  }
  for (const p of [...PAGES, '/missing-page']) {
    for (const w of [1440, 390]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
      await noBanner(ctx);
      const page = await ctx.newPage();
      const res = await page.goto(base + p, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      if (p === '/missing-page') check(res.status() === 404, `${name} ${p} answers 404`);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      check(!r.violations.length, `${name} ${p} @${w}px accessibility${r.violations.map((v) => ` [${v.impact}] ${v.id}`).join('')}`);
      await ctx.close();
    }
  }

  // ---------- 5. the Libido test's pages ----------
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await noBanner(page);
    // What PostHog, Clarity and GA4 listen for on the document (read from their scripts, 25 Dec 2026):
    // whatever arrives there from the question, they could send.
    await page.addInitScript(() => {
      window.heard = [];
      const types =
        'click auxclick dblclick contextmenu mousedown mouseup mousemove wheel pointerdown pointermove pointerup pointercancel touchstart touchmove touchend touchcancel drag focus blur keydown input change copy cut';
      for (const type of types.split(' ')) document.addEventListener(type, (e) => e.target.closest?.('.dots, .q') && window.heard.push(type), true);
    });
    await page.goto(base + '/libido-test?utm_campaign=x', { waitUntil: 'load' });
    const dot = page.locator('.dots input').nth(5);
    await dot.click();
    await page.mouse.wheel(0, 10);
    await dot.dblclick();
    await dot.press('ArrowLeft');
    const r = await page.evaluate(() => ({
      heard: [...new Set(window.heard)],
      picked: [...document.querySelectorAll('.dots input')].findIndex((d) => d.checked),
      button: document.querySelector('.try .cta').textContent.trim(),
      starts: [...document.querySelectorAll('[data-ph-capture-attribute-place]')].map((a) => a.pathname + a.search),
    }));
    check(!r.heard.length && r.picked === 4 && r.button === 'Continue free test', `${name} /libido-test: a pick on the sample question reaches no recorder (${JSON.stringify(r)})`);
    check(r.starts.length === 6 && r.starts.every((h) => h === '/libido-blueprint?utm_campaign=x'), `${name} /libido-test: the campaign's tags go along to the test`);
    // A visit from another site: only one without a source of its own is named after it.
    const sent = [];
    for (const query of ['', '?gclid=1', '?utm_source=mail']) {
      await page.goto(base + '/libido-test' + query, { waitUntil: 'load', referer: 'https://www.example.org/page?q=words' });
      sent.push(await page.evaluate(() => document.querySelector('[data-ph-capture-attribute-place]').search));
    }
    check(sent.join(' ') === '?utm_source=example.org&utm_medium=referral ?gclid=1 ?utm_source=mail', `${name} /libido-test: a visit without a source names the site that sent it (${sent.join(' ')})`);
    await page.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(base + '/libido-test', { waitUntil: 'load' });
    const hidden = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((el) => el.checkVisibility() && getComputedStyle(el).opacity === '0').map((el) => el.className || el.tagName));
    check(!hidden.length, `${name} /libido-test without JavaScript: everything shows${hidden.length ? ': ' + hidden.slice(0, 5).join(', ') : ''}`);
    await ctx.close();
  }
  {
    // tall enough that the last sections never reach the top of the window
    const page = await browser.newPage({ viewport: { width: 1440, height: 2000 }, reducedMotion: 'reduce' });
    await noBanner(page);
    await page.goto(base + '/libido-test/methodology?utm_campaign=x', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const wrong = [];
    for (const a of await page.locator('.toc a').all()) {
      await a.click();
      const marked = await page.waitForFunction((hash) => document.querySelector('.toc [aria-current]').hash === hash, await a.getAttribute('href'), { timeout: 3000 }).catch(() => null);
      if (!marked) wrong.push(await a.innerText());
    }
    const starts = await page.evaluate(() => [...document.querySelectorAll('[data-ph-capture-attribute-place]')].map((a) => a.pathname + a.search));
    check(!wrong.length, `${name} /libido-test/methodology: the list marks the section being read${wrong.length ? ', but not: ' + wrong.join(', ') : ''}`);
    check(starts.length === 3 && starts.every((h) => h === '/libido-blueprint?utm_campaign=x'), `${name} /libido-test/methodology: the campaign's tags go along to the test`);
    await page.close();
  }

  if (SAMPLES.length) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await noBanner(page);
    await page.goto(base + SAMPLES[0], { waitUntil: 'load', referer: 'https://www.example.org/page?q=words' });
    const starts = await page.evaluate(() => [...document.querySelectorAll('[data-ph-capture-attribute-place]')].map((a) => a.search));
    const tags = `?utm_source=example.org&utm_medium=referral&utm_campaign=${SAMPLES[0].slice(1).replace('/', '.')}`;
    check(starts.length === 5 && starts.every((s) => s === tags), `${name} ${SAMPLES[0]}: a visit without a source names the page too (${starts[0]})`);
    const found = {};
    for (const words of ['', 'desire', 'undefined']) {
      await page.fill('.find input', words);
      found[words] = await page.locator('.letters li').filter({ visible: true }).count();
    }
    const none = await page.locator('.letters p').innerText();
    check(found[''] > found.desire && found.desire > 0 && found.undefined === 0 && none, `${name} ${SAMPLES[0]}: the glossary's search (${JSON.stringify(found)}, "${none}")`);
    await page.close();
  }

  // ---------- 6. consent ----------
  // The real CookieYes banner, on the real domain: a local check serves ../public under it. GA4 and
  // PostHog data requests are aborted and Clarity's answered here, so a check never records a visit. PostHog ignores
  // automated browsers, so the page is told it is not one.
  for (const [choice, width] of [['accept', 1440], ['reject', 390]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, ...(name === 'chromium' && { userAgent: CHROME_UA }) });
    await ctx.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      if (navigator.userAgentData) Object.defineProperty(navigator, 'userAgentData', { get: () => ({ brands: [{ brand: 'Google Chrome', version: '149' }], mobile: false, platform: 'macOS' }) });
    });
    if (base !== SITE) await relay(ctx, SITE, base);
    await noCookieYesLog(ctx);
    const tracked = [];
    await ctx.route(TRACKERS, (route) => {
      tracked.push(route.request().url());
      if (CLARITY_SENDS.test(route.request().url())) return clarityOk(route);
      return SENDS.test(route.request().url()) ? route.abort() : route.fallback();
    });
    const page = await ctx.newPage();
    const errors = [];
    // A request the check cut short is not a site error. Chromium says "net::ERR_FAILED"; WebKit
    // says "... due to access control checks" and hits the 64Kb keepalive cap with Clarity's and
    // PostHog's unload beacons. A real cross-origin refusal still fails: WebKit logs it first as
    // "not allowed by Access-Control-Allow-Origin".
    const cutShort = /net::ERR_FAILED|due to access control checks|queued data of 64Kb for keepalive/;
    page.on('console', (m) => m.type() === 'error' && !cutShort.test(m.text()) && errors.push(m.text()));
    // PostHog's own script leaves some of those refusals unhandled (its recording upload, and a blob it
    // loads while the page reloads), so WebKit also reports them as page errors (seen 19 Dec 2026).
    page.on('pageerror', (e) => !cutShort.test(e.message) && errors.push(e.message));
    const until = async (test) => {
      for (let t = 0; t < 48 && !test(); t++) await page.waitForTimeout(250);
      return test();
    };
    await page.goto(SITE + '/', { waitUntil: 'load' });
    const button = page.locator(choice === 'accept' ? '.cky-btn-accept' : '.cky-btn-reject').first();
    const shown = await button.waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
    check(shown, `${name} consent @${width}px: the cookie banner shows`);
    if (!shown) {
      await ctx.close();
      continue;
    }
    const a11y = await new AxeBuilder({ page }).include('.cky-consent-container').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
    check(!a11y.violations.length, `${name} consent @${width}px: the banner's accessibility${a11y.violations.map((v) => ` [${v.impact}] ${v.id}`).join('')}`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(wide <= 0, `${name} consent @${width}px: the banner fits the screen (${wide}px over)`);
    const cookies = (await ctx.cookies()).map((c) => c.name);
    check(!tracked.length && cookies.every((c) => c === 'cookieyes-consent'), `${name} consent: nothing loads before a choice (${tracked.length} requests; cookies: ${cookies.join(', ') || 'none'})`);
    await button.click();
    if (choice === 'accept') {
      const all = () =>
        tracked.some((u) => /google-analytics\.com\/g\/collect/.test(u)) &&
        tracked.some((u) => /posthog\.com\/(i\/v0\/e|e|batch)\//.test(u)) &&
        tracked.some((u) => /clarity\.ms\/collect/.test(u));
      check(await until(all), `${name} consent: GA4, PostHog and Clarity send after "Accept all"`);
      // Judged by the new page's own state: the old page's last beacon, sent as it unloads, would
      // otherwise pass this on its own.
      const running = () => page.evaluate(() => !!(window.posthog && window.posthog.__loaded) && typeof window.gtag === 'function').catch(() => false);
      await page.reload({ waitUntil: 'load' });
      let held = false;
      for (let t = 0; t < 48 && !held; t++) held = (await running()) || (await page.waitForTimeout(250), false);
      check(held, `${name} consent: the choice holds on the next page`);
      const clarityCookies = async () => (await ctx.cookies()).map((c) => c.name).filter((c) => /^_cl(ck|sk)$/.test(c));
      // _clsk is written only once an upload has succeeded, and the checks abort uploads.
      check((await clarityCookies()).includes('_clck'), `${name} consent: Clarity keeps its identifier cookie (${(await clarityCookies()).join(', ') || 'none'})`);
      // Told ads are allowed, Clarity syncs Microsoft's advertising ID (MUID) through an image from
      // c.clarity.ms, which sets cookies on clarity.ms and bing.com. The CSP blocks it; this checks it.
      const microsoft = (await ctx.cookies()).filter((c) => /clarity\.ms|bing\.com/.test(c.domain)).map((c) => c.name);
      check(!microsoft.length, `${name} consent: Clarity sets no advertising cookies (${microsoft.join(', ') || 'none'})`);
      // Withdrawing: the round button CookieYes leaves on the page reopens the choice, and
      // "Reject all" there reloads the page without analytics.
      await page.locator('.cky-btn-revisit').click();
      const reloaded = page.waitForEvent('load', { timeout: 15000 }).then(() => true, () => false);
      await page.locator('.cky-modal .cky-btn-reject').click();
      await reloaded;
      await page.waitForTimeout(3000);
      check(!(await running()) && !(await page.evaluate(() => 'posthog' in window || 'gtag' in window || 'clarity' in window)), `${name} consent: withdrawing it stops analytics`);
      check(!(await clarityCookies()).length, `${name} consent: withdrawing it removes Clarity's cookies (${(await clarityCookies()).join(', ') || 'none'})`);
    } else {
      await page.waitForTimeout(4000);
      await page.reload({ waitUntil: 'load' });
      await page.waitForTimeout(3000);
      check(!tracked.length, `${name} consent: nothing loads after "Reject all", on that page or the next (${tracked.length} requests)`);
      // CookieYes's round button for changing the choice must stay clear of the sticky phone button.
      const overlap = await page.evaluate(() => {
        const a = document.querySelector('.cky-btn-revisit-wrapper')?.getBoundingClientRect();
        const b = document.querySelector('.sticky-cta .liq-btn')?.getBoundingClientRect();
        if (!a?.width || !b?.width) return -1;
        return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      });
      check(overlap === 0, `${name} consent @${width}px: the cookie button stays clear of the sticky button (${overlap < 0 ? 'one of them is missing' : overlap + 'px² overlap'})`);
    }
    check(!errors.length, `${name} consent (${choice}): no console errors${errors.length ? ': ' + [...new Set(errors)].map((e) => e.slice(0, 160)).join('; ') : ''}`);
    await ctx.close();
  }
  // The staging copy is not a visit: even after a yes there, nothing loads into the live accounts.
  if (base !== SITE) {
    const ctx = await browser.newContext();
    await relay(ctx, STAGING, base);
    await noBanner(ctx);
    const tracked = [];
    await ctx.route(TRACKERS, (route) => (tracked.push(route.request().url()), route.abort()));
    const page = await ctx.newPage();
    await page.goto(STAGING + '/', { waitUntil: 'load' });
    await page.evaluate(() => {
      window.getCkyConsent = () => ({ categories: { analytics: true } });
      document.dispatchEvent(new Event('cookieyes_banner_load'));
    });
    await page.waitForTimeout(1000);
    check(!tracked.length, `${name} consent: nothing loads on the staging copy, even after a yes (${tracked.length} requests)`);
    await ctx.close();
  }
  await browser.close();
}

server?.close();
console.log(failures.length ? `\n${failures.length} FAILED` : '\nALL PASSED');
process.exit(failures.length ? 1 : 0);
