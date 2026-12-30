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
- The cookie settings page follows its board, without the Advertising switch: it has nothing to
  switch on this site. The texts beside the switches and below them say what holds here, not the
  board's words. Two things are added: a line that says what is saved, and a ring around the switch
  while it is off (the board's grey alone is too faint to find it by).
- The cookie banner is not on the boards. It looks and reads like the one on the Libido
  Blueprint's pages, which share this address.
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

- Those claims are reworded to what the test does: a few extra questions besides the 65 to 71 behind
  the result (the test itself counts them all, 74 to 80), up to four reasons, no reason named before
  the full report, what happens to the answers, "Partly" to "Is it anonymous?", seven
  days' pause. The live counter ("75 people are taking the test right now") is left out.
- The film card shows its still without a play button until there is a film for this company.
- The report preview is a picture of the test's own report for an example person. It scrolls by
  itself, as on the board, and a press holds it still.
- The struck-out lines keep a grey that is dark enough to read (the board fades them to 2.9:1).
- The header stays in view at every width and folds into the menu at 900px and narrower.
- The sample question is a warm-up. After a yes its pick goes to PostHog, by name. `libido-test.js` keeps
  every other event on it from all three tools: Google Analytics and Clarity never learn the pick.

`robots.txt` keeps crawlers out of `/libido-blueprint/`, where a report's link is its reader's only
key. Google and Bing may open those pages to read their `noindex`.

`/libido-test/methodology` ("How the Libido Blueprint works") is built from the methodology board in
the same file, again with every section in the board's place at 1440px. It is `noindex` and out of the
sitemap like the landing page, which links to it from its questions. Its differences:

- Seven sentences are reworded where the board said more than a study or the test does, for example
  "34% of the sexually active women", which is what the cited paper counts.
- The sentence on emails says that everyone who takes the test gets the ones about their report (Eman and
  Mark, 30 December 2026). The board's "Marketing emails … stay off" no longer holds.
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

Mark approved their texts on 28 December 2026. They go live together with the Libido test:

1. Take out `noindex` as for the methodology page, whose head they share, and add them to `sitemap.xml`.
2. Link the homepage's challenge cards to them, and the menu's Glossary to `/glossary`.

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
  then the sections at 1440px, then the narrower layouts (900px and 720px), the cookie banner and
  the cookie settings.
- The small script in the `<head>` of `index.html` is allowed by its hash in the
  Content-Security-Policy. It is kept in `vercel.json`, and CloudFront serves the copy in loveiq's
  `infra/lib/sites-stack.ts`: change both (the deploy fails while they differ). If you change the
  script, update the hash; the check prints the right value. A stale hash does not break the page: the animations just all play at
  load.

## Analytics and consent

Google Analytics 4 (`G-9WSTCKKBYQ`, a property in LoveIQ's GA account), PostHog (its own
project, 289778, in LoveIQ's EU organisation) and Microsoft Clarity (project `ysm6zkc9yr` in LoveIQ's
Clarity account) run only after a visitor accepts analytics cookies in our cookie banner. Before
that the site loads none of them and stores nothing. (In the Libido test and its report PostHog runs after a
no too: the banner, the settings and the privacy page say so.) The pages about the Libido test (`/libido-test…`,
`/challenges/…`, `/glossary…`) send PostHog's part to LoveIQ's project, 244778, as the test itself
does: a visit from there to the report is one visitor and one recording.

- `public/consent.js` draws the banner until the visitor has answered, on every page but
  `/cookie-settings`, whose switches it runs. The answer is kept for up to a year (a browser may drop
  it sooner, and the banner asks again) in the cookie `cookieyes-consent`, in the format of
  CookieYes, whose banner this site had before, plus `answers:yes` or `answers:no`. An answer without it
  doesn't count and is asked for once more: CookieYes never said that PostHog records the Libido test's
  answers, after a no too. The Libido Blueprint's pages are loveiq's app on this same address; they
  read and write the same cookie, so change its format only in both. A browser that blocks cookies isn't
  asked: it couldn't keep the answer.
- Every answer is also sent to `/api/consent`, a route of that app, which keeps the record that
  proves it (`cookie_consent_log`: the cookie's random ID, the choice, the banner's version, the
  time, the country, the first part of the address, no IP address). A new wording or a new choice
  needs a new `VERSION` in `consent.js`. The team's own checks set the cookie `loveiq_probe=1` and
  leave no record.
- `public/analytics.js` starts the tools once `consent.js` says analytics is allowed, and only on the live
  address: a copy of the site (staging, `localhost`) counts no visits. When that is taken back, the tools
  record nothing more, every open page of `public/` reloads without them, and `consent.js` removes the
  cookies and entries they left. A browser without `cookieStore` (before Chrome 87, Safari 18.4 and
  Firefox 140) doesn't tell the other tabs: each follows once the visitor is back in it, and until then
  Clarity, which has no switch of its own, still runs there. Clarity is told the choice with
  `consentv2` (analytics granted, ads denied); without that signal it treats visitors from the
  EU, UK and Switzerland as not consenting and keeps no cookie, so every page is a visit of its
  own. The Clarity project's Settings → Setup → Cookies switch is OFF, so the signal also governs
  visitors from everywhere else.
- The start buttons on the Libido test's pages send Google Analytics one named event,
  `libido_test_click`, with the button's `place`. PostHog records the same clicks by itself, with the
  same `place`, and which dot of the sample question was picked (`libido_test_sample`), which Google and
  Clarity never get. In a browser where someone finished the test, that pick starts a new visitor. The
  buttons' links also carry the visit's campaign tags to the test or, without a source, the name of the
  site that sent it: AP-Analytics counts the test's visits by them.
- PostHog talks to `eu.i.posthog.com` directly. LoveIQ sends it through its own domain, but here
  the site's trailing-slash redirect would bounce every capture request, which ends in a slash.
- Their hosts are in the Content-Security-Policy (`vercel.json` and `sites-stack.ts`; Clarity:
  `*.clarity.ms`), with `www.google.com`, which GA4 calls even with Google signals and ad storage
  off. CookieYes's hosts are still there too: take them out of both once our banner is live.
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
search, and that every local link and asset exists. In those checks, and in `devices.mjs`, the
visitor has already answered the cookie banner, so that it does not cover the page.

`node banner.mjs [url]` answers the cookie banner on the same 211 device profiles: both answers must
be on screen from the start, and every other button and switch, in the banner and in the settings it
links to, once scrolled into view; each at least 24px and clear of its neighbours. The banner must
leave every link of the open menu free, and "Reject optional" must save the choice. CI runs it on
every push.

The consent checks run on the real domain; a local run serves `public/` under
`https://appliedpsychometrics.org`. They check the banner with axe and at phone width, that
nothing loads or is stored before a choice or on the staging copy, and that GA4, PostHog and Clarity send after "Accept
all" and on the next page. They also check that a withdrawal stops all three and removes what they
stored, that nothing loads after "Reject all", that every open tab follows an answer, that each is
recorded once as given, and that an answer given to CookieYes is asked for once more. Data requests are aborted, so a
check never records a visit. PostHog ignores automated browsers, so the check tells the page it is not one. Both scripts
answer `/api/consent` themselves, so a run adds nothing to our record.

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
