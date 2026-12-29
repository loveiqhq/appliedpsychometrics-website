// End-to-end check of the site in real browsers. Exits non-zero on any failure.
//
//   cd tools && npm install && npx playwright install chromium webkit firefox
//   node check.mjs                                  # against a local copy of ../public
//   node check.mjs https://appliedpsychometrics.org # against the live site
//   node check.mjs --browsers=chromium              # one engine only
//
// 1. static: the CSP hash in vercel.json matches the inline script; every local link and asset exists;
//    every page is in the sitemap or `noindex`
// 2. layout: no horizontal scroll, nothing escaping the viewport, no text overflowing its box and
//    no overlapping text, at 20 widths from 320px to 2560px
// 3. motion: one-shot animations wait until scrolled into view, reduced motion shows every final
//    state, the page still animates without JavaScript, hover states apply, the phone menu opens
// 4. accessibility: axe-core, WCAG 2.2 AA plus best practices
// 5. the Libido test's pages: a pick on the landing page's sample question reaches PostHog alone, campaign
//    tags (or the site that sent the visit) go along to the test, everything shows without JavaScript,
//    and the methodology page's list at the side marks the section being read; a challenge page sends its
//    own name along as the campaign, and the glossary's search finds a term by its words
// 6. consent: the cookie banner shows, passes axe and leaves room for the page's end; nothing loads or is
//    stored before a choice; GA4, PostHog and Clarity send after "Accept all" and on the next page, Clarity
//    sets no advertising cookies; nothing loads after "Reject all", which removes what the tools left and
//    keeps the Libido test's saved answers; the settings change either answer, a withdrawal ends the tools
//    and what they stored; another open tab follows; every answer is recorded once, as given, a team
//    check's never, nor one the browser didn't keep; an answer to CookieYes, the banner before ours, is asked
//    for once more; a yes on a copy of the site starts nothing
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
// A banner over the page would hide what sections 2-5 look at, so there the visitor has already said no.
const noBanner = (target) => (target.context?.() ?? target).addCookies([{ name: 'cookieyes-consent', value: 'action:yes,answers:no', url: base }]);
const SITE = 'https://appliedpsychometrics.org';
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
  const sitemap = fs.readFileSync(path.join(ROOT, 'public/sitemap.xml'), 'utf8');
  for (const file of fs.readdirSync(path.join(ROOT, 'public'), { recursive: true }).filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(ROOT, 'public', file), 'utf8');
    check(/src="\/consent\.js" defer>[\s\S]*src="\/analytics\.js" defer>/.test(html), `${file} loads the cookie banner, then analytics`);
    const page = file === 'index.html' ? '/' : `/${file.replace(/\.html$/, '')}`;
    const hidden = html.includes('content="noindex"') || page === '/cookie-settings';
    check(sitemap.includes(`<loc>${SITE}${page}</loc>`) !== hidden, `${file} is in the sitemap or kept out of search, one of the two`);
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
      // Two frames: a page may finish its keyboard access from a ResizeObserver, which waits for one.
      await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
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
      window.sent = [];
      // Someone finished the test in this browser before.
      let known = 'identified';
      window.posthog = {
        capture: (...event) => window.sent.push(event),
        get_property: () => known,
        reset: () => window.sent.push([(known = 'anonymous')]),
        register: (label) => window.sent.push([label]),
      };
      window.gtag = (...event) => window.sent.push(event);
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
      sent: window.sent.map((event) => JSON.stringify(event)).join(' '),
      picked: [...document.querySelectorAll('.dots input')].findIndex((d) => d.checked),
      button: document.querySelector('.try .cta').textContent.trim(),
      starts: [...document.querySelectorAll('[data-ph-capture-attribute-place]')].map((a) => a.pathname + a.search),
    }));
    const picks = '["anonymous"] [{"deploy_env":"production"}] ["libido_test_sample",{"value":6}] ["libido_test_sample",{"value":5}]';
    check(!r.heard.length && r.sent === picks && r.picked === 4 && r.button === 'Continue free test', `${name} /libido-test: a pick on the sample question reaches PostHog alone, by name, as a new visitor's (${JSON.stringify(r)})`);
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
  // On the real domain: a local check serves ../public under it. GA4 and PostHog data requests are aborted,
  // Clarity's and our own record's answered here, so a check never records a visit or an answer. PostHog
  // ignores automated browsers, so the page is told it is not one.
  const EARLIER = 'consentid:Q0hFQ0tDSEVDS0NIRUNLQ0hFQ0tDSEVDS0NIRUNLQ0g,consent:yes,action:yes,necessary:yes,functional:yes,analytics:yes,performance:yes,advertisement:yes';
  const OURS = `${EARLIER},answers:yes`;
  // The site's own PostHog project, and LoveIQ's, where the Libido test and the pages about it send.
  const PROJECTS = fs.readFileSync(path.join(ROOT, 'public/analytics.js'), 'utf8').match(/phc_\w+/g);
  for (const [visit, width] of [['accept', 1440], ['reject', 390], ['earlier', 1440]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, ...(name === 'chromium' && { userAgent: CHROME_UA }) });
    await ctx.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
      if (navigator.userAgentData) Object.defineProperty(navigator, 'userAgentData', { get: () => ({ brands: [{ brand: 'Google Chrome', version: '149' }], mobile: false, platform: 'macOS' }) });
    });
    // An older browser, which doesn't report a new answer: another tab learns of it once it is seen again.
    if (visit === 'reject') await ctx.addInitScript(() => Object.defineProperty(window, 'cookieStore', { value: undefined }));
    if (base !== SITE) await relay(ctx, SITE, base);
    const records = [];
    await ctx.route(`${SITE}/api/consent`, (route) => {
      records.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    });
    const tracked = [];
    await ctx.route(TRACKERS, (route) => {
      // Google sends several events at once in the body.
      tracked.push(route.request().url() + (/\/g\/collect/.test(route.request().url()) ? ` ${route.request().postData()}` : ''));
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
      for (let t = 0; t < 48; t++) {
        if (await test()) return true;
        await page.waitForTimeout(250);
      }
      return false;
    };
    const banner = page.locator('.consent');
    const all = () => [/google-analytics\.com\/g\/collect/, /posthog\.com\/(i\/v0\/e|e|batch)\//, /clarity\.ms\/collect/].every((sent) => tracked.some((u) => sent.test(u)));
    // Judged by the page's own state: the last page's beacons, sent as it unloads, prove nothing about this one.
    const running = (tab = page) => tab.evaluate(() => !!(window.posthog && window.posthog.__loaded) && typeof window.gtag === 'function').catch(() => false);
    const loaded = (tab = page) => tab.evaluate(() => ['posthog', 'gtag', 'clarity'].filter((tool) => tool in window)).catch(() => ['the page is still reloading']);
    // Everything on the device but the answer itself.
    const kept = async () => [
      ...(await ctx.cookies()).filter((c) => c.name !== 'cookieyes-consent').map((c) => c.name),
      ...(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)])),
    ];
    const answer = async () => (await ctx.cookies(SITE)).find((c) => c.name === 'cookieyes-consent')?.value ?? '';
    // One new record, saying what the cookie says, under the visitor's one ID.
    let id;
    const recorded = async (choice, analytics, where) => {
      await until(() => records.length);
      const [r, ...more] = records.splice(0);
      const cookie = await answer();
      id ??= r?.consentId;
      const yes = analytics ? 'yes' : 'no';
      const right = r?.choice === choice && r.analytics === analytics && !r.functional && !r.advertisement && r.path === where && r.version.endsWith('.ap-site');
      return right && !more.length && r.consentId === id && cookie === `consentid:${id},consent:${yes},action:yes,necessary:yes,functional:no,analytics:${yes},performance:no,advertisement:no,other:no,answers:${yes}` ? true : JSON.stringify([r, more.length, cookie]);
    };
    const settings = async (tab = page) => tab.locator('.choices').evaluate((el) => `${el.querySelector('[name="analytics"]').checked} "${el.querySelector('[role="status"]').textContent}"`);

    if (visit === 'earlier') {
      const COPY = 'https://staging.appliedpsychometrics.org';
      await relay(ctx, COPY, base);
      const give = (value, url) => ctx.addCookies([{ name: 'cookieyes-consent', value, url, sameSite: 'Strict', secure: true }]);
      await give(EARLIER, SITE);
      await page.goto(SITE + '/', { waitUntil: 'load' });
      await page.waitForTimeout(3000);
      check(!tracked.length && !(await loaded()).length && (await banner.count()) === 1, `${name} consent: a yes to CookieYes starts nothing, and the banner asks (${(await loaded()).join(', ') || 'no tool'})`);
      await give(EARLIER.replaceAll(':yes', ':no').replace('action:no', 'action:yes'), SITE);
      await page.reload({ waitUntil: 'load' });
      await banner.locator('[data-consent="reject_all"]').click({ timeout: 5000 }).catch(() => {});
      const renewed = await recorded('reject_all', false, '/');
      await page.reload({ waitUntil: 'load' });
      check(renewed === true && !(await banner.count()), `${name} consent: a no to CookieYes is asked for once more, then no page asks again${renewed === true ? '' : ': ' + renewed}`);
      await give(OURS, COPY);
      await page.goto(COPY + '/', { waitUntil: 'load' });
      await page.waitForTimeout(3000);
      check(!tracked.length && !(await loaded()).length, `${name} consent: a yes on a copy of the site starts nothing (${(await loaded()).join(', ') || 'no tool'})`);
      await give(OURS, SITE);
      await page.goto(SITE + '/', { waitUntil: 'load' });
      check((await until(running)) && !(await banner.count()) && !records.length, `${name} consent: a yes given in the Libido test counts here too`);
      await ctx.addCookies([{ name: 'loveiq_probe', value: '1', url: SITE }]);
      await page.goto(SITE + '/cookie-settings', { waitUntil: 'load' });
      await page.locator('.choices [data-consent="reject_all"]').click();
      await page.waitForTimeout(1000);
      check((await answer()).includes(',analytics:no,') && !records.length, `${name} consent: a team check's answer is kept, not recorded`);
      const blocked = await ctx.newPage();
      await blocked.addInitScript(() => {
        Object.defineProperty(document, 'cookie', { get: () => '', set: () => {} });
        Object.defineProperty(navigator, 'cookieEnabled', { get: () => false });
      });
      await blocked.goto(SITE + '/', { waitUntil: 'load' });
      const asked = await blocked.locator('.consent').count();
      await blocked.goto(SITE + '/cookie-settings', { waitUntil: 'load' });
      await blocked.locator('.choices [data-consent="accept_all"]').click();
      await blocked.waitForTimeout(500);
      check(!asked && !records.length && (await settings(blocked)).startsWith('false'), `${name} consent: with cookies blocked no page asks, and an answer that can't be kept isn't recorded (${asked} banner, ${records.length} records)`);
      await ctx.close();
      continue;
    }

    await page.goto(SITE + '/', { waitUntil: 'load' });
    const shown = await banner.waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false);
    check(shown, `${name} consent @${width}px: the cookie banner shows`);
    if (!shown) {
      await ctx.close();
      continue;
    }
    const a11y = await new AxeBuilder({ page }).include('.consent').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
    check(!a11y.violations.length, `${name} consent @${width}px: the banner's accessibility${a11y.violations.map((v) => ` [${v.impact}] ${v.id}`).join('')}`);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(wide <= 0, `${name} consent @${width}px: the banner fits the screen (${wide}px over)`);
    const clear = await page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      return Math.round(document.querySelector('.consent').getBoundingClientRect().top - document.querySelector('footer').getBoundingClientRect().bottom);
    });
    check(clear >= -1, `${name} consent @${width}px: the page's end can be scrolled clear of the banner (${clear}px between them)`);
    const before = [...(await kept()), ...(await ctx.cookies()).map((c) => c.name)];
    check(!tracked.length && !before.length && !records.length, `${name} consent: nothing loads or is stored before a choice (${tracked.length} requests; ${before.join(', ') || 'nothing stored'})`);

    // Another tab, opened before the answer; and, before a no, what an earlier yes would have left and
    // the Libido test's saved answers.
    const tab = await ctx.newPage();
    await tab.goto(SITE + (visit === 'reject' ? '/cookie-settings' : '/libido-test'), { waitUntil: 'load' });
    if (visit === 'reject') check(!(await tab.locator('.consent').count()) && (await settings(tab)) === 'false "You haven’t chosen yet, so analytics is off."', `${name} consent: the settings ask without the banner (${await settings(tab)})`);
    const tabSeen = () => tab.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })));
    // A second window beside the first was never hidden: coming back to it is a focus.
    const windowSeen = () => tab.evaluate(() => window.dispatchEvent(new Event('focus')));
    if (visit === 'reject')
      await page.evaluate(() => {
        for (const left of ['_ga', '_ga_9WSTCKKBYQ', '_clck', '__liq_vid']) document.cookie = `${left}=1; path=/; Secure`;
        for (const key of ['ph_test', 'loveiq-utm', 'libido-blueprint-draft']) localStorage.setItem(key, '1');
      });
    await page.locator(`.consent [data-consent="${visit}_all"]`).click();
    if (visit === 'reject') {
      const left = await kept();
      check(left.join() === 'libido-blueprint-draft', `${name} consent: a no removes what the tools left, and nothing else (${left.join(', ')})`);
      await page.evaluate(() => localStorage.clear());
    }
    const said = await recorded(`${visit}_all`, visit === 'accept', '/');
    check(said === true, `${name} consent: "${visit === 'accept' ? 'Accept' : 'Reject'} all" is stored and recorded once${said === true ? '' : ': ' + said}`);
    const room = () => page.evaluate(() => getComputedStyle(document.body).paddingBottom);
    check(!(await banner.count()) && (await until(async () => (await room()) === '0px')), `${name} consent @${width}px: the banner is gone, and its room with it (${await room()})`);

    if (visit === 'reject') await windowSeen();
    check(!(await tab.locator('.consent').count()) && (visit === 'reject' ? (await settings(tab)) === 'false "Saved: analytics is off."' : await until(() => running(tab))), `${name} consent: another open tab follows "${visit === 'accept' ? 'Accept' : 'Reject'} all"`);

    if (visit === 'accept') {
      check(await until(all), `${name} consent: GA4, PostHog and Clarity send after "Accept all"`);
      const cookies = async () => (await ctx.cookies(SITE)).map((c) => c.name).filter((c) => /^ph_/.test(c)).sort().join();
      const both = PROJECTS.map((project) => `ph_${project}_posthog`).sort().join();
      check(PROJECTS.length === 2 && (await until(async () => (await cookies()) === both)), `${name} consent: PostHog keeps the pages about the Libido test with the test, and the rest apart (${await cookies()})`);
      await page.reload({ waitUntil: 'load' });
      check(await until(running), `${name} consent: the choice holds on the next page`);
      // _clsk is written only once an upload has succeeded, and the checks abort uploads.
      check(await until(async () => (await kept()).includes('_clck')), `${name} consent: Clarity keeps its identifier cookie (${(await kept()).join(', ') || 'nothing'})`);
      // Told ads are allowed, Clarity syncs Microsoft's advertising ID (MUID) through an image from
      // c.clarity.ms, which sets cookies on clarity.ms and bing.com. The CSP blocks it; this checks it.
      const microsoft = (await ctx.cookies()).filter((c) => /clarity\.ms|bing\.com/.test(c.domain)).map((c) => c.name);
      check(!microsoft.length, `${name} consent: Clarity sets no advertising cookies (${microsoft.join(', ') || 'none'})`);
      // Withdrawing, in the settings: the page starts again without the tools and what they stored.
      await page.bringToFront();
      await page.goto(SITE + '/cookie-settings', { waitUntil: 'load' });
      await until(running);
      await page.waitForTimeout(1500); // Google records a visit's length from its first second on
      const on = await settings();
      const load = (p) => p.waitForEvent('load', { timeout: 15000 }).then(() => true, () => false);
      await page.locator('.choices [name="analytics"]').click();
      const flipped = await settings();
      const sent = tracked.length;
      const [reloaded, tabReloaded] = [load(page), load(tab)];
      await page.locator('.choices [data-consent="custom"]').click();
      const again = await reloaded;
      const off = await recorded('custom', false, '/cookie-settings');
      check(off === true, `${name} consent: a withdrawal is stored and recorded once${off === true ? '' : ': ' + off}`);
      check((await tabReloaded) && !(await loaded(tab)).length, `${name} consent: another open tab follows a withdrawal`);
      await page.waitForTimeout(3000);
      const left = [...(await loaded()), ...(await kept())];
      check(again && !left.length, `${name} consent: withdrawing it stops analytics and removes what it stored (${left.join(', ') || 'nothing left'})`);
      // That length is recorded as the page goes. What was recorded before may still be sent.
      const late = tracked.slice(sent).filter((sends) => /en=user_engagement/.test(sends));
      check(!late.length, `${name} consent: Google Analytics records nothing once it is withdrawn (${late.length} hits)`);
      check(on === 'true "Saved: analytics is on."' && flipped === 'false "Not saved yet."' && (await settings()) === 'false "Saved: analytics is off."', `${name} consent: the settings show the answer (${on}, ${flipped}, then ${await settings()})`);
      await page.goBack({ waitUntil: 'load' }).catch(() => {});
      await page.waitForTimeout(1500);
      check(!(await loaded()).length && !(await banner.count()), `${name} consent: the page before follows the withdrawal (${(await loaded()).join(', ') || 'no tool'})`);
    } else {
      await page.waitForTimeout(3000);
      await page.goto(SITE + '/cookie-settings', { waitUntil: 'load' });
      await page.waitForTimeout(3000);
      const left = await kept();
      check(!tracked.length && !left.length, `${name} consent: nothing loads or is stored after "Reject all", on that page or the next (${tracked.length} requests; ${left.join(', ') || 'nothing stored'})`);
      await page.locator('.choices [data-consent="accept_all"]').dblclick();
      await page.waitForTimeout(300);
      const yes = await recorded('accept_all', true, '/cookie-settings');
      check(yes === true && (await until(all)), `${name} consent: a yes in the settings is recorded once for a double click, and starts the tools${yes === true ? '' : ': ' + yes}`);
      await tabSeen();
      check((await settings(tab)) === 'true "Saved: analytics is on."', `${name} consent: another open tab follows that yes (${await settings(tab)})`);
      // Chromium gives a form back as it was left.
      await page.locator('.choices [name="analytics"]').click();
      await page.goto(SITE + '/imprint', { waitUntil: 'load' });
      await page.goBack({ waitUntil: 'load' });
      check((await settings()) === 'true "Saved: analytics is on."', `${name} consent: a switch left without saving shows the saved answer again (${await settings()})`);
    }
    check(!errors.length, `${name} consent (${visit}): no console errors${errors.length ? ': ' + [...new Set(errors)].map((e) => e.slice(0, 160)).join('; ') : ''}`);
    await ctx.close();
  }
  await browser.close();
}

server?.close();
console.log(failures.length ? `\n${failures.length} FAILED` : '\nALL PASSED');
process.exit(failures.length ? 1 : 0);
