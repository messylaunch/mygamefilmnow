/* ============================================================
   extract/sql-dump.js — the mysqldump reader. The HIGHEST-FIDELITY
   source, and the ONLY one that yields password hashes.

   Everything the owner asked for that no other path can deliver:
     • wp_users.user_pass  → passwords carry over, nobody resets
     • `_`-prefixed postmeta that WP REST refuses to expose
     • wp_woocommerce_order_items / _itemmeta — the real line items
     • draft / private / trashed rows the API hides
     • rows whose products were later deleted (the orphan line item)

   It also copes with what real exports actually look like:
     • an arbitrary table prefix — detected, never assumed to be `wp_`
     • --no-create-info exports (no CREATE TABLE): columns recovered
       from the INSERT column list, or from the built-in WordPress map
     • PHP-serialized meta, including values whose byte lengths were
       broken by a database-wide find/replace
     • HPOS. Modern WooCommerce keeps orders in wp_wc_orders, not in
       wp_posts. This detects which storage the site uses, reads it,
       and says which one it used.

   Secrets: wp_options is read for a small allow-list of site settings
   only, and anything that smells like a credential is dropped before
   it can reach out/. See OPTION_ALLOW / SECRET_DENY below.
   ============================================================ */

import {
  streamRows, readSchemas, streamStatements, detectTablePrefix, isSerializedPhp,
  unserializePhp as libUnserialize,
} from '../lib/sqldump.js';
import { passwordCarryOver } from '../lib/hash.js';
import {
  addIssue, asId, cleanHtml, cleanMeta, cleanText, createCheckpoint, createSink, ctxLog,
  makeRecord, repairReporter, runLimit, streamLimiter,
} from './_common.js';

export const descriptor = {
  name: 'sql-dump',
  sources: ['sqldump'],
  requires: [],
  streams: ['posts', 'terms', 'users', 'media', 'comments', 'products', 'orders', 'options'],
};

// ---------------------------------------------------------------- tables

/** Column order for core tables, used when a dump has no DDL and no column list. */
const WP_COLUMNS = {
  users: ['ID', 'user_login', 'user_pass', 'user_nicename', 'user_email', 'user_url', 'user_registered', 'user_activation_key', 'user_status', 'display_name'],
  usermeta: ['umeta_id', 'user_id', 'meta_key', 'meta_value'],
  posts: ['ID', 'post_author', 'post_date', 'post_date_gmt', 'post_content', 'post_title', 'post_excerpt', 'post_status', 'comment_status', 'ping_status', 'post_password', 'post_name', 'to_ping', 'pinged', 'post_modified', 'post_modified_gmt', 'post_content_filtered', 'post_parent', 'guid', 'menu_order', 'post_type', 'post_mime_type', 'comment_count'],
  postmeta: ['meta_id', 'post_id', 'meta_key', 'meta_value'],
  terms: ['term_id', 'name', 'slug', 'term_group'],
  term_taxonomy: ['term_taxonomy_id', 'term_id', 'taxonomy', 'description', 'parent', 'count'],
  term_relationships: ['object_id', 'term_taxonomy_id', 'term_order'],
  termmeta: ['meta_id', 'term_id', 'meta_key', 'meta_value'],
  comments: ['comment_ID', 'comment_post_ID', 'comment_author', 'comment_author_email', 'comment_author_url', 'comment_author_IP', 'comment_date', 'comment_date_gmt', 'comment_content', 'comment_karma', 'comment_approved', 'comment_agent', 'comment_type', 'comment_parent', 'user_id'],
  commentmeta: ['meta_id', 'comment_id', 'meta_key', 'meta_value'],
  options: ['option_id', 'option_name', 'option_value', 'autoload'],
  woocommerce_order_items: ['order_item_id', 'order_item_name', 'order_item_type', 'order_id'],
  woocommerce_order_itemmeta: ['meta_id', 'order_item_id', 'meta_key', 'meta_value'],
};

/** Table suffixes we read. Everything else in the dump is streamed past. */
const WANTED = [
  'users', 'usermeta', 'posts', 'postmeta', 'terms', 'term_taxonomy', 'term_relationships',
  'termmeta', 'comments', 'commentmeta', 'options',
  'woocommerce_order_items', 'woocommerce_order_itemmeta',
  'wc_orders', 'wc_orders_meta', 'wc_order_addresses', 'wc_order_operational_data', 'wc_order_product_lookup',
];

/** Site settings worth carrying. Deliberately small — this table holds secrets. */
const OPTION_ALLOW = new Set([
  'siteurl', 'home', 'blogname', 'blogdescription', 'admin_email', 'start_of_week',
  'timezone_string', 'gmt_offset', 'date_format', 'time_format', 'WPLANG',
  'permalink_structure', 'category_base', 'tag_base', 'template', 'stylesheet',
  'active_plugins', 'show_on_front', 'page_on_front', 'page_for_posts',
  'users_can_register', 'default_role', 'db_version', 'initial_db_version', 'blog_charset',
  'woocommerce_currency', 'woocommerce_currency_pos', 'woocommerce_price_decimal_sep',
  'woocommerce_price_thousand_sep', 'woocommerce_price_num_decimals', 'woocommerce_default_country',
  'woocommerce_store_address', 'woocommerce_store_address_2', 'woocommerce_store_city',
  'woocommerce_store_postcode', 'woocommerce_calc_taxes', 'woocommerce_weight_unit',
  'woocommerce_custom_orders_table_enabled', 'woocommerce_feature_custom_order_tables_enabled',
  'woocommerce_version', 'woocommerce_db_version', 'woocommerce_permalinks',
]);

