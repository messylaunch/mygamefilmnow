/* ============================================================
   GameFilmNow — "new here?" (store home, signed-out visitors)

   A one-minute video, sitting in the page under the search box. It never covers anything and never asks anything.
   "Hide this" puts it away for good on this phone or computer.
   The same video, and the rest of them, are always in the help bubble → How-to videos (walk.js).
   ============================================================ */
(function () {
  var KEY = 'gfn_basics_hidden', el = document.getElementById('intro');
  if (!el || (window.GFNAcct && GFNAcct.user()) || localStorage.getItem(KEY) || localStorage.getItem('gfn_course')) return;
  var s = document.createElement('style');
  s.textContent = '.nw{position:relative;display:flex;align-items:center;gap:1rem;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:.7rem;margin:0 0 1.8rem}' +
    '.nw-t{all:unset;box-sizing:border-box;cursor:pointer;position:relative;flex:none;width:clamp(112px,30vw,190px);aspect-ratio:16/10;border-radius:10px;overflow:hidden;background:#000}.nw-t img{width:100%;height:100%;object-fit:cover}.nw-t:focus-visible{outline:3px solid var(--yellow);outline-offset:2px}' +
    '.nw-t i{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px;border-radius:50%;background:var(--yellow);display:grid;place-items:center;box-shadow:0 4px 18px rgba(0,0,0,.5)}.nw-t i:before{content:"";border:solid transparent;border-width:9px 0 9px 15px;border-left-color:#0a0a0c;margin-left:4px}' +
    '.nw h2{font-size:1.3rem;line-height:1.15;margin-bottom:.2rem}.nw p{color:var(--muted);font-size:.93rem;line-height:1.45;margin:0;max-width:34em}.nw>div{min-width:0;flex:1}' +
    '.nw-x{all:unset;cursor:pointer;color:var(--muted);font-weight:700;font-size:.9rem;text-decoration:underline;text-underline-offset:3px;padding:.45rem 0}.nw-x:hover,.nw-x:focus-visible{color:var(--ink)}' +
    '.nw.open{display:block}.nw.open video{width:100%;max-width:820px;aspect-ratio:16/9;border-radius:10px;background:#000;display:block;margin:0 auto .7rem}.nw.open.tall video{width:auto;max-width:100%;height:min(70vh,150vw);aspect-ratio:9/16}';
  document.head.appendChild(s);
  el.innerHTML = '<section class="nw" aria-label="The basics"><button class="nw-t" type="button" aria-label="Play the one-minute video"><img src="assets/walk/basics.jpg" alt=""><i></i></button><div><h2>New here?</h2>' +
    '<p>Watch this first. It takes one minute, and a voice walks you through it.</p><button class="nw-x" type="button">Hide this</button></div></section>';
  el.querySelector('.nw-x').onclick = function () { localStorage.setItem(KEY, '1'); el.innerHTML = ''; };
  el.querySelector('.nw-t').onclick = function () { var n = this.parentNode, v = document.createElement('video'); v.controls = true; v.playsInline = true; var W = window.GFNWalk, tall = !!(W && W.tall()); v.poster = W ? W.poster('basics') : 'assets/walk/basics.jpg'; v.src = W ? W.src('basics') : 'assets/walk/basics.mp4'; if (tall) n.classList.add('tall'); n.classList.add('open'); n.replaceChild(v, this); v.focus(); var p = v.play(); if (p) p.catch(function () {}); };
})();
