/* ============================================================
   extract/wp-rest.js — the WordPress REST API extractor.

   Auth: an Application Password (Users → Profile → Application
   Passwords), sent as Basic auth by lib/http.js. Read-only: every
   request here is a GET, and lib/http.js refuses anything else.

   What it pulls: every post type the PROBE found (never a hard-coded
   list), every taxonomy with its terms and each post's term
   relationships, the media library, users, comments and menus.

   Two things this extractor is loud about, because they decide whether
   the migration can be "seamless for the customer":
     1. REST NEVER returns password hashes. Not for an administrator,
        not with any capability. Users pulled this way come out with
        password_scheme 'none' and a blocker Issue pointing at the SQL
        dump path.
     2. REST hides `_`-prefixed meta and any meta not registered with
        show_in_rest. The fields it cannot see are named in an Issue,
        so nobody discovers the gap after go-live.
   ============================================================ */

import {
  addIssue, asId, cleanHtml, cleanMeta, cleanText, createCheckpoint, createSink,
  ctxLog, makeRecord, restRoot, runLimit, tryHttp,
} from './_common.js';
import { loadFingerprint } from './probe.js';

export const descriptor = {
  name: 'wp-rest',
  sources: ['wp'],
  requires: ['site-fingerprint'],
  streams: ['posts', 'terms', 'users', 'media', 'comments', 'menus'],
};

const WP_V2 = 'wp/v2';

/** Post types that are never content: revisions, builder scaffolding, Woo internals. */
const SKIP_TYPES = new Set([
  'revision', 'nav_menu_item', 'custom_css', 'customize_changeset', 'oembed_cache',
  'user_request', 'wp_block', 'wp_template', 'wp_template_part', 'wp_global_styles',
  'wp_navigation', 'wp_font_family', 'wp_font_face', 'scheduled-action',
  'shop_order_placehold', 'shop_webhook', 'product_variation',
]);

/** Handled by dedicated streams, not by extractPosts. */
const OWN_STREAM_TYPES = new Set(['attachment', 'product', 'shop_order', 'shop_order_refund', 'shop_coupon', 'shop_subscription']);

const TAX_FIELD = { category: 'categories', post_tag: 'tags' };

// ---------------------------------------------------------------- pagination

/**
 * Page-number pagination, honouring X-WP-TotalPages. Never throws: a refused
 * page becomes an Issue and ends the stream for that endpoint.
 *
 * @yields {{items:any[], page:number, total:number|null, totalPages:number|null}}
 */
export async function* pageThrough(ctx, url, opts = {}) {
  const perPage = Math.min(100, opts.perPage ?? 100);
  const maxPages = opts.maxPages ?? Infinity;
  let page = opts.startPage ?? 1;
  let totalPages = null;
  let total = null;

  for (;;) {
    const r = await tryHttp(ctx, { area: opts.area || 'extract:wp', what: `${opts.what} (page ${page})`, kind: opts.kind || 'wp', severity: opts.severity },
      () => ctx.http.getJson(url, { auth: opts.auth ?? 'wp', query: { ...(opts.query || {}), page, per_page: perPage } }));

    if (!r.ok) {
      // Paging past the end is how WordPress says "that's all", not an error.
      if (/invalid_page_number/.test(r.error.code || '') || r.error.offline) return;
      return;
    }
    const json = r.value.json;
    const items = Array.isArray(json) ? json : json ? [json] : [];
    if (totalPages === null) {
      const tp = r.value.headers?.['x-wp-totalpages'];
      totalPages = tp !== undefined ? Number(tp) : null;
      const t = r.value.headers?.['x-wp-total'];
      total = t !== undefined ? Number(t) : null;
    }
    yield { items, page, total, totalPages };
    if (!items.length) return;
    if (totalPages !== null && page >= totalPages) return;
    if (totalPages === null && items.length < perPage) return;
    if (page - (opts.startPage ?? 1) + 1 >= maxPages) return;
    page++;
  }
}

/**
 * Date-cursor pagination. WordPress/WooCommerce page numbers DRIFT when rows
 * are written while we page (a customer checks out mid-migration and every
 * subsequent page shifts by one, silently skipping an order). Cursoring on
 * `after=<date>` + `orderby=date&order=asc` and de-duplicating by id is
 * immune to that. Rows sharing one timestamp are handled by paging inside the
 * window before advancing the cursor.
 *
 * @yields {{item:any, window:string, page:number}}
 */
