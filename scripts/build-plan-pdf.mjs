/* ============================================================
   Build the branded PDF of MASTER-PLAN.md
   Usage:  node scripts/build-plan-pdf.mjs
   Needs:  npm i marked playwright-core   (Chromium at PW_CHROME or /opt/pw-browsers)
   Output: deliverables/GameFilmNow-Master-Plan.pdf
   ============================================================ */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { chromium } from 'playwright-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'deliverables');
mkdirSync(OUT_DIR, { recursive: true });

/* ---------- locate Chromium ---------- */
function findChrome() {
  if (process.env.PW_CHROME) return process.env.PW_CHROME;
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
  if (!existsSync(base)) throw new Error('No browser dir at ' + base);
  const dir = readdirSync(base).filter(d => d.startsWith('chromium') && !d.includes('headless_shell')).sort().pop();
  return join(base, dir, 'chrome-linux', 'chrome');
}

/* ---------- read + split source ---------- */
const md = readFileSync(join(ROOT, 'MASTER-PLAN.md'), 'utf8');
const firstRule = md.indexOf('\n---\n');
const front = md.slice(0, firstRule);
const body = md.slice(firstRule + 5);

const version = (front.match(/\*\*Version:\*\*\s*(.+)/) || [, '1.0'])[1].trim();
const readNoteMd = (front.match(/^> \*\*How to read this\.\*\*([\s\S]*?)$/m) || [, ''])[1]
  .replace(/\n> ?/g, ' ').trim();

/* ---------- markdown → html ---------- */
marked.setOptions({ gfm: true, breaks: false, mangle: false, headerIds: false });
let html = marked.parse(body);
const readNote = marked.parseInline(readNoteMd);

/* anchor ids + TOC */
const toc = [];
html = html.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (m, lvl, inner) => {
  const text = inner.replace(/<[^>]+>/g, '').trim();
  const id = 'h' + toc.length;
  toc.push({ lvl: +lvl, text, id });
  return `<h${lvl} id="${id}">${inner}</h${lvl}>`;
});

/* wide tables get a tighter type scale so 10-column matrices stay readable */
html = html.replace(/<table>[\s\S]*?<\/table>/g, t => {
  const cols = (t.match(/<tr>[\s\S]*?<\/tr>/) || [''])[0].split('<th').length - 1;
  const cls = cols >= 9 ? 'xwide' : cols >= 7 ? 'wide' : '';
  return cls ? t.replace('<table>', `<table class="${cls}">`) : t;
});

/* ---------- Anton, embedded so the PDF is self-contained ---------- */
const anton = readFileSync(join(ROOT, 'sites/app/assets/fonts/anton.ttf')).toString('base64');

const tocHtml = toc.filter(t => t.lvl === 2 || /^\d+\.\d/.test(t.text))
  .map(t => t.lvl === 2
    ? `<a class="toc-part" href="#${t.id}"><span>${t.text}</span></a>`
    : `<a class="toc-sub" href="#${t.id}"><span>${t.text}</span></a>`).join('\n');

const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>GameFilmNow — The Master Plan</title>
<style>
@font-face{font-family:'Anton';src:url(data:font/ttf;base64,${anton}) format('truetype');font-weight:400;font-display:block}

:root{
  --ink:#14161a; --body:#2c3138; --muted:#6b7280; --line:#dfe3e8;
  --yellow:#ffd200; --yellow-deep:#c9a300; --black:#0a0a0c; --panel:#f6f7f9;
  --display:'Anton','Liberation Sans Narrow','Arial Narrow',sans-serif;
  --sans:'Liberation Sans',Arial,'Noto Color Emoji',sans-serif;
}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font-family:var(--sans);font-size:9.9pt;line-height:1.55;color:var(--body);
     font-variant-numeric:tabular-nums}

/* ---------- cover ---------- */
.cover{margin:-16mm -15mm 0;height:252mm;background:var(--black);color:#fff;position:relative;
       padding:26mm 20mm 0;overflow:hidden;break-after:page}
