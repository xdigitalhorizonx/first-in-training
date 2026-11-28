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

  // Floating message button: step aside over the hero (pages opt in with [data-fab-hide]), the final CTA and the footer
  const fab = document.querySelector('.fab');
  const hideOver = document.querySelectorAll('[data-fab-hide], .site-footer');
  if (fab && hideOver.length && 'IntersectionObserver' in window) {
    const over = new Set();
    const fio = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? over.add(e.target) : over.delete(e.target)));
      document.body.classList.toggle('fab-off', over.size > 0);
    }, { threshold: 0 });
    hideOver.forEach((el) => fio.observe(el));
  }
  // On phones it also tucks away while you scroll down to read, and comes back when you scroll up
  if (fab) {
    const small = matchMedia('(max-width: 767px)');
    let lastY = scrollY, ticking = false;
    addEventListener('scroll', () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        const y = scrollY, d = y - lastY;
        if (Math.abs(d) > 6) { document.body.classList.toggle('fab-tuck', small.matches && d > 0 && y > 200); lastY = y; }
        ticking = false;
      });
    }, { passive: true });
  }

  drill();
}

/* Easter egg: "Drop and give me 20."
   LVFR's hiring test asks for 20 hand-release push-ups (the academy wants 30). Type "pushup", enter the
   Konami code, or press the footer's "Drop and give me 20" and the whole site knocks out 20 reps with you. */
function drill() {
  const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  const hud = document.querySelector('[data-drill]');
  if (!hud) return;
  const n = hud.querySelector('[data-drill-n]');
  const bar = hud.querySelector('[data-drill-bar]');
  const msg = hud.querySelector('[data-drill-msg]');
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let k = 0, typed = '', timer = 0;
  const stop = () => { clearInterval(timer); root.classList.remove('drill'); hud.classList.remove('show'); };
  const start = () => {
    stop();
    let rep = 0;
    n.textContent = '0'; bar.style.transform = 'scaleX(0)';
    msg.textContent = 'Drop and give me 20. Chest to the deck, hands off every rep.';
    void root.offsetWidth;
    hud.classList.add('show');
    if (!reduced) root.classList.add('drill');
    timer = setInterval(() => {
      rep += 1;
      n.textContent = String(rep);
      bar.style.transform = `scaleX(${rep / 20})`;
      if (rep >= 20) {
        clearInterval(timer);
        root.classList.remove('drill');
        msg.textContent = 'That is LVFR\'s hiring standard. The academy wants 30 on day one.';
      }
    }, reduced ? 90 : 620);
  };
  hud.querySelector('[data-drill-off]')?.addEventListener('click', stop);
  document.querySelectorAll('[data-drill-go]').forEach((b) => b.addEventListener('click', start));
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.key === 'Escape') stop();
    k = e.key === seq[k] ? k + 1 : (e.key === seq[0] ? 1 : 0);
    typed = (typed + (e.key.length === 1 ? e.key.toLowerCase() : '')).slice(-6);
    if (k === seq.length || typed === 'pushup') { k = 0; typed = ''; start(); }
  });
  console.log('%cF.I.T. field note %c LVFR wants 20 hand-release push-ups. Type "pushup" anywhere on the site and knock them out with us.', 'background:#2f3a2a;color:#ff6a13;padding:4px 8px;font-weight:700', 'color:#2f3a2a');
}
