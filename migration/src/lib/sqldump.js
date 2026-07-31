/* ============================================================
   sqldump.js — a mysqldump tokenizer.

   The single most reliable way to get EVERYTHING off a WordPress
   site is the SiteGround/phpMyAdmin SQL export: it contains the
   password hashes, the serialized meta, the order line items and
   the rows that the REST API hides behind capabilities.

   What this handles, because real dumps contain all of it:
     • CREATE TABLE …  -> learns column order for column-less INSERTs
     • INSERT INTO `t` VALUES (…),(…),(…);   multi-row, one statement
     • INSERT INTO `t` (`a`,`b`) VALUES (…); explicit column list
     • string escapes: \' \" \\ \n \r \t \0 \Z \% \_ and '' doubling
     • NULL, numbers, negative numbers, scientific notation
     • hex/binary blobs: 0x48656C6C6F and _binary '…'
     • /* comments *​/, -- comments, # comments, /*!40101 … *​/ hints
     • files larger than memory (statements are streamed, never sliced
       out of a whole-file string)
   ============================================================ */

import { chunksOf } from './fsx.js';

/**
 * Yield complete SQL statements (without the trailing ';') from a stream.
 * Quote/comment aware, so a ';' inside a post_content never splits a row.
 */
export async function* streamStatements(source) {
  let buf = '';
  let scanFrom = 0;
  // Carry-over lexer state across chunk boundaries.
  const st = { quote: null, escaped: false, lineComment: false, blockComment: false };

  for await (const chunk of chunksOf(source)) {
    buf += chunk;
    let out;
    while ((out = nextStatement(buf, scanFrom, st)) !== -1) {
      const stmt = stripLeadingComments(buf.slice(0, out));
      if (stmt) yield stmt;
      buf = buf.slice(out + 1);
      scanFrom = 0;
    }
    scanFrom = buf.length;
    // A single statement bigger than ~64MB means the input isn't a dump.
    if (buf.length > 256 * 1024 * 1024) throw new Error('sqldump: statement exceeds 256MB — is this really a mysqldump?');
  }
  const tail = stripLeadingComments(buf.replace(/;+\s*$/, ''));
  if (tail) yield tail;
}

/**
 * Remove SQL comments from anywhere in a statement, quote-aware.
 *
 * mysqldump itself never writes a comment inside a VALUES list, but a
 * hand-annotated or hand-edited dump does — and the owner's dump may well have
 * been through phpMyAdmin. Without this, one `--` line in the middle of a
 * multi-row INSERT silently swallows every row after it.
 */
export function stripSqlComments(sql) {
  const s = String(sql);
  let out = '';
  let quote = null, escaped = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      out += c;
      if (escaped) { escaped = false; continue; }
      if (c === '\\') { escaped = true; continue; }
      if (c === quote) {
        if (s[i + 1] === quote) { out += s[++i]; continue; }
        quote = null;
      }
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; out += c; continue; }
    if (c === '-' && s[i + 1] === '-' && /[\s\0]|^$/.test(s[i + 2] ?? '\n')) {
      const nl = s.indexOf('\n', i);
      if (nl === -1) break;
      i = nl; out += '\n'; continue;
    }
    if (c === '#') {
      const nl = s.indexOf('\n', i);
      if (nl === -1) break;
      i = nl; out += '\n'; continue;
    }
    if (c === '/' && s[i + 1] === '*') {
      const end = s.indexOf('*/', i + 2);
      if (end === -1) break;
      i = end + 1; out += ' '; continue;
    }
    out += c;
  }
  return out;
}

/**
 * Drop the comment banner that precedes a statement. mysqldump puts
 * `-- Dumping data for table …` and `/*!40000 ALTER TABLE … *​/` lines between
 * statements, and they arrive glued to the front of the next one.
 */
export function stripLeadingComments(stmt) {
  let s = String(stmt);
  for (;;) {
    const before = s;
    s = s.replace(/^\s+/, '');
    if (/^--[ \t\n]/.test(s) || /^--$/.test(s)) s = s.slice(s.indexOf('\n') + 1 || s.length);
    else if (s.startsWith('#')) s = s.slice(s.indexOf('\n') + 1 || s.length);
    else if (s.startsWith('/*')) {
      const end = s.indexOf('*/');
      s = end === -1 ? '' : s.slice(end + 2);
    }
    if (s === before) break;
  }
  return s.trim();
}

