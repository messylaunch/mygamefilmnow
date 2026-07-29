/* ============================================================
   xml.js — a streaming pull parser, sized for WordPress WXR exports.

   WXR is XML with namespaced elements (wp:, dc:, excerpt:, content:),
   CDATA around every interesting value, and a file size that can run
   to hundreds of megabytes. So: no DOM, no full-file read. The
   tokenizer consumes chunks and emits events; streamElements() turns
   a chosen element name into plain objects and forgets it immediately.

   Deliberately NOT a general XML processor: no DTD/entity expansion
   beyond the predefined five + numeric refs (which is also the safe
   choice — no XXE surface), no namespace resolution (WXR prefixes are
   fixed, and keeping 'wp:post_id' verbatim is what callers want).
   ============================================================ */

import { chunksOf } from './fsx.js';

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Decode the predefined entities plus &#NN; / &#xNN;. Unknown refs pass through. */
export function decodeEntities(s) {
  if (typeof s !== 'string' || s.indexOf('&') === -1) return s;
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, (m, ref) => {
    if (ref[0] === '#') {
      const code = ref[1] === 'x' || ref[1] === 'X'
        ? parseInt(ref.slice(2), 16)
        : parseInt(ref.slice(1), 10);
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return m;
      try { return String.fromCodePoint(code); } catch { return m; }
    }
    const v = NAMED_ENTITIES[ref];
    return v === undefined ? m : v;
  });
}

export function escapeXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/** Wrap a value in CDATA the way WordPress does, escaping any ']]>' inside. */
export function cdata(s) {
  return `<![CDATA[${String(s ?? '').split(']]>').join(']]]]><![CDATA[>')}]]>`;
}

// ---------------------------------------------------------------- tokenizer

/**
 * Incremental tokenizer. Feed it chunks; it returns complete events and keeps
 * any partial token for the next call.
 *
 * Event shapes:
 *   {type:'open',  name, attrs, selfClosing}
 *   {type:'close', name}
 *   {type:'text',  text}       already entity-decoded
 *   {type:'cdata', text}       raw, never decoded (CDATA is literal)
 *   {type:'comment'|'pi'|'doctype', text}
 */
export function createXmlTokenizer() {
  let buf = '';

  function flush(final) {
    const events = [];
    let i = 0;

    for (;;) {
      const lt = buf.indexOf('<', i);

      if (lt === -1) {
        // Only emit trailing text when we know no more input is coming;
        // otherwise it might be the front half of a longer text node.
        if (final && i < buf.length) pushText(events, buf.slice(i));
        i = final ? buf.length : i;
        break;
      }
      if (lt > i) {
        // Text is only safe to emit once we've seen the '<' that ends it.
        pushText(events, buf.slice(i, lt));
        i = lt;
      }

      if (buf.startsWith('<![CDATA[', i)) {
        const end = buf.indexOf(']]>', i + 9);
        if (end === -1) break;                       // incomplete
        events.push({ type: 'cdata', text: buf.slice(i + 9, end) });
        i = end + 3; continue;
      }
      if (buf.startsWith('<!--', i)) {
        const end = buf.indexOf('-->', i + 4);
        if (end === -1) break;
        events.push({ type: 'comment', text: buf.slice(i + 4, end) });
        i = end + 3; continue;
      }
      if (buf.startsWith('<?', i)) {
        const end = buf.indexOf('?>', i + 2);
        if (end === -1) break;
        events.push({ type: 'pi', text: buf.slice(i + 2, end) });
        i = end + 2; continue;
      }
      if (buf.startsWith('<!DOCTYPE', i) || buf.startsWith('<!doctype', i)) {
        const end = findDoctypeEnd(buf, i);
        if (end === -1) break;
        events.push({ type: 'doctype', text: buf.slice(i + 9, end) });
        i = end + 1; continue;
      }

      const gt = findTagEnd(buf, i);
      if (gt === -1) break;                          // incomplete tag
      const inner = buf.slice(i + 1, gt);
      i = gt + 1;

      if (inner[0] === '/') {
        events.push({ type: 'close', name: inner.slice(1).trim() });
        continue;
      }
      const selfClosing = inner.endsWith('/');
      const body = selfClosing ? inner.slice(0, -1) : inner;
      const sp = body.search(/[\s/>]/);
      const name = (sp === -1 ? body : body.slice(0, sp)).trim();
      const attrs = sp === -1 ? {} : parseAttrs(body.slice(sp));
      events.push({ type: 'open', name, attrs, selfClosing });
      if (selfClosing) events.push({ type: 'close', name });
    }

    buf = buf.slice(i);
    return events;
  }

  return {
    write(chunk) { buf += chunk; return flush(false); },
    end() { const e = flush(true); buf = ''; return e; },
    get pending() { return buf.length; },
  };
}