export async function* cursorThrough(ctx, url, opts = {}) {
  const idOf = opts.idOf || (x => asId(x.id));
  const dateOf = opts.dateOf || (x => x.date_created_gmt || x.date_gmt || x.date_created || x.date || null);
  const perPage = Math.min(100, opts.perPage ?? 100);
  const seen = new Set(opts.seen || []);
  let after = opts.after || null;
  let guard = 0;

  for (;;) {
    if (++guard > (opts.maxWindows ?? 10000)) {
      addIssue(ctx, {
        severity: 'warn', area: opts.area || 'extract:wp', source_ref: url,
        message: `Cursor pagination hit its window guard after ${guard} windows.`,
        suggested_fix: 'Almost always means the endpoint ignores the `after` parameter. Re-run with cursor:false to use page numbers, and verify the final counts in the report.',
      });
      return;
    }
    let progressed = false;
    let maxDate = after;

    for await (const { items, page } of pageThrough(ctx, url, {
      ...opts, perPage,
      query: { ...(opts.query || {}), orderby: opts.orderby || 'date', order: 'asc', ...(after ? { after } : {}) },
    })) {
      for (const item of items) {
        const id = idOf(item);
        if (seen.has(id)) continue;
        seen.add(id);
        progressed = true;
        yield { item, window: after || 'start', page };
      }
      const dates = items.map(dateOf).filter(Boolean).sort();
      if (dates.length && (!maxDate || dates[dates.length - 1] > maxDate)) maxDate = dates[dates.length - 1];
    }

    if (!progressed) return;
    if (!maxDate || maxDate === after) {
      // Everything in this window shares one timestamp and the window's own
      // paging already drained it — step forward a second so we cannot spin.
      after = bumpIsoSecond(after || maxDate);
      if (!after) return;
    } else {
      after = maxDate;
    }
  }
}

function bumpIsoSecond(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t + 1000).toISOString().replace(/\.\d{3}Z$/, '');
}

// ---------------------------------------------------------------- helpers

function authed(ctx) {
  return Boolean(ctx.config?.source?.auth?.user && ctx.config?.source?.auth?.appPassword);
}

/** context=edit exposes raw titles, private posts and user emails — with auth only. */
function baseQuery(ctx) {
  return authed(ctx)
    ? { context: 'edit', status: 'publish,future,draft,pending,private' }
    : {};
}

function rendered(field) {
  if (field === null || field === undefined) return '';
  if (typeof field === 'string') return field;
  return field.raw ?? field.rendered ?? '';
}

/** Post types worth extracting, discovered by the probe rather than assumed. */
async function resolveTypes(ctx, opts = {}) {
  if (opts.types?.length) return opts.types.map(t => (typeof t === 'string' ? { slug: t, restBase: t, restNamespace: WP_V2 } : t));
  const fp = await loadFingerprint(ctx);
  if (fp?.postTypes?.length) {
    return fp.postTypes.filter(t => t.restBase && t.readable !== false && !SKIP_TYPES.has(t.slug) && !OWN_STREAM_TYPES.has(t.slug));
  }
  const configured = ctx.config?.source?.postTypes || ['post', 'page'];
  addIssue(ctx, {
    severity: 'warn', area: 'extract:wp:posts', source_ref: 'site-fingerprint.json',
    message: 'No site fingerprint found, so the post-type list came from config.source.postTypes.',
    suggested_fix: 'Run the probe first (`migrate probe`). Any custom post type the owner added that is not in the config list will be silently missed.',
  });
  return configured.filter(t => !SKIP_TYPES.has(t) && !OWN_STREAM_TYPES.has(t)).map(slug => ({ slug, restBase: slug, restNamespace: WP_V2 }));
}

/** taxonomy slug -> the field name WordPress uses on a post object. */
async function taxonomyFields(ctx) {
  const cached = ctx.cache?.get?.('extract:wp:taxFields');
  if (cached) return cached;
  const fp = await loadFingerprint(ctx);
  const map = new Map();
  const list = fp?.taxonomies?.length ? fp.taxonomies : (ctx.config?.source?.taxonomies || []).map(slug => ({ slug, restBase: slug }));
  for (const t of list) map.set(TAX_FIELD[t.slug] || t.restBase || t.slug, t.slug);
  ctx.cache?.set?.('extract:wp:taxFields', map);
  return map;
}

