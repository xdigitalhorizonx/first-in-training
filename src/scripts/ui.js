export function initUI() {
  // Mobile nav
  const nav = document.querySelector('[data-nav]');
  const btn = document.querySelector('[data-menu]');
  const scrim = document.querySelector('[data-scrim]');
  const setNav = (open) => {
    if (!nav || !btn) return;
    nav.classList.toggle('open', open);
    scrim?.classList.toggle('show', open);
    btn.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) nav.querySelector('a')?.focus();
  };
  btn?.addEventListener('click', () => setNav(!nav.classList.contains('open')));
  scrim?.addEventListener('click', () => setNav(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setNav(false); });

  // Reveal on scroll
  const rv = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    rv.forEach((el) => io.observe(el));
  } else rv.forEach((el) => el.classList.add('in'));

  // FAQ: only one open at a time inside a group
  document.querySelectorAll('[data-faq] details').forEach((d) => d.addEventListener('toggle', () => {
    if (d.open) d.parentElement.querySelectorAll('details[open]').forEach((o) => o !== d && (o.open = false));
  }));

  // Message button: hidden while a [data-fab-wait] section (the home hero) is on screen.
  const wait = document.querySelector('[data-fab-wait]');
  if (wait && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => wait.toggleAttribute('data-fab-seen', !e.isIntersecting), { threshold: 0, rootMargin: '-25% 0px 0px 0px' }).observe(wait);
  } else wait?.setAttribute('data-fab-seen', '');
  // Display type is never broken mid-word, so a single long word (MEMBERSHIP, SHAMBURGER) that can't fit its
  // column at the wide display face gets stepped down until it does. A no-op where everything fits.
  const fitHeads = () => {
    document.querySelectorAll('h1, h2, h3').forEach((h) => {
      h.style.fontSize = '';
      for (let i = 0; i < 14 && h.scrollWidth > h.clientWidth + 1; i++) {
        h.style.fontSize = parseFloat(getComputedStyle(h).fontSize) * 0.94 + 'px';
      }
    });
  };
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(fitHeads);
  let fitT;
  addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fitHeads, 150); });
  // ...and while the final call-to-action or the footer is on screen, so it never covers their links.
  const offs = [...document.querySelectorAll('[data-fab-off], .site-footer')];
  if (offs.length && 'IntersectionObserver' in window) {
    const seen = new Set();
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
      document.documentElement.classList.toggle('fab-off', seen.size > 0);
    }, { threshold: 0 });
    offs.forEach((el) => io.observe(el));
  }
  // ...and whenever it would sit on top of running text (it comes back over photos and empty space).
  const fab = document.querySelector('.fab');
  if (fab && document.elementsFromPoint) {
    const TEXT = 'p, li, h1, h2, h3, h4, dd, dt, td, th, summary, label, figcaption, input, textarea, select, .btn, .link-arrow';
    let raf = 0;
    const check = () => {
      raf = 0;
      const b = fab.getBoundingClientRect();
      if (!b.width) return;
      // measure where it rests, not where its hide transition has moved it
      const dy = new DOMMatrixReadOnly(getComputedStyle(fab).transform === 'none' ? undefined : getComputedStyle(fab).transform).m42;
      const r = { left: b.left, right: b.right, top: b.top - dy, bottom: b.bottom - dy, width: b.width, height: b.height };
      const pts = [[r.left + 4, r.top + r.height / 2], [r.left + r.width / 2, r.top + 4], [r.right - 4, r.top + r.height / 2], [r.left + r.width / 2, r.bottom - 4], [r.left + r.width / 2, r.top + r.height / 2]];
      const covers = pts.some(([x, y]) => document.elementsFromPoint(x, y).some((el) => !fab.contains(el) && el.matches(TEXT) && !el.closest('.site-header, .smoke-card')));
      document.documentElement.classList.toggle('fab-cover', covers);
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(check); };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    queue();
  }

  smokeDrill();
}

/* Easter egg: the smoke drill. In a smoke-filled room you can't see your hand, so crews search
   with a light and by feel. Type "smoke" (or the Konami code) and the whole site fills with smoke;
   your pointer or finger becomes the light. "All clear" or Esc ends the drill. */
function smokeDrill() {
  const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let k = 0, typed = '';
  const root = document.documentElement;
  const fog = document.querySelector('.smoke');
  let raf = 0, px = innerWidth / 2, py = innerHeight * 0.45;
  const paint = () => { raf = 0; fog?.style.setProperty('--x', px + 'px'); fog?.style.setProperty('--y', py + 'px'); };
  const move = (e) => { const p = e.touches ? e.touches[0] : e; if (!p) return; px = p.clientX; py = p.clientY; if (!raf) raf = requestAnimationFrame(paint); };
  const toggle = (on) => {
    root.classList.toggle('smoking', on);
    fog?.style.setProperty('--r', Math.round(Math.max(110, Math.min(innerWidth, innerHeight) * 0.2)) + 'px');
    if (on) { addEventListener('pointermove', move, { passive: true }); addEventListener('touchmove', move, { passive: true }); paint(); document.querySelector('[data-smoke-off]')?.focus({ preventScroll: true }); }
    else { removeEventListener('pointermove', move); removeEventListener('touchmove', move); }
  };
  document.querySelector('[data-smoke-off]')?.addEventListener('click', () => toggle(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root.classList.contains('smoking')) { toggle(false); return; }
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    k = e.key === seq[k] ? k + 1 : (e.key === seq[0] ? 1 : 0);
    typed = (typed + (e.key.length === 1 ? e.key.toLowerCase() : '')).slice(-5);
    if (k === seq.length || typed === 'smoke') { k = 0; typed = ''; toggle(!root.classList.contains('smoking')); }
  });
  console.log('%c F.I.T. %c Crews search smoke-filled rooms by feel and by flashlight. Type "smoke" anywhere on the site to run the drill.', 'background:#f5b700;color:#0e0f11;padding:4px 8px;font-weight:700;font-style:italic', 'color:#4a525b');
}