/** Belt and braces: even an allow-listed key is dropped if it looks like a credential. */
const SECRET_DENY = /(secret|password|passwd|_key$|_keys$|apikey|api_key|token|salt|nonce|auth|credential|private|license|client_id|client_secret|stripe|paypal|braintree|square|authorize|smtp|mailer|twilio|sendgrid|mailgun|webhook|akismet|recaptcha|oauth)/i;
const SECRET_VALUE = /(^sk_(live|test)_)|(^pk_(live|test)_)|(^rk_live_)|(-----BEGIN )|(^ey[A-Za-z0-9_-]{20,}\.)|(^[A-Za-z0-9+/]{60,}={0,2}$)/;

/** Postmeta keys skipped by default: pure editor noise or multi-megabyte builder blobs. */
const META_NOISE = /^(_edit_lock|_edit_last|_wp_old_slug|_wp_old_date|_wp_trash_meta_status|_wp_trash_meta_time|_wp_desired_post_slug|_pingme|_encloseme|_wp_attachment_backup_sizes)$|^_oembed_|^_transient_|^_site_transient_|^_elementor_(data|css|controls_usage|page_assets|inspector|element_cache)|^_et_pb_(ab_|old_content)|^_fusion|^_vc_post_settings$|^_wpb_shortcodes_custom_css$|^_bricks_page_content_2$/;

/** Never dropped, whatever the memory pressure — these carry the migration. */
const META_ESSENTIAL = /^(?!_)|^_(gfn|price|regular_price|sale_price|sku|sale_price_dates|product|children|variation|order|billing|shipping|customer_user|refund|payment_method|date_paid|date_completed|cart_discount|line_|wp_attached_file|wp_attachment_metadata|thumbnail_id|youtube|video|stream|recording|jet|acf|wpcf|crb_)/;

// ---------------------------------------------------------------- read

/**
 * Read the whole dump into a model. Two passes over the file:
 *   A. schemas + table inventory + prefix   (cheap: no value parsing)
 *   B. rows of the tables we want           (the expensive one)
 *
 * Memory: the model holds posts + the meta we keep. For a site of this size
 * that is a few MB. `maxMetaBytes` guards a pathological dump by falling back
 * to essential meta keys only, loudly.
 */
