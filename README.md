# appliedpsychometrics.org

The company website of Applied Psychometrics UG (haftungsbeschränkt). Plain static HTML and CSS
with no build step, hosted on AWS since 6 December 2026 (S3 behind CloudFront, defined in loveiq's
`infra/lib/sites-stack.ts`; Vercel before). Every push to `main` goes live through
`.github/workflows/deploy.yml`. A push to `staging` goes to staging.appliedpsychometrics.org instead,
a copy to look at first: search engines are asked to stay away from it, and nothing there counts in
analytics. A folder named `review-…` there holds drafts, put there by hand: a deploy leaves it alone.
Other branches get no preview.

## Where the design comes from

It is built from the Claude Design canvas
[Website / Homepage / Draft](https://claude.ai/artifact/CxrwG2tPMhmK7Z6aSUXhHP) (Marcus), canvas
version `1797674105-4644` (19 Dec 2026). Copies of its boards are in `design/`:

- `Main-3vl0.dc.html`, the homepage at 1440px, and `Mobile.dc.html`, the homepage at 390px. Both
  import `Hero.dc.html`, the hero.
- `Legal-*.dc.html`, six of the eight boards on the canvas's Legal page. Its Privacy and Cookies
  boards are not copied: they describe the LoveIQ product, not this site (see below).

At 1440px the homepage matches the desktop board section by section, and at 390px the phone
board, apart from the differences below. Widths in between get an adapted layout: the header
folds into a menu at 900px and narrower, where the steps and the chart also switch to their
phone versions; the rest of the phone layout starts at 720px.

A later change to the canvas does not reach the site by itself: copy it into `public/` by hand
and run the check below.

### Deliberate differences from the canvas

- Links without a clear destination are left out, per Marcus (18 Dec 2026): "Sign up" and the
  phone's "See all". So is the Features section and its menu item: the boards import a
  `FeaturesV2` board that no longer exists on the canvas.
- "Read the manifesto" and the menu's "Manifesto" open `/manifesto` instead of scrolling to the
  section (sync of 21 Dec 2026). That page is Marcus Börner and Mark Oldenburg's paper "Mitigating
  scarcity in mental healing" in the legal pages' layout, word for word apart from what was written
  for the team: its open questions before publishing and its notes on which references had been
  checked are left out, "What we should not say" reads "What we do not claim", and the references
  form one alphabetical list. Its tables scroll sideways on phones.
- "Get notified" and "Get in touch" open an email to hello@loveiq.org with the subject filled in.
  The site has no form backend, and its Content-Security-Policy allows no form posts.
- The hero video (`public/video/hero-woman.mp4`) is the canvas's 780 KB copy of the clip, the
  one its Hero board's variants f and g play (720×1280, 10 seconds, no sound), not the board's
  6.7 MB `assets/hero-woman.mp4`: Claude's tools can't export a file over 4 MB. It loads after the
  page and fades in over the still once it plays. With reduced motion, Save-Data or a browser
  without H.264 it is never fetched and the still stays, as it does without JavaScript. The
  Content-Security-Policy allows it with `media-src 'self'`, live on CloudFront since 23 Dec 2026.
- "Coming soon" is in sentence case, like every eyebrow (Mark, 14 Dec 2026).
- Each element has one entrance (the boards stack a fade-up and a fly-in), and entrances start
  when they scroll into view, through the reveal script that was already in the page. The offer
  card slides in from the right.
- The chart scales with its column. At 900px and narrower it switches to the phone board's chart.
- Violet text on the light grey background uses the darker violet `#561dbd`: the boards' `#795fc8`
  reaches 4.4:1 there, under the 4.5:1 WCAG AA asks for. This applies to "Supported by AI", "Get
  notified", the offer's "+" and the current page in the legal footer.
- On phones, buttons keep their natural width, as the phone board renders them (its full-width
  rule reaches the components' wrappers, not the buttons).
- The phone menu opens as a panel below the header; the boards don't show an open menu.
- On desktop the challenge cards are all the same height (on the board the active cards are 2px
  taller than the coming-soon ones).
- The privacy policy keeps the text that was live before this redesign, in the new layout: the
  canvas's Privacy and Cookies boards describe the LoveIQ product (accounts, Mira, Stripe, Google
  Ads), not this site, and leave out the cookies it sets. The cookie policy page waits for a
  corrected text; until then the cookie details are in the privacy policy's section 2
  (`/privacy#cookies`), and the footer links to seven pages.
- The cookie settings page has one button that opens CookieYes's own preferences window instead
  of the board's switches: CookieYes keeps the consent record, and the board's Advertising switch
  has nothing to switch on this site.
- On phones, CookieYes's round button for changing the choice sits above the homepage's sticky
  "Find your challenge" bar instead of covering it.
- The favicons and the social card (`og.jpg`) are new, made from the logo and the hero for this
  release: the canvas has neither.
- Fonts are served from this domain instead of Google Fonts, so no visitor data goes to Google.
- Links to loveiq.org carry `utm_source=appliedpsychometrics.org` so LoveIQ's funnel counts
  these visitors as coming from here rather than as "Direct".

### The Libido test's pages

`/libido-test` is built from the landing page board in Sanjin's Master File for the Libido Blueprint
(24 Dec 2026). At 1440px every section has the board's position and size; the narrower layouts
follow LoveIQ's live version of the same design. Its buttons open the test itself at
`/libido-blueprint`, which LoveIQ's app will answer on this domain. Until then the page stays
`noindex`, out of the sitemap and linked from nowhere. The board isn't copied to `design/`, because
some of its claims don't hold for the test. The differences:

- Those claims are reworded to what the test does: 74 to 80 questions, up to four reasons, no reason
  named before the full report, what happens to the answers, "Partly" to "Is it anonymous?", seven
  days' pause. The live counter ("75 people are taking the test right now") is left out.
- The film card shows its still without a play button until there is a film for this company.
- The report preview is a picture of the test's own report for an example person. It scrolls by
  itself, as on the board, and a press holds it still.
- The struck-out lines keep a grey that is dark enough to read (the board fades them to 2.9:1).
- The header stays in view at every width and folds into the menu at 900px and narrower.
- The sample question is a warm-up. Its pick is neither stored nor sent, and `libido-test.js` keeps
  every event on it from Google Analytics, PostHog and Clarity.

`robots.txt` keeps crawlers out of `/libido-blueprint/`, where a report's link is its reader's only
key. Google and Bing may open those pages to read their `noindex`.

`/libido-test/methodology` ("How the Libido Blueprint works") is built from the methodology board in
the same file, again with every section in the board's place at 1440px. It is `noindex` and out of the
sitemap like the landing page, which links to it from its questions. Its differences:

- Seven sentences are reworded where the board said more than a study or the test does, for example
  "34% of the sexually active women", which is what the cited paper counts.
- The header is the landing page's. The board's search field, Challenges, Assessments and Log in
  don't exist here, and the footer leaves out Science.
- "At a glance" and "On this page" are in sentence case, and the smallest greys are dark enough to read.
- The list at the side also marks the section being read. At 900px and narrower it stands above the
  text, and on phones each table row becomes a block of its own.

### The challenge pages and the glossary

`/challenges/…`, `/glossary` and `/glossary/…` are written from Sanjin's Google Sheet, the Challenge
Library, by `tools/library.mjs`. Download each tab as CSV (File > Download > Comma-separated values)
into one folder, then:

```bash
cd tools
node library.mjs <folder>
```

Each row with "Own page" becomes a challenge page, each term with a one-line definition a glossary
page. The run stops at an ID the sheet doesn't have. A term page shows more once the Glossary tab has
these columns: Category, Sensitivity, Meaning, Examples, Myths, Realities, Related term IDs, Tags.

**The pages aren't in the repo yet.** Their texts are drafts under review and this repo is public, so
`.gitignore` leaves them out. Once they are approved:

1. Take the three lines out of `.gitignore` and run the script with the approved sheet.
2. Take out `noindex` as for the methodology page, whose head they share, and add them to `sitemap.xml`.
3. Link the homepage's challenge cards to them, and the menu's Glossary to `/glossary`.

The design is the Master File's challenge and glossary term boards, matched at their two sizes, 1280px
and 390px. The differences:

- The header and footer are this site's.
- The parts that don't exist yet are left out: the expert and the university, the three ways to get
  support, the video, the community and the newsletter.
- "Where these numbers come from" names the source of every number.
- "View the full glossary" opens `/glossary`, a page the boards don't draw.

## Editing

- The pages are `public/index.html`, `manifesto.html`, the seven legal pages (`privacy.html`,
  `cookie-settings.html`, `imprint.html`, `terms.html`, `terms-of-use.html`,
  `subscription-terms.html`, `disclaimer.html`), `libido-test.html`, `libido-test/methodology.html`
  and `404.html`. The manifesto, the legal pages and the 404 page share one header and footer,
  repeated in each.
- `public/home.js` opens and closes the phone menu.
- The Libido test's two pages add their own `libido-test.css` and `libido-test.js` to the shared
  files, and the methodology page `libido-test/methodology.css` on top. The challenge pages and the
  glossary add `library.css` to those; change their HTML in `tools/library.mjs`.
- All styles are in `public/site.css`: the canvas's tokens and design-system components first,
  then the sections at 1440px, then the narrower layouts (900px and 720px) and the cookie
  banner's overrides.
- The small script in the `<head>` of `index.html` is allowed by its hash in the
  Content-Security-Policy. It is kept in `vercel.json`, and CloudFront serves the copy in loveiq's
  `infra/lib/sites-stack.ts`: change both (the deploy fails while they differ). If you change the
  script, update the hash; the check prints the right value. A stale hash does not break the page: the animations just all play at
  load.

## Analytics and consent

Google Analytics 4 (`G-9WSTCKKBYQ`, a property in LoveIQ's GA account), PostHog (its own
project in LoveIQ's EU organisation) and Microsoft Clarity (project `ysm6zkc9yr` in LoveIQ's
Clarity account) run only after a visitor accepts analytics cookies in the CookieYes banner (a
site in LoveIQ's CookieYes account). Before that the site loads none of them and stores only the
`cookieyes-consent` cookie.

- `public/analytics.js` loads on every page and waits for CookieYes's `cookieyes_banner_load` and
  `cookieyes_consent_update` events. It starts both tools once `getCkyConsent()` reports analytics
  as accepted, and reloads the page if that consent is withdrawn. Clarity is told the choice with
  `consentv2` (analytics granted, ads denied); without that signal it treats visitors from the
  EU, UK and Switzerland as not consenting and keeps no cookie, so every page is a visit of its
  own. The Clarity project's Settings → Setup → Cookies switch is OFF, so the signal also governs
  visitors from everywhere else. CookieYes's own script blocking
  (`type="text/plain"` with `data-cookieyes`) is not used: it only handles tags added after
  CookieYes has loaded, so on a static page consent given on an earlier visit never switched them
  on.
- The start buttons on the Libido test's pages send Google Analytics one named event,
  `libido_test_click`, with the button's `place`. PostHog records the same clicks by itself, with the
  same `place`. The buttons' links also carry the visit's campaign tags to the test or, without a
  source, the name of the site that sent it: AP-Analytics counts the test's visits by them.
- PostHog talks to `eu.i.posthog.com` directly. LoveIQ sends it through its own domain, but here
  the site's trailing-slash redirect would bounce every capture request, which ends in a slash.
- Their hosts are in the Content-Security-Policy (`vercel.json` and `sites-stack.ts`; Clarity: `*.clarity.ms`). That includes `www.google.com`,
  which GA4 calls even with Google signals and ad storage off.
- The banner's colours and type are overridden at the end of `site.css`. Its wording and the
  cookie list behind the "Customise" switches (`_ga`, `_ga_9WSTCKKBYQ`, PostHog's `ph_…` cookie
  and Clarity's `_clck` and `_clsk` under Analytics, `cookieyes-consent` under Necessary, added by hand because the scanner
  never consents) are edited in the CookieYes dashboard. A category without cookies shows no switch.
- The CookieYes site is on the Free plan: 5,000 banner loads a month. Each load is reported to
  `log.cookieyes.com/api/v1/log`, and each choice to `/api/v1/consent` (its consent log).
- The privacy page describes all of this, including the cookie names, so keep it in step.

## Checking

```bash
cd tools
npm install
npx playwright install chromium webkit firefox
node check.mjs                                   # local copy of public/
node check.mjs https://appliedpsychometrics.org  # the live site
```

It checks the layout at 20 widths from 320px to 2560px in Chromium, WebKit (Safari) and
Firefox, the animations (including reduced motion and no JavaScript), accessibility with axe
(WCAG 2.2 AA), the 404 page, the Libido test's sample question and list of sections, the glossary's
search, and that every local link and asset exists. Those checks, and `devices.mjs`, replace the cookie banner with an empty
script so that it does not cover the page.

`node banner.mjs [url]` opens the real cookie banner and its preferences window on the same 211
device profiles, after each has slid in. Every button is scrolled into view and must then be on
screen, at least 24px and clear of its neighbours. On screens 375px wide and narrower it also taps
"Reject all" inside the window and checks the choice was saved. CI runs it on every push.

The consent checks use the real banner on the real domain; a local run serves `public/` under
`https://appliedpsychometrics.org`. They check the banner with axe and at phone width, that
nothing loads before a choice or on the staging copy, and that GA4 and PostHog send after "Accept
all" and on the next page. They also check that withdrawing consent stops both, and that nothing
loads after "Reject all". Data requests are aborted, so a check never records a visit. PostHog ignores automated
browsers, so the check tells the page it is not one. Both scripts answer `log.cookieyes.com`
themselves, so a run uses none of the monthly banner loads and adds nothing to the consent log.

`node devices.mjs [url]` loads the homepage, the Libido test's two pages, the manifesto, the
imprint, the privacy page, the cookie settings page and the 404 page on every phone, tablet and
foldable profile Playwright has, in portrait and landscape, plus ten desktop sizes and a 280px folded
phone (211 profiles, 1,688 page loads). Both scripts also open one challenge page, one term and the
glossary, once those have been written. Each runs in its own engine with touch and pixel density
emulated, and the run fails on horizontal scrolling, content escaping the screen, text wider
than its box, overlapping text, or crowded tap targets under 24px.

`node --test` checks `library.mjs` with a made-up sheet.

GitHub runs all of these on every push to `main` and on every pull request (`.github/workflows/check.yml`).
Every morning it also checks the live site: https, the certificate, the www and http redirects
and the full check in Chromium (`.github/workflows/live.yml`). A failure emails the workflow's owner.

Each push to `main` also posts its commits, with their "For Marcus" line, to #commits-prod-staging in
Slack (`.github/workflows/slack-commits.yml`, LoveIQ's file with one addition). GitHub cannot copy
LoveIQ's webhook secret, so this repo posts as LoveIQ's `loveiq_journey` bot instead. The bot's
token is the repository secret `SLACK_BOT_TOKEN`, and it can only post messages. A
`SLACK_COMMITS_WEBHOOK_URL` secret, if one is ever added, takes over from the bot.

## Domain

The domain is registered at united-domains (Marcus's account), and its DNS is managed there:
an ALIAS for the domain itself and a CNAME from `www`, both to the CloudFront distribution
`d3006vhudft26j.cloudfront.net` (since 6 Dec 2026). Amazon's certificate renews itself through the
two `_…acm-validations.aws` CNAMEs, which must stay. The domain
is not used for email, and says so: its TXT record `v=spf1 -all` and a `_dmarc` TXT record
`v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s` tell mail servers to refuse anything sent in
its name. A `google-site-verification` TXT record proves ownership to Google Search Console, which
has the sitemap. On united-domains a TXT record's host goes in the "Subdomain / Hostname" box: a
`_dmarc` record left with that box empty lands on the domain itself, where nothing reads it.

## Fonts

Lora (© The Lora Project Authors) and Manrope (© The Manrope Project Authors), both under the SIL
Open Font License 1.1: the variable font files from the canvas's design system.
