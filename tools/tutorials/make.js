/* Records the tutorial videos: the real pages, a voice walking through them, the words on screen.
   Every tutorial comes out twice: one for computers (1280×720, desktop layout) and one for phones (720×1280, phone layout).

     node tools/tutorials/make.js                 every tutorial, both shapes
     node tools/tutorials/make.js parent cutter   just these
     node tools/tutorials/make.js basics --phone  just the phone one      (--desk for the other)
     node tools/tutorials/make.js basics --dry    run the steps fast, no video: checks every button is still where the script says

   A script that records sound on the page (the Play Cutter's voice-over) gives a line for the microphone to "hear":  mic: 'Great block by number twelve.'

   Needs: a local copy of the three sites answering at $TUT_BASE (default http://localhost:8080, with /sites/app/… paths),
   ffmpeg, Playwright with Chromium, and the voice (see say.py). Scripts live in scripts/<id>.js. Results go to sites/app/assets/walk/. */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { execFileSync } = require('child_process');
const HERE = __dirname, ROOT = path.join(HERE, '..', '..'), OUT = process.env.TUT_OUT || path.join(ROOT, 'sites', 'app', 'assets', 'walk');
const BASE = process.env.TUT_BASE || 'http://localhost:8080', WORK = process.env.TUT_WORK || path.join(os.tmpdir(), 'gfn-tutorials');
const args = process.argv.slice(2), DRY = args.includes('--dry'), only = args.includes('--phone') ? ['phone'] : args.includes('--desk') ? ['desk'] : ['desk', 'phone'];
const ids = args.filter(a => !a.startsWith('--')), all = fs.readdirSync(path.join(HERE, 'scripts')).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3));
const wait = ms => new Promise(r => setTimeout(r, ms));
const ff = (...a) => { try { return execFileSync('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-y', ...a], { stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { throw new Error('ffmpeg: ' + String(e.stderr).slice(0, 1500)); } };

/* the two shapes. ui: where the page sits in the picture. band: where the words sit. */
const SHAPE = {
  desk: { w: 1280, h: 720, view: { width: 1280, height: 620 }, page: 1024, ui: { x: 0, y: 0, w: 1280, h: 620 }, band: { x: 0, y: 620, w: 1280, h: 100 }, bar: 8 },
  phone: { w: 720, h: 1280, view: { width: 720, height: 1012 }, page: 390, ui: { x: 0, y: 252, w: 720, h: 1012 }, band: { x: 0, y: 0, w: 720, h: 252 }, bar: 16, touch: true }
};
const INTRO = 2.2, OUTRO = 3.4, GAP = .45;

/* ---------------------------------------------------------------- the voice */
function speak(id, lines) {
  const dir = path.join(WORK, id, 'say'); fs.mkdirSync(dir, { recursive: true });
  const voice = (process.env.TUT_SID || '3') + '@' + (process.env.TUT_SPEED || '1.0');
  const jobs = lines.map(text => ({ text, out: path.join(dir, crypto.createHash('sha1').update(voice + text).digest('hex').slice(0, 12) + '.wav') }));
  const todo = jobs.filter(j => !fs.existsSync(j.out));
  if (todo.length) { const f = path.join(dir, 'jobs.json'); fs.writeFileSync(f, JSON.stringify(todo)); execFileSync('python3', [path.join(HERE, 'say.py'), f], { stdio: ['ignore', 'pipe', 'pipe'] }); }
  return jobs.map(j => ({ file: j.out, secs: +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', j.out]).toString().trim() }));
}

/* ---------------------------------------------------------------- what runs inside the page: a pointer, a ring, a tap */
const IN_PAGE = `(() => {
  if (window.__tut) return;
  const css = document.createElement('style');
  css.textContent = '.demo-banner,.demo-only,.demo-logins,.test-game,.gd-fab,.gd-panel,.gd-tip,.gt-card,.gt-ring,.gc,.gc-pill,.gc-ring,.sample-bar,#intro,#gfnModal .stripe-note{display:none!important}' +
    '.tut-ring{position:fixed;z-index:2147483600;pointer-events:none;border-radius:12px;border:3px solid #ffd200;box-shadow:0 0 0 6px rgba(255,210,0,.3),0 0 0 9999px rgba(0,0,0,.28);transition:opacity .25s;opacity:0}' +
    '.tut-cur{position:fixed;z-index:2147483646;pointer-events:none;left:0;top:0;width:26px;height:26px;margin:-3px 0 0 -3px;will-change:transform}' +
    '.tut-cur.finger{width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.38);border:2px solid rgba(255,255,255,.9);box-shadow:0 2px 10px rgba(0,0,0,.4);opacity:0;transition:opacity .2s}' +
    '.tut-cur.finger.on{opacity:1}.tut-cur.down{filter:brightness(.8)}.tut-cur.finger.down{background:rgba(255,210,0,.6)}' +
    '.tut-tap{position:fixed;z-index:2147483645;pointer-events:none;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;border:3px solid #ffd200;animation:tutTap .55s ease-out forwards}@keyframes tutTap{to{transform:scale(4.2);opacity:0}}';
  const add = () => {
    (document.head || document.documentElement).appendChild(css);
    const finger = matchMedia('(pointer: coarse)').matches || innerWidth < 600, cur = document.createElement('div'), ring = document.createElement('div');
    cur.className = 'tut-cur' + (finger ? ' finger' : ''); ring.className = 'tut-ring';
    if (!finger) cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7.5 19 2.6-7.4L20.5 11z" fill="#fff" stroke="#0a0a0c" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.documentElement.append(ring, cur);
    let at = null, to = null, el = null, box = null; try { at = JSON.parse(sessionStorage.getItem('__tut')); } catch (e) {}
    at = at || { x: innerWidth * .55, y: innerHeight * .6 };
    const put = () => { cur.style.transform = 'translate(' + at.x + 'px,' + at.y + 'px)'; };
    put();
    /* every frame: the ring sits on the thing (it may be sliding or scrolling), the pointer glides toward it */
    (function tick() {
      if (el && el.isConnected) { const r = el.getBoundingClientRect(), p = 6;
        if (r.width > 2) { box = { x: r.left, y: r.top, w: r.width, h: Math.min(r.height, 300) }; to = { x: box.x + Math.min(box.w / 2, 260), y: box.y + Math.min(box.h / 2, 120) };
          ring.style.left = box.x - p + 'px'; ring.style.top = box.y - p + 'px'; ring.style.width = box.w + p * 2 + 'px'; ring.style.height = box.h + p * 2 + 'px'; ring.style.opacity = 1; } }
      if (to) { const dx = to.x - at.x, dy = to.y - at.y; if (Math.abs(dx) + Math.abs(dy) > .5) { at = { x: at.x + dx * .16, y: at.y + dy * .16 }; put(); } }
      requestAnimationFrame(tick);
    })();
    addEventListener('pagehide', () => { try { sessionStorage.setItem('__tut', JSON.stringify(at)); } catch (e) {} });
    window.__tut = {
      aim(e) { el = e; cur.classList.add('on'); },
      down() { if (to) { at = to; put(); } cur.classList.add('down'); const t = document.createElement('div'); t.className = 'tut-tap'; t.style.left = at.x + 'px'; t.style.top = at.y + 'px'; document.documentElement.appendChild(t); setTimeout(() => t.remove(), 700); setTimeout(() => cur.classList.remove('down'), 220); },
      up() { el = null; ring.style.opacity = 0; },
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
async function aim(pg, sel, problems, label, still) {   // still: don't scroll the page to it (for a button on a sheet pinned to the screen, where scrolling only moves what's behind it)
  let loc = null; for (let i = 0; i < 20 && !loc; i++) { loc = await target(pg, sel); if (!loc) await wait(250); }
  if (!loc) { problems.push(`${label}: nothing on the page matches ${sel}`); return null; }
  await loc.evaluate((e, still) => { const r = e.getBoundingClientRect(); if (!still && (r.top < 70 || r.bottom > innerHeight - 70)) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); window.__tut && __tut.aim(e); }, !!still).catch(() => {});
  await wait(DRY ? 150 : 650);
  return loc;
}
async function press(pg, loc, mobile) {
  await pg.evaluate(() => window.__tut && __tut.down()).catch(() => {}); await wait(DRY ? 0 : 180);
  if (mobile) await loc.tap({ timeout: 4000 }).catch(() => loc.click({ timeout: 4000, force: true })); else await loc.click({ timeout: 4000 }).catch(() => loc.click({ timeout: 4000, force: true }));
  await pg.evaluate(() => window.__tut && __tut.up()).catch(() => {});
}
async function play(pg, T, shape, voice, problems) {
  const S = SHAPE[shape], t0 = Date.now(), times = [];
  for (let i = 0; i < T.steps.length; i++) {
    const s = T.steps[i], label = `${T.id} ${shape} step ${i + 1}`, secs = voice[i].secs, start = Date.now(); times.push((start - t0) / 1000);
    const go = pick(s, 'go', shape), before = pick(s, 'before', shape), point = pick(s, 'point', shape), click = pick(s, 'click', shape), after = pick(s, 'after', shape);
    const fill = pick(s, 'fill', shape) || (pick(s, 'type', shape) ? [pick(s, 'type', shape)] : null), slow = !pick(s, 'fill', shape);
    if (go) { await pg.goto(BASE + go, { waitUntil: 'load' }).catch(e => problems.push(`${label}: ${go} didn't open (${e.message.split('\n')[0]})`)); await wait(DRY ? 300 : 700); }
    if (before) await before(pg, shape).catch(e => problems.push(`${label}: before() failed: ${e.message.split('\n')[0]}`));
    const until = async ms => { const left = start + (DRY ? Math.min(ms, 60) : ms) - Date.now(); if (left > 0) await wait(left); };
    if (fill) { await until(Math.min(900, secs * 300));
      for (const [sel, text] of fill) { const loc = await aim(pg, sel, problems, label); if (!loc) continue; await press(pg, loc, S.touch); if (text) await pg.keyboard.type(text, { delay: DRY ? 0 : slow ? 110 : 60 }); await wait(DRY ? 0 : 250); } }
    if (point || click) {
      const loc = await aim(pg, click || point, problems, label, pick(s, 'still', shape));
      if (loc && click) { await until(Math.max(1100, secs * 1000 - 500)); await press(pg, loc, S.touch); }
    } else if (!fill) await pg.evaluate(() => window.__tut && __tut.rest()).catch(() => {});
    if (after) { await wait(DRY ? 100 : 350); await after(pg, shape).catch(e => problems.push(`${label}: after() failed: ${e.message.split('\n')[0]}`)); }
    await until(Math.max(secs * 1000 + GAP * 1000, (pick(s, 'hold', shape) || 0) * 1000 + secs * 1000, click ? secs * 1000 + 1300 : 0));
    if (DRY) await pg.screenshot({ path: path.join(WORK, T.id, `dry-${shape}-${String(i + 1).padStart(2, '0')}.png`) }).catch(() => {});
  }
  return { times, total: (Date.now() - t0) / 1000 };
}

/* ---------------------------------------------------------------- the words: drawn by the browser so they look like the site */
const font = fs.readFileSync(path.join(ROOT, 'sites', 'app', 'assets', 'fonts', 'anton.ttf')).toString('base64');
const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const LOGO = '<span class="logo"><i></i>GAMEFILM <em>NOW</em></span>';
function words(shape, kind, d) {
  const S = SHAPE[shape], B = S.band, phone = shape === 'phone';
  const base = `<style>@font-face{font-family:Anton;src:url(data:font/ttf;base64,${font})}@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap');
    *{box-sizing:border-box;margin:0}html,body{width:${S.w}px;height:${S.h}px;background:transparent;font-family:Inter,system-ui,sans-serif;color:#fff;overflow:hidden}
    .logo{display:inline-flex;align-items:center;gap:.5em;font-family:Anton;letter-spacing:.03em}.logo em{font-style:normal;color:#ffd200}.logo i{width:1.5em;height:1.5em;border-radius:.32em;background:#ffd200;position:relative}
    .logo i:after{content:"";position:absolute;left:54%;top:50%;transform:translate(-50%,-50%);border:solid transparent;border-width:.34em 0 .34em .56em;border-left-color:#0a0a0c}
    .band{position:absolute;left:${B.x}px;top:${B.y}px;width:${B.w}px;height:${B.h}px;background:#0a0a0c;display:flex;${phone ? 'flex-direction:column;justify-content:center;padding:18px 34px 14px;border-bottom:2px solid #24262c' : 'align-items:center;gap:26px;padding:0 34px 8px;border-top:2px solid #24262c'}}
    .n{font-weight:800;color:#ffd200;font-size:${phone ? 22 : 20}px;letter-spacing:.06em;white-space:nowrap}
    h1{font-family:Anton;font-weight:400;text-transform:uppercase;line-height:1.04;letter-spacing:.01em;font-size:${phone ? 62 : 40}px}h1 em{font-style:normal;color:#ffd200}
    p{color:#b9bec8;font-size:${phone ? 27 : 20}px;line-height:1.3;margin-top:${phone ? 8 : 2}px}
    .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.top .logo{font-size:22px}
    .card{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 0,#1b1d24 0,#0a0a0c 62%);display:flex;flex-direction:column;justify-content:center;padding:0 ${phone ? 56 : 110}px}
    .card:before{content:"";position:absolute;inset:auto 0 0 0;height:${phone ? 150 : 96}px;background:repeating-linear-gradient(90deg,#1d5c33 0 9.6%,#1a522e 9.6% 10%,rgba(255,255,255,.55) 10% 10.25%)}
    .card .logo{font-size:${phone ? 40 : 34}px;margin-bottom:${phone ? 44 : 30}px}.card h1{font-size:${phone ? 104 : 92}px}.card p{font-size:${phone ? 36 : 28}px;margin-top:22px;max-width:22em}</style>`;
  if (kind === 'card') return `${base}<div class="card">${LOGO}<h1>${esc(d.h)} <em>${esc(d.y || '')}</em></h1><p>${esc(d.sub || '')}</p></div>`;
  const head = `<h1>${esc(d.h)} <em>${esc(d.y || '')}</em></h1>${d.sub ? `<p>${esc(d.sub)}</p>` : ''}`;
  return base + (phone ? `<div class="band"><div class="top">${LOGO}<span class="n">${d.n}</span></div>${head}</div>` : `<div class="band"><span class="n">${d.n}</span><div style="flex:1;min-width:0">${head}</div>${LOGO.replace('class="logo"', 'class="logo" style="font-size:22px"')}</div>`);
}

/* ---------------------------------------------------------------- one tutorial, one shape */
async function make(browser, T, shape) {
  const S = SHAPE[shape], dir = path.join(WORK, T.id, shape), problems = []; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const steps = T.steps.filter(s => !pick(s, 'skip', shape)), said = [T.say || `${T.title}.`, ...steps.map(s => pick(s, 'say', shape)), T.bye || 'That\'s it. If you get stuck, tap the question mark on any page.'];
  const voice = DRY ? said.map(() => ({ secs: .05 })) : speak(T.id, said), intro = Math.max(INTRO, voice[0].secs + .5), outro = Math.max(OUTRO, voice.at(-1).secs + 1);
  const view = (T[shape] && T[shape].view) || S.view;
  /* Florida time, so the sample games' days and kickoffs line up the way a family there would see them */
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 1, isMobile: true, hasTouch: !!S.touch, reducedMotion: 'no-preference', timezoneId: 'America/New_York', locale: 'en-US', recordVideo: DRY ? undefined : { dir, size: view } });
  await ctx.addInitScript(IN_PAGE); await ctx.addInitScript(() => { try { localStorage.setItem('gfn_api_base', '/api'); localStorage.setItem('gfn_basics_hidden', '1'); } catch (e) {} });
  await ctx.route(() => true, async (route, req) => {   // the page is laid out S.page wide and drawn bigger, so it stays sharp and easy to read (a script can ask for its own width: desk: { page: 1280 })
    if (req.resourceType() !== 'document') return route.continue();
    try { const res = await route.fetch(); await route.fulfill({ response: res, body: (await res.text()).replace(/<meta name="viewport"[^>]*>/i, `<meta name="viewport" content="width=${(T[shape] && T[shape].page) || S.page}">`) }); } catch (e) { route.continue().catch(() => {}); }
  });
  const born = Date.now(), pg = await ctx.newPage(); pg.on('pageerror', e => /ViewTransition|Transition was/.test(e.message) || problems.push(`${T.id} ${shape}: page error: ${String(e.message).slice(0, 160)}`));
  if (T.start) await pg.goto(BASE + ((T[shape] && T[shape].start) || T.start), { waitUntil: 'load' }).catch(e => problems.push(`${T.id}: start page didn't open`));
  if (T.setup) await T.setup(pg, shape).catch(e => problems.push(`${T.id} ${shape}: setup failed: ${e.message.split('\n')[0]}`));
  await wait(DRY ? 200 : Math.max(0, born + intro * 1000 - Date.now()));
  const lead = (Date.now() - born) / 1000, run = await play(pg, { ...T, steps }, shape, voice.slice(1, -1), problems);
  await pg.evaluate(() => window.__tut && __tut.rest()).catch(() => {}); await wait(DRY ? 0 : outro * 1000);
  const video = pg.video(); await ctx.close();
  if (DRY) return problems;
  const raw = await video.path(), total = lead + run.total + outro;
  /* the recording starts a moment after the page is asked for: find that moment so the words and the voice land on the right frame */
  const rawLen = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]).toString().trim(), late = Math.max(0, Math.min(1.5, total - rawLen));
  const at = t => Math.max(0, t - late);
  fs.writeFileSync(path.join(dir, 'timing.json'), JSON.stringify({ lead, late, total, steps: run.times.map(t => +(lead + t - late).toFixed(2)) }));

  /* the words for every step, the opening card and the closing card */
  const octx = await browser.newContext({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: 1 }), op = await octx.newPage(), pics = [];
  const draw = async (name, html) => { await op.setContent(html, { waitUntil: 'networkidle' }); await op.evaluate(() => document.fonts.ready); const f = path.join(dir, name + '.png'); await op.screenshot({ path: f, omitBackground: true }); return f; };
  const shown = steps.map((s, i) => i);
  pics.push({ f: await draw('intro', words(shape, 'card', { h: T.h || T.title, y: T.y, sub: T.sub })), a: 0, b: at(lead), hard: true });
  for (let k = 0; k < shown.length; k++) { const i = shown[k], s = steps[i]; pics.push({ f: await draw('s' + i, words(shape, 'band', { h: pick(s, 'h', shape), y: pick(s, 'y', shape), sub: pick(s, 'sub', shape), n: `${k + 1} / ${shown.length}` })), a: at(lead + run.times[i]), b: at(k + 1 < shown.length ? lead + run.times[shown[k + 1]] : lead + run.total) }); }
  pics.push({ f: await draw('outro', words(shape, 'card', { h: T.endH || 'That\'s it.', y: T.endY || '', sub: T.endSub || 'Stuck? Tap the ? on any page.' })), a: at(lead + run.total + .3), b: total + 5, hard: true });
  await octx.close();

  /* put it together: page, words, the yard line that fills as it goes, the voice, a little music */
  const says = [{ at: .25, f: voice[0].file }, ...shown.map(i => ({ at: at(lead + run.times[i] + .15), f: voice[i + 1].file })), { at: at(lead + run.total + .5), f: voice.at(-1).file }];
  const music = path.join(ROOT, 'sites', 'app', 'assets', 'music', T.music || 'friday-lights.mp3'), inputs = ['-i', raw], T2 = total.toFixed(2);
  pics.forEach((p, k) => { const card = p.hard, len = k === 0 ? p.b : card ? total - p.a : total; inputs.push('-loop', '1', '-framerate', card ? '25' : '5', '-t', len.toFixed(2), '-i', p.f); });
  says.forEach(s => inputs.push('-i', s.f)); inputs.push('-stream_loop', '-1', '-i', music);
  const nP = pics.length, nS = says.length, U = S.ui; let g = `color=c=0x0a0a0c:s=${S.w}x${S.h}:r=25:d=${T2}[bg];[0:v]fps=25,scale=${U.w}:${U.h}:flags=lanczos,setsar=1[ui];[bg][ui]overlay=${U.x}:${U.y}[v0];`;
  pics.forEach((p, k) => {
    if (k === 0) g += `[1:v]format=rgba,fade=t=out:st=${(p.b - .35).toFixed(2)}:d=0.35:alpha=1[p0];[v0][p0]overlay=0:0:eof_action=pass[v1];`;                                   // the opening card, then it fades to the page
    else if (p.hard) g += `[${k + 1}:v]format=rgba,fade=t=in:st=0:d=0.3:alpha=1,setpts=PTS+${p.a.toFixed(2)}/TB[p${k}];[v${k}][p${k}]overlay=0:0:eof_action=pass[v${k + 1}];`;   // the closing card fades in at the end
    else g += `[v${k}][${k + 1}:v]overlay=0:0:enable='between(t,${p.a.toFixed(2)},${p.b.toFixed(2)})'[v${k + 1}];`;                                                               // the words for one step
  });
  g += `color=c=0x24262c:s=${S.w}x${S.bar}:r=25:d=${T2}[track];color=c=0xffd200:s=${S.w}x${S.bar}:r=25:d=${T2}[fill];[v${nP}][track]overlay=0:${S.h - S.bar}[vt];[vt][fill]overlay=x='-W+W*t/${T2}':y=${S.h - S.bar},format=yuv420p[v];`;
  says.forEach((s, k) => { g += `[${nP + 1 + k}:a]aresample=48000,adelay=${Math.round(s.at * 1000)}:all=1[a${k}];`; });
  g += `${says.map((s, k) => `[a${k}]`).join('')}amix=inputs=${nS}:normalize=0:duration=longest,loudnorm=I=-17:TP=-2:LRA=9,aresample=48000[voice];[${nP + 1 + nS}:a]aresample=48000,volume=0.06,afade=t=in:d=1.5,afade=t=out:st=${(total - 2).toFixed(2)}:d=2[bed];[voice][bed]amix=inputs=2:normalize=0:duration=first,apad[a]`;
  const name = T.id + (shape === 'phone' ? '-phone' : ''), mp4 = path.join(OUT, name + '.mp4');
  ff(...inputs, '-filter_complex', g, '-map', '[v]', '-map', '[a]', '-t', T2, '-c:v', 'libx264', '-preset', 'medium', '-crf', '29', '-maxrate', '700k', '-bufsize', '2800k', '-g', '125', '-c:a', 'aac', '-b:a', '64k', '-ac', '1', '-movflags', '+faststart', mp4);
  const stamp = t => { const ms = Math.round(Math.max(0, t) * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`; };
  fs.writeFileSync(path.join(OUT, name + '.vtt'), 'WEBVTT\n\n' + says.map((s, k) => `${stamp(s.at)} --> ${stamp(Math.min(total, k + 1 < says.length ? says[k + 1].at - .1 : total))}\n${said[k]}\n`).join('\n'));
  ff('-ss', (lead - .8).toFixed(2), '-i', mp4, '-frames:v', '1', '-q:v', '4', path.join(OUT, name + '.jpg'));
  console.log(`  ${name}.mp4  ${total.toFixed(0)}s  ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB`);
  return problems;
}

(async () => {
  /* the browser gets a pretend microphone that says yes without asking, so a script can press a Record button */
  const FLAGS = ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
  fs.mkdirSync(WORK, { recursive: true }); const browser = await chromium.launch({ args: FLAGS }); let bad = 0;
  for (const id of ids.length ? ids : all) {
    if (!all.includes(id)) { console.log(`No script called ${id}. There are: ${all.join(', ')}`); bad++; continue; }
    const T = { id, ...require(path.join(HERE, 'scripts', id + '.js')) }; console.log(`${id}: ${T.title}`); fs.mkdirSync(path.join(WORK, id), { recursive: true });
    let b = browser;
    if (T.mic && !DRY) {   // that microphone "hears" this line, over and over, so the level bar moves the way it does for a person
      const heard = path.join(WORK, id, 'mic.wav'); ff('-i', speak(id, [T.mic])[0].file, '-af', 'apad=pad_dur=1.2', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', heard);
      b = await chromium.launch({ args: [...FLAGS, '--use-file-for-fake-audio-capture=' + heard] });
    }
    for (const shape of only.filter(s => !T.only || T.only === s)) { const problems = await make(b, T, shape); problems.forEach(p => console.log('  ! ' + p)); bad += problems.length; }
    if (b !== browser) await b.close();
  }
  await browser.close(); if (DRY) console.log(`Dry run pictures: ${WORK}/<id>/dry-*.png`); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
