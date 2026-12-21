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