/** All terms, once, so posts can carry {taxonomy,id,slug,name} instead of bare ids. */
async function termIndex(ctx) {
  const cached = ctx.cache?.get?.('extract:wp:termIndex');
  if (cached) return cached;
  const index = new Map();
  for await (const rec of extractTerms(ctx, { write: false, indexOnly: true })) {
    index.set(`${rec.data.taxonomy}|${rec.data.termId}`, rec.data);
  }
  ctx.cache?.set?.('extract:wp:termIndex', index);
  return index;
}

// ---------------------------------------------------------------- posts

/**
 * Every post of every discovered type. One post → one RawRecord.
 * @returns {AsyncGenerator<import('../../schema/types.js').RawRecord>}
 */
export async function* extractPosts(ctx, opts = {}) {
  const log = ctxLog(ctx, 'extract:wp:posts');
  const root = restRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'posts', opts));
  const cp = await createCheckpoint(ctx, 'wp-posts');
  const limit = runLimit(ctx, opts);
  const types = await resolveTypes(ctx, opts);
  const taxFields = await taxonomyFields(ctx);
  const terms = opts.withTerms === false ? new Map() : await termIndex(ctx);
  let emitted = 0;

  if (!authed(ctx)) {
    addIssue(ctx, {
      severity: 'warn', area: 'extract:wp:posts', source_ref: root,
      message: 'Reading the REST API without an Application Password: only PUBLISHED, public posts are visible.',
      suggested_fix: 'Draft/private/pending posts are invisible without auth — including the cancelled game that explains a refund. Create an Application Password on an Administrator account and set WP_USER / WP_APP_PASSWORD.',
    });
  }

  for (const t of types) {
    const key = `posts:${t.slug}`;
    const url = `${root}/${t.restNamespace || WP_V2}/${t.restBase}`;
    // Resume mid-type: continue after the last page we fully processed. A type
    // already marked done restarts at page 1 — cached + de-duplicated, so it is
    // nearly free, and it picks up anything edited since.
    const startPage = cp.isDone(key) ? 1 : (cp.get(key)?.lastPage ?? 0) + 1;
    let count = 0;

    for await (const { items, page, total } of pageThrough(ctx, url, {
      area: 'extract:wp:posts', what: `post type "${t.slug}"`, startPage,
      query: { ...baseQuery(ctx), orderby: 'id', order: 'asc', ...(opts.query || {}) },
      perPage: opts.perPage,
    })) {
      for (const item of items) {
        if (emitted >= limit) { log.warn(`--limit ${limit} reached; stopping post extraction`); await sink?.flush(); await cp.save(); return; }
        const rec = postToRecord(ctx, item, t.slug, taxFields, terms);
        if (await writeOut(sink, rec)) { emitted++; count++; yield rec; }
      }
      cp.set(key, { lastPage: page, total: total ?? null });
      await cp.save();
    }
    cp.markDone(key);
    cp.count(key, count);
    await cp.save();
    log.debug(`${t.slug}: ${count} record(s)`);

    // The site told us how many rows exist; if we have fewer, something was
    // refused row by row (a security plugin, a per-post capability) and a
    // REST-only migration would drop it silently.
    const expected = cp.get(key)?.total;
    if (startPage === 1 && expected != null && count < expected) {
      addIssue(ctx, {
        severity: 'warn', area: 'extract:wp:posts', source_ref: url,
        message: `Post type "${t.slug}": the site reports ${expected} rows, ${count} came through.`,
        suggested_fix: 'Individual rows were refused — usually drafts/private posts without auth, or a security plugin blocking specific IDs. Use the SQL dump for this type, or re-run with an Administrator Application Password.',
        context: { type: t.slug, expected, got: count },
      });
    }
  }

  await sink?.close();
  await cp.save();
}

/**
 * Fetch specific posts by id. Used to fill a gap the collection endpoint left
 * (see the count check above) and by the CLI for a targeted re-pull. A refusal
 * on one id becomes an Issue naming that id — the row is not lost quietly.
 */
export async function* extractPostsByIds(ctx, opts = {}) {
  const root = restRoot(ctx.config);
  const type = opts.type || 'posts';
  const restBase = opts.restBase || type;
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'posts', opts));
  const taxFields = await taxonomyFields(ctx);
  const terms = opts.withTerms === false ? new Map() : await termIndex(ctx);

  for (const id of opts.ids || []) {
    const r = await tryHttp(ctx, { area: 'extract:wp:posts', what: `${type} ${id}` },
      () => ctx.http.getJson(`${root}/${WP_V2}/${restBase}/${id}`, { auth: 'wp', query: baseQuery(ctx) }));
    if (!r.ok) continue;                       // the Issue carries the remediation
    const rec = postToRecord(ctx, r.value.json, type, taxFields, terms);
    if (await writeOut(sink, rec)) yield rec;
  }
  await sink?.close();
}

