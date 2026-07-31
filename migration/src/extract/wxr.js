/* ============================================================
   extract/wxr.js — the WordPress eXtended RSS (Tools → Export) parser.

   This is the fallback for "I can't give you API credentials, but I can
   click Export". It carries every post type, all postmeta (including
   the `_`-prefixed keys REST hides), terms, term relationships,
   authors, attachments and comments.

   What it does NOT carry: password hashes, WooCommerce order line
   items (those live in wp_woocommerce_order_items, not in wp_posts),
   and anything the export timed out on. For those, the SQL dump.

   Memory: streamed via lib/xml.js. Only the current <item> subtree is
   ever in memory, so a 500 MB export costs the same as a 5 KB one.
   ============================================================ */

import { streamElements, postmetaToMap, first, all, textOf, attrsOf } from '../lib/xml.js';
import { isSerializedPhp } from '../lib/sqldump.js';
import { unserializePhp } from './sql-dump.js';
import {
  addIssue, asId, cleanHtml, cleanMeta, cleanText, createCheckpoint, createSink, ctxLog,
  makeRecord, repairReporter, runLimit, streamLimiter,
} from './_common.js';

export const descriptor = {
  name: 'wxr',
  sources: ['wxr'],
  requires: [],
  streams: ['posts', 'terms', 'users', 'media', 'comments', 'products', 'orders'],
};

/** Which out/raw/*.jsonl stream a WordPress post type belongs to. */
export function streamForPostType(postType) {
  if (postType === 'attachment') return 'media';
  if (postType === 'product' || postType === 'product_variation') return 'products';
  if (postType === 'shop_order' || postType === 'shop_order_refund') return 'orders';
  return 'posts';
}

// ---------------------------------------------------------------- one pass

/**
 * The single pass. Yields `{stream, record}` for everything in the file.
 * Every other export in this module is a filter over this.
 * @yields {{stream:string, record:import('../../schema/types.js').RawRecord}}
 */
export async function* readWxr(ctx, opts = {}) {
  const path = opts.path || ctx.config?.source?.wxrPath;
  const log = ctxLog(ctx, 'extract:wxr');
  if (!path) {
    addIssue(ctx, {
      severity: 'info', area: 'extract:wxr', source_ref: 'source.wxrPath',
      message: 'No WXR export configured; the WXR extractor did nothing.',
      suggested_fix: 'Set source.wxrPath (or WXR_PATH) to a Tools → Export file if you want this source.',
    });
    return;
  }
  // --limit caps each STREAM, not the pass: 5 posts AND 5 terms AND 5 users
  // is a useful smoke sample; 5 records total is not.
  const cap = streamLimiter(runLimit(ctx, opts), ['posts', 'terms', 'users']);
  const fix = repairReporter(ctx, 'extract:wxr');

  try {
    for await (const node of streamElements(path, ['item', 'wp:author', 'wp:term', 'wp:category', 'wp:tag'])) {
      if (cap.exhausted) { log.warn('--limit reached for every stream; stopping the WXR read'); return; }
      // lib/xml.js reports the WANTED list, not which name matched, so the node
      // is classified by shape. Cheap, and immune to WXR version differences.
      if (first(node, 'wp:author_id') !== undefined) {
        if (cap.take('users')) yield { stream: 'users', record: authorRecord(ctx, node) };
      } else if (first(node, 'wp:term_id') !== undefined) {
        if (cap.take('terms')) yield { stream: 'terms', record: termRecord(ctx, node) };
      } else if (first(node, 'wp:post_id') !== undefined) {
        const { record, stream, comments } = itemRecord(ctx, node, fix);
        if (cap.take(stream)) yield { stream, record };
        for (const c of comments) if (cap.take('comments')) yield { stream: 'comments', record: c };
      }
    }
  } catch (err) {
    addIssue(ctx, {
      severity: 'blocker', area: 'extract:wxr', source_ref: path,
      message: `The WXR export could not be parsed to the end: ${err.message}`,
      suggested_fix: 'A truncated export is the usual cause — WordPress times out on big exports. Re-export one post type at a time (Tools → Export → choose a type), or use the SQL dump instead.',
    });
  } finally {
    fix.flush();
  }
}

/**
 * One pass, writing every stream. This is the efficient entry point and the one
 * index.js uses; the per-stream generators below each cost their own pass.
 * @returns {Promise<Record<string, number>>} records written per stream
 */
