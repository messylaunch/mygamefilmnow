/* ============================================================
   GameFilmNow — "new here?" (store home, signed-out visitors)

   A one-minute video and three lines, sitting in the page under the
   search box. It never covers anything and never asks anything.
   "Hide this" puts it away for good on this phone or computer.
   The same video is always in the help bubble → The basics.
   ============================================================ */
(function () {
  var KEY = 'gfn_basics_hidden', el = document.getElementById('intro');
  if (!el || (window.GFNAcct && GFNAcct.user()) || localStorage.getItem(KEY) || localStorage.getItem('gfn_course')) return;
  var s = document.createElement('style');
  s.textContent = '.nw{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:1.8rem;align-items:center;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:1.3rem;margin:1.8rem 0 2.6rem}' +
    '.nw video{width:100%;aspect-ratio:16/9;border-radius:10px;background:#000;display:block}.nw h2{font-size:1.7rem;margin-bottom:.7rem}.nw ol{margin:0 0 1rem;padding-left:1.2rem;display:grid;gap:.5rem;color:var(--muted)}.nw ol b{color:var(--ink)}' +
    '.nw-x{all:unset;cursor:pointer;color:var(--muted);font-weight:700;font-size:.9rem;text-decoration:underline;text-underline-offset:3px;padding:.4rem 0}.nw-x:hover,.nw-x:focus-visible{color:var(--ink)}' +
    '@media(max-width:760px){.nw{grid-template-columns:1fr;gap:1rem;padding:1rem;margin:1.2rem 0 2.2rem}}';
  document.head.appendChild(s);
  el.innerHTML = '<section class="nw" aria-label="The basics"><video controls playsinline preload="metadata" poster="assets/walk/basics.jpg" src="assets/walk/basics.mp4"></video><div><h2>New here? One minute.</h2>' +
    '<ol><li><b>Find your team.</b> Or tap the link someone sent you.</li><li><b>Buy the game on its page.</b> It plays right there.</li><li><b>Sharing it?</b> Send the link, not your sign-in, and cheer for every kid.</li></ol>' +
    '<button class="nw-x" type="button">Hide this</button></div></section>';
  el.querySelector('.nw-x').onclick = function () { localStorage.setItem(KEY, '1'); el.innerHTML = ''; };
})();