/** Index of the statement-terminating ';' at or after `from`, or -1. */
function nextStatement(s, from, st) {
  for (let i = from; i < s.length; i++) {
    const c = s[i];

    if (st.lineComment) { if (c === '\n') st.lineComment = false; continue; }
    if (st.blockComment) { if (c === '*' && s[i + 1] === '/') { st.blockComment = false; i++; } continue; }

    if (st.quote) {
      if (st.escaped) { st.escaped = false; continue; }
      if (c === '\\') { st.escaped = true; continue; }
      if (c === st.quote) {
        if (s[i + 1] === st.quote) { i++; continue; }       // '' / "" doubling
        st.quote = null;
      }
      continue;
    }

    if (c === "'" || c === '"' || c === '`') { st.quote = c; continue; }
    if (c === '-' && s[i + 1] === '-' && (s[i + 2] === ' ' || s[i + 2] === '\t' || s[i + 2] === '\n' || s[i + 2] === undefined)) { st.lineComment = true; i++; continue; }
    if (c === '#') { st.lineComment = true; continue; }
    if (c === '/' && s[i + 1] === '*') { st.blockComment = true; i++; continue; }
    if (c === ';') return i;
  }
  return -1;
}

// ---------------------------------------------------------------- DDL

const IDENT = "[`\"]?([A-Za-z0-9_$]+)[`\"]?";

/**
 * @param {string} sql a single CREATE TABLE statement
 * @returns {{table:string, columns:string[], types:Record<string,string>}|null}
 */
export function parseCreateTable(input) {
  const sql = stripSqlComments(input);
  const m = sql.match(new RegExp(`^\\s*CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(?:${IDENT}\\s*\\.\\s*)?${IDENT}\\s*\\(`, 'i'));
  if (!m) return null;
  const table = m[2] || m[1];
  const open = sql.indexOf('(', m[0].length - 1);
  const body = sliceBalanced(sql, open);
  if (body === null) return null;

  const columns = [];
  const types = {};
  for (const line of splitTopLevel(body)) {
    const t = line.trim();
    if (!t) continue;
    if (/^(PRIMARY|UNIQUE|KEY|INDEX|FULLTEXT|SPATIAL|CONSTRAINT|FOREIGN|CHECK)\b/i.test(t)) continue;
    const cm = t.match(new RegExp(`^${IDENT}\\s+([A-Za-z]+(?:\\s*\\([^)]*\\))?(?:\\s+unsigned)?)`, 'i'));
    if (!cm) continue;
    columns.push(cm[1]);
    types[cm[1]] = cm[2].toLowerCase();
  }
  return { table, columns, types };
}

/** Text between a '(' at `open` and its matching ')', quote-aware. */
function sliceBalanced(s, open) {
  let depth = 0, quote = null, escaped = false;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (c === '\\') { escaped = true; continue; }
      if (c === quote) { if (s[i + 1] === quote) { i++; continue; } quote = null; }
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '(') depth++;
    else if (c === ')') { depth--; if (!depth) return s.slice(open + 1, i); }
  }
  return null;
}

/** Split on top-level commas (ignoring nested parens and quotes). */
function splitTopLevel(s, sep = ',') {
  const out = [];
  let depth = 0, quote = null, escaped = false, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (c === '\\') { escaped = true; continue; }
      if (c === quote) { if (s[i + 1] === quote) { i++; continue; } quote = null; }
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === sep && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out;
}

// ---------------------------------------------------------------- INSERT

const MYSQL_ESCAPES = {
  '0': '\0', b: '\b', n: '\n', r: '\r', t: '\t', Z: '\x1a',
  '\\': '\\', "'": "'", '"': '"', '%': '\\%', _: '\\_',
};

/**
 * @param {string} sql a single INSERT statement
 * @returns {{table:string, columns:string[]|null, rows:Array<Array<any>>}|null}
 */
