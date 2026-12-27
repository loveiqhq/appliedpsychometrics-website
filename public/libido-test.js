// The Libido test's landing page, its methodology page, the challenge pages and the glossary. Without this
// script they work too: they only lose the campaign's tags, the button's second label, the motion, the mark
// on the list at the side and the glossary's search.
{
  // The visit's campaign tags go along to the test. A visit without a source names the site that sent it:
  // coming from here, the test would only see this one. A challenge or glossary page adds its own name as
  // the campaign, so AP-Analytics shows which of them brings people.
  let tags = location.search;
  const from = new URL(document.referrer || location.href).hostname.replace(/^www\./, '');
  if (from !== location.hostname && !/[?&](utm_source|gclid|gbraid|wbraid)=/.test(tags)) {
    tags += `${tags ? '&' : '?'}utm_source=${encodeURIComponent(from)}&utm_medium=referral`;
    if (/^\/(challenges|glossary)\b/.test(location.pathname)) tags += `&utm_campaign=${location.pathname.slice(1).replace('/', '.')}`;
  }
  const start = document.querySelectorAll('a[href="/libido-blueprint"]');
  for (const a of start) {
    a.search = tags;
    a.addEventListener('click', () => {
      window.gtag?.('event', 'libido_test_click', { place: a.dataset.phCaptureAttributePlace });
    });
  }

  // The sample question. Which dot someone picks says something about their sex life, so only PostHog gets
  // it, as it gets the test's own answers: by name, below. The question is masked for Clarity, and whatever
  // happens on it, bar its button, ends here: Clarity and GA4 would send where a tap, the pointer or a
  // scroll was, and listen after us. These are the events they and PostHog listen for (25 Dec 2026).
  const seen =
    'click auxclick dblclick contextmenu mousedown mouseup mousemove mouseout wheel pointerdown pointerup pointermove pointercancel touchstart touchmove touchend touchcancel dragstart drag focus blur keydown input change copy cut';
  for (const type of seen.split(' ')) {
    window.addEventListener(
      type,
      (e) => {
        if (!(e.target instanceof Element) || !e.target.closest('.try') || e.target.closest('.cta')) return;
        e.stopImmediatePropagation();
        if (type !== 'change') return;
        document.querySelector('.try .cta span').textContent = 'Continue free test';
        const ph = window.posthog;
        // After the test PostHog knows this browser by its reader's email, and this may be their partner.
        if (ph?.get_property('$user_state') === 'identified') {
          ph.reset();
          ph.register({ deploy_env: 'production' }); // as in analytics.js: a reset drops it
        }
        ph?.capture('libido_test_sample', { value: [...document.querySelectorAll('.try input')].indexOf(e.target) + 1 });
      },
      { capture: true, passive: true }
    );
  }

  // The sample report scrolls by itself; a press holds it.
  const hold = document.querySelector('.hold');
  hold?.addEventListener('click', () => {
    hold.setAttribute('aria-pressed', String(hold.closest('.shot').classList.toggle('held')));
  });

  // On a phone the pattern cards are a row to swipe through, so the keyboard needs a way in.
  const cards = document.querySelector('.pain ul');
  if (cards && 'ResizeObserver' in window) {
    new ResizeObserver(() => {
      if (cards.scrollWidth > cards.clientWidth) cards.setAttribute('tabindex', '0');
      else cards.removeAttribute('tabindex');
    }).observe(cards);
  }

  // The glossary's search: only the terms with these words stay, or those people say instead of them.
  document.querySelector('.find input')?.addEventListener('input', (e) => {
    const words = e.target.value.trim().toLowerCase();
    let left = 0;
    for (const term of document.querySelectorAll('.letters li')) {
      term.hidden = !`${term.textContent} ${term.dataset.also ?? ''}`.toLowerCase().includes(words);
      if (!term.hidden) left++;
    }
    document.querySelector('.letters p').textContent = left ? '' : 'No term has these words.';
  });

  // The methodology page's list at the side marks the section being read.
  const toc = [...document.querySelectorAll('.toc a')];
  const mark = () => {
    const read = toc.filter((a) => document.querySelector(a.hash).getBoundingClientRect().top < 120);
    const rest = toc.slice(read.length);
    // On a very tall screen the last sections never reach the top: at the page's end the one in the address counts.
    const end = window.scrollY + window.innerHeight > document.documentElement.scrollHeight - 2;
    const now = (end && (rest.find((a) => a.hash === location.hash) || rest[rest.length - 1])) || read[read.length - 1] || toc[0];
    for (const a of toc) {
      if (a === now) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }
  };
  if (toc.length) for (const type of ['scroll', 'hashchange']) window.addEventListener(type, mark, { passive: true });

  // Motion, as on the board: a block plays once enough of it is on screen, and starts again after it
  // has been out of sight. The styles do the rest, and only where motion is welcome.
  if ('IntersectionObserver' in window) {
    const threshold = Array.from({ length: 13 }, (_, i) => i / 20);
    document.documentElement.classList.add('rv');
    for (const el of document.querySelectorAll('[data-play]')) {
      new IntersectionObserver(
        (entries) => {
          const e = entries[entries.length - 1];
          // A short screen may never hold that share of a tall block: most of the screen will do.
          const enough = e.intersectionRatio >= Number(el.dataset.play);
          if (enough || e.intersectionRect.height > e.rootBounds.height * 0.6) el.classList.add('on');
        },
        { threshold, rootMargin: '0px 0px -15% 0px' }
      ).observe(el);
      new IntersectionObserver((entries) => {
        if (!entries[entries.length - 1].isIntersecting) el.classList.remove('on');
      }).observe(el);
    }
  }
}
