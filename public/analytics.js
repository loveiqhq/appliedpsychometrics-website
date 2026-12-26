// Google Analytics 4, PostHog and Microsoft Clarity, started only once the visitor has accepted
// analytics (consent.js), just now or on an earlier visit. Withdrawing it reloads the page without them.
(function (w, d) {
  var started = false;
  // Only on the live site: a visit to a copy of it (staging, a laptop) isn't a visitor's.
  function allowed() {
    return w.location.hostname === 'appliedpsychometrics.org' && !!w.liqConsent && w.liqConsent.analytics();
  }

  function start() {
    started = true;
    // A yes taken back ends what the tools record, down to the last event as the page goes: Google asks this
    // switch and PostHog asks before_send for every event. Clarity asks nothing: check() stops it. What they
    // recorded before may still be on its way.
    Object.defineProperty(w, 'ga-disable-G-9WSTCKKBYQ', {
      get: function () {
        return !allowed();
      },
    });
    w.dataLayer = w.dataLayer || [];
    w.gtag = function () {
      w.dataLayer.push(arguments);
    };
    // Runs only with consent to analytics, and the site has no ads: say so before anything else.
    w.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    w.gtag('js', new Date());
    w.gtag('config', 'G-9WSTCKKBYQ', { allow_google_signals: false, allow_ad_personalization_signals: false });
    load('https://www.googletagmanager.com/gtag/js?id=G-9WSTCKKBYQ');
    // PostHog EU, set up as on LoveIQ. It talks to PostHog directly because LoveIQ's
    // same-domain relay needs Next.js: here Vercel's trailing-slash redirect would bounce
    // every capture request, which ends in a slash.
    load('https://eu-assets.i.posthog.com/static/array.js', function () {
      w.posthog.init('phc_ogCDyxQnZsX2zGg57oNSJCBSuXAbzauJvrFCkqoDPBgJ', {
        api_host: 'https://eu.i.posthog.com',
        defaults: '2026-01-30',
        capture_exceptions: true,
        disable_surveys: true,
        // The site has no subdomains; without this PostHog probes for its cookie domain by
        // setting a cookie on .org, which Firefox rejects with a console error.
        cross_subdomain_cookie: false,
        before_send: function (event) {
          return allowed() ? event : null;
        },
      });
    });
    // Microsoft Clarity, for recordings and heatmaps. Without a consent signal it keeps no cookie, so
    // every page is a visit of its own; the site has no ads, so advertising stays denied and Clarity
    // shares nothing with Microsoft Ads.
    w.clarity =
      w.clarity ||
      function () {
        (w.clarity.q = w.clarity.q || []).push(arguments);
      };
    w.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
    load('https://www.clarity.ms/tag/ysm6zkc9yr');
  }

  function load(src, onload) {
    var s = d.createElement('script');
    s.async = true;
    s.src = src;
    if (onload) s.onload = onload;
    d.head.appendChild(s);
  }

  function check() {
    if (allowed() && !started) start();
    else if (!allowed() && started) {
      w.clarity('stop');
      w.location.reload();
    }
  }

  check();
  // An answer, on this page or anywhere else on the site (consent.js).
  w.addEventListener('liq:consent-change', check);
})(window, document);
