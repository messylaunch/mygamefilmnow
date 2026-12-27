/* Records the tutorial videos: the real pages, a voice that walks you through them step by step, the words on screen.
   Every tutorial comes out twice: one for computers (1280×720, desktop layout) and one for phones (720×1280, phone layout).

     node tools/tutorials/make.js                 every tutorial, both shapes
     node tools/tutorials/make.js parent cutter   just these
     node tools/tutorials/make.js basics --phone  just the phone one      (--desk for the other)
     node tools/tutorials/make.js basics --dry    run the steps fast, no video: checks every button is still where the script says
     node tools/tutorials/make.js basics --record only film the pages      --cut  only put the last filming back together (new look, same take)
     node tools/tutorials/make.js basics --say    only make the voice, to hear a line before filming

   How it goes together:  say.py reads the words out loud  →  this file presses the buttons in a real browser and films it
   →  compose.py adds the camera moves, the "Step 1" cards, the words, the voice and the music.

   A script is scripts/<id>.js. A line with  step: 'Find your team'  starts a new step: it gets the big STEP card, and it is one
   of the things listed in the opening plan and ticked off at the end.  next: 'parent'  is the video it hands you to.
   click presses at the end of the line. tap: .3  presses 30% of the way through instead, so he can talk about what opened.
   expect: '#tagBtn.tagged'  or  expect: ['body', 'Posted']  stops a take where the button was there but did the wrong thing.
   A script that records sound on the page (the Play Cutter's voice-over) gives a line for the microphone to "hear":  mic: '…'

   Needs: a local copy of the three sites answering at $TUT_BASE (default http://localhost:8080, with /sites/app/… paths, and able to
   send part of a file, or the game videos can't skip ahead), ffmpeg, Playwright with Chromium, and Python with the packages named in
   say.py and compose.py ($TUT_PYTHON, default python3). Results go to sites/app/assets/walk/. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { execFileSync } = require('child_process');
const HERE = __dirname, ROOT = path.join(HERE, '..', '..'), OUT = process.env.TUT_OUT || path.join(ROOT, 'sites', 'app', 'assets', 'walk');
const BASE = process.env.TUT_BASE || 'http://localhost:8080', WORK = process.env.TUT_WORK || path.join(os.tmpdir(), 'gfn-tutorials'), PY = process.env.TUT_PYTHON || 'python3';
const args = process.argv.slice(2), DRY = args.includes('--dry'), ONLY_FILM = args.includes('--record'), ONLY_CUT = args.includes('--cut'), ONLY_SAY = args.includes('--say');
const only = args.includes('--phone') ? ['phone'] : args.includes('--desk') ? ['desk'] : ['desk', 'phone'];
const ids = args.filter(a => !a.startsWith('--')), all = fs.readdirSync(path.join(HERE, 'scripts')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3));
const script = id => ({ id, ...require(path.join(HERE, 'scripts', id + '.js')) });
const wait = ms => new Promise(r => setTimeout(r, ms));
const run = (cmd, a) => { try { return execFileSync(cmd, a, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }); } catch (e) { throw new Error(path.basename(a[0] || cmd) + ': ' + String(e.stderr || e.message).slice(-1500)); } };

/* the two shapes. view: how big the page is filmed (bigger than it is shown, so the camera can move in and stay sharp).
   page: how wide the page is laid out. ui: where it sits in the picture. zoom: the closest the camera goes. fill: how much of the width the thing should take. */
const SHAPE = {
  desk: { w: 1280, h: 720, view: { width: 1600, height: 775 }, page: 1024, ui: { x: 0, y: 0, w: 1280, h: 620 }, bar: 8, zoom: 1.34, fill: .46 },
  phone: { w: 720, h: 1280, view: { width: 900, height: 1265 }, page: 390, ui: { x: 0, y: 252, w: 720, h: 1012 }, bar: 14, zoom: 1.1, fill: .94, touch: true }
};
const PACE = 1.2, GAP = .12;          // PACE: everything that isn't talking moves this much faster than the first set of videos did

