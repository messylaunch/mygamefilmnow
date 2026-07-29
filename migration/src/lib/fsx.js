/* ============================================================
   fsx.js — filesystem helpers used by every stage.

   Rules enforced here:
   • Every write is atomic (tmp file + rename) so an interrupted
     run never leaves a half-written idmap or canonical file.
   • JSONL is the interchange format between stages; it streams,
     it appends, and it survives a crash mid-run.
   ============================================================ */

import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export function ensureDirSync(dir) {
  fsSync.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

export async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

export function existsSync(p) {
  return fsSync.existsSync(p);
}

export async function statOrNull(p) {
  try { return await fs.stat(p); } catch { return null; }
}

// ---------------------------------------------------------------- JSON

export async function readJson(p, fallback = undefined) {
  try {
    const txt = await fs.readFile(p, 'utf8');
    return JSON.parse(stripBom(txt));
  } catch (err) {
    if (fallback !== undefined && (err.code === 'ENOENT' || err instanceof SyntaxError)) return fallback;
    throw err;
  }
}

export function readJsonSync(p, fallback = undefined) {
  try {
    return JSON.parse(stripBom(fsSync.readFileSync(p, 'utf8')));
  } catch (err) {
    if (fallback !== undefined && (err.code === 'ENOENT' || err instanceof SyntaxError)) return fallback;
    throw err;
  }
}

/** Atomic: write to `<file>.tmp-<rand>` in the same dir, fsync, rename. */
export async function writeJson(p, data, { pretty = true } = {}) {
  const body = pretty ? JSON.stringify(data, null, 2) + '\n' : JSON.stringify(data) + '\n';
  return writeFileAtomic(p, body);
}

export async function writeFileAtomic(p, contents) {
  await ensureDir(path.dirname(p));
  const tmp = `${p}.tmp-${randomBytes(6).toString('hex')}`;
  const fh = await fs.open(tmp, 'w');
  try {
    await fh.writeFile(contents);
    await fh.sync();
  } finally {
    await fh.close();
  }
  await fs.rename(tmp, p);
  return p;
}

// ---------------------------------------------------------------- JSONL

/** Append one record or an array of records. Creates parent dirs. */
export async function appendJsonl(p, recordOrRecords) {
  const rows = Array.isArray(recordOrRecords) ? recordOrRecords : [recordOrRecords];
  if (!rows.length) return 0;
  await ensureDir(path.dirname(p));
  await fs.appendFile(p, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  return rows.length;
}

/** Atomically replace a whole JSONL file from any (async) iterable. */
export async function writeJsonl(p, iterable) {
  await ensureDir(path.dirname(p));
  const tmp = `${p}.tmp-${randomBytes(6).toString('hex')}`;
  const out = createWriteStream(tmp, { encoding: 'utf8' });
  let n = 0;
  try {
    for await (const rec of iterable) {
      if (rec === undefined) continue;
      if (!out.write(JSON.stringify(rec) + '\n')) {
        await new Promise(res => out.once('drain', res));
      }
      n++;
    }
    await new Promise((res, rej) => { out.end(err => (err ? rej(err) : res())); });
  } catch (err) {
    out.destroy();
    await fs.rm(tmp, { force: true });
    throw err;
  }
  await fs.rename(tmp, p);
  return n;
}

/**
 * Stream a JSONL file record by record. Missing file yields nothing.
 * Blank lines are skipped; a truncated final line (crash mid-append) is
 * reported through `onBadLine` rather than throwing, so resume works.
 */
export async function* readJsonl(p, { onBadLine } = {}) {
  if (!(await exists(p))) return;
  let lineNo = 0;
  for await (const line of readLines(p)) {
    lineNo++;
    const t = line.trim();
    if (!t) continue;
    try {
      yield JSON.parse(t);
    } catch (err) {
      if (onBadLine) onBadLine({ file: p, lineNo, line: t, error: err });
      else throw new Error(`${p}:${lineNo} is not valid JSON: ${err.message}`);
    }
  }
}

/** Count records without parsing them (progress bars, resume math). */
export async function countJsonl(p) {
  if (!(await exists(p))) return 0;
  let n = 0;
  for await (const line of readLines(p)) if (line.trim()) n++;
  return n;
}

/** Read a whole JSONL into an array. Only for small files (idmap, issues). */
export async function readJsonlArray(p, opts) {
  const out = [];
  for await (const r of readJsonl(p, opts)) out.push(r);
  return out;
}

// ---------------------------------------------------------------- lines / chunks

/** Line reader that never buffers more than one line + one chunk. */
export async function* readLines(p, { encoding = 'utf8' } = {}) {
  const stream = createReadStream(p, { encoding, highWaterMark: 1 << 18 });
  let buf = '';
  let first = true;
  for await (const chunk of stream) {
    buf += chunk;
    if (first) { buf = stripBom(buf); first = false; }
    let i;
    while ((i = buf.indexOf('\n')) !== -1) {
      let line = buf.slice(0, i);
      if (line.endsWith('\r')) line = line.slice(0, -1);
      yield line;
      buf = buf.slice(i + 1);
    }
  }
  if (buf.length) yield buf.endsWith('\r') ? buf.slice(0, -1) : buf;
}

/**
 * Normalize "something that holds text" into an async iterable of strings.
 * Accepts: a file path, a Buffer, a raw string of content, an array of
 * strings/Buffers, or any (async) iterable. Used by xml.js and sqldump.js so
 * both work identically against a 4 GB dump and a 20-line test string.
 */
export async function* chunksOf(source, { encoding = 'utf8', chunkSize = 1 << 18 } = {}) {
  if (source == null) return;
  if (typeof source === 'object' && !Buffer.isBuffer(source)) {
    if (typeof source.path === 'string') { yield* chunksOf(source.path, { encoding, chunkSize }); return; }
    if (typeof source.text === 'string') { yield source.text; return; }
  }
  if (Buffer.isBuffer(source)) { yield source.toString(encoding); return; }
  if (typeof source === 'string') {
    // Heuristic: content if it looks like markup/SQL or contains a newline,
    // otherwise a path. Callers can force it with {path} / {text}.
    const looksLikeContent = /[\n\r]/.test(source) || source.trimStart().startsWith('<');
    if (!looksLikeContent) {
      const stream = createReadStream(source, { encoding, highWaterMark: chunkSize });
      let first = true;
      for await (const chunk of stream) { yield first ? stripBom(chunk) : chunk; first = false; }
      return;
    }
    yield stripBom(source);
    return;
  }
  if (typeof source[Symbol.asyncIterator] === 'function' || typeof source[Symbol.iterator] === 'function') {
    for await (const c of source) yield Buffer.isBuffer(c) ? c.toString(encoding) : String(c);
    return;
  }
  throw new TypeError(`chunksOf: unsupported source (${typeof source})`);
}

export function stripBom(s) {
  return typeof s === 'string' && s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

// ---------------------------------------------------------------- out/ layout

/**
 * Canonical out/ path builder. Every stage MUST route writes through this so
 * nothing ever lands in sites/ or the repo root.
 *   const out = outPaths('/repo/migration/out');
 *   out.raw('posts.jsonl')        -> .../out/raw/posts.jsonl
 *   out.canonical('teams.jsonl')  -> .../out/canonical/teams.jsonl
 */
export function outPaths(outDir) {
  const j = (...parts) => path.join(outDir, ...parts);
  return {
    dir: outDir,
    root: (...p) => j(...p),
    raw: (...p) => j('raw', ...p),
    canonical: (...p) => j('canonical', ...p),
    review: (...p) => j('review', ...p),
    sql: (...p) => j('sql', ...p),
    ghl: (...p) => j('ghl', ...p),
    logs: (...p) => j('logs', ...p),
    cache: (...p) => j('cache', ...p),
    state: (...p) => j('state', ...p),
    idmap: j('idmap.json'),
    issues: j('issues.jsonl'),
    reportJson: j('report.json'),
    reportHtml: j('report.html'),
    redirects: j('redirects.csv'),
    async ensureAll() {
      for (const d of ['raw', 'canonical', 'review', 'sql', 'ghl', 'logs', 'cache', 'state']) {
        await ensureDir(j(d));
      }
      return outDir;
    },
  };
}

/** Refuse to write anywhere outside out/. Cheap guard, catches path bugs. */
export function assertInsideOut(p, outDir) {
  const rel = path.relative(path.resolve(outDir), path.resolve(p));
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Refusing to write outside out/: ${p}`);
  }
  return p;
}

export async function listFiles(dir, { ext } = {}) {
  let entries;
  try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return []; }
  return entries
    .filter(e => e.isFile() && (!ext || e.name.endsWith(ext)))
    .map(e => path.join(dir, e.name))
    .sort();
}

export async function removeFile(p) {
  await fs.rm(p, { force: true });
}

export { fs as fsp, path as nodePath };
