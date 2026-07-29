/* ============================================================
   csv.js — RFC 4180 parse + stringify.

   This handles real customer data (order exports, roster sheets,
   the review CSVs the owner will edit in Excel and hand back), so
   correctness is not negotiable:
     • quoted fields containing commas, newlines and doubled quotes
     • BOM, CRLF, bare CR, no trailing newline
     • empty field vs missing field vs quoted-empty ("")
     • Excel's leading-'=' formula-injection risk on output
   ============================================================ */

const QUOTE = '"';

/**
 * @param {string} text
 * @param {object} [opts]
 * @param {boolean} [opts.headers=false]  true -> array of objects keyed by row 1
 * @param {string}  [opts.delimiter=',']
 * @param {boolean} [opts.trim=false]     trim unquoted fields
 * @param {boolean} [opts.skipEmptyLines=true]
 * @param {boolean} [opts.relaxColumnCount=true] pad/ignore ragged rows in header mode
 * @returns {string[][] | Record<string,string>[]}
 */
export function parse(text, opts = {}) {
  const {
    headers = false, delimiter = ',', trim = false,
    skipEmptyLines = true, relaxColumnCount = true,
  } = opts;

  let s = String(text ?? '');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);          // BOM

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let fieldWasQuoted = false;
  let i = 0;

  const pushField = () => {
    row.push(trim && !fieldWasQuoted ? field.trim() : field);
    field = '';
    fieldWasQuoted = false;
  };
  const pushRow = () => {
    pushField();
    const isBlank = row.length === 1 && row[0] === '';
    if (!(skipEmptyLines && isBlank)) rows.push(row);
    row = [];
  };

  while (i < s.length) {
    const ch = s[i];

    if (inQuotes) {
      if (ch === QUOTE) {
        if (s[i + 1] === QUOTE) { field += QUOTE; i += 2; continue; }  // escaped ""
        inQuotes = false; i++; continue;
      }
      field += ch; i++; continue;
    }

    if (ch === QUOTE && field === '') { inQuotes = true; fieldWasQuoted = true; i++; continue; }
    if (ch === QUOTE) { field += ch; i++; continue; }       // stray quote mid-field: keep it
    if (ch === delimiter) { pushField(); i++; continue; }
    if (ch === '\r') { if (s[i + 1] === '\n') i++; pushRow(); i++; continue; }
    if (ch === '\n') { pushRow(); i++; continue; }
    field += ch; i++;
  }
  // Trailing field/row (no newline at EOF). An empty tail after a final
  // newline is not a row.
  if (field !== '' || fieldWasQuoted || row.length) pushRow();

  if (!headers) return rows;

  const head = rows.shift() || [];
  const keys = head.map((h, idx) => (String(h).trim() || `column_${idx + 1}`));
  return rows.map(r => {
    const o = {};
    keys.forEach((k, idx) => { o[k] = r[idx] ?? ''; });
    if (!relaxColumnCount && r.length !== keys.length) {
      o._raggedRow = true; o._actualColumns = r.length;
    } else if (r.length > keys.length) {
      o._extraColumns = r.slice(keys.length);
    }
    return o;
  });
}

/** Streaming variant for files too big to hold in memory. */
export async function* parseStream(chunks, opts = {}) {
  let buffer = '';
  let headerRow = null;
  const { headers = false } = opts;
  let first = true;

  for await (const chunk of chunks) {
    buffer += chunk;
    // Only flush up to the last row terminator that is NOT inside quotes.
    const cut = safeCut(buffer);
    if (cut <= 0) continue;
    const block = buffer.slice(0, cut);
    buffer = buffer.slice(cut);
    for (const r of parse(first ? block : block, { ...opts, headers: false })) {
      first = false;
      if (headers && !headerRow) { headerRow = r; continue; }
      yield headers ? zip(headerRow, r) : r;
    }
    first = false;
  }
  if (buffer.trim()) {
    for (const r of parse(buffer, { ...opts, headers: false })) {
      if (headers && !headerRow) { headerRow = r; continue; }
      yield headers ? zip(headerRow, r) : r;
    }
  }
}

function zip(head, row) {
  const o = {};
  (head || []).forEach((k, i) => { o[String(k).trim() || `column_${i + 1}`] = row[i] ?? ''; });
  return o;
}

/** Index just past the last unquoted newline — safe place to split a buffer. */
function safeCut(s) {
  let inQuotes = false, lastNewline = -1;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === QUOTE) {
      if (inQuotes && s[i + 1] === QUOTE) { i++; continue; }
      inQuotes = !inQuotes;
    } else if (!inQuotes && c === '\n') lastNewline = i;
  }
  return lastNewline + 1;
}

/**
 * @param {Array<Array<any>|Record<string,any>>} rows
 * @param {object} [opts]
 * @param {string[]} [opts.columns]  required for object rows unless inferrable
 * @param {boolean}  [opts.headers=true] emit the header line for object rows
 * @param {string}   [opts.delimiter=',']
 * @param {string}   [opts.eol='\r\n']   RFC 4180 says CRLF; Excel is happiest
 * @param {boolean}  [opts.bom=false]    prepend BOM (Excel + UTF-8 accents)
 * @param {boolean}  [opts.sanitizeFormulas=true] neutralise =,+,-,@ leading cells
 */
export function stringify(rows, opts = {}) {
  const {
    delimiter = ',', eol = '\r\n', headers = true, bom = false,
    sanitizeFormulas = true,
  } = opts;
  const list = Array.from(rows || []);
  if (!list.length) return bom ? '﻿' : '';

  const objectMode = !Array.isArray(list[0]);
  let columns = opts.columns;
  if (objectMode && !columns) {
    const seen = new Set();
    for (const r of list) for (const k of Object.keys(r)) seen.add(k);
    columns = [...seen];
  }

  const out = [];
  if (objectMode && headers) out.push(columns.map(c => cell(c, delimiter, sanitizeFormulas)).join(delimiter));
  for (const r of list) {
    const values = objectMode ? columns.map(c => r[c]) : r;
    out.push(values.map(v => cell(v, delimiter, sanitizeFormulas)).join(delimiter));
  }
  return (bom ? '﻿' : '') + out.join(eol) + eol;
}

function cell(value, delimiter, sanitizeFormulas) {
  if (value === null || value === undefined) return '';
  let s = typeof value === 'object' ? JSON.stringify(value) : String(value);
  // Excel/Sheets treat a leading = + - @ as a formula. Migration CSVs get
  // opened by the owner in Excel, so defuse it.
  if (sanitizeFormulas && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  const mustQuote = s.includes(QUOTE) || s.includes(delimiter)
    || s.includes('\n') || s.includes('\r')
    || s !== s.trim();
  if (!mustQuote) return s;
  return QUOTE + s.split(QUOTE).join(QUOTE + QUOTE) + QUOTE;
}

/** Convenience: parse a file's text straight into objects. */
export function parseObjects(text, opts = {}) {
  return parse(text, { ...opts, headers: true });
}
