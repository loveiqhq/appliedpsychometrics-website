// Our cookie banner, and the switches on /cookie-settings. Before it, the site had CookieYes's.
// One question: may Google Analytics, PostHog and Microsoft Clarity run? analytics.js starts them after a
// yes, never before. The answer is kept for up to a year in the cookie cookieyes-consent, in CookieYes's name
// and format, plus `answers:yes` after a yes: we say that PostHog records the Libido test's answers, CookieYes
// didn't, so a yes to it is asked for once more. The test's pages (loveiq's app, on this same address) read
// and write the same cookie. That app's /api/consent keeps the record that proves the answer. PostHog has a
// yes of its own there, before the first question, so in the test and its report it runs after a no too.
{
  // What the visitor was asked, kept with every answer. A new one whenever the words or the choices change.
  const VERSION = '2026-12-27.2.ap-site';
  const SECURE = location.protocol === 'https:' ? '; Secure' : '';
  // What the tools keep on the device, and the Libido Blueprint's own analytics: the app's list
  // (loveiq's shared/consent/browser.ts).
  const KEPT = /^(_ga(_|$)|_cl[cst]k$|ph_|(__Host-|__)liq_vid$|loveiq-((survey-)?utm|landing)$)/;

  const stored = () => {
    try {
      return decodeURIComponent(document.cookie.match(/(?:^|; )cookieyes-consent=([^;]*)/)?.[1] ?? '');
    } catch {
      return ''; // broken by hand: ask again
    }
  };
  const says = (field) => stored().split(',').includes(`${field}:yes`);
  const allowed = () => says('analytics') && says('answers');
  const answered = () => says('action') && allowed() === says('analytics');
  window.liqConsent = { analytics: allowed };

  const banner = document.createElement('div');
  banner.className = 'consent';
  banner.setAttribute('role', 'region');
  banner.setAttribute('aria-label', 'Cookie choices');
  banner.innerHTML = `<div class="consent-in">
<div><p class="consent-ask">Can we use cookies?</p><p>With your yes, Google Analytics, PostHog and Microsoft Clarity show us how people use this site. PostHog also records the answers you tap, even about your sex life and mood, with your email address. Our libido test asks for that itself, so a no here doesn’t stop it. See <a href="/cookie-settings">Settings</a> or our <a href="/privacy#cookies">Privacy policy</a>.</p></div>
<div class="consent-acts"><button type="button" data-consent="accept_all">Accept all</button><button type="button" data-consent="reject_all">Reject all</button></div>
</div>`;

  const box = document.querySelector('.choices [name="analytics"]');
  const line = document.querySelector('.choices [role="status"]');
  box?.addEventListener('change', () => (line.textContent = 'Not saved yet.'));
  let seen;
  const show = () => {
    seen = stored();
    if (answered()) banner.remove();
    if (!box) return;
    box.checked = allowed();
    line.textContent = answered()
      ? `Saved: analytics is ${box.checked ? 'on' : 'off'}.`
      : 'You haven’t chosen yet, so analytics is off.';
  };

  const clear = () => {
    for (const name of document.cookie.split('; ').map((c) => c.split('=')[0]))
      if (KEPT.test(name))
        for (const domain of ['', `; domain=.${location.hostname}`]) document.cookie = `${name}=; max-age=0; path=/${SECURE}${domain}`;
    try {
      for (const store of [localStorage, sessionStorage]) for (const key of Object.keys(store)) if (KEPT.test(key)) store.removeItem(key);
    } catch {
      // Storage blocked: nothing was kept there.
    }
  };

  const save = (choice, analytics) => {
    const id = stored().match(/(?:^|,)consentid:([\w+/-]{16,64})(?:,|$)/)?.[1] ?? btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
    const yes = analytics ? 'yes' : 'no';
    document.cookie = `cookieyes-consent=consentid:${id},consent:${yes},action:yes,necessary:yes,functional:no,analytics:${yes},performance:no,advertisement:no,other:no${analytics ? ',answers:yes' : ''}; max-age=31536000; path=/; SameSite=Strict${SECURE}`;
    banner.remove();
    if (!analytics) clear();
    show();
    // No record of an answer the browser didn't keep (the tools never start there), nor of the team's own
    // checks (the probe cookie).
    if (answered() && !document.cookie.includes('loveiq_probe=1')) {
      fetch('/api/consent', {
        method: 'POST',
        keepalive: true, // a withdrawal reloads the page
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ consentId: id, choice, functional: false, analytics, advertisement: false, version: VERSION, path: `/${location.pathname.split('/')[1]}` }),
      }).catch(() => {});
    }
    dispatchEvent(new Event('liq:consent-change'));
  };
  document.addEventListener('click', (e) => {
    const choice = e.target.closest('[data-consent]')?.dataset.consent;
    // Once for a double click.
    if (choice && e.detail < 2) save(choice, choice === 'custom' ? box.checked : choice === 'accept_all');
  });

  // Where cookies are blocked the tools can't start, and every page would ask again.
  if (!box && !answered() && navigator.cookieEnabled) document.body.prepend(banner);
  // The banner's height: room at the page's end (site.css), so it hides nothing for good. 0 once it is gone.
  new ResizeObserver(() => document.documentElement.style.setProperty('--consent-h', `${banner.offsetHeight}px`)).observe(banner);
  show();
  // An answer given elsewhere: in another tab or window, or in the settings before coming back here. The
  // browser says so at once; one that can't (without cookieStore) when the visitor is next in this page.
  const recheck = () => {
    if (stored() === seen) return;
    show();
    dispatchEvent(new Event('liq:consent-change'));
  };
  window.cookieStore?.addEventListener('change', recheck);
  for (const type of ['pageshow', 'visibilitychange', 'focus']) window.addEventListener(type, recheck);
  // At every start without a yes: a tool still running at a withdrawal may write once more as its page goes.
  if (!allowed()) clear();
}