export async function readDump(ctx, opts = {}) {
  const path = opts.path || ctx.config?.source?.sqlDumpPath;
  const log = ctxLog(ctx, 'extract:sql');
  if (!path) return null;

  const model = {
    path,
    prefix: 'wp_',
    tables: [],
    hasDdl: false,
    notes: [],
    rowCounts: {},
    users: new Map(), usermeta: new Map(),
    posts: new Map(), postmeta: new Map(),
    terms: new Map(), termTaxonomy: new Map(), termRelationships: new Map(), termmeta: new Map(),
    comments: [], commentmeta: new Map(),
    options: new Map(),
    orderItems: new Map(), orderItemMeta: new Map(),
    hpos: { orders: new Map(), addresses: new Map(), operational: new Map(), lookup: new Map(), meta: new Map() },
    orderStorage: 'unknown',
    childrenOf: new Map(),
  };

  // ---- pass A ------------------------------------------------------------
  let schemas = new Map();
  try {
    schemas = await readSchemas(path);
  } catch (err) {
    addIssue(ctx, {
      severity: 'blocker', area: 'extract:sql', source_ref: path,
      message: `Could not read the SQL dump: ${err.message}`,
      suggested_fix: 'Check source.sqlDumpPath. Gzipped dumps must be gunzipped first — this pipeline reads plain .sql by design (zero dependencies).',
    });
    return null;
  }
  model.hasDdl = schemas.size > 0;
  model.tables = [...schemas.keys()];
  if (!model.tables.length) {
    const seen = new Set();
    for await (const stmt of streamStatements(path)) {
      const m = stmt.match(/^\s*(?:INSERT|REPLACE)\s+(?:[A-Z_]+\s+)*INTO\s+[`"]?([A-Za-z0-9_$]+)[`"]?/i);
      if (m) seen.add(m[1]);
    }
    model.tables = [...seen];
    model.notes.push('No CREATE TABLE statements in this dump (--no-create-info). Columns come from the INSERT column lists, falling back to the built-in WordPress column map.');
  }
  model.prefix = opts.prefix
    || (ctx.config?.source?.tablePrefix && ctx.config.source.tablePrefix !== 'wp_' ? ctx.config.source.tablePrefix : detectTablePrefix(model.tables));

  const bySuffix = new Map();
  for (const t of model.tables) {
    const lower = String(t).toLowerCase();
    if (!lower.startsWith(model.prefix.toLowerCase())) continue;
    bySuffix.set(lower.slice(model.prefix.length), t);
  }
  model.bySuffix = bySuffix;
  const wantedTables = new Set(WANTED.map(s => (bySuffix.get(s) || `${model.prefix}${s}`).toLowerCase()));
  const suffixOf = (table) => {
    const lower = String(table).toLowerCase();
    return lower.startsWith(model.prefix.toLowerCase()) ? lower.slice(model.prefix.length) : lower;
  };

  log.info(`dump: prefix "${model.prefix}", ${model.tables.length} table(s)${model.hasDdl ? '' : ' (no DDL)'}`);

  // ---- pass B ------------------------------------------------------------
  const maxMetaBytes = opts.maxMetaBytes ?? 512 * 1024 * 1024;
  let metaBytes = 0;
  let metaDegraded = false;
  const keepAllMeta = Boolean(opts.allMeta);

  const addMeta = (map, id, key, value) => {
    if (!key) return;
    const k = String(key);
    if (!keepAllMeta && META_NOISE.test(k)) return;
    if (metaDegraded && !META_ESSENTIAL.test(k)) return;
    metaBytes += k.length + (typeof value === 'string' ? value.length : 8);
    if (!metaDegraded && metaBytes > maxMetaBytes) {
      metaDegraded = true;
      addIssue(ctx, {
        severity: 'warn', area: 'extract:sql', source_ref: path,
        message: `Meta held in memory passed ${Math.round(maxMetaBytes / 1048576)} MB; switching to essential meta keys only.`,
        suggested_fix: 'Re-run with --all-meta on a machine with more RAM if a plugin field you need was dropped. The fields kept are all GFN/Woo/ACF/JetEngine keys plus every non-underscore key.',
      });
    }
    let bucket = map.get(id);
    if (!bucket) { bucket = {}; map.set(id, bucket); }
    if (k in bucket) bucket[k] = Array.isArray(bucket[k]) ? [...bucket[k], value] : [bucket[k], value];
    else bucket[k] = value;
  };

  try {
    for await (const rec of streamRows(path)) {
      if (!rec.row) continue;
      const tableLower = String(rec.table).toLowerCase();
      model.rowCounts[rec.table] = (model.rowCounts[rec.table] || 0) + 1;
      if (!wantedTables.has(tableLower)) continue;
      const suffix = suffixOf(rec.table);
      const row = named(rec.row, suffix, rec._positional);

      switch (suffix) {
        case 'users': model.users.set(asId(row.ID), row); break;
        case 'usermeta': addMeta(model.usermeta, asId(row.user_id), row.meta_key, row.meta_value); break;
        case 'posts': {
          const id = asId(row.ID);
          model.posts.set(id, row);
          const parent = asId(row.post_parent);
          if (parent && parent !== '0') {
            if (!model.childrenOf.has(parent)) model.childrenOf.set(parent, []);
            model.childrenOf.get(parent).push(id);
          }
          model.rowCounts[`${rec.table}:${row.post_type}`] = (model.rowCounts[`${rec.table}:${row.post_type}`] || 0) + 1;
          break;
        }
        case 'postmeta': addMeta(model.postmeta, asId(row.post_id), row.meta_key, row.meta_value); break;
        case 'terms': model.terms.set(asId(row.term_id), row); break;
        case 'term_taxonomy': model.termTaxonomy.set(asId(row.term_taxonomy_id), row); break;
        case 'term_relationships': {
          const oid = asId(row.object_id);
          if (!model.termRelationships.has(oid)) model.termRelationships.set(oid, []);
          model.termRelationships.get(oid).push(asId(row.term_taxonomy_id));
          break;
        }
        case 'termmeta': addMeta(model.termmeta, asId(row.term_id), row.meta_key, row.meta_value); break;
        case 'comments': model.comments.push(row); break;
        case 'commentmeta': addMeta(model.commentmeta, asId(row.comment_id), row.meta_key, row.meta_value); break;
        case 'options': {
          const name = String(row.option_name || '');
          if (OPTION_ALLOW.has(name) && !SECRET_DENY.test(name)) model.options.set(name, row.option_value);
          break;
        }
        case 'woocommerce_order_items': {
          const oid = asId(row.order_id);
          if (!model.orderItems.has(oid)) model.orderItems.set(oid, []);
          model.orderItems.get(oid).push(row);
          break;
        }
        case 'woocommerce_order_itemmeta': addMeta(model.orderItemMeta, asId(row.order_item_id), row.meta_key, row.meta_value); break;
        case 'wc_orders': model.hpos.orders.set(asId(row.id ?? row.ID), row); break;
        case 'wc_orders_meta': addMeta(model.hpos.meta, asId(row.order_id), row.meta_key, row.meta_value); break;
        case 'wc_order_addresses': {
          const oid = asId(row.order_id);
          if (!model.hpos.addresses.has(oid)) model.hpos.addresses.set(oid, []);
          model.hpos.addresses.get(oid).push(row);
          break;
        }
        case 'wc_order_operational_data': model.hpos.operational.set(asId(row.order_id), row); break;
        case 'wc_order_product_lookup': {
          const oid = asId(row.order_id);
          if (!model.hpos.lookup.has(oid)) model.hpos.lookup.set(oid, []);
          model.hpos.lookup.get(oid).push(row);
          break;
        }
        default: break;
      }
      if (rec._positional && !model.notes.includes('positional')) {
        model.notes.push('positional');
      }
    }
  } catch (err) {
    addIssue(ctx, {
      severity: 'blocker', area: 'extract:sql', source_ref: path,
      message: `The SQL dump ended unexpectedly: ${err.message}. Everything read before that point is still emitted.`,
      suggested_fix: 'The export was probably truncated (phpMyAdmin times out on big tables). Re-export table by table, or use SiteGround Site Tools → MySQL → Export.',
    });
  }

  // Which order storage does this site actually use?
  const hposRows = model.hpos.orders.size;
  const postOrders = [...model.posts.values()].filter(p => p.post_type === 'shop_order').length;
  model.orderStorage = hposRows && postOrders ? 'hpos+posts'
    : hposRows ? 'hpos'
      : postOrders ? 'posts'
        : model.bySuffix.has('wc_orders') ? 'hpos (empty)' : 'none';
  model.counts = {
    users: model.users.size, posts: model.posts.size, terms: model.terms.size,
    comments: model.comments.length, orderItems: [...model.orderItems.values()].reduce((n, l) => n + l.length, 0),
    hposOrders: hposRows, postOrders,
  };
  log.info(`dump read — ${model.counts.posts} posts, ${model.counts.users} users, order storage: ${model.orderStorage}`);
  return model;
}

/** Map a positional row (`c0..cN`) onto real column names when the dump had no DDL. */
function named(row, suffix, positional) {
  if (!positional) return row;
  const cols = WP_COLUMNS[suffix];
  if (!cols) return row;
  const out = {};
  cols.forEach((c, i) => { out[c] = row[`c${i}`] ?? null; });
  return { ...row, ...out };
}

// ---------------------------------------------------------------- emit

/**
 * Everything in the dump, as RawRecords, tagged with the stream they belong to.
 * @yields {{stream:string, record:import('../../schema/types.js').RawRecord}}
 */
export async function* readSqlDump(ctx, opts = {}) {
  const model = opts.model ?? await readDump(ctx, opts);
  if (!model) return;
  // --limit caps each STREAM independently — see streamLimiter().
  const cap = streamLimiter(runLimit(ctx, opts));
  const fix = repairReporter(ctx, 'extract:sql');

  // ---- users (the reason this extractor exists) --------------------------
  const capsKey = `${model.prefix}capabilities`;
  const levelKey = `${model.prefix}user_level`;
  let noHash = 0;
  for (const [id, u] of model.users) {
    if (!cap.take('users')) break;
    const meta = model.usermeta.get(id) || {};
    const carry = passwordCarryOver(u.user_pass);
    if (carry.password_scheme === 'none') noHash++;
    const capsRaw = meta[capsKey];
    const caps = capsRaw !== undefined ? unserializePhp(capsRaw) : undefined;
    const roles = caps && typeof caps === 'object' && !Array.isArray(caps)
      ? Object.entries(caps).filter(([, v]) => v).map(([k]) => k)
      : [];
    const metaDecoded = {};
    for (const [k, v] of Object.entries(meta)) {
      for (const one of Array.isArray(v) ? v : [v]) {
        if (isSerializedPhp(one)) { const d = unserializePhp(one); if (d !== undefined) metaDecoded[k] = d; }
      }
    }
    const data = {
      login: u.user_login || '',
      email: u.user_email || null,
      displayName: cleanText(u.display_name),
      nicename: u.user_nicename || null,
      url: u.user_url || null,
      registered: u.user_registered || null,
      status: u.user_status ?? 0,
      firstName: cleanText(meta.first_name) || null,
      lastName: cleanText(meta.last_name) || null,
      nickname: cleanText(meta.nickname) || null,
      description: cleanText(meta.description) || null,
      // Password carry-over: the hash goes over verbatim, the scheme is
      // recorded, and NOBODY is forced to reset. lib/hash.js explains how each
      // scheme is verified on first login.
      passwordHash: carry.password_hash,
      passwordScheme: carry.password_scheme,
      passwordNeedsReset: carry.requires_reset,
      passwordNote: carry.note,
      roles,
      capabilities: caps && typeof caps === 'object' ? caps : {},
      userLevel: meta[levelKey] ?? null,
      meta: stripUserSecrets(cleanMeta(meta, { onRepair: (b, a) => fix.note(`user ${id}`, 'meta', b, a) }), model.prefix),
      ...(Object.keys(metaDecoded).length ? { metaDecoded: stripUserSecrets(metaDecoded, model.prefix) } : {}),
      suppress_notifications: true,
    };
    yield { stream: 'users', record: makeRecord(ctx, { source: 'sqldump', type: 'wp_users', id, data, raw: undefined }) };
  }
  if (noHash) {
    addIssue(ctx, {
      severity: 'warn', area: 'extract:sql:users', source_ref: `${model.prefix}users`,
      message: `${noHash} user(s) have no usable password hash and will need a reset link.`,
      suggested_fix: 'Normal for accounts created by an import tool. The report lists them; send those people a reset invitation as part of the announcement step, never automatically.',
      context: { count: noHash },
    });
  }

  // ---- terms -------------------------------------------------------------
  const ttByTermId = new Map();
  for (const [ttid, tt] of model.termTaxonomy) {
    const termId = asId(tt.term_id);
    if (!ttByTermId.has(termId)) ttByTermId.set(termId, []);
    ttByTermId.get(termId).push({ ttid, ...tt });
  }
  const objectsByTtid = new Map();
  for (const [oid, ttids] of model.termRelationships) {
    for (const ttid of ttids) {
      if (!objectsByTtid.has(ttid)) objectsByTtid.set(ttid, []);
      objectsByTtid.get(ttid).push(oid);
    }
  }
  for (const [termId, term] of model.terms) {
    for (const tt of ttByTermId.get(termId) || [{ ttid: null, taxonomy: 'unknown', description: '', parent: 0, count: null }]) {
      if (!cap.take('terms')) break;
      const data = {
        taxonomy: tt.taxonomy || 'unknown',
        termId,
        termTaxonomyId: tt.ttid,
        name: cleanText(term.name),
        slug: term.slug || '',
        description: cleanText(tt.description),
        parentId: tt.parent && String(tt.parent) !== '0' ? asId(tt.parent) : null,
        count: tt.count ?? null,
        objectIds: objectsByTtid.get(tt.ttid) || [],
        meta: model.termmeta.get(termId) || {},
      };
      yield { stream: 'terms', record: makeRecord(ctx, { source: 'sqldump', type: 'term', id: `${data.taxonomy}:${termId}`, data }) };
    }
  }

  // ---- posts, products, media -------------------------------------------
  const termsForObject = (objectId) => (model.termRelationships.get(objectId) || []).map(ttid => {
    const tt = model.termTaxonomy.get(ttid);
    const term = tt ? model.terms.get(asId(tt.term_id)) : null;
    return {
      taxonomy: tt?.taxonomy || 'unknown',
      id: tt ? asId(tt.term_id) : null,
      slug: term?.slug || null,
      name: term ? cleanText(term.name) : null,
      termTaxonomyId: ttid,
    };
  });

  for (const [id, p] of model.posts) {
    const type = p.post_type || 'post';
    if (type === 'shop_order' || type === 'shop_order_refund') continue;   // emitted below, joined
    const meta = cleanMeta(model.postmeta.get(id) || {}, { onRepair: (b, a) => fix.note(`post ${id}`, 'meta', b, a) });
    const stream = type === 'attachment' ? 'media' : (type === 'product' || type === 'product_variation') ? 'products' : 'posts';
    if (!cap.take(stream)) continue;
    const data = basePostData(p, meta, termsForObject(id), model);
    if (stream === 'products') Object.assign(data, productExtras(p, meta, model, id));
    if (stream === 'media') Object.assign(data, mediaExtras(meta));
    yield { stream, record: makeRecord(ctx, { source: 'sqldump', type, id, url: p.guid || undefined, data }) };
  }

  // ---- orders ------------------------------------------------------------
  yield* emitOrders(ctx, model, cap);

  // ---- comments ----------------------------------------------------------
  for (const c of model.comments) {
    if (!cap.take('comments')) break;
    const id = asId(c.comment_ID);
    const data = {
      postId: asId(c.comment_post_ID),
      parentId: c.comment_parent && String(c.comment_parent) !== '0' ? asId(c.comment_parent) : null,
      authorName: cleanText(c.comment_author),
      authorEmail: c.comment_author_email || null,
      authorUrl: c.comment_author_url || null,
      authorIp: c.comment_author_IP || null,
      authorId: c.user_id && String(c.user_id) !== '0' ? asId(c.user_id) : null,
      dateLocal: nullish(c.comment_date), dateGmt: nullish(c.comment_date_gmt),
      content: cleanHtml(c.comment_content),
      approved: String(c.comment_approved ?? ''),
      type: c.comment_type || 'comment',
      meta: model.commentmeta.get(id) || {},
    };
    yield { stream: 'comments', record: makeRecord(ctx, { source: 'sqldump', type: 'comment', id, data }) };
  }
  fix.flush();

  // ---- options (allow-listed, secret-scrubbed) ---------------------------
  for (const [name, value] of model.options) {
    const safe = scrubOptionValue(ctx, name, value);
    if (safe === undefined) continue;
    if (!cap.take('options')) break;
    const decoded = isSerializedPhp(safe) ? unserializePhp(safe) : undefined;
    yield {
      stream: 'options',
      record: makeRecord(ctx, {
        source: 'sqldump', type: 'wp_options', id: name,
        data: { name, value: safe, ...(decoded !== undefined ? { decoded } : {}) },
      }),
    };
  }
}

function basePostData(p, meta, terms, model) {
  const metaDecoded = {};
  for (const [k, v] of Object.entries(meta)) {
    for (const one of Array.isArray(v) ? v : [v]) {
      if (isSerializedPhp(one)) { const d = unserializePhp(one); if (d !== undefined) metaDecoded[k] = d; }
    }
  }
  const author = model.users.get(asId(p.post_author));
  return {
    postType: p.post_type || 'post',
    title: cleanText(p.post_title),
    slug: p.post_name || '',
    status: p.post_status || 'publish',
    link: p.guid || null,
    dateLocal: nullish(p.post_date),
    dateGmt: nullish(p.post_date_gmt),
    modifiedLocal: nullish(p.post_modified),
    modifiedGmt: nullish(p.post_modified_gmt),
    authorId: asId(p.post_author) || null,
    authorLogin: author?.user_login || null,
    parentId: p.post_parent && String(p.post_parent) !== '0' ? asId(p.post_parent) : null,
    menuOrder: Number(p.menu_order ?? 0),
    guid: p.guid || null,
    content: cleanHtml(p.post_content),
    excerpt: cleanHtml(p.post_excerpt),
    commentStatus: p.comment_status ?? null,
    mimeType: p.post_mime_type || null,
    commentCount: p.comment_count ?? null,
    meta,
    ...(Object.keys(metaDecoded).length ? { metaDecoded } : {}),
    terms,
  };
}

function productExtras(p, meta, model, id) {
  const productTypeTerm = (model.termRelationships.get(id) || [])
    .map(ttid => model.termTaxonomy.get(ttid))
    .find(tt => tt?.taxonomy === 'product_type');
  const typeSlug = productTypeTerm ? model.terms.get(asId(productTypeTerm.term_id))?.slug : null;
  const children = meta._children !== undefined ? unserializePhp(meta._children) : undefined;
  return {
    name: cleanText(p.post_title),
    type: p.post_type === 'product_variation' ? 'variation' : (typeSlug || 'simple'),
    sku: meta._sku ?? null,
    price: meta._price ?? null,
    regularPrice: meta._regular_price ?? null,
    salePrice: meta._sale_price || null,
    onSaleFrom: meta._sale_price_dates_from ?? null,
    onSaleUntil: meta._sale_price_dates_to ?? null,
    virtual: meta._virtual === 'yes',
    downloadable: meta._downloadable === 'yes',
    stockStatus: meta._stock_status ?? null,
    totalSales: meta.total_sales ?? null,
    variationIds: (model.childrenOf.get(id) || []).filter(cid => model.posts.get(cid)?.post_type === 'product_variation'),
    groupedProductIds: Array.isArray(children) ? children.map(asId) : [],
    attributes: decodeAttributes(meta._product_attributes),
    permalink: p.guid || null,
  };
}

function decodeAttributes(serialized) {
  if (serialized === undefined) return [];
  const a = unserializePhp(serialized);
  if (!a || typeof a !== 'object') return [];
  return Object.entries(a).map(([key, v]) => ({
    id: null, name: cleanText(v?.name || key),
    options: typeof v?.value === 'string' ? v.value.split('|').map(s => cleanText(s)).filter(Boolean) : [],
    variation: Boolean(v?.is_variation),
  }));
}

function mediaExtras(meta) {
  const details = meta._wp_attachment_metadata !== undefined ? unserializePhp(meta._wp_attachment_metadata) : undefined;
  return {
    attachedFile: meta._wp_attached_file ?? null,
    alt: meta._wp_attachment_image_alt ?? null,
    width: details?.width ?? null,
    height: details?.height ?? null,
    filesize: details?.filesize ?? null,
    lengthSeconds: details?.length ?? details?.length_formatted ?? null,
  };
}

// ---------------------------------------------------------------- orders

/**
 * Orders from whichever storage the site uses. Both paths produce the SAME
 * `data` shape as the WooCommerce REST extractor, so downstream code never has
 * to care where an order came from.
 */
function* emitOrders(ctx, model, cap) {
  const usingHpos = model.orderStorage === 'hpos' || model.orderStorage === 'hpos+posts';
  addIssue(ctx, {
    severity: 'info', area: 'extract:sql:orders', source_ref: `${model.prefix}posts / ${model.prefix}wc_orders`,
    message: `WooCommerce order storage detected: ${model.orderStorage}. Reading from ${usingHpos ? `${model.prefix}wc_orders (HPOS)` : `${model.prefix}posts (legacy)`}.`,
    suggested_fix: model.orderStorage === 'hpos+posts'
      ? 'This store runs HPOS with legacy sync ON. HPOS is authoritative and is what was read; the post rows are ignored to avoid double-counting.'
      : 'No action needed.',
    context: { storage: model.orderStorage, hposOrders: model.counts?.hposOrders, postOrders: model.counts?.postOrders },
  });

  const itemsFor = (orderId) => {
    const groups = { lineItems: [], shippingLines: [], feeLines: [], couponLines: [], taxLines: [] };
    for (const it of model.orderItems.get(orderId) || []) {
      const itemId = asId(it.order_item_id);
      const m = cleanMeta(model.orderItemMeta.get(itemId) || {});
      const type = it.order_item_type || 'line_item';
      const base = { id: itemId, type, name: cleanText(it.order_item_name), meta: m };
      if (type === 'line_item') {
        groups.lineItems.push({
          ...base,
          productId: m._product_id !== undefined && String(m._product_id) !== '0' ? asId(m._product_id) : null,
          variationId: m._variation_id !== undefined && String(m._variation_id) !== '0' ? asId(m._variation_id) : null,
          quantity: m._qty !== undefined ? Number(m._qty) : 1,
          subtotal: m._line_subtotal ?? m._line_total ?? null,
          total: m._line_total ?? null,
          totalTax: m._line_tax ?? null,
        });
      } else if (type === 'shipping') {
        groups.shippingLines.push({ ...base, methodId: m.method_id ?? null, total: m.cost ?? null });
      } else if (type === 'fee') {
        groups.feeLines.push({ ...base, total: m._line_total ?? null });
      } else if (type === 'coupon') {
        groups.couponLines.push({ ...base, code: cleanText(it.order_item_name), discount: m.discount_amount ?? null });
      } else if (type === 'tax') {
        groups.taxLines.push({ ...base, total: m.tax_amount ?? null });
      }
    }
    return groups;
  };

  if (usingHpos) {
    const refundsByParent = new Map();
    for (const [id, o] of model.hpos.orders) {
      if ((o.type || 'shop_order') !== 'shop_order_refund') continue;
      const parent = asId(o.parent_order_id);
      if (!refundsByParent.has(parent)) refundsByParent.set(parent, []);
      const meta = model.hpos.meta.get(id) || {};
      refundsByParent.get(parent).push({
        id, total: o.total_amount ?? meta._refund_amount ?? null,
        reason: cleanText(meta._refund_reason) || null,
        dateCreatedGmt: nullish(o.date_created_gmt), refundedBy: meta._refunded_by ? asId(meta._refunded_by) : null,
        lineItems: [], _detail: 'wc_orders (HPOS refund row)',
      });
    }

    for (const [id, o] of model.hpos.orders) {
      if ((o.type || 'shop_order') === 'shop_order_refund') continue;
      if (!cap.take('orders')) break;
      const op = model.hpos.operational.get(id) || {};
      const addrs = model.hpos.addresses.get(id) || [];
      const billing = addrs.find(a => a.address_type === 'billing');
      const shipping = addrs.find(a => a.address_type === 'shipping');
      const groups = itemsFor(id);
      const refunds = refundsByParent.get(id) || [];
      const data = {
        postType: 'shop_order',
        storage: 'hpos',
        number: String(op.order_key ? id : id),
        orderKey: op.order_key || null,
        status: stripWcPrefix(o.status),
        currency: o.currency || null,
        dateCreated: nullish(o.date_created_gmt),
        dateCreatedGmt: nullish(o.date_created_gmt),
        dateModifiedGmt: nullish(o.date_updated_gmt),
        datePaidGmt: nullish(op.date_paid_gmt),
        dateCompletedGmt: nullish(op.date_completed_gmt),
        customerId: o.customer_id !== undefined && String(o.customer_id) !== '0' ? asId(o.customer_id) : null,
        isGuest: !o.customer_id || String(o.customer_id) === '0',
        parentId: o.parent_order_id && String(o.parent_order_id) !== '0' ? asId(o.parent_order_id) : null,
        createdVia: op.created_via || null,
        paymentMethod: o.payment_method || null,
        paymentMethodTitle: cleanText(o.payment_method_title) || null,
        transactionId: o.transaction_id || null,
        customerNote: cleanText(o.customer_note) || null,
        total: o.total_amount ?? null,
        totalTax: o.tax_amount ?? null,
        discountTotal: op.discount_total ?? null,
        shippingTotal: op.shipping_total ?? null,
        billing: hposAddress(billing, o),
        shipping: hposAddress(shipping, null),
        ...groups,
        productLookup: (model.hpos.lookup.get(id) || []).map(l => ({
          productId: asId(l.product_id), variationId: l.variation_id ? asId(l.variation_id) : null,
          qty: l.product_qty ?? null, netRevenue: l.product_net_revenue ?? null,
        })),
        refunds,
        refundedTotal: sumAbs(refunds.map(r => r.total)),
        meta: model.hpos.meta.get(id) || {},
        suppress_notifications: true,
      };
      yield { stream: 'orders', record: makeRecord(ctx, { source: 'sqldump', type: 'shop_order', id, data }) };
    }
    return;
  }

  // Legacy: orders are posts, everything else is meta.
  const refundsByParent = new Map();
  for (const [id, p] of model.posts) {
    if (p.post_type !== 'shop_order_refund') continue;
    const meta = cleanMeta(model.postmeta.get(id) || {});
    const parent = asId(p.post_parent);
    if (!refundsByParent.has(parent)) refundsByParent.set(parent, []);
    refundsByParent.get(parent).push({
      id, total: meta._refund_amount ?? null, reason: cleanText(meta._refund_reason) || null,
      dateCreatedGmt: nullish(p.post_date_gmt), refundedBy: meta._refunded_by ? asId(meta._refunded_by) : null,
      lineItems: [], _detail: 'shop_order_refund post',
    });
  }

  for (const [id, p] of model.posts) {
    if (p.post_type !== 'shop_order') continue;
    if (!cap.take('orders')) break;
    const meta = cleanMeta(model.postmeta.get(id) || {});
    const groups = itemsFor(id);
    const refunds = refundsByParent.get(id) || [];
    // `_refund_amount` on the order itself is how older Woo recorded a refund
    // when no refund post was written. Losing it loses the refund.
    const refundedTotal = refunds.length ? sumAbs(refunds.map(r => r.total)) : (meta._refund_amount ?? '0.00');
    const data = {
      postType: 'shop_order',
      storage: 'posts',
      number: meta._order_number ?? String(id),
      orderKey: meta._order_key ?? null,
      status: stripWcPrefix(p.post_status),
      currency: meta._order_currency ?? null,
      dateCreated: nullish(p.post_date),
      dateCreatedGmt: nullish(p.post_date_gmt),
      dateModifiedGmt: nullish(p.post_modified_gmt),
      datePaid: meta._date_paid ?? null,
      dateCompletedGmt: meta._date_completed ?? null,
      customerId: meta._customer_user !== undefined && String(meta._customer_user) !== '0' ? asId(meta._customer_user) : null,
      isGuest: meta._customer_user === undefined || String(meta._customer_user) === '0',
      parentId: p.post_parent && String(p.post_parent) !== '0' ? asId(p.post_parent) : null,
      createdVia: meta._created_via ?? null,
      paymentMethod: meta._payment_method ?? null,
      paymentMethodTitle: cleanText(meta._payment_method_title) || null,
      transactionId: meta._transaction_id ?? null,
      customerNote: cleanText(p.post_excerpt) || null,
      total: meta._order_total ?? null,
      totalTax: meta._order_tax ?? null,
      discountTotal: meta._cart_discount ?? null,
      shippingTotal: meta._order_shipping ?? null,
      billing: metaAddress(meta, '_billing_'),
      shipping: metaAddress(meta, '_shipping_'),
      ...groups,
      refunds,
      refundedTotal,
      meta,
      suppress_notifications: true,
    };
    yield { stream: 'orders', record: makeRecord(ctx, { source: 'sqldump', type: 'shop_order', id, url: p.guid || undefined, data }) };
  }
}

function hposAddress(a, order) {
  if (!a && !order) return null;
  const out = {
    firstName: cleanText(a?.first_name) || null, lastName: cleanText(a?.last_name) || null,
    company: cleanText(a?.company) || null, address1: cleanText(a?.address_1) || null,
    address2: cleanText(a?.address_2) || null, city: cleanText(a?.city) || null,
    state: a?.state || null, postcode: a?.postcode || null, country: a?.country || null,
    email: a?.email || order?.billing_email || null, phone: a?.phone || null,
  };
  return Object.values(out).some(v => v !== null) ? out : null;
}

function metaAddress(meta, prefix) {
  const g = k => (meta[`${prefix}${k}`] !== undefined ? cleanText(meta[`${prefix}${k}`]) || null : null);
  const out = {
    firstName: g('first_name'), lastName: g('last_name'), company: g('company'),
    address1: g('address_1'), address2: g('address_2'), city: g('city'),
    state: meta[`${prefix}state`] ?? null, postcode: meta[`${prefix}postcode`] ?? null,
    country: meta[`${prefix}country`] ?? null,
    email: meta[`${prefix}email`] ?? null, phone: meta[`${prefix}phone`] ?? null,
  };
  return Object.values(out).some(v => v !== null) ? out : null;
}

function stripWcPrefix(status) {
  return String(status || '').replace(/^wc-/, '') || null;
}

function sumAbs(values) {
  const n = values.reduce((sum, v) => sum + Math.abs(Number(v) || 0), 0);
  return n.toFixed(2);
}

function nullish(v) {
  return v && !/^0000-00-00/.test(String(v)) ? String(v) : null;
}

// ---------------------------------------------------------------- secrets

/** Usermeta that is session/security material, never migration material. */
const USER_META_DENY = /^(session_tokens|_yoast_wpseo|community-events-location|wp_user-settings|wp_user-settings-time|_woocommerce_persistent_cart|_order_count|_money_spent|dismissed_|_new_user|default_password_nag|_application_passwords|_wp_persisted_preferences)/i;

function stripUserSecrets(meta, prefix) {
  const out = {};
  for (const [k, v] of Object.entries(meta || {})) {
    if (USER_META_DENY.test(k)) continue;
    if (SECRET_DENY.test(k) && !k.startsWith(prefix)) continue;
    out[k] = v;
  }
  return out;
}

/**
 * Last line of defence before an option value reaches out/. Even an
 * allow-listed key is dropped when its VALUE looks like a credential.
 * @returns {string|undefined} undefined = do not emit
 */
function scrubOptionValue(ctx, name, value) {
  const v = value === null || value === undefined ? '' : String(value);
  if (SECRET_DENY.test(name)) return undefined;
  if (SECRET_VALUE.test(v.trim())) {
    addIssue(ctx, {
      severity: 'info', area: 'extract:sql:options', source_ref: `option ${name}`,
      message: `Option "${name}" looks like it contains a credential; it was NOT written to out/.`,
      suggested_fix: 'Nothing to do — the migration never needs API keys from the old site.',
    });
    return undefined;
  }
  return v;
}

// ---------------------------------------------------------------- php

/**
 * PHP `serialize()` reader, tolerant of the two ways real WordPress data goes
 * wrong:
 *
 *   1. WRONG BYTE LENGTHS. A find/replace over the database (changing the
 *      domain, say) rewrites string contents without fixing the `s:NN:`
 *      prefixes. Every plugin that reads that meta then sees `false`. We
 *      recover by scanning for the terminator that is actually there.
 *   2. OBJECTS with private/protected properties, whose keys carry NUL
 *      separators (`\0Class\0prop`, `\0*\0prop`) — normalized to plain names.
 *
 * Order matters: this runs BEFORE lib/sqldump.js's strict reader, because on a
 * broken length the strict reader returns a plausible-but-wrong string rather
 * than `undefined` — so "strict first, tolerant on failure" would never
 * actually reach the repair. lib's reader stays as the last resort for any
 * shape this one refuses.
 *
 * @param {string} input
 * @returns {*} the value, or `undefined` when it truly is not serialized data
 */
export function unserializePhp(input) {
  if (typeof input !== 'string') return undefined;

  let i = 0;
  const s = input;
  const readUntil = (ch) => {
    const j = s.indexOf(ch, i);
    if (j === -1) throw new Error('truncated');
    const v = s.slice(i, j); i = j + 1; return v;
  };

  function read() {
    const t = s[i];
    if (t === undefined) throw new Error('truncated');
    if (t === 'N') { i += 2; return null; }
    if (t === 'b') { i += 2; const v = s[i] === '1'; i += 2; return v; }
    if (t === 'i') { i += 2; return Number(readUntil(';')); }
    if (t === 'd') {
      i += 2; const raw = readUntil(';');
      return raw === 'NAN' ? NaN : raw === 'INF' ? Infinity : raw === '-INF' ? -Infinity : Number(raw);
    }
    if (t === 's') {
      i += 2;
      const declared = Number(readUntil(':'));
      if (s[i] !== '"') throw new Error('bad string');
      i += 1;
      const candidate = Buffer.from(s.slice(i), 'utf8').subarray(0, declared).toString('utf8');
      if (s.startsWith('";', i + candidate.length) || s.startsWith('"}', i + candidate.length)) {
        i += candidate.length + 2;
        return candidate;
      }
      // Declared length is wrong — find the terminator that is actually there.
      let j = i;
      for (;;) {
        j = s.indexOf('";', j);
        if (j === -1) {
          const end = s.indexOf('"}', i);
          if (end === -1) throw new Error('unterminated string');
          const v = s.slice(i, end); i = end + 2; return v;
        }
        const next = s[j + 2];
        if (next === undefined || /[NbidsaO}]/.test(next)) { const v = s.slice(i, j); i = j + 2; return v; }
        j += 2;
      }
    }
    if (t === 'a') {
      i += 2;
      const count = Number(readUntil(':'));
      i += 1;
      const entries = [];
      for (let k = 0; k < count && s[i] !== '}' && i < s.length; k++) entries.push([read(), read()]);
      if (s[i] === '}') i += 1;
      const isList = entries.every(([k], idx) => k === idx);
      return isList ? entries.map(([, v]) => v) : Object.fromEntries(entries.map(([k, v]) => [normalizeKey(k), v]));
    }
    if (t === 'O') {
      i += 2;
      const nameLen = Number(readUntil(':'));
      i += 1 + nameLen + 2;
      const count = Number(readUntil(':'));
      i += 1;
      const obj = {};
      for (let k = 0; k < count && s[i] !== '}' && i < s.length; k++) { const key = read(); obj[normalizeKey(key)] = read(); }
      if (s[i] === '}') i += 1;
      return obj;
    }
    throw new Error(`unexpected token '${t}' at ${i}`);
  }

  try {
    const v = read();
    return v === undefined ? libUnserialize(input) : v;
  } catch {
    return libUnserialize(input);
  }
}

function normalizeKey(k) {
  return typeof k === 'string' && k.includes('\0') ? k.split('\0').pop() : k;
}

// ---------------------------------------------------------------- entry points

/**
 * One pass, writing every stream. The efficient entry point.
 * @returns {Promise<Record<string, number>>}
 */
export async function extractAll(ctx, opts = {}) {
  const sinks = new Map();
  const counts = {};
  const cp = await createCheckpoint(ctx, 'sql-dump');
  const model = opts.model ?? await readDump(ctx, opts);
  if (!model) return counts;
  cp.set('orderStorage', model.orderStorage);
  cp.set('tablePrefix', model.prefix);

  const only = opts.streams ? new Set(opts.streams) : null;
  let since = 0;
  for await (const { stream, record } of readSqlDump(ctx, { ...opts, model })) {
    if (only && !only.has(stream)) continue;
    if (!sinks.has(stream)) sinks.set(stream, opts.sinks?.[stream] ?? await createSink(ctx, stream, opts));
    if (await sinks.get(stream).write(record)) counts[stream] = (counts[stream] || 0) + 1;
    if (++since >= 500) { await cp.save(); since = 0; }
  }
  for (const s of sinks.values()) await s.close();
  cp.data.counts = { ...cp.data.counts, ...counts };
  await cp.save();
  ctxLog(ctx, 'extract:sql').info(`SQL dump: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(' ') || 'nothing'}`);
  return counts;
}

function filterStream(name) {
  return async function* (ctx, opts = {}) {
    const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, name, opts));
    for await (const { stream, record } of readSqlDump(ctx, opts)) {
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
export const extractOptions = filterStream('options');