/* ---------------------------------------------------------------- the voice */
const SAYAS = [[/GameFilmNow/g, 'Game Film Now'], [/YouTube/g, 'You Tube'], [/\bTV\b/g, 'T V'], [/Top 20/g, 'Top Twenty'], [/\$40/g, 'forty dollars'], [/\b20\b/g, 'twenty'], [/\bOK\b/g, 'okay']];
function speak(id, lines) {
  const dir = path.join(WORK, id, 'say'); fs.mkdirSync(dir, { recursive: true });
  const voice = [process.env.TUT_MIX || '', process.env.TUT_SPEED || '', fs.readFileSync(path.join(HERE, 'say.py'), 'utf8')].join('|');
  const jobs = lines.map(show => { const text = SAYAS.reduce((s, [a, b]) => s.replace(a, b), show); return { text, show, out: path.join(dir, crypto.createHash('sha1').update(voice + show + text).digest('hex').slice(0, 12) + '.wav') }; });
  const todo = jobs.filter(j => !fs.existsSync(j.out.replace(/wav$/, 'json')));
  if (todo.length) { const f = path.join(dir, `jobs-${process.pid}.json`); fs.writeFileSync(f, JSON.stringify(todo)); run(PY, [path.join(HERE, 'say.py'), f]); }
  return jobs.map(j => { const marks = JSON.parse(fs.readFileSync(j.out.replace(/wav$/, 'json'))); return { file: j.out, marks, secs: marks.at(-1).to }; });
}
/* when in a line does the voice get to these words? (null: it never says them) */
function when(v, words) {
  const w = words.toLowerCase().replace(/[^a-z0-9' ]/g, ''), tries = [w, w.split(' ').slice(0, 2).join(' '), w.split(' ').slice(-2).join(' ')];
  for (const t of tries) for (const m of v.marks) { const i = m.text.toLowerCase().indexOf(t); if (i >= 0) return m.at + (m.to - m.at) * i / m.text.length; }
  return null;
}
function spread(v, list, from, to) { let last = -1; return list.map((x, k) => { let t = when(v, x); if (t == null || t <= last) t = Math.max(last + .25, v.secs * (from + (to - from) * k / Math.max(1, list.length))); return last = t; }); }

/* ---------------------------------------------------------------- what runs inside the page: a pointer, a ring, a tap */
const IN_PAGE = `(() => {
  if (window.__tut) return;
  const css = document.createElement('style');
  css.textContent = '.demo-banner,.demo-only,.demo-logins,.test-game,.gd-fab,.gd-panel,.gd-tip,.gt-card,.gt-ring,.gc,.gc-pill,.gc-ring,.sample-bar,.demo-skip,#intro,#gfnModal .stripe-note{display:none!important}' +
    '.tut-ring{position:fixed;z-index:2147483600;pointer-events:none;border-radius:12px;border:3px solid #ffd200;box-shadow:0 0 0 0 rgba(255,210,0,.45),0 0 0 9999px rgba(0,0,0,.2);transition:opacity .22s;opacity:0}' +
    '.tut-ring.on{animation:tutIn .42s cubic-bezier(.2,1.5,.4,1),tutGlow 1.15s .42s ease-in-out infinite}' +
    '@keyframes tutIn{from{transform:scale(1.28)}to{transform:none}}@keyframes tutGlow{0%,100%{box-shadow:0 0 0 3px rgba(255,210,0,.4),0 0 0 9999px rgba(0,0,0,.2)}50%{box-shadow:0 0 0 11px rgba(255,210,0,.16),0 0 0 9999px rgba(0,0,0,.2)}}' +
    '.tut-cur{position:fixed;z-index:2147483646;pointer-events:none;left:0;top:0;width:30px;height:30px;margin:-3px 0 0 -3px;will-change:transform;filter:drop-shadow(0 3px 6px rgba(0,0,0,.5))}.tut-cur>*{transition:transform .12s}.tut-cur.down>*{transform:scale(.78)}' +
    '.tut-cur.finger{width:46px;height:46px;margin:-23px 0 0 -23px;opacity:0;transition:opacity .2s}.tut-cur.finger>*{width:100%;height:100%;border-radius:50%;background:rgba(255,255,255,.4);border:2.5px solid #fff}' +
    '.tut-cur.finger.on{opacity:1}.tut-cur.finger.down>*{background:rgba(255,210,0,.75)}' +
    '.tut-tap{position:fixed;z-index:2147483645;pointer-events:none;width:0;height:0}.tut-tap i{position:absolute;left:-10px;top:-10px;width:20px;height:20px;border-radius:50%;border:3px solid #ffd200;animation:tutTap .6s ease-out forwards}.tut-tap i+i{animation-delay:.1s;border-color:#fff}' +
    '.tut-tap b{position:absolute;left:-1.5px;top:-6px;width:3px;height:12px;border-radius:2px;background:#ffd200;animation:tutRay .5s ease-out forwards}' +
    '@keyframes tutTap{to{transform:scale(4.4);opacity:0}}@keyframes tutRay{from{transform:rotate(var(--r)) translateY(-14px) scaleY(.4)}60%{opacity:1}to{transform:rotate(var(--r)) translateY(-46px) scaleY(1);opacity:0}}';
  const add = () => {
    (document.head || document.documentElement).appendChild(css);
    const finger = matchMedia('(pointer: coarse)').matches || innerWidth < 600, cur = document.createElement('div'), ring = document.createElement('div');
    cur.className = 'tut-cur' + (finger ? ' finger' : ''); ring.className = 'tut-ring';
    cur.innerHTML = finger ? '<div></div>' : '<svg viewBox="0 0 24 24" width="30" height="30"><path d="M3 2l7.5 19 2.6-7.4L20.5 11z" fill="#fff" stroke="#0a0a0c" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.append(ring, cur);
    let at = null, to = null, el = null, box = null, v = { x: 0, y: 0 }; try { at = JSON.parse(sessionStorage.getItem('__tut')); } catch (e) {}
    at = at || { x: innerWidth * .55, y: innerHeight * .6 };
    const put = () => { cur.style.transform = 'translate(' + at.x + 'px,' + at.y + 'px)'; };
    put();
    /* every frame: the ring sits on the thing (it may be sliding or scrolling), the pointer swings toward it */
    (function tick() {
      if (el && el.isConnected) { const r = el.getBoundingClientRect(), p = 6;
        if (r.width > 2) { box = { x: r.left, y: r.top, w: r.width, h: Math.min(r.height, 300) }; to = { x: box.x + Math.min(box.w / 2, 260), y: box.y + Math.min(box.h / 2, 120) };
          ring.style.left = box.x - p + 'px'; ring.style.top = box.y - p + 'px'; ring.style.width = box.w + p * 2 + 'px'; ring.style.height = box.h + p * 2 + 'px'; ring.style.opacity = 1; } }
      if (to) { v.x = v.x * .72 + (to.x - at.x) * .062; v.y = v.y * .72 + (to.y - at.y) * .062; if (Math.abs(v.x) + Math.abs(v.y) > .05) { at = { x: at.x + v.x, y: at.y + v.y }; put(); } }
      requestAnimationFrame(tick);
    })();
    addEventListener('pagehide', () => { try { sessionStorage.setItem('__tut', JSON.stringify(at)); } catch (e) {} });
    window.__tut = {
      aim(e) { el = e; cur.classList.add('on'); ring.classList.remove('on'); void ring.offsetWidth; ring.classList.add('on'); },
      down(quiet) { if (to) { at = { x: to.x, y: to.y }; put(); } cur.classList.add('down'); setTimeout(() => cur.classList.remove('down'), 240);
        const t = document.createElement('div'); t.className = 'tut-tap'; t.style.left = at.x + 'px'; t.style.top = at.y + 'px'; t.innerHTML = '<i></i><i></i>' + [0, 45, 90, 135, 180, 225, 270, 315].map(r => '<b style="--r:' + r + 'deg"></b>').join(''); document.documentElement.appendChild(t); setTimeout(() => t.remove(), 800);
        if (!quiet && el && el.animate && el.getBoundingClientRect().height < 220) el.animate([{ scale: '1' }, { scale: '.95' }, { scale: '1' }], { duration: 240, easing: 'ease-out' }); },
      up() { el = null; ring.style.opacity = 0; },
      hold(x, y, snap) { el = null; ring.style.opacity = 0; to = { x, y }; cur.classList.add('on'); if (snap) { at = { x, y }; v = { x: 0, y: 0 }; put(); } },
      grab(on) { cur.classList.toggle('down', !!on); },
      rest() { el = null; to = null; ring.style.opacity = 0; cur.classList.remove('on'); }
    };
  };
  if (document.documentElement && document.readyState !== 'loading') add(); else addEventListener('DOMContentLoaded', add);
})();`;

/* ---------------------------------------------------------------- one step */
const pick = (step, key, shape) => (step[shape] && key in step[shape]) ? step[shape][key] : step[key];
async function target(pg, sel) {   // the first match that is really on screen
  const L = pg.locator(sel), n = await L.count();
  for (let i = 0; i < n; i++) { const b = await L.nth(i).boundingBox().catch(() => null); if (b && b.width > 4 && b.height > 4) return L.nth(i); }
  return null;
}
const where = loc => loc.evaluate(e => { const r = e.getBoundingClientRect(); return [r.left / innerWidth, r.top / innerHeight, r.width / innerWidth, Math.min(r.height, innerHeight) / innerHeight]; }).catch(() => null);
async function aim(pg, sel, R, label, still) {   // still: don't scroll the page to it (for a button on a sheet pinned to the screen, where scrolling only moves what's behind it)
  let loc = null; for (let i = 0; i < 24 && !loc; i++) { loc = await target(pg, sel); if (!loc) await wait(200); }
  if (!loc) { R.problems.push(`${label}: nothing on the page matches ${sel}`); return null; }
  await loc.evaluate((e, [still, dry]) => {
    const r = e.getBoundingClientRect(), H = innerHeight; let top = 0;
    if (!still) {   // bars that stay put at the top of the screen: bring it out from under them
      for (const x of document.querySelectorAll('body *')) { const c = getComputedStyle(x); if (c.position !== 'sticky' && c.position !== 'fixed') continue; if (x.contains(e) || e.contains(x)) continue;
        const b = x.getBoundingClientRect(), t = c.position === 'sticky' ? parseFloat(c.top) : b.top; if (!(t >= -2 && t < H * .3) || b.height > H * .4 || b.width < innerWidth * .4 || b.height < 20) continue;
        const o = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if ((c.position === 'sticky' && x.parentElement.contains(e)) || (o && x.contains(o))) top = Math.max(top, t + b.height); }
      if (r.top < Math.max(70, top + 12) || r.bottom > H - 70) { e.style.scrollMarginTop = top + 'px'; e.scrollIntoView({ block: 'center', behavior: dry ? 'instant' : 'smooth' }); } }
    window.__tut && __tut.aim(e); }, [!!still, DRY]).catch(() => {});
  if (DRY) { await wait(150); return loc; }
  let last = null; for (let i = 0; i < 9; i++) { await wait(90); const b = await where(loc); if (b && last && Math.abs(b[1] - last[1]) + Math.abs(b[0] - last[0]) < .002 && i > 1) { last = b; break; } last = b; }   // until it stops sliding
  if (last) R.look(last);
  await wait(200);
  return loc;
}
async function press(pg, loc, mobile, R, quiet) {
  await pg.evaluate(q => window.__tut && __tut.down(q), !!quiet).catch(() => {}); R.tap(); await wait(DRY ? 0 : 150);
  if (mobile) await loc.tap({ timeout: 4000 }).catch(() => loc.click({ timeout: 4000, force: true })); else await loc.click({ timeout: 4000 }).catch(() => loc.click({ timeout: 4000, force: true }));
  await pg.evaluate(() => window.__tut && __tut.up()).catch(() => {}); R.away(.75);
}
/* things a script can do by hand:  after: (pg, shape, hand) => hand.drag('.grip >> nth=3', 0, -180) */
const hands = (pg, R, label) => ({
  async drag(sel, dx, dy, ms = 900) {   // hold it, slide it, let go. dx, dy in page pixels
    const loc = await aim(pg, sel, R, label); if (!loc) return; const b = await loc.boundingBox(), k = await pg.evaluate(() => innerWidth), z = 1; void k; void z;
    const x = b.x + b.width / 2, y = b.y + b.height / 2, n = DRY ? 14 : Math.round(ms / 28), ease = t => t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
    await pg.mouse.move(x, y); await pg.evaluate(() => window.__tut && __tut.grab(1)).catch(() => {}); R.tap(); await pg.mouse.down(); await wait(DRY ? 60 : 160);
    for (let i = 1; i <= n; i++) { const t = ease(i / n), px = x + dx * t, py = y + dy * t; await pg.mouse.move(px, py); await pg.evaluate(([x, y]) => window.__tut && __tut.hold(x, y, 1), [px, py]).catch(() => {}); await wait(DRY ? 16 : 18); }
    await wait(DRY ? 120 : 220); await pg.mouse.up(); await pg.evaluate(() => window.__tut && __tut.grab(0)).catch(() => {}); R.away(.9);
  },
  async tapAt(sel, fx, fy) {            // tap a spot on something: fx, fy are how far across and down (0 to 1)
    const loc = await aim(pg, sel, R, label, true); if (!loc) return; const b = await loc.boundingBox(), x = b.x + b.width * fx, y = b.y + b.height * fy;
    await pg.evaluate(([x, y]) => window.__tut && __tut.hold(x, y), [x, y]).catch(() => {}); await wait(DRY ? 20 : 620); await pg.evaluate(() => window.__tut && __tut.down(1)).catch(() => {}); R.tap(); await pg.mouse.click(x, y); R.away(1.2);
  },
  async click(sel) { const loc = await aim(pg, sel, R, label); if (loc) await press(pg, loc, false, R); },
  wait: ms => wait(DRY ? 60 : ms / PACE)
});
async function play(pg, T, shape, voice, R) {
  const S = SHAPE[shape], t0 = Date.now(), times = []; R.t0 = t0;
  for (let i = 0; i < T.steps.length; i++) {
    const s = T.steps[i], label = `${T.id} ${shape} line ${i + 1}`, secs = voice[i].secs, start = Date.now(), hand = hands(pg, R, label); times.push((start - t0) / 1000);
    const go = pick(s, 'go', shape), before = pick(s, 'before', shape), point = pick(s, 'point', shape), click = pick(s, 'click', shape), after = pick(s, 'after', shape), hold = (pick(s, 'hold', shape) || 0) * 1000 / PACE;
    const fill = pick(s, 'fill', shape) || (pick(s, 'type', shape) ? [pick(s, 'type', shape)] : null), slow = !pick(s, 'fill', shape);
    if (go) { R.away(0); await pg.goto(BASE + go, { waitUntil: 'load' }).catch(e => R.problems.push(`${label}: ${go} didn't open (${e.message.split('\n')[0]})`)); await wait(DRY ? 300 : 500); }
    if (before) await before(pg, shape, hand).catch(e => R.problems.push(`${label}: before() failed: ${e.message.split('\n')[0]}`));
    const until = async ms => { const left = start + (DRY ? Math.min(ms, 60) : ms) - Date.now(); if (left > 0) await wait(left); };
    if (s.step) await until(700);        // the STEP card is across the picture: nothing moves until it leaves
    if (fill) { await until(Math.min(900, secs * 300));
      for (const [sel, text, how] of fill) { const loc = await aim(pg, sel, R, label); if (!loc) continue; await press(pg, loc, S.touch, R, true); if (text && how === 'paste') { await wait(DRY ? 0 : 200); await loc.fill(text); } else if (text) await pg.keyboard.type(text, { delay: DRY ? 0 : slow ? 85 : 38 }); await wait(DRY ? 0 : 130); } }
    if (point || click) {
      const loc = await aim(pg, click || point, R, label, pick(s, 'still', shape));
      if (loc && click) { const tap = pick(s, 'tap', shape); await until(tap ? Math.max(s.step ? 1000 : 500, secs * 1000 * tap) : Math.max(900, secs * 1000 - 700)); await press(pg, loc, S.touch, R); }
    } else if (!fill) { R.away(0); await pg.evaluate(() => window.__tut && __tut.rest()).catch(() => {}); }
    if (s.expect) {   // the button was there, but did it do the right thing?
      const [sel, words] = [].concat(s.expect), good = await pg.waitForFunction(([sel, words]) => [...document.querySelectorAll(sel)].some(e => e.getClientRects().length && (!words || e.textContent.includes(words))), [sel, words], { timeout: 4000 }).then(() => true, () => false);
      if (!good) R.problems.push(`${label}: expected to see ${sel}${words ? ` saying "${words}"` : ''} after that`); }
    if (after) { await wait(DRY ? 100 : 280); await after(pg, shape, hand).catch(e => R.problems.push(`${label}: after() failed: ${e.message.split('\n')[0]}`)); }
    await until(Math.max(secs * 1000 + GAP * 1000, hold + secs * 1000, click ? secs * 1000 + 600 : 0));
    if (DRY) await pg.screenshot({ path: path.join(WORK, T.id, `dry-${shape}-${String(i + 1).padStart(2, '0')}.png`) }).catch(() => {});
  }
  return { times, total: (Date.now() - t0) / 1000 };
}

/* ---------------------------------------------------------------- the words: drawn by the browser so they look like the site. Every [data-l] becomes its own see-through picture, so compose.py can move it */
const font = fs.readFileSync(path.join(ROOT, 'sites', 'app', 'assets', 'fonts', 'anton.ttf')).toString('base64');
const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const LOGO = '<span class="logo"><i></i>GAMEFILM&nbsp;<em>NOW</em></span>', two = (h, y) => `${esc(h)} <em>${esc(y || '')}</em>`;
function look(shape) {
  const S = SHAPE[shape], ph = shape === 'phone';
  return `<style>@font-face{font-family:Anton;src:url(data:font/ttf;base64,${font})}@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
    *{box-sizing:border-box;margin:0}html,body{background:transparent;font-family:Inter,system-ui,sans-serif;color:#fff}.pg{position:relative;width:${S.w}px;height:${S.h}px;overflow:hidden}
    .logo{display:inline-flex;align-items:center;gap:.5em;font-family:Anton;letter-spacing:.03em;white-space:nowrap}.logo em,h1 em,h2 em{font-style:normal;color:#ffd200}.logo i{width:1.5em;height:1.5em;border-radius:.32em;background:#ffd200;position:relative}
    .logo i:after{content:"";position:absolute;left:54%;top:50%;transform:translate(-50%,-50%);border:solid transparent;border-width:.34em 0 .34em .56em;border-left-color:#0a0a0c}
    h1,h2{font-family:Anton;font-weight:400;text-transform:uppercase;line-height:1.05;letter-spacing:.01em}
    .band{position:absolute;${ph ? 'left:0;top:0;width:720px;height:252px;border-bottom' : 'left:0;top:620px;width:1280px;height:100px;border-top'}:2px solid #24262c;background:#0a0a0c}
    .band .logo{position:absolute;${ph ? 'left:34px;top:22px;font-size:22px' : 'right:34px;top:32px;font-size:21px'}}
    .badge{position:absolute;background:#ffd200;color:#0a0a0c;font-family:Anton;text-transform:uppercase;text-align:center;${ph ? 'right:34px;top:20px;font-size:23px;line-height:38px;padding:0 16px;border-radius:10px' : 'left:32px;top:630px;width:72px;height:74px;border-radius:14px;font-size:13px;line-height:1;padding-top:9px;letter-spacing:.06em'}}.badge b{font-weight:400;${ph ? '' : 'display:block;font-size:42px;letter-spacing:0;margin-top:3px'}}
    .hh{position:absolute;${ph ? 'left:34px;top:74px;font-size:60px;max-width:660px' : 'left:128px;top:630px;font-size:39px;white-space:nowrap'}}
    .ss{position:absolute;color:#b9bec8;${ph ? 'left:34px;font-size:27px;line-height:1.28;max-width:652px' : 'left:128px;top:674px;font-size:20px;line-height:1.3;white-space:nowrap'}}
    .m{position:absolute;${ph ? 'left:262px;top:26px;width:44px;height:28px' : 'right:238px;top:646px;width:44px;height:32px'}}
    .bg{position:absolute;inset:0;background:radial-gradient(110% 80% at 18% 8%,#23252e 0,#0a0a0c 64%)}.bg:before{content:"";position:absolute;inset:auto 0 0 0;height:${ph ? 128 : 74}px;background:repeating-linear-gradient(90deg,#1d5c33 0 9.6%,#1a522e 9.6% 10%,rgba(255,255,255,.55) 10% 10.25%)}
    .clogo{position:absolute;left:${ph ? 52 : 76}px;top:${ph ? 74 : 52}px;font-size:${ph ? 36 : 30}px}.cm{position:absolute;left:${ph ? 396 : 356}px;top:${ph ? 70 : 48}px;width:66px;height:${ph ? 62 : 54}px}
    .ct{position:absolute;left:${ph ? 52 : 76}px;${ph ? 'top:176px;width:616px;font-size:100px' : 'top:170px;width:590px;font-size:88px'}}.ct em{display:block}.cs{position:absolute;color:#c6cad3;left:${ph ? 54 : 78}px;${ph ? 'width:600px;font-size:33px' : 'width:500px;font-size:25px'};line-height:1.35}
    .it{position:absolute;display:flex;align-items:center;gap:${ph ? 22 : 18}px;font-family:Anton;text-transform:uppercase;background:#17181d;border:2px solid #2f313a;border-radius:18px;${ph ? 'left:50px;width:620px;height:92px;font-size:41px;padding:0 20px' : 'left:690px;width:520px;height:72px;font-size:31px;padding:0 15px'}}.it u{text-decoration:none;flex:none;width:${ph ? 58 : 46}px;height:${ph ? 58 : 46}px;border-radius:12px;background:#ffd200;color:#0a0a0c;display:grid;place-items:center}.it.off u{background:#2c2e37;color:#8d929e}
    .ck{position:absolute;border-radius:50%;background:#ffd200;display:grid;place-items:center;width:${ph ? 66 : 54}px;height:${ph ? 66 : 54}px}.ck:after{content:"";width:34%;height:56%;border:solid #0a0a0c;border-width:0 .4em .4em 0;transform:rotate(43deg) translate(-8%,-10%);font-size:${ph ? 18 : 15}px}
    .nx{position:absolute;display:flex;align-items:center;background:#ffd200;color:#0a0a0c;border-radius:20px;${ph ? 'left:50px;width:620px;height:148px;padding:0 30px;gap:26px;bottom:176px' : 'left:76px;width:540px;height:112px;padding:0 24px;gap:22px;bottom:118px'}}.nx i{flex:none;width:${ph ? 84 : 66}px;height:${ph ? 84 : 66}px;border-radius:50%;background:#0a0a0c;display:grid;place-items:center}.nx i:after{content:"";border:solid transparent;border-width:${ph ? '16px 0 16px 25px' : '13px 0 13px 20px'};border-left-color:#ffd200;margin-left:6px}.nx small{display:block;font-weight:800;letter-spacing:.1em;font-size:${ph ? 22 : 17}px}.nx b{font:400 ${ph ? 42 : 33}px/1.08 Anton;text-transform:uppercase}
    .wp{position:absolute;left:0;top:0;width:${Math.round(S.w * 1.24)}px;height:${S.h}px;background:#ffd200;clip-path:polygon(8% 0,100% 0,92% 100%,0 100%)}.wp:before{content:"";position:absolute;inset:0;background:radial-gradient(90% 90% at 40% 40%,#22242c,#0a0a0c 75%);clip-path:polygon(${ph ? '12% 0,96% 0,88% 100%,4% 100%' : '10% 0,98% 0,90% 100%,2% 100%'})}
    .wp div{position:absolute;left:12%;width:${S.w}px;height:100%;display:flex;${ph ? 'flex-direction:column;justify-content:center;padding:0 66px' : 'align-items:center;padding:0 110px;gap:54px'}}.wp q{quotes:none;font:400 ${ph ? 420 : 380}px/.95 Anton;color:#ffd200}.wp small{display:block;font:400 ${ph ? 46 : 40}px/1 Anton;letter-spacing:.14em;color:#ffd200;margin-bottom:${ph ? 14 : 12}px}.wp h2{font-size:${ph ? 104 : 88}px}</style>`;
}
async function draw(op, dir, shape, d) {
  const S = SHAPE[shape], ph = shape === 'phone', out = {}, meters = {};
  const shoot = async (html, names) => {
    await op.setContent(look(shape) + html, { waitUntil: 'networkidle' }); await op.evaluate(() => document.fonts.ready);
    if (ph) await op.evaluate(() => document.querySelectorAll('.ss').forEach(s => { const h = document.querySelector('[data-l="h' + s.dataset.l.slice(1) + '"]'); s.style.top = h.offsetTop + h.offsetHeight + 8 + 'px'; }));
    await op.evaluate(() => { const c = document.querySelector('.cs'), t = document.querySelector('.ct'); if (c && t) c.style.top = t.offsetTop + t.offsetHeight + 18 + 'px'; });
    for (const l of await op.$$eval('[data-l]', a => a.map(e => e.dataset.l))) {
      const b = await op.evaluate(l => { document.querySelectorAll('[data-l]').forEach(e => e.style.visibility = e.dataset.l === l ? 'visible' : 'hidden'); const r = document.querySelector('[data-l="' + l + '"]').getBoundingClientRect(); return { x: Math.max(0, Math.floor(r.left - 4)), y: Math.max(0, Math.floor(r.top - 6)), r: Math.ceil(r.right + 4), b: Math.ceil(r.bottom + 6), dx: +document.querySelector('[data-l="' + l + '"]').dataset.dx || 0 }; }, l);
      const v = op.viewportSize(), w = Math.min(b.r, v.width) - b.x, h = Math.min(b.b, S.h) - b.y; if (w < 8 || h < 8) continue;
      const file = path.join(dir, `l-${l}.png`); await op.screenshot({ path: file, omitBackground: true, clip: { x: b.x, y: b.y, width: w, height: h } }); out[l] = { file, x: b.x + b.dx, y: b.y };
    }
    for (const m of await op.$$eval('[data-m]', a => a.map(e => { const r = e.getBoundingClientRect(); return [e.dataset.m, r.left, r.top + r.height / 2, r.height, r.width]; }))) meters[m[0]] = { x: m[1], y: m[2], h: m[3], w: Math.round(m[4] / 8.2) };
  };
  const n = d.plan.length, step = ph ? 108 : 86, top = ph ? 0 : 360 - (n * step - 14) / 2 - 18, card = body => `<div class="pg"><div class="bg" data-l="bg"></div><div class="clogo" data-l="logo">${LOGO}</div><div class="cm" data-m="cardMeter"></div>${body}</div>`;
  const y0 = ph ? 1128 - n * step - 20 : top, rows = (cls, l) => d.plan.map((p, k) => `<div class="it ${cls}" data-l="${l}${k}" style="top:${y0 + k * step}px"><u>${k + 1}</u><span>${esc(p)}</span></div>`).join('');
  await shoot(card(`<h1 class="ct" data-l="title">${two(d.h, d.y)}</h1><p class="cs" data-l="sub">${esc(d.sub)}</p>${rows('', 'p')}`));
  const ey = ph ? 400 : top;
  await shoot(card(`<h1 class="ct" data-l="etitle" ${ph ? 'style="font-size:86px"' : ''}>${two(d.endH, d.endY)}</h1>` + d.plan.map((p, k) => `<div class="it off" data-l="c${k}" style="top:${ey + k * step}px"><u>${k + 1}</u><span>${esc(p)}</span></div><div class="ck" data-l="t${k}" style="left:${(ph ? 68 : 703)}px;top:${ey + k * step + (ph ? 13 : 9)}px"></div>`).join('') +
    (d.next ? `<div class="nx" data-l="next"><i></i><span><small>UP NEXT</small><b>${esc(d.next)}</b></span></div>` : '')));
  await shoot(`<div class="pg"><div class="band" data-l="band">${LOGO}</div><div class="m" data-m="meter"></div>` + d.plan.map((p, k) => `<div class="badge" data-l="n${k + 1}">${ph ? `Step <b>${k + 1}</b> of ${n}` : `Step<b>${k + 1}</b>`}</div>`).join('') +
    d.beats.map((b, i) => `<h1 class="hh" data-l="h${i}">${two(b.h, b.y)}</h1>${b.sub ? `<p class="ss" data-l="s${i}">${esc(b.sub)}</p>` : ''}`).join('') + '</div>');
  await op.setViewportSize({ width: Math.round(S.w * 1.24), height: S.h });
  await shoot(d.plan.map((p, k) => `<div class="wp" data-l="w${k}" data-dx="${-Math.round(S.w * .12)}"><div><q>${k + 1}</q><span><small>STEP ${k + 1}</small><h2>${esc(p)}</h2></span></div></div>`).join(''));
  await op.setViewportSize({ width: S.w, height: S.h });
  return { layers: out, meter: meters.meter, cardMeter: meters.cardMeter };
}

/* ---------------------------------------------------------------- one tutorial, one shape */
async function film(browser, T, shape, steps, voice, dir) {
  const S = SHAPE[shape], own = T[shape] || {}, view = own.view || S.view, R = { problems: [], cam: [], taps: [], t0: 0 };
  const now = () => (Date.now() - R.t0) / 1000; R.look = box => R.cam.push({ at: now(), box }); R.away = s => R.cam.push({ at: now() + s }); R.tap = () => R.taps.push(now());
  /* Florida time, so the sample games' days and kickoffs line up the way a family there would see them */
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 1, isMobile: true, hasTouch: !!S.touch, reducedMotion: 'no-preference', timezoneId: 'America/New_York', locale: 'en-US' });
  await ctx.addInitScript(IN_PAGE); await ctx.addInitScript(() => { try { localStorage.setItem('gfn_api_base', '/api'); localStorage.setItem('gfn_basics_hidden', '1'); } catch (e) {} });
  await ctx.route(() => true, async (route, req) => {   // the page is laid out S.page wide and drawn bigger, so it stays sharp and easy to read (a script can ask for its own width: desk: { page: 1280 })
    if (req.resourceType() !== 'document') return route.continue();
    try { const res = await route.fetch(); await route.fulfill({ response: res, body: (await res.text()).replace(/<meta name="viewport"[^>]*>/i, `<meta name="viewport" content="width=${own.page || S.page}">`) }); } catch (e) { route.continue().catch(() => {}); }
  });
  const pg = await ctx.newPage(); pg.on('pageerror', e => /ViewTransition|Transition was/.test(e.message) || R.problems.push(`${T.id} ${shape}: page error: ${String(e.message).slice(0, 160)}`)); pg.on('dialog', d => d.accept().catch(() => {}));
  if (T.start) await pg.goto(BASE + (own.start || T.start), { waitUntil: 'load' }).catch(() => R.problems.push(`${T.id}: start page didn't open`));
  if (T.setup) await T.setup(pg, shape).catch(e => R.problems.push(`${T.id} ${shape}: setup failed: ${e.message.split('\n')[0]}`));
  await wait(DRY ? 200 : 900);
  const frames = []; let writing = [], cdp;
  if (!DRY) {   // every picture the browser draws, with the exact moment it drew it
    cdp = await ctx.newCDPSession(pg);
    cdp.on('Page.screencastFrame', f => { cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); const file = path.join(dir, `f${String(frames.length).padStart(5, '0')}.jpg`); frames.push([f.metadata.timestamp, file]); writing.push(fs.promises.writeFile(file, Buffer.from(f.data, 'base64'))); });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: view.width, maxHeight: view.height, everyNthFrame: 1 }); await wait(350);
  }
  const took = await play(pg, { ...T, steps }, shape, voice, R);
  await pg.evaluate(() => window.__tut && __tut.rest()).catch(() => {}); await wait(DRY ? 0 : 500);
  if (cdp) await cdp.send('Page.stopScreencast').catch(() => {}); await Promise.all(writing); await ctx.close();
  return { problems: R.problems, cam: R.cam.sort((a, b) => a.at - b.at), taps: R.taps, frames: frames.map(([t, f]) => [+(t - R.t0 / 1000).toFixed(3), f]), took, view };
}
const stamp = t => { const ms = Math.round(Math.max(0, t) * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`; };
function lines(says) {   // one short line at a time, each on screen for exactly as long as it is being said
  const out = [];
  for (const s of says) for (const m of s.marks) {
    let bits = [m.text]; if (m.text.length > 78) { const mid = m.text.length / 2, cuts = [...m.text.matchAll(/, | and | so /g)].map(x => x.index + (x[0] === ', ' ? 1 : 0)).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)); if (cuts.length) bits = [m.text.slice(0, cuts[0]), m.text.slice(cuts[0]).trim()]; }
    let c = 0; for (const b of bits) { const a = s.at + m.at + (m.to - m.at) * c / m.text.length; c += b.length + 1; out.push([a, s.at + m.at + (m.to - m.at) * Math.min(1, c / m.text.length), b.trim()]); }
  }
  return out.map(([a, b, t], k) => [+a.toFixed(2), +Math.min(b + .25, k + 1 < out.length ? out[k + 1][0] - .02 : b + .25).toFixed(2), t]);
}
const captions = L => 'WEBVTT\n\n' + L.map(([a, b, t]) => `${stamp(a)} --> ${stamp(b)}\n${t}\n`).join('\n');
async function make(browser, T, shape) {
  const S = SHAPE[shape], dir = path.join(WORK, T.id, shape), saved = path.join(WORK, T.id, `take-${shape}.json`);
  const steps = T.steps.filter(s => !pick(s, 'skip', shape)), plan = steps.filter(s => s.step).map(s => s.step), said = [T.say, ...steps.map(s => pick(s, 'say', shape)), T.bye];
  if (!steps[0].step) throw new Error(`${T.id}: the first line needs  step: '…'`);
  const voice = DRY ? said.map(t => ({ secs: .05, marks: [{ at: 0, to: .05, text: t }] })) : speak(T.id, said);
  if (ONLY_SAY) { fs.writeFileSync(path.join(WORK, T.id, `say-${shape}.json`), JSON.stringify(said.map((show, i) => ({ show, file: voice[i].file })))); console.log(`  ${T.id} ${shape}: ${voice.reduce((a, v) => a + v.secs, 0).toFixed(0)}s of talking, ${said.join(' ').split(/\s+/).length} words`); return []; }
  let take;
  if (ONLY_CUT && fs.existsSync(saved)) take = JSON.parse(fs.readFileSync(saved));
  else { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); take = await film(browser, T, shape, steps, voice.slice(1, -1), dir); if (DRY) return take.problems; fs.writeFileSync(saved, JSON.stringify(take));
    const gaps = take.frames.length / take.took.total; console.log(`  ${T.id} ${shape}: filmed ${take.took.total.toFixed(0)}s, ${gaps.toFixed(0)} pictures a second`); }
  if (ONLY_FILM) return take.problems;

  /* where everything lands: the opening plan, each line, the ending */
  const intro = voice[0].secs + .6, at = t => intro + t, end = at(take.took.total), total = end + voice.at(-1).secs + 1.3; let k = 0;
  const beats = steps.map((s, i) => ({ at: at(take.took.times[i]), step: s.step ? ++k : k, h: pick(s, 'h', shape), y: pick(s, 'y', shape), sub: pick(s, 'sub', shape) }));
  const wipes = beats.filter((b, i) => steps[i].step).map(b => ({ at: b.at - .3 })), pops = spread(voice[0], steps.filter(s => s.step).map(s => s.cue || s.step), .35, .85).map(t => t + .3);
  const bye = voice.at(-1), nextAt = end + .45 + (when(bye, T.cue || 'next') ?? bye.secs * .6), checks = plan.map((p, i) => end + .5 + i * Math.min(.38, (nextAt - end - .6) / plan.length));
  const says = [{ at: .35, ...voice[0] }, ...beats.map((b, i) => ({ at: b.at + (steps[i].step ? .1 : .05), ...voice[i + 1] })), { at: end + .45, ...bye }];
  const octx = await browser.newContext({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: 1 }), next = T.next && script(T.next);
  const art = await draw(await octx.newPage(), dir, shape, { plan, beats, h: T.h || T.title, y: T.y, sub: T.sub, endH: T.endH || 'That\'s', endY: T.endY || 'it.', next: next && next.title }); await octx.close();
  const name = T.id + (shape === 'phone' ? '-phone' : ''), file = path.join(dir, 'plan.json'), mp4 = path.join(OUT, name + '.mp4'); fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ w: S.w, h: S.h, ui: S.ui, bar: S.bar, zoom: S.zoom, fill: S.fill, view: { w: take.view.width, h: take.view.height }, total, intro, pageEnd: end, poster: intro - .45, beats: beats.map(({ at, step }) => ({ at, step })), wipes, pops, checks, nextAt, ...art,
    camera: take.cam.filter(c => c.box || c.at >= 0), frames: take.frames, taps: take.taps.map(at), says: says.map(({ at, file }) => ({ at, file })), music: path.join(HERE, 'music', T.music || 'friday-lights.mp3'), tmp: dir, mp4, jpg: path.join(OUT, name + '.jpg') }));
  run(PY, [path.join(HERE, 'compose.py'), file]);
  const L = lines(says), jump = beats.filter((b, i) => steps[i].step).map((b, i) => [plan[i], +(b.at).toFixed(2)]);
  fs.writeFileSync(path.join(OUT, name + '.vtt'), captions(L));
  fs.writeFileSync(path.join(OUT, name + '.words.js'), `/* written by tools/tutorials/make.js: the steps and every spoken line. walk.js reads it */\nwindow.GFNWalk && GFNWalk.words(${JSON.stringify(name)}, ${JSON.stringify({ len: +total.toFixed(1), steps: jump, lines: L })});\n`);
  const words = said.join(' ').split(/\s+/).length; console.log(`  ${name}.mp4  ${total.toFixed(0)}s  ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB  ${(words / total * 60).toFixed(0)} words a minute`);
  return take.problems;
}

(async () => {
  /* the browser gets a pretend microphone that says yes without asking, so a script can press a Record button */
  const FLAGS = ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
  fs.mkdirSync(WORK, { recursive: true }); const browser = await chromium.launch({ args: FLAGS }); let bad = 0;
  for (const id of ids.length ? ids : all) {
    if (!all.includes(id)) { console.log(`No script called ${id}. There are: ${all.join(', ')}`); bad++; continue; }
    const T = script(id); console.log(`${id}: ${T.title}`); fs.mkdirSync(path.join(WORK, id), { recursive: true });
    let b = browser;
    if (T.mic && !DRY && !ONLY_CUT) {   // that microphone "hears" this line, over and over, so the level bar moves the way it does for a person
      const heard = path.join(WORK, id, 'mic.wav'); run('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-y', '-i', speak(id, [T.mic])[0].file, '-af', 'apad=pad_dur=1.2', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', heard]);
      b = await chromium.launch({ args: [...FLAGS, '--use-file-for-fake-audio-capture=' + heard] });
    }
    for (const shape of only.filter(s => !T.only || T.only === s)) { const problems = await make(b, T, shape); problems.forEach(p => console.log('  ! ' + p)); bad += problems.length; }
    if (b !== browser) await b.close();
  }
  await browser.close(); if (DRY) console.log(`Dry run pictures: ${WORK}/<id>/dry-*.png`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
