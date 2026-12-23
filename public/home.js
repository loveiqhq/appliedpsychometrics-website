// The header's menu button opens and closes the main nav on narrow screens (site.css shows it
// below 901px, and only once the inline script has marked the page as running JavaScript).
{
  const button = document.querySelector('.menu-btn');
  const header = button.closest('.top');
  const set = (open) => {
    header.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  button.addEventListener('click', () => set(!header.classList.contains('open')));
  document.getElementById('menu').addEventListener('click', (e) => e.target.closest('a') && set(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && header.classList.contains('open')) {
      set(false);
      button.focus();
    }
  });
}

// The hero's video (the canvas's Hero board, variant e) loads once the page has, and fades in over
// the still when it plays. It is never fetched with reduced motion, Save-Data or a browser without
// H.264: the still stays, as it does without JavaScript.
{
  const video = document.querySelector('.hero-video');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  if (video && !calm && video.canPlayType('video/mp4; codecs="avc1.64001F"')) {
    video.addEventListener('playing', () => video.classList.add('on'), { once: true });
    addEventListener('load', () => {
      video.autoplay = true;
      video.src = video.dataset.src;
    }, { once: true });
  }
}