export async function extractAll(ctx, opts = {}) {
  const sinks = new Map();
  const counts = {};
  const cp = await createCheckpoint(ctx, 'wxr');
  const getSink = async (name) => {
    if (!sinks.has(name)) sinks.set(name, opts.sinks?.[name] ?? await createSink(ctx, name, opts));
    return sinks.get(name);
  };
  const only = opts.streams ? new Set(opts.streams) : null;
  let since = 0;
  for await (const { stream, record } of readWxr(ctx, opts)) {
    if (only && !only.has(stream)) continue;
    const sink = await getSink(stream);
    if (await sink.write(record)) counts[stream] = (counts[stream] || 0) + 1;
    if (record.type !== 'comment' && record.type !== 'term') cp.set('lastId', record.id);
    if (++since >= 500) { await cp.save(); since = 0; }
  }
  for (const s of sinks.values()) await s.close();
  cp.data.counts = { ...cp.data.counts, ...counts };
  await cp.save();
  ctxLog(ctx, 'extract:wxr').info(`WXR: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(' ') || 'nothing'}`);
  return counts;
}

// ---------------------------------------------------------------- records

function itemRecord(ctx, item, fix) {
  const postType = textOf(first(item, 'wp:post_type')) || 'post';
  const id = asId(textOf(first(item, 'wp:post_id')));
  const link = textOf(first(item, 'link')) || null;
  const meta = {};
  const metaDecoded = {};
  for (const [k, v] of Object.entries(postmetaToMap(item))) {
    meta[k] = cleanMeta(v, { onRepair: (b, a) => fix?.note(`post ${id}`, k, b, a) });
    for (const one of Array.isArray(v) ? v : [v]) {
      if (isSerializedPhp(one)) {
        const dec = unserializePhp(one);
        if (dec !== undefined) metaDecoded[k] = dec;
      }
    }
  }

  const terms = all(item, 'category').map(c => {
    const a = attrsOf(c);
    return { taxonomy: a.domain || 'category', id: null, slug: a.nicename || null, name: cleanText(textOf(c)) };
  });

  const data = {
    postType,
    title: cleanText(textOf(first(item, 'title'))),
    slug: textOf(first(item, 'wp:post_name')) || '',
    status: textOf(first(item, 'wp:status')) || 'publish',
    link,
    dateLocal: nullish(textOf(first(item, 'wp:post_date'))),
    dateGmt: nullish(textOf(first(item, 'wp:post_date_gmt'))),
    modifiedLocal: nullish(textOf(first(item, 'wp:post_modified'))),
    modifiedGmt: nullish(textOf(first(item, 'wp:post_modified_gmt'))),
    authorLogin: textOf(first(item, 'dc:creator')) || null,
    authorId: null,
    parentId: nonZero(textOf(first(item, 'wp:post_parent'))),
    menuOrder: Number(textOf(first(item, 'wp:menu_order')) || 0),
    guid: textOf(first(item, 'guid')) || null,
    content: cleanHtml(textOf(first(item, 'content:encoded'))),
    excerpt: cleanHtml(textOf(first(item, 'excerpt:encoded'))),
    isSticky: textOf(first(item, 'wp:is_sticky')) === '1',
    commentStatus: textOf(first(item, 'wp:comment_status')) || null,
    pingStatus: textOf(first(item, 'wp:ping_status')) || null,
    attachmentUrl: textOf(first(item, 'wp:attachment_url')) || null,
    meta,
    ...(Object.keys(metaDecoded).length ? { metaDecoded } : {}),
    terms,
  };

  const record = makeRecord(ctx, {
    source: 'wxr', type: postType, id, url: link || undefined, data,
    raw: undefined, // the WXR item is faithfully represented by `data`; keeping
    // a second copy of every post body would double the size of out/raw/.
  });
  if (link) record.url = link;

  const comments = all(item, 'wp:comment').map(c => commentRecord(ctx, c, id));
  return { record, stream: streamForPostType(postType), comments };
}

