/* ============================================================
   GameFilmNow — after-film content motion (marquee, counters,
   reveal batches). The film itself is film-scrub.js. Respects
   prefers-reduced-motion; safe with no JS (classes added here).
   ============================================================ */
(function () {
  /* stat counters count up when they scroll into view (plain JS, so they run on every phone) */
  const counters = document.querySelectorAll('.stats .counter');
  if ('IntersectionObserver' in window) {
    counters.forEach(c => c.textContent = '0');
    const cio = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; cio.unobserve(e.target);
      const el = e.target, to = +el.dataset.to, t0 = performance.now(), dur = 1300;
      (function tick(t) { const k = Math.min(1, (t - t0) / dur), ease = 1 - Math.pow(1 - k, 3);
        el.textContent = Math.round(to * ease); if (k < 1) requestAnimationFrame(tick); })(t0);
    }), { threshold: 0.6 });
    counters.forEach(c => cio.observe(c));
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !window.gsap) return;
  gsap.registerPlugin(ScrollTrigger);

  /* (counters and the marquee run on their own — see above and film.css) */

  /* reveal batches for content sections */
  const rv = document.querySelectorAll('section .card, section .step, .faq details, .stats .stat, .mock, .section-head, .cta-band');
  rv.forEach(el => el.classList.add('rv'));
  ScrollTrigger.batch('.rv', {
    start: 'top 90%',
    once: true,
    onEnter: b => gsap.fromTo(b, { opacity: 0, y: 34 },
      { opacity: 1, y: 0, stagger: 0.07, duration: 0.7, ease: 'power3.out', overwrite: true })
  });
})();