function pushText(events, raw) {
  if (!raw) return;
  events.push({ type: 'text', text: decodeEntities(raw) });
}

/** '>' that is not inside an attribute value. */
function findTagEnd(s, start) {
  let quote = null;
  for (let i = start + 1; i < s.length; i++) {
    const c = s[i];
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '>') return i;
  }
  return -1;
}

/** DOCTYPE may carry an internal subset in [...]; skip past it. */
function findDoctypeEnd(s, start) {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (c === '[') depth++;
    else if (c === ']') depth--;
    else if (c === '>' && depth <= 0) return i;
  }
  return -1;
}

function parseAttrs(src) {
  const attrs = {};
  const re = /([^\s=/>]+)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const name = m[1];
    if (!name || name === '/') continue;
    const value = m[3] ?? m[4] ?? m[5] ?? '';
    attrs[name] = decodeEntities(value);
  }
  return attrs;
}

// ---------------------------------------------------------------- node model

/**
 * Convert a captured subtree into a plain object.
 *   <item><title>X</title><wp:postmeta><wp:meta_key>a</wp:meta_key></wp:postmeta>…
 * becomes
 *   { title: 'X', 'wp:postmeta': [ {'wp:meta_key':'a', …}, … ] }
 *
 * Rules (stable, and what the WXR extractor is written against):
 *   • a leaf element with no attributes  -> its text as a string
 *   • an element with attributes         -> { $: {...attrs}, _: 'text', ...children }
 *   • an element seen more than once     -> array, in document order
 * Helpers first()/all()/textOf() below make consumption unambiguous.
 */
export function nodeToObject(node) {
  const hasAttrs = node.attrs && Object.keys(node.attrs).length > 0;
  const childNames = Object.keys(node.children);

  if (!childNames.length && !hasAttrs) return node.text;

  const out = {};
  if (hasAttrs) out.$ = node.attrs;
  if (node.text && node.text.trim()) out._ = node.text;
  for (const name of childNames) {
    const list = node.children[name].map(nodeToObject);
    out[name] = list.length === 1 ? list[0] : list;
  }
  return out;
}

/** First value for a key, whether it was stored as a scalar or an array. */
export function first(obj, key) {
  const v = obj?.[key];
  return Array.isArray(v) ? v[0] : v;
}

/** Always an array — the safe way to read repeated elements like wp:postmeta. */
export function all(obj, key) {
  const v = obj?.[key];
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

/** Text of a value that may be a string or an {$,_} node. */
export function textOf(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'object') return typeof v._ === 'string' ? v._ : '';
  return String(v);
}

/** Attributes of a value that may be a string or an {$,_} node. */
export function attrsOf(v) {
  return (v && typeof v === 'object' && v.$) || {};
}

// ---------------------------------------------------------------- streaming API

/**
 * Stream every `<elementName>` subtree in document order, as plain objects.
 * Memory stays flat: only the current subtree is retained.
 *
 * @param {string|Buffer|AsyncIterable<string>} source  path, XML text, or chunks
 * @param {string|string[]} elementName  e.g. 'item', or ['item','wp:tag']
 * @param {{withPath?:boolean}} [opts]
 * @yields {object|{name:string,path:string[],value:object}}
 */