function postToRecord(ctx, item, fallbackType, taxFields, terms) {
  const postType = item.type || fallbackType;
  const itemTerms = [];
  for (const [field, tax] of taxFields) {
    const ids = item[field];
    if (!Array.isArray(ids)) continue;
    for (const id of ids) {
      const t = terms.get(`${tax}|${asId(id)}`);
      itemTerms.push({ taxonomy: tax, id: asId(id), slug: t?.slug ?? null, name: t?.name ?? null });
    }
  }
  // A term array under a key we have no taxonomy for is still data — keep it.
  for (const [k, v] of Object.entries(item)) {
    if (taxFields.has(k) || !Array.isArray(v) || !v.length) continue;
    if (!/^[a-z][a-z0-9_-]*$/.test(k) || !v.every(x => typeof x === 'number')) continue;
    if (['content', 'meta', '_links'].includes(k)) continue;
    if (!['categories', 'tags'].includes(k) && !k.includes('_')) continue;
    for (const id of v) itemTerms.push({ taxonomy: k, id: asId(id), slug: null, name: null });
  }

  const meta = {};
  for (const [k, v] of Object.entries(item.meta || {})) meta[k] = normalizeMetaValue(v);
  for (const m of item.meta_data || []) if (m?.key) meta[m.key] = normalizeMetaValue(m.value);

  const data = {
    postType,
    title: cleanText(rendered(item.title), { decode: true }),
    slug: item.slug || '',
    status: item.status || 'publish',
    link: item.link || null,
    dateLocal: item.date || null,
    dateGmt: item.date_gmt || null,
    modifiedLocal: item.modified || null,
    modifiedGmt: item.modified_gmt || null,
    authorId: item.author !== undefined ? asId(item.author) : null,
    parentId: item.parent ? asId(item.parent) : null,
    menuOrder: item.menu_order ?? 0,
    guid: rendered(item.guid) || null,
    content: cleanHtml(rendered(item.content), { decode: false }),
    excerpt: cleanHtml(rendered(item.excerpt), { decode: false }),
    featuredMediaId: item.featured_media ? asId(item.featured_media) : null,
    commentStatus: item.comment_status ?? null,
    isSticky: Boolean(item.sticky),
    template: item.template || null,
    meta,
    terms: itemTerms,
    // Stated on every REST-sourced record so no downstream stage assumes the
    // meta list is complete (fixtures/README.md #4).
    _restMetaIsPartial: true,
  };
  return makeRecord(ctx, { source: 'wp', type: postType, id: asId(item.id), url: item.link || undefined, data, raw: item });
}

function normalizeMetaValue(v) {
  if (v === null || v === undefined) return '';
  return cleanMeta(v, { decode: true });
}

// ---------------------------------------------------------------- terms

/** Every term of every taxonomy, with parent + count. */
export async function* extractTerms(ctx, opts = {}) {
  const root = restRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'terms', opts));
  const cp = opts.indexOnly ? null : await createCheckpoint(ctx, 'wp-terms');
  const fp = await loadFingerprint(ctx);
  const taxes = opts.taxonomies?.length
    ? opts.taxonomies.map(slug => ({ slug, restBase: TAX_FIELD[slug] || slug }))
    : (fp?.taxonomies?.length
      ? fp.taxonomies.filter(t => t.readable !== false)
      : (ctx.config?.source?.taxonomies || []).map(slug => ({ slug, restBase: TAX_FIELD[slug] || slug })));

  for (const tax of taxes) {
    const url = `${root}/${WP_V2}/${tax.restBase || tax.slug}`;
    let count = 0;
    for await (const { items, page } of pageThrough(ctx, url, {
      area: 'extract:wp:terms', what: `taxonomy "${tax.slug}"`,
      query: { hide_empty: false, orderby: 'id', order: 'asc' }, perPage: opts.perPage,
    })) {
      for (const term of items) {
        const data = {
          taxonomy: tax.slug,
          termId: asId(term.id),
          name: cleanText(term.name, { decode: true }),
          slug: term.slug || '',
          description: cleanText(term.description, { decode: true }),
          parentId: term.parent ? asId(term.parent) : null,
          count: term.count ?? null,
          link: term.link || null,
          meta: term.meta || {},
        };
        const rec = makeRecord(ctx, { source: 'wp', type: 'term', id: `${tax.slug}:${asId(term.id)}`, url: term.link || undefined, data, raw: opts.indexOnly ? undefined : term });
        if (await writeOut(sink, rec)) { count++; yield rec; }
      }
      cp?.set(`terms:${tax.slug}`, { lastPage: page });
    }
    cp?.count(`terms:${tax.slug}`, count);
  }
  await sink?.close();
  await cp?.save();
}

