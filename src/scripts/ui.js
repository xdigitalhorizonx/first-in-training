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

  floatingButton();
  onTheClock();
}

/* The floating message button steps aside over heroes, the final CTA and the footer, and while a form field has focus. */
function floatingButton() {
  const fab = document.querySelector('.fab');
  if (!fab) return;
  const zones = [...document.querySelectorAll('.hx, .phero, .fn, .site-footer, [data-fab-away]')];
  const over = new Set();
  let typing = false;
  const sync = () => fab.classList.toggle('is-away', typing || over.size > 0);
  if ('IntersectionObserver' in window && zones.length) {
    let io;
    const watch = () => {
      io?.disconnect();
      // watch only the strip of viewport where the button sits
      io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? over.add(e.target) : over.delete(e.target))); sync(); }, { rootMargin: `-${Math.max(0, innerHeight - 110)}px 0px 0px 0px` });
      over.clear(); zones.forEach((z) => io.observe(z));
    };
    watch();
    let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(watch, 200); });
  }
  const isField = (el) => el && el.matches?.('input, textarea, select, [contenteditable="true"]');
  document.addEventListener('focusin', (e) => { typing = isField(e.target); sync(); });
  document.addEventListener('focusout', () => setTimeout(() => { typing = isField(document.activeElement); sync(); }, 0));

  // ...and whenever its footprint lands on a form control or a line of text, so it never covers content
  const hit = (q, r) => q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
  const range = document.createRange();
  // true only where actual glyphs (not just a block's box) or a form control sit under the button
  const covers = (el, r) => {
    if (fab.contains(el)) return false;
    if (el.matches('input, textarea, select, button, label, summary, .btn')) return true;
    return [...el.childNodes].some((n) => {
      if (n.nodeType !== 3 || !n.textContent.trim()) return false;
      range.selectNodeContents(n);
      return [...range.getClientRects()].some((q) => hit(q, r));
    });
  };
  let raf = 0;
  const probe = () => {
    raf = 0;
    const f = fab.getBoundingClientRect(), pad = 8;
    const r = { left: f.left - pad, right: f.right + pad, top: f.top - pad, bottom: f.bottom + pad };
    const seen = new Set();
    const xs = [r.left, (r.left + r.right) / 2, r.right - 1], ys = [r.top, (r.top + r.bottom) / 2, r.bottom - 1];
    const blocked = xs.some((x) => ys.some((y) => document.elementsFromPoint(x, y).some((el) => !seen.has(el) && (seen.add(el), covers(el, r)))));
    fab.classList.toggle('is-covering', blocked);
  };
  const queue = () => { if (!raf) raf = requestAnimationFrame(probe); };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  // content that animates in after the last scroll (reveals, pinned rail) can slide under the button
  document.addEventListener('transitionend', queue, true);
  document.addEventListener('animationend', queue, true);
  setInterval(queue, 400);
  queue();
}

/* Easter egg: "On the clock". LVFR's sprint-drag-carry has to be done in 2:00 to get hired and 1:50 in the academy.
   Type "sdc" (or the Konami code, or tap the logo 5 times) and the site becomes the course: reach the footer in time. */
function onTheClock() {
  const box = document.querySelector('[data-clock]');
  if (!box) return;
  const tEl = box.querySelector('[data-clock-t]');
  const msg = box.querySelector('[data-clock-msg]');
  const root = document.documentElement;
  const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let k = 0, typed = '', t0 = 0, timer = 0, running = false, taps = 0, tapT = 0;
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const progress = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    return max > 0 ? Math.min(1, scrollY / max) : 1;
  };
  const tick = () => {
    const s = (performance.now() - t0) / 1000;
    tEl.textContent = fmt(s);
    root.style.setProperty('--clock-p', (progress() * 100).toFixed(1) + '%');
    const foot = document.querySelector('.site-footer');
    if (foot && foot.getBoundingClientRect().top < innerHeight * 0.6) return finish(s);
    if (s > 300) return stop();
  };
  const finish = (s) => {
    clearInterval(timer); running = false;
    tEl.textContent = fmt(s);
    msg.textContent = s <= 110 ? 'Academy standard. See you Saturday.' : s <= 120 ? 'Hiring standard. Now get it under 1:50.' : 'Over 2:00. That is what Saturdays are for.';
    box.querySelector('[data-clock-off]').textContent = 'Close';
  };
  const start = () => {
    window.scrollTo({ top: 0, behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
    box.hidden = false; requestAnimationFrame(() => box.classList.add('show'));
    root.classList.add('on-clock');
    msg.textContent = 'Sprint-drag-carry. Reach the footer before 1:50.';
    box.querySelector('[data-clock-off]').textContent = 'Stop';
    t0 = performance.now(); running = true;
    clearInterval(timer); timer = setInterval(tick, 100);
  };
  const stop = () => {
    clearInterval(timer); running = false;
    box.classList.remove('show'); root.classList.remove('on-clock');
    setTimeout(() => { if (!running) box.hidden = true; }, 500);
  };
  box.querySelector('[data-clock-off]')?.addEventListener('click', stop);
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    k = e.key === seq[k] ? k + 1 : (e.key === seq[0] ? 1 : 0);
    typed = (typed + (e.key.length === 1 ? e.key.toLowerCase() : '')).slice(-3);
    if (k === seq.length || typed === 'sdc') { k = 0; typed = ''; running ? stop() : start(); }
  });
  // On the home page the logo already points at this page, so taps count instead of reloading it.
  if (location.pathname === '/') document.querySelector('[data-logo]')?.closest('a')?.addEventListener('click', (e) => {
    e.preventDefault();
    const now = Date.now();
    taps = now - tapT < 700 ? taps + 1 : 1; tapT = now;
    if (taps === 1) window.scrollTo({ top: 0 });
    if (taps >= 5) { taps = 0; start(); }
  });
  console.log('%c F.I.T. %c On the clock: type "sdc" anywhere and run the page like LVFR\'s sprint-drag-carry. Academy standard is 1:50.', 'background:#c4231a;color:#fff;padding:4px 8px;font-weight:700', 'color:#242120;font-weight:600');
}
