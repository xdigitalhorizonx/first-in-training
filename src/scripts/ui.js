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

  nightShift();
}

/* Easter egg: firehouses switch to red lights at night so crews keep their night vision.
   Type "tones" (or the Konami code) to drop the tones and switch the whole site to night shift. */
function nightShift() {
  const seq = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let k = 0, typed = '';
  const bar = document.querySelector('.tones');
  const toggle = (on) => {
    document.documentElement.classList.toggle('nightshift', on);
    bar?.classList.toggle('show', on);
    try { sessionStorage.setItem('fit.night', on ? '1' : ''); } catch {}
    if (on) tones();
  };
  try { if (sessionStorage.getItem('fit.night')) { document.documentElement.classList.add('nightshift'); bar?.classList.add('show'); } } catch {}
  document.querySelector('[data-tones-off]')?.addEventListener('click', () => toggle(false));
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    k = e.key === seq[k] ? k + 1 : (e.key === seq[0] ? 1 : 0);
    typed = (typed + (e.key.length === 1 ? e.key.toLowerCase() : '')).slice(-5);
    if (k === seq.length || typed === 'tones') { k = 0; typed = ''; toggle(!document.documentElement.classList.contains('nightshift')); }
  });
  console.log('%c🚒 F.I.T. dispatch %c Crews on night shift work under red light. Type "tones" anywhere on the site.', 'background:#9e1b1f;color:#fff;padding:4px 8px;font-weight:700', 'color:#9e1b1f');
}

function tones() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const g = ctx.createGain(); g.gain.value = 0.04; g.connect(ctx.destination);
    [[853, 0, 0.9], [960, 0.9, 1.8]].forEach(([f, a, b]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g);
      o.start(ctx.currentTime + a); o.stop(ctx.currentTime + b);
    });
    setTimeout(() => ctx.close(), 2200);
  } catch {}
}