export async function* streamElements(source, elementName, opts = {}) {
  const wanted = new Set(Array.isArray(elementName) ? elementName : [elementName]);
  const tok = createXmlTokenizer();
  const path = [];
  let depth = 0;         // absolute element depth in the document
  let rootDepth = -1;    // depth at which the captured element opened
  let root = null;       // node currently being captured
  let stack = [];        // capture stack inside `root`

  // Nesting is tracked by DEPTH, not by tag name: `<item><item/></item>` and
  // repeated nested names must not close the capture early.
  const handle = function* (ev) {
    switch (ev.type) {
      case 'open': {
        path.push(ev.name);
        if (!root && wanted.has(ev.name)) {
          root = makeNode(ev.name, ev.attrs, depth);
          stack = [root];
          rootDepth = depth;
        } else if (root) {
          const node = makeNode(ev.name, ev.attrs, depth);
          (stack[stack.length - 1].children[ev.name] ||= []).push(node);
          if (!ev.selfClosing) stack.push(node);
        }
        depth++;
        return;
      }
      case 'close': {
        path.pop();
        depth--;
        if (!root) return;
        if (depth === rootDepth) {
          const value = nodeToObject(root);
          root = null; stack = []; rootDepth = -1;
          yield opts.withPath ? { name: elementName, path: [...path], value } : value;
          return;
        }
        if (stack.length > 1 && stack[stack.length - 1]._d === depth) stack.pop();
        return;
      }
      case 'text':
      case 'cdata': {
        if (root && stack.length) stack[stack.length - 1].text += ev.text;
        return;
      }
      default:
    }
  };

  for await (const chunk of chunksOf(source)) {
    for (const ev of tok.write(chunk)) yield* handle(ev);
  }
  for (const ev of tok.end()) yield* handle(ev);
}

function makeNode(name, attrs, d = 0) {
  return { name, attrs: attrs || {}, text: '', children: Object.create(null), _d: d };
}

/**
 * Parse a *small* XML document fully into one object. Use for tests and for
 * tiny REST payloads — never for a WXR file.
 */
export async function parseXml(source, rootName) {
  const tok = createXmlTokenizer();
  const stack = [makeNode('#document', {}, -1)];
  let depth = 0;
  const feed = (events) => {
    for (const ev of events) {
      if (ev.type === 'open') {
        const node = makeNode(ev.name, ev.attrs, depth);
        (stack[stack.length - 1].children[ev.name] ||= []).push(node);
        if (!ev.selfClosing) stack.push(node);
        depth++;
      } else if (ev.type === 'close') {
        depth--;
        if (stack.length > 1 && stack[stack.length - 1]._d === depth) stack.pop();
      } else if (ev.type === 'text' || ev.type === 'cdata') {
        stack[stack.length - 1].text += ev.text;
      }
    }
  };
  for await (const chunk of chunksOf(source)) feed(tok.write(chunk));
  feed(tok.end());
  const doc = nodeToObject(stack[0]);
  return rootName ? first(doc, rootName) : doc;
}

/**
 * WXR-specific convenience: turn an <item>'s repeated <wp:postmeta> blocks
 * into a flat { meta_key: meta_value } map. Duplicate keys become arrays,
 * because WordPress genuinely allows repeated meta keys and the old GFN site
 * uses that for multi-value fields.
 */
export function postmetaToMap(item, { keyTag = 'wp:meta_key', valueTag = 'wp:meta_value', metaTag = 'wp:postmeta' } = {}) {
  const out = {};
  for (const meta of all(item, metaTag)) {
    const k = textOf(first(meta, keyTag));
    if (!k) continue;
    const v = textOf(first(meta, valueTag));
    if (k in out) out[k] = Array.isArray(out[k]) ? [...out[k], v] : [out[k], v];
    else out[k] = v;
  }
  return out;
}

/** Same idea for <wp:author> / <wp:term> style blocks keyed by a child tag. */
export function indexBy(list, keyTag) {
  const out = new Map();
  for (const node of list) {
    const k = textOf(first(node, keyTag));
    if (k) out.set(k, node);
  }
  return out;
}