// ---------------------------------------------------------------- users

/**
 * Users. This is the extractor that CANNOT do the whole job, and says so.
 * WordPress has never exposed `user_pass` over REST, at any capability level.
 */
export async function* extractUsers(ctx, opts = {}) {
  const root = restRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'users', opts));
  const cp = await createCheckpoint(ctx, 'wp-users');
  const url = `${root}/${WP_V2}/users`;
  let count = 0;

  addIssue(ctx, {
    severity: ctx.config?.source?.sqlDumpPath ? 'info' : 'blocker',
    area: 'extract:wp:users',
    source_ref: url,
    message: 'The WordPress REST API does not return password hashes — it never has, for any role. Users extracted this way carry password_scheme "none".',
    suggested_fix: ctx.config?.source?.sqlDumpPath
      ? 'A SQL dump is configured, and the sql-dump extractor supplies the hashes. This record is informational.'
      : 'Export the database (SiteGround → Site Tools → MySQL → phpMyAdmin → Export) and set source.sqlDumpPath. Without it EVERY customer must reset their password on day one, which breaks the "move over seamlessly for the customer" requirement.',
    context: { affects: 'password carry-over', scheme: 'none' },
  });

  if (!authed(ctx)) {
    addIssue(ctx, {
      severity: 'warn', area: 'extract:wp:users', source_ref: url,
      message: 'No Application Password: the users endpoint will return only authors of published posts, without email addresses.',
      suggested_fix: 'Set WP_USER / WP_APP_PASSWORD on an Administrator account (the `list_users` capability), or use the SQL dump.',
    });
  }

  for await (const { items, page } of pageThrough(ctx, url, {
    area: 'extract:wp:users', what: 'users',
    query: { ...(authed(ctx) ? { context: 'edit' } : {}), orderby: 'id', order: 'asc', who: undefined, ...(opts.query || {}) },
    perPage: opts.perPage,
  })) {
    for (const u of items) {
      const data = {
        login: u.username || u.slug || '',
        email: u.email || null,
        displayName: cleanText(u.name, { decode: true }),
        firstName: cleanText(u.first_name, { decode: true }) || null,
        lastName: cleanText(u.last_name, { decode: true }) || null,
        nickname: cleanText(u.nickname, { decode: true }) || null,
        url: u.url || null,
        description: cleanText(u.description, { decode: true }) || null,
        registered: u.registered_date || null,
        roles: Array.isArray(u.roles) ? u.roles : [],
        capabilities: u.capabilities || {},
        avatar: u.avatar_urls ? Object.values(u.avatar_urls)[0] : null,
        meta: u.meta || {},
        // The honest boundary, carried on the record itself.
        passwordHash: null,
        passwordScheme: 'none',
        passwordNote: 'WP REST never exposes user_pass. Use the SQL dump for password carry-over.',
        suppress_notifications: true,
      };
      const rec = makeRecord(ctx, { source: 'wp', type: 'wp_users', id: asId(u.id), url: u.link || undefined, data, raw: u });
      if (await writeOut(sink, rec)) { count++; yield rec; }
    }
    cp.set('users', { lastPage: page });
    await cp.save();
  }
  cp.count('users', count);
  await sink?.close();
  await cp.save();
}

// ---------------------------------------------------------------- media

