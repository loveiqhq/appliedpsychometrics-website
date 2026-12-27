// The cookie banner and the settings it links to, on every device profile devices.mjs uses, on the
// page the Libido test's ads lead to.
// A visitor must be able to read and answer both everywhere: the banner's words and its two answers are
// on screen from the start (on a cover screen under 320px high the words scroll), every other button and
// switch once scrolled into view; each is at least 24px, and clear of the others in its own row. Nothing
// may scroll the page sideways or spill out of its box.
// The banner leaves every link of the open menu free. Then its "Settings" is tapped, and "Reject
// optional" there, which must save the choice.
// Exits non-zero on any problem.
//
//   node banner.mjs                                  # local copy of ../public, under the real domain
//   node banner.mjs https://appliedpsychometrics.org # the live site
//
// A local run serves ../public under https://appliedpsychometrics.org, as check.mjs does.
// OUT=<dir> saves screenshots.
import * as pw from 'playwright';
import { relay, serve } from './serve.mjs';

const SITE = 'https://appliedpsychometrics.org';
const live = process.argv[2]?.replace(/\/$/, '');
const server = live ? null : await serve(0);
const local = server && `http://localhost:${server.address().port}`;
const OUT = process.env.OUT;
const DESKTOPS = [[1024, 640], [1280, 600], [1280, 800], [1366, 768], [1440, 900], [1536, 864], [1680, 1050], [1920, 1080], [2560, 1440], [3440, 1440]];
const profiles = [
  ...Object.entries(pw.devices)
    .filter(([, d]) => d.isMobile || /iPad|Galaxy Tab|Kindle|Nexus 10|Nexus 7/.test(d.userAgent))
    .map(([name, d]) => ({ name, ...d })),
  ...DESKTOPS.map(([width, height]) => ({ name: `Desktop ${width}x${height}`, viewport: { width, height }, deviceScaleFactor: 1, defaultBrowserType: 'chromium' })),
  { name: 'Folded 280', viewport: { width: 280, height: 653 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, defaultBrowserType: 'chromium' },
];
const SHOTS = new Set(['iPhone SE', 'iPhone 15 Pro Max', 'Galaxy S9+', 'Pixel 7 landscape', 'iPad Mini', 'iPad Mini landscape', 'iPad Pro 11 landscape', 'Desktop 1280x800', 'Desktop 1920x1080', 'Desktop 3440x1440', 'Folded 280', 'iPhone SE landscape']);

// Everything a visitor could not use, judged the way a person meets it: each button and switch is
// scrolled into view, then it must be on the screen, at least 24px (WCAG 2.5.8), and clear of the
// others in its own row.
const inspect = (rootSel) => {
  const out = [];
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  if (document.documentElement.scrollWidth > vw + 0.5) out.push(`page scrolls sideways (${document.documentElement.scrollWidth}px on ${vw}px)`);
  const root = document.querySelector(rootSel);
  if (!root) return [`${rootSel} missing`];
  const rr = root.getBoundingClientRect();
  if (rr.left < -0.5 || rr.right > vw + 0.5) out.push(`wider than the screen (${Math.round(rr.left)}..${Math.round(rr.right)} of ${vw})`);
  const btns = [...root.querySelectorAll('button, input')].filter((b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden');
  const free = (el) => {
    const r = el.getBoundingClientRect();
    return [r.top + 3, r.bottom - 3].every((y) => el.contains(document.elementFromPoint(r.left + r.width / 2, y)));
  };
  if (rootSel === '.consent') {
    out.push(...btns.filter((b) => !free(b)).map((b) => `"${b.textContent}" isn't in view`));
    const words = root.querySelector('.consent-ask').parentElement;
    if (vh >= 320 && words.scrollHeight > words.clientHeight + 1) out.push(`its words are cut off (${words.clientHeight}px of ${words.scrollHeight}px)`);
  }
  for (const b of btns) {
    b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const r = b.getBoundingClientRect();
    const t = (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 24);
    if (r.width < 23.5 || r.height < 23.5) out.push(`"${t}" is ${r.width.toFixed(1)}x${r.height.toFixed(1)}px`);
    if (r.top < -0.5 || r.bottom > vh + 0.5 || r.left < -0.5 || r.right > vw + 0.5) out.push(`"${t}" cannot be brought onto the screen`);
  }
  const rows = new Map();
  for (const b of btns) { const k = b.parentElement; rows.set(k, [...(rows.get(k) ?? []), b]); }
  for (const row of rows.values()) for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) {
    const a = row[i].getBoundingClientRect(), c = row[j].getBoundingClientRect();
    if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1) out.push(`"${row[i].textContent.trim()}" overlaps "${row[j].textContent.trim()}"`);
  }
  if (rootSel === '#menu') {
    for (const a of root.querySelectorAll('a')) {
      if (!a.offsetParent) continue;
      a.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      if (!free(a)) out.push(`"${a.textContent.trim()}" can't be reached`);
    }
  }
  for (const el of root.querySelectorAll('p, button, span, div, b')) {
    if (!el.offsetParent || el.children.length) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible') out.push(`text spills out of ${el.className || el.tagName}`);
  }
  return [...new Set(out)];
};

const browsers = {};
const failures = [];
let checked = 0;
const queue = [...profiles];
async function worker() {
  for (let d = queue.shift(); d; d = queue.shift()) {
    const type = d.defaultBrowserType;
    browsers[type] ??= pw[type].launch();
    const browser = await browsers[type];
    const { name, defaultBrowserType, ...options } = d;
    const ctx = await browser.newContext(options);
    if (local) await relay(ctx, SITE, local);
    // Our record of every answer, answered here so the sweep writes none.
    await ctx.route(`${SITE}/api/consent`, (r) => r.fulfill({ status: 204 }));
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 140)));
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)));
    const problems = [];
    try {
      await page.goto(SITE + '/libido-test', { waitUntil: 'load' });
      await page.locator('.consent').waitFor({ state: 'visible', timeout: 20000 });
      problems.push(...(await page.evaluate(inspect, '.consent')).map((p) => `banner: ${p}`));
      if (OUT && SHOTS.has(name)) await page.screenshot({ path: `${OUT}/b-${name.replace(/\W+/g, '_')}.png` });
      const press = (what) => (d.hasTouch ? what.tap({ timeout: 10000 }) : what.click({ timeout: 10000 }));
      const menu = page.locator('.menu-btn');
      if (await menu.isVisible()) {
        await press(menu);
        problems.push(...(await page.evaluate(inspect, '#menu')).map((p) => `menu: ${p}`));
        await press(menu);
      }
      await press(page.getByRole('link', { name: 'Settings', exact: true }));
      await page.waitForURL(SITE + '/cookie-settings');
      problems.push(...(await page.evaluate(inspect, '.choices')).map((p) => `settings: ${p}`));
      if (OUT && SHOTS.has(name)) await page.screenshot({ path: `${OUT}/s-${name.replace(/\W+/g, '_')}.png` });
      await press(page.getByRole('button', { name: 'Reject optional' }));
      const consent = (await ctx.cookies()).find((c) => c.name === 'cookieyes-consent')?.value ?? '';
      if (!/consent:no,action:yes/.test(consent)) problems.push(`settings: "Reject optional" did not save the choice (${consent.slice(0, 60)})`);
    } catch (e) {
      problems.push(`could not answer: ${String(e.message).split('\n')[0].slice(0, 120)}`);
    }
    problems.push(...errors.map((e) => `console: ${e}`));
    checked++;
    if (problems.length) failures.push(`${name} ${d.viewport.width}x${d.viewport.height}: ${problems.slice(0, 6).join('; ')}`);
    await ctx.close();
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
for (const b of Object.values(browsers)) await (await b).close();
server?.close();
for (const f of failures) console.log('FAIL ' + f);
console.log(`\n${profiles.length} devices: ${checked} checked, ${failures.length} with problems`);
process.exit(failures.length ? 1 : 0);