.cover::before{content:"";position:absolute;inset:0;
  background:repeating-linear-gradient(115deg,transparent 0 34px,rgba(255,255,255,.028) 34px 36px)}
.cover::after{content:"";position:absolute;left:0;right:0;bottom:0;height:9mm;background:var(--yellow)}
.cover>*{position:relative}
.cv-mark{display:inline-flex;align-items:center;gap:8px;font-family:var(--display);font-size:15pt;
  letter-spacing:.04em;text-transform:uppercase}
.cv-mark i{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;
  background:var(--yellow);color:#000;border-radius:5px;font-style:normal;font-size:11pt;padding-left:2px}
.cv-mark b{color:var(--yellow);font-weight:400}
.cv-rule{width:46mm;height:3px;background:var(--yellow);margin:30mm 0 8mm}
.cover h1{font-family:var(--display);font-size:56pt;line-height:.92;margin:0;letter-spacing:.005em;
  text-transform:uppercase;color:#fff}
.cover h1 em{font-style:normal;color:var(--yellow);display:block}
.cv-sub{font-size:13pt;color:#c8ccd4;margin:9mm 0 0;max-width:120mm;line-height:1.45}
.cv-meta{position:absolute;left:20mm;right:20mm;bottom:22mm;display:flex;gap:14mm;
  border-top:1px solid rgba(255,255,255,.16);padding-top:6mm}
.cv-meta div{font-size:8.6pt;color:#8d939d}
.cv-meta b{display:block;font-family:var(--display);font-size:11pt;color:#fff;letter-spacing:.03em;
  text-transform:uppercase;font-weight:400;margin-top:2px}

/* ---------- contents ---------- */
.contents{break-after:page}
.contents h2{font-family:var(--display);font-size:26pt;text-transform:uppercase;color:var(--ink);
  margin:0 0 2mm;letter-spacing:.01em;border:0;padding:0}
.contents .kicker{height:3px;width:26mm;background:var(--yellow);margin-bottom:7mm}
.readnote{background:var(--panel);border-left:4px solid var(--yellow);padding:5mm 6mm;margin:0 0 8mm;
  font-size:9.4pt;color:var(--ink)}
.contents a{border-bottom:0}
.toc-part{display:flex;justify-content:space-between;text-decoration:none;color:var(--ink);
  font-family:var(--display);font-size:11.5pt;text-transform:uppercase;letter-spacing:.02em;
  margin:5.5mm 0 1.5mm;padding-bottom:1.5mm;border-bottom:2px solid var(--yellow) !important}
.toc-sub{display:block;text-decoration:none;color:var(--muted);font-size:9pt;margin:1.1mm 0 1.1mm 6mm}

/* ---------- headings ---------- */
h2{font-family:var(--display);font-size:23pt;line-height:1.02;text-transform:uppercase;color:var(--ink);
   letter-spacing:.01em;margin:0 0 6mm;padding:0 0 4mm;border-bottom:4px solid var(--yellow);
   break-before:page;break-after:avoid}
h3{font-family:var(--display);font-size:13pt;text-transform:uppercase;letter-spacing:.03em;
   color:var(--ink);margin:8mm 0 2.5mm;break-after:avoid}
h3::before{content:"";display:inline-block;width:9px;height:9px;background:var(--yellow);
   margin-right:7px;transform:translateY(-1px)}
h4{font-size:10.4pt;color:var(--ink);margin:5mm 0 1.5mm;break-after:avoid}
p{margin:0 0 3.2mm}
strong{color:var(--ink)}
a{color:var(--ink);text-decoration:none;border-bottom:1px solid var(--yellow-deep)}
em{color:inherit}
hr{border:0;border-top:1px solid var(--line);margin:7mm 0}

/* ---------- lists ---------- */
ul,ol{margin:0 0 3.5mm;padding-left:5.5mm}
li{margin:0 0 1.4mm}
li::marker{color:var(--yellow-deep)}

/* ---------- tables ---------- */
table{width:100%;border-collapse:collapse;margin:3mm 0 5mm;font-size:8.8pt;break-inside:auto}
thead{display:table-header-group}
th{background:var(--black);color:#fff;font-family:var(--display);font-weight:400;text-transform:uppercase;
   letter-spacing:.04em;font-size:8.2pt;text-align:left;padding:2.4mm 2.6mm;border:0}
th:first-child{border-left:3px solid var(--yellow)}
td{padding:2.2mm 2.6mm;border-bottom:1px solid var(--line);vertical-align:top}
tbody tr:nth-child(even){background:#fafbfc}
tr{break-inside:avoid}
table.wide{font-size:8.1pt}
table.wide th,table.wide td{padding:1.8mm 1.8mm}
table.xwide{font-size:7.2pt}
table.xwide th,table.xwide td{padding:1.4mm 1mm;text-align:center}
table.xwide th:first-child,table.xwide td:first-child{text-align:left;width:26%}

/* ---------- callouts ---------- */
blockquote{margin:4mm 0;padding:4mm 6mm;background:var(--panel);border-left:4px solid var(--yellow);
  color:var(--ink);font-size:9.6pt;break-inside:avoid}
blockquote p:last-child{margin-bottom:0}
blockquote strong{color:var(--black)}

pre{background:#0f1114;color:#e9edf2;padding:5mm 6mm;border-radius:6px;border-left:4px solid var(--yellow);
  font-family:'DejaVu Sans Mono','Liberation Mono',monospace;font-size:7.6pt;line-height:1.5;
  overflow:visible;white-space:pre-wrap;break-inside:avoid;margin:3.5mm 0 5mm}
code{font-family:'DejaVu Sans Mono','Liberation Mono',monospace;font-size:8.4pt;
  background:#eef0f3;padding:.5mm 1.2mm;border-radius:3px;color:var(--ink)}
pre code{background:none;padding:0;color:inherit;font-size:inherit}

/* keep short blocks together */
h3+p,h3+ul,h3+table,h4+p{break-before:avoid}
</style></head><body>

<section class="cover">
  <div class="cv-mark"><i>&#9654;</i>GameFilm<b>Now</b></div>
  <div class="cv-rule"></div>
  <h1>The Master<em>Plan</em></h1>
  <p class="cv-sub">What we do, what we&rsquo;re actually selling,<br>and how we scale it.</p>
  <div class="cv-meta">
    <div>Prepared for<b>The Owner, GameFilmNow</b></div>
    <div>Prepared by<b>Michael Quinn</b></div>
    <div>Version<b>${version}</b></div>
  </div>
</section>

<section class="contents">
  <h2>Contents</h2><div class="kicker"></div>
  <p class="readnote"><strong>How to read this.</strong> ${readNote}</p>
  ${tocHtml}
</section>

${html}
</body></html>`;

/* the same page is kept as a browser-readable deliverable */
writeFileSync(join(OUT_DIR, 'GameFilmNow-Master-Plan.html'), page);

const browser = await chromium.launch({ executablePath: findChrome() });
const p = await browser.newPage();
await p.setContent(page, { waitUntil: 'load' });
await p.emulateMedia({ media: 'print' });
await p.pdf({
  path: join(OUT_DIR, 'GameFilmNow-Master-Plan.pdf'),
  format: 'Letter',
  printBackground: true,
  margin: { top: '16mm', bottom: '15mm', left: '15mm', right: '15mm' },
  displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate: `<div style="width:100%;padding:0 15mm;font-family:Arial,sans-serif;font-size:7pt;
      color:#9aa0a8;display:flex;justify-content:space-between;">
      <span>GameFilmNow &middot; The Master Plan</span>
      <span class="pageNumber"></span></div>`,
});
await browser.close();
console.log('PDF written to deliverables/GameFilmNow-Master-Plan.pdf');