export async function* extractMedia(ctx, opts = {}) {
  const root = restRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'media', opts));
  const cp = await createCheckpoint(ctx, 'wp-media');
  let count = 0;

  for await (const { items, page } of pageThrough(ctx, `${root}/${WP_V2}/media`, {
    area: 'extract:wp:media', what: 'the media library',
    query: { ...(authed(ctx) ? { context: 'edit' } : {}), orderby: 'id', order: 'asc' }, perPage: opts.perPage,
  })) {
    for (const m of items) {
      const data = {
        postType: 'attachment',
        title: cleanText(rendered(m.title), { decode: true }),
        slug: m.slug || '',
        status: m.status || 'inherit',
        link: m.link || null,
        sourceUrl: m.source_url || null,
        mimeType: m.mime_type || null,
        mediaType: m.media_type || null,
        parentId: m.post ? asId(m.post) : null,
        authorId: m.author !== undefined ? asId(m.author) : null,
        dateLocal: m.date || null,
        dateGmt: m.date_gmt || null,
        alt: cleanText(m.alt_text, { decode: true }) || null,
        caption: cleanHtml(rendered(m.caption)) || null,
        description: cleanHtml(rendered(m.description)) || null,
        width: m.media_details?.width ?? null,
        height: m.media_details?.height ?? null,
        filesize: m.media_details?.filesize ?? null,
        lengthSeconds: m.media_details?.length ?? null,
        meta: m.meta || {},
      };
      const rec = makeRecord(ctx, { source: 'wp', type: 'attachment', id: asId(m.id), url: m.source_url || m.link || undefined, data, raw: m });
      if (await writeOut(sink, rec)) { count++; yield rec; }
    }
    cp.set('media', { lastPage: page });
    await cp.save();
  }
  cp.count('media', count);
  await sink?.close();
  await cp.save();
}

// ---------------------------------------------------------------- comments

export async function* extractComments(ctx, opts = {}) {
  const root = restRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'comments', opts));
  let count = 0;
  for await (const { items } of pageThrough(ctx, `${root}/${WP_V2}/comments`, {
    area: 'extract:wp:comments', what: 'comments', severity: 'info',
    query: { ...(authed(ctx) ? { context: 'edit', status: 'all' } : {}), orderby: 'id', order: 'asc' }, perPage: opts.perPage,
  })) {
    for (const c of items) {
      const data = {
        postId: asId(c.post), parentId: c.parent ? asId(c.parent) : null,
        authorId: c.author ? asId(c.author) : null,
        authorName: cleanText(c.author_name, { decode: true }),
        authorEmail: c.author_email || null,
        authorUrl: c.author_url || null,
        dateLocal: c.date || null, dateGmt: c.date_gmt || null,
        content: cleanHtml(rendered(c.content)),
        status: c.status || null, type: c.type || 'comment', link: c.link || null,
      };
      const rec = makeRecord(ctx, { source: 'wp', type: 'comment', id: asId(c.id), url: c.link || undefined, data, raw: c });
      if (await writeOut(sink, rec)) { count++; yield rec; }
    }
  }
  ctxLog(ctx, 'extract:wp:comments').debug(`${count} comment(s)`);
  await sink?.close();
}

// ---------------------------------------------------------------- menus

/**
 * Navigation menus. Useful only for the redirect map (a menu tells us which
 * old URLs the owner considered important). Degrades quietly: `/wp/v2/menus`
 * needs WP 5.9+ and an authenticated request.
 */
export async function* extractMenus(ctx, opts = {}) {
  const root = restRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'menus', opts));
  let count = 0;

  for await (const { items } of pageThrough(ctx, `${root}/${WP_V2}/menus`, {
    area: 'extract:wp:menus', what: 'navigation menus', severity: 'info',
    query: { context: 'view' }, perPage: opts.perPage,
  })) {
    for (const m of items) {
      const data = { name: cleanText(m.name, { decode: true }), slug: m.slug, locations: m.locations || [], kind: 'menu' };
      const rec = makeRecord(ctx, { source: 'wp', type: 'nav_menu', id: asId(m.id), data, raw: m });
      if (await writeOut(sink, rec)) { count++; yield rec; }
    }
  }
  for await (const { items } of pageThrough(ctx, `${root}/${WP_V2}/menu-items`, {
    area: 'extract:wp:menus', what: 'menu items', severity: 'info',
    query: { context: 'view', orderby: 'id', order: 'asc' }, perPage: opts.perPage,
  })) {
    for (const i of items) {
      const data = {
        kind: 'menu_item', menuId: asId(i.menus ?? ''), parentId: i.parent ? asId(i.parent) : null,
        title: cleanText(rendered(i.title), { decode: true }), url: i.url || null,
        objectType: i.object || null, objectId: i.object_id ? asId(i.object_id) : null,
        order: i.menu_order ?? 0,
      };
      const rec = makeRecord(ctx, { source: 'wp', type: 'nav_menu_item', id: asId(i.id), url: i.url || undefined, data, raw: i });
      if (await writeOut(sink, rec)) { count++; yield rec; }
    }
  }
  ctxLog(ctx, 'extract:wp:menus').debug(`${count} menu record(s)`);
  await sink?.close();
}

// ---------------------------------------------------------------- shared

async function writeOut(sink, rec) {
  if (!sink) return true;
  return sink.write(rec);
}