export function parseInsert(input) {
  const sql = stripSqlComments(input);
  const m = sql.match(new RegExp(
    `^\\s*(?:REPLACE|INSERT)\\s+(?:LOW_PRIORITY\\s+|DELAYED\\s+|HIGH_PRIORITY\\s+|IGNORE\\s+)*INTO\\s+(?:${IDENT}\\s*\\.\\s*)?${IDENT}\\s*`,
    'i',
  ));
  if (!m) return null;
  const table = m[2] || m[1];

  let i = m[0].length;
  let columns = null;
  if (sql[i] === '(') {
    const colBody = sliceBalanced(sql, i);
    if (colBody === null) return null;
    columns = splitTopLevel(colBody).map(c => c.trim().replace(/^[`"]|[`"]$/g, ''));
    i += colBody.length + 2;
  }

  const vm = sql.slice(i).match(/^\s*VALUES?\s*/i);
  if (!vm) return null;
  i += vm[0].length;

  const rows = [];
  while (i < sql.length) {
    while (i < sql.length && /[\s,]/.test(sql[i])) i++;
    if (sql[i] !== '(') break;
    const body = sliceBalanced(sql, i);
    if (body === null) break;
    rows.push(splitTopLevel(body).map(v => parseValue(v.trim())));
    i += body.length + 2;
  }
  return { table, columns, rows };
}

/** One SQL literal -> a JS value. */
export function parseValue(tok) {
  if (tok === '' ) return null;
  const upper = tok.toUpperCase();
  if (upper === 'NULL') return null;
  if (upper === 'TRUE') return 1;
  if (upper === 'FALSE') return 0;
  if (upper === 'DEFAULT') return null;

  if (tok.startsWith('_binary ') || tok.startsWith('_BINARY ')) return parseValue(tok.slice(8).trim());
  if (/^0x[0-9a-fA-F]+$/.test(tok)) return Buffer.from(tok.slice(2), 'hex').toString('utf8');
  if (/^X'[0-9a-fA-F]*'$/i.test(tok)) return Buffer.from(tok.slice(2, -1), 'hex').toString('utf8');

  if (tok[0] === "'" || tok[0] === '"') return unescapeSqlString(tok);

  if (/^-?\d+$/.test(tok)) {
    const n = Number(tok);
    return Number.isSafeInteger(n) ? n : tok;       // bigint ids stay strings
  }
  if (/^-?(?:\d+\.\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(tok)) return Number(tok);
  return tok;
}

export function unescapeSqlString(tok) {
  const q = tok[0];
  const body = tok.slice(1, tok.length - (tok[tok.length - 1] === q ? 1 : 0));
  let out = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '\\') {
      const n = body[++i];
      if (n === undefined) break;
      out += MYSQL_ESCAPES[n] !== undefined ? MYSQL_ESCAPES[n] : n;
      continue;
    }
    if (c === q && body[i + 1] === q) { out += q; i++; continue; }
    out += c;
  }
  return out;
}

// ---------------------------------------------------------------- public API

/**
 * Stream row objects out of a mysqldump.
 *
 * Column names come from the dump's own CREATE TABLE (or from the INSERT's
 * explicit column list). If a table's INSERT arrives before its CREATE and has
 * no column list — which mysqldump never does, but hand-edited files do — the
 * row is emitted with positional keys `c0..cN` and an issue-worthy
 * `_positional: true` flag rather than being silently dropped.
 *
 * @param {string|Buffer|AsyncIterable<string>} source
 * @param {{tables?:string[]|Set<string>, includeDdl?:boolean}} [opts]
 * @yields {{table:string, row:Record<string,any>, index:number, _positional?:boolean}}
 */
export async function* streamRows(source, opts = {}) {
  const want = opts.tables
    ? new Set([...opts.tables].map(t => t.toLowerCase()))
    : null;
  const schemas = new Map();
  const counters = new Map();

  for await (const stmt of streamStatements(source)) {
    const head = stmt.slice(0, 24).toUpperCase();

    if (head.includes('CREATE TABLE')) {
      const ddl = parseCreateTable(stmt);
      if (ddl) {
        schemas.set(ddl.table.toLowerCase(), ddl);
        if (opts.includeDdl) yield { table: ddl.table, ddl, row: null, index: -1 };
      }
      continue;
    }
    if (!head.includes('INSERT') && !head.includes('REPLACE')) continue;

    const ins = parseInsert(stmt);
    if (!ins) continue;
    const key = ins.table.toLowerCase();
    if (want && !want.has(key)) continue;

    const cols = ins.columns || schemas.get(key)?.columns || null;
    let n = counters.get(key) || 0;
    for (const values of ins.rows) {
      const row = {};
      if (cols) {
        for (let c = 0; c < Math.max(cols.length, values.length); c++) {
          row[cols[c] ?? `c${c}`] = values[c] ?? null;
        }
        yield { table: ins.table, row, index: n++ };
      } else {
        values.forEach((v, c) => { row[`c${c}`] = v; });
        yield { table: ins.table, row, index: n++, _positional: true };
      }
    }
    counters.set(key, n);
  }
}

/**
 * Load whole tables into memory. Only for tables you know are small
 * (wp_users, wp_terms, wp_term_taxonomy). Never call this on wp_postmeta.
 * @returns {Promise<Map<string, Array<Record<string,any>>>>}
 */
export async function loadTables(source, tables) {
  const out = new Map();
  for (const t of tables) out.set(t, []);
  const wanted = new Set([...tables].map(t => t.toLowerCase()));
  for await (const rec of streamRows(source, { tables: wanted })) {
    if (!rec.row) continue;
    const key = [...out.keys()].find(k => k.toLowerCase() === rec.table.toLowerCase());
    if (key) out.get(key).push(rec.row);
  }
  return out;
}

/** Table names present in a dump, with their column lists. */
export async function readSchemas(source) {
  const out = new Map();
  for await (const stmt of streamStatements(source)) {
    if (!/^\s*CREATE\s+TABLE/i.test(stmt)) continue;
    const ddl = parseCreateTable(stmt);
    if (ddl) out.set(ddl.table, ddl);
  }
  return out;
}

/**
 * WordPress table prefixes are configurable (`wp_`, `wpxy_`, …). Sniff it so
 * extractors don't hard-code `wp_`.
 * @param {Iterable<string>} tableNames
 * @returns {string} e.g. 'wp_'
 */
export function detectTablePrefix(tableNames) {
  for (const t of tableNames) {
    const m = String(t).match(/^(.*?)(users|posts|options|term_taxonomy)$/i);
    if (m && m[1]) return m[1];
  }
  return 'wp_';
}

// ---------------------------------------------------------------- PHP serialize

/**
 * WordPress stores arrays in meta as PHP-serialized strings
 * (`a:1:{s:13:"administrator";b:1;}` is every user's capabilities row).
 * Dependency-free reader; returns `undefined` for anything it can't parse
 * so callers can fall back to the raw string.
 */
export function unserializePhp(input) {
  if (typeof input !== 'string') return undefined;
  let i = 0;
  const s = input;

  function read() {
    const t = s[i];
    if (t === 'N') { i += 2; return null; }
    if (t === 'b') { i += 2; const v = s[i] === '1'; i += 2; return v; }
    if (t === 'i') { i += 2; const j = s.indexOf(';', i); const v = Number(s.slice(i, j)); i = j + 1; return v; }
    if (t === 'd') {
      i += 2; const j = s.indexOf(';', i); const raw = s.slice(i, j); i = j + 1;
      return raw === 'NAN' ? NaN : raw === 'INF' ? Infinity : raw === '-INF' ? -Infinity : Number(raw);
    }
    if (t === 's') {
      i += 2;
      const colon = s.indexOf(':', i);
      const len = Number(s.slice(i, colon));
      // len is in BYTES; slice by bytes so multibyte content survives
      const from = colon + 2;
      const buf = Buffer.from(s.slice(from), 'utf8');
      const value = buf.subarray(0, len).toString('utf8');
      i = from + value.length + 2;
      return value;
    }
    if (t === 'a') {
      i += 2;
      const colon = s.indexOf(':', i);
      const count = Number(s.slice(i, colon));
      i = colon + 2;                                  // past ':{'
      const entries = [];
      for (let n = 0; n < count; n++) {
        const k = read();
        const v = read();
        entries.push([k, v]);
      }
      i += 1;                                         // past '}'
      const isList = entries.every(([k], idx) => k === idx);
      return isList ? entries.map(([, v]) => v) : Object.fromEntries(entries);
    }
    if (t === 'O') {                                   // object -> plain object
      i += 2;
      const nameLen = Number(s.slice(i, s.indexOf(':', i)));
      i = s.indexOf(':', i) + 2 + nameLen + 2;
      const colon = s.indexOf(':', i);
      const count = Number(s.slice(i, colon));
      i = colon + 2;
      const obj = {};
      for (let n = 0; n < count; n++) { const k = read(); obj[k] = read(); }
      i += 1;
      return obj;
    }
    throw new Error(`unserializePhp: unexpected token '${t}' at ${i}`);
  }

  try {
    const v = read();
    return v;
  } catch {
    return undefined;
  }
}

/** True when a meta value looks PHP-serialized (cheap pre-check). */
export function isSerializedPhp(v) {
  return typeof v === 'string' && /^[aOsbid]:\d|^N;/.test(v);
}

/** Serialize back to PHP form — used only to build fixtures. */
export function serializePhp(value) {
  if (value === null || value === undefined) return 'N;';
  if (typeof value === 'boolean') return `b:${value ? 1 : 0};`;
  if (typeof value === 'number') {
    return Number.isInteger(value) ? `i:${value};` : `d:${value};`;
  }
  if (typeof value === 'string') return `s:${Buffer.byteLength(value, 'utf8')}:"${value}";`;
  if (Array.isArray(value)) {
    return `a:${value.length}:{${value.map((v, i) => `i:${i};${serializePhp(v)}`).join('')}}`;
  }
  const keys = Object.keys(value);
  return `a:${keys.length}:{${keys.map(k => `${serializePhp(k)}${serializePhp(value[k])}`).join('')}}`;
}