function commentRecord(ctx, c, postId) {
  const data = {
    postId,
    parentId: nonZero(textOf(first(c, 'wp:comment_parent'))),
    authorName: cleanText(textOf(first(c, 'wp:comment_author'))),
    authorEmail: textOf(first(c, 'wp:comment_author_email')) || null,
    authorUrl: textOf(first(c, 'wp:comment_author_url')) || null,
    authorIp: textOf(first(c, 'wp:comment_author_IP')) || null,
    authorId: nonZero(textOf(first(c, 'wp:comment_user_id'))),
    dateLocal: nullish(textOf(first(c, 'wp:comment_date'))),
    dateGmt: nullish(textOf(first(c, 'wp:comment_date_gmt'))),
    content: cleanHtml(textOf(first(c, 'wp:comment_content'))),
    approved: textOf(first(c, 'wp:comment_approved')),
    type: textOf(first(c, 'wp:comment_type')) || 'comment',
    meta: Object.fromEntries(all(c, 'wp:commentmeta').map(m => [
      textOf(first(m, 'wp:meta_key')), textOf(first(m, 'wp:meta_value')),
    ]).filter(([k]) => k)),
  };
  return makeRecord(ctx, { source: 'wxr', type: 'comment', id: asId(textOf(first(c, 'wp:comment_id'))), data });
}

function termRecord(ctx, node) {
  // <wp:term>, <wp:category> and <wp:tag> are three spellings of one idea.
  const isCategory = first(node, 'wp:category_nicename') !== undefined;
  const isTag = first(node, 'wp:tag_slug') !== undefined;
  const taxonomy = isCategory ? 'category' : isTag ? 'post_tag' : (textOf(first(node, 'wp:term_taxonomy')) || 'category');
  const termId = asId(textOf(first(node, 'wp:term_id')));
  const data = {
    taxonomy,
    termId,
    name: cleanText(textOf(first(node, isCategory ? 'wp:cat_name' : isTag ? 'wp:tag_name' : 'wp:term_name'))),
    slug: textOf(first(node, isCategory ? 'wp:category_nicename' : isTag ? 'wp:tag_slug' : 'wp:term_slug')) || '',
    description: cleanText(textOf(first(node, isCategory ? 'wp:category_description' : isTag ? 'wp:tag_description' : 'wp:term_description'))),
    parentSlug: textOf(first(node, isCategory ? 'wp:category_parent' : 'wp:term_parent')) || null,
    parentId: null,
    count: null,
    meta: Object.fromEntries(all(node, 'wp:termmeta').map(m => [
      textOf(first(m, 'wp:meta_key')), textOf(first(m, 'wp:meta_value')),
    ]).filter(([k]) => k)),
  };
  return makeRecord(ctx, { source: 'wxr', type: 'term', id: `${taxonomy}:${termId}`, data });
}

function authorRecord(ctx, node) {
  const id = asId(textOf(first(node, 'wp:author_id')));
  const data = {
    login: textOf(first(node, 'wp:author_login')) || '',
    email: textOf(first(node, 'wp:author_email')) || null,
    displayName: cleanText(textOf(first(node, 'wp:author_display_name'))),
    firstName: cleanText(textOf(first(node, 'wp:author_first_name'))) || null,
    lastName: cleanText(textOf(first(node, 'wp:author_last_name'))) || null,
    roles: [],
    meta: {},
    // WXR carries authors, not accounts: no hash, no roles, no customers.
    passwordHash: null,
    passwordScheme: 'none',
    passwordNote: 'A WXR export contains authors only — no password hashes and no non-author accounts. Use the SQL dump for the real user table.',
    suppress_notifications: true,
    _partial: true,
  };
  return makeRecord(ctx, { source: 'wxr', type: 'wp_users', id, data });
}

function nullish(v) { return v && !/^0000-00-00/.test(v) ? v : null; }
function nonZero(v) { return v && String(v) !== '0' ? asId(v) : null; }

// ---------------------------------------------------------------- filters

function filterStream(name) {
  return async function* (ctx, opts = {}) {
    const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, name, opts));
    for await (const { stream, record } of readWxr(ctx, opts)) {
      if (stream !== name) continue;
      if (!sink || await sink.write(record)) yield record;
    }
    await sink?.close();
  };
}

export const extractPosts = filterStream('posts');
export const extractTerms = filterStream('terms');
export const extractUsers = filterStream('users');
export const extractMedia = filterStream('media');
export const extractComments = filterStream('comments');
export const extractProducts = filterStream('products');
export const extractOrders = filterStream('orders');

// ---------------------------------------------------------------- php

/* The tolerant PHP unserializer lives in sql-dump.js (it is the extractor that
   needs it most). Re-exported here so a WXR-only run has it too. */
export { unserializePhp } from './sql-dump.js';
