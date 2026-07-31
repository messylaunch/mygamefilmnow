/* ============================================================
   transform/products.js — WooCommerce products/variations -> `products`.

   Money is integer cents, always. WooCommerce stores prices as decimal
   STRINGS and admins paste "$1,299.00" into the box, so every amount
   goes through money.parseMoneyToCents — a float in a *_cents field is
   a bug that shows up as a wrong charge.

   Two structures need unpacking, both of which the old site uses:
     • a VARIABLE product with variations — each variation is its own
       sellable thing ("Live Stream", "Recording", "Stream + Recording")
       and becomes its own row with `parent_product_id` set
     • a GROUPED product — a bundle whose children are other products;
       when the children agree on a game, the bundle inherits it

   And one rule that is a money rule, not a code rule: a live stream
   goes OFF SALE when its window ends. Selling a stream for a game that
   finished last August is a refund waiting to happen.
   ============================================================ */

import { sourceKey } from '../lib/ids.js';
import { parseMoneyToCents, formatCents } from '../lib/money.js';
import { parseWpDate, toIso } from '../lib/dates.js';
import { cleanField, slugify, truncate } from '../lib/text.js';
import {
  addIssue, cleanOrNull, currencyOf, firstNonEmpty, markIssueResolved, nowOf,
  safeSlug, sourceRefOf, tzOf,
} from './_common.js';

/** Entitlement scope granted by each product kind. Merch grants NOTHING. */
export const KIND_TO_SCOPE = Object.freeze({
  live_stream: 'game',
  recording: 'game',
  bundle: 'game',
  team_pass: 'squad_season',
  tournament_pass: 'event',
  player_pass: 'player_pass',
  highlight_mode: 'highlight_mode',
  merch: null,
  sponsor: null,
  other: null,
});

/* ------------------------------------------------------------------ candidate */

export function buildProductCandidate(rec, view, ctx, refs = {}) {
  const data = rec.data || {};
  const name = cleanField(data.name || data.title);
  if (!name) return null;

  const attributes = {};
  for (const a of data.attributes || []) {
    const label = cleanField(a.name || '');
    const value = cleanField(a.option ?? (Array.isArray(a.options) ? a.options.join(' | ') : ''));
    if (label && value) attributes[label] = value;
  }
  // Variations carry their choice as `attribute_<slug>` meta in the dump.
  for (const [k, v] of Object.entries(view.meta || {})) {
    if (!/^attribute_/i.test(k)) continue;
    attributes[cleanField(k.replace(/^attribute_/i, '').replace(/[-_]+/g, ' '))] = cleanField(v);
  }

  const parentId = data.parentId ?? null;

  return {
    key: sourceKey(rec.source, rec.type, rec.id),
    source: sourceRefOf(rec),
    name,
    slug: data.slug || slugify(name),
    url: rec.url || data.permalink || data.link || null,
    priceCents: parseMoneyToCents(firstNonEmpty(data.price, data.regularPrice)),
    type: data.type || (rec.type === 'product_variation' ? 'variation' : 'simple'),
    parentId: parentId ? String(parentId) : null,
    parentName: parentId && refs.nameByProductId ? (refs.nameByProductId.get(String(parentId)) ?? null) : null,
    categories: (data.categories || []).map(c => cleanField(typeof c === 'string' ? c : c?.name)).filter(Boolean),
    virtual: Boolean(data.virtual),
    downloadable: Boolean(data.downloadable),
    attributes,
    meta: view.meta || data.meta || {},
    gameId: firstNonEmpty(view.get('product.game_ref'), data.meta?._gfn_game_id),
    _postId: String(rec.id),
    _groupedIds: (data.groupedProductIds || []).map(String),
    _variationIds: (data.variationIds || []).map(String),
    _status: data.status || 'publish',
    // Only the scalars emitProducts needs, so a review CSV never carries a
    // whole RawRecord around.
    _woo: {
      price: data.price ?? null,
      regularPrice: data.regularPrice ?? null,
      salePrice: data.salePrice ?? null,
      sku: data.sku ?? null,
      onSaleFrom: data.onSaleFrom ?? null,
      onSaleUntil: data.onSaleUntil ?? null,
      permalink: rec.url || data.permalink || data.link || null,
      status: data.status || 'publish',
      description: data.description || data.shortDescription || '',
    },
  };
}

/* ------------------------------------------------------------------ emit */

/**
 * @param {EntityBucket} bucket
 * @param {Array} candidates
 * @param {object} bindings   resolve's Map(key -> {kind, game_id, squad_id, event_id, confidence})
 * @param {object} ctx
 * @param {{gamesById?:Map, windowByGameId?:Map}} refs
 * @returns {{rows:Array, byPostId:Map, streamProducts:Set, recordingProducts:Set}}
 */
export function emitProducts(bucket, candidates, bindings, ctx, refs = {}) {
  const currency = currencyOf(ctx);
  const tz = tzOf(ctx);
  const now = nowOf(ctx);
  const byPostId = new Map();
  const rows = [];
  const streamProducts = new Set();
  const recordingProducts = new Set();

  // Parents before variations so `parent_product_id` can be filled in one pass.
  const ordered = [...candidates].sort((a, b) => Number(a.type === 'variation') - Number(b.type === 'variation'));

  for (const p of ordered) {
    const binding = bindingFor(bindings, p);
    const kind = binding?.kind || 'other';
    const scope = KIND_TO_SCOPE[kind] ?? null;

    // A grouped bundle inherits its children's game when they agree — otherwise
    // buyers of the bundle would own nothing.
    let gameId = binding?.game_id ?? null;
    let inheritedFrom = null;
    if (!gameId && p._groupedIds.length) {
      const childGames = [...new Set(p._groupedIds.map(id => byPostId.get(id)?.game_id).filter(Boolean))];
      if (childGames.length === 1) { gameId = childGames[0]; inheritedFrom = p._groupedIds.join(','); }
    }
    if (!gameId && p.type === 'variation' && p.parentId) {
      gameId = byPostId.get(p.parentId)?.game_id ?? null;
      if (gameId) inheritedFrom = `parent ${p.parentId}`;
    }

    const window = gameId ? (refs.windowByGameId?.get(gameId) || null) : null;
    const sale = saleWindow({ p, kind, window, tz, now, ctx });

    const parentRow = p.parentId ? byPostId.get(p.parentId) : null;
    const price = p.priceCents;

    const row = bucket.add('products', {
      kind,
      slug: safeSlug(p.slug || p.name, 'product'),
      name: p.name,                                  // the owner's copy, emoji and all
      game_id: gameId,
      squad_id: binding?.squad_id ?? null,
      event_id: binding?.event_id ?? null,
      parent_product_id: parentRow?.id ?? null,
      sku: cleanOrNull(p._woo.sku),
      price_cents: price,
      currency,
      on_sale_from: sale.from,
      on_sale_until: sale.until,
      active: sale.active && p._status === 'publish',
      _source: [p.source],
      _confidence: Math.min(binding?.confidence ?? 0.6, inheritedFrom ? 0.9 : 1),
      // Kept so the owner can reconcile the new store against the old one
      // line by line without opening WordPress.
      _original: {
        woo_price: p._woo.price ?? null,
        woo_regular_price: p._woo.regularPrice ?? null,
        woo_sale_price: p._woo.salePrice ?? null,
        sku: p._woo.sku ?? null,
        permalink: p.url,
        product_type: p.type,
        status: p._status,
      },
    });
    if (!row) continue;

    rows.push(row);
    byPostId.set(p._postId, row);
    if (gameId && (kind === 'live_stream' || kind === 'bundle')) streamProducts.add(gameId);
    if (gameId && (kind === 'recording' || kind === 'bundle')) recordingProducts.add(gameId);

    if (price === null && scope) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:products', source_ref: p.source,
        message: `Product "${truncate(p.name, 70)}" has no readable price ("${p._woo.price ?? ''}").`,
        suggested_fix: 'Set the price on the new platform before it goes on sale. Nothing was guessed.',
      });
    }
    if (inheritedFrom) {
      addIssue(ctx, {
        severity: 'info', area: 'transform:products', source_ref: p.source,
        message: `"${truncate(p.name, 70)}" had no game of its own; it inherited one from ${inheritedFrom}.`,
        suggested_fix: 'Confirm in out/review/products-to-games.csv. Without this, everyone who bought the bundle would own nothing.',
      });
      // resolve already filed "could not be matched to any game" for this exact
      // product. It is answered now, so it must stop leading the report.
      markIssueResolved(
        ctx,
        i => i.area === 'resolve:products' && sameProduct(i.source_ref, p),
        `transform linked it to a game via ${inheritedFrom}`,
      );
    }
    if (scope === 'game' && !gameId) {
      addIssue(ctx, {
        severity: 'blocker', area: 'transform:products', source_ref: p.source,
        message: `"${truncate(p.name, 70)}" sells film (${kind}) but is not attached to any game. Anyone who bought it has nothing to watch on day one.`,
        suggested_fix: 'Pick the game in out/review/products-to-games.csv and re-run. The purchase record is already migrated, so fixing the link fixes the access.',
        context: { kind, price: formatCents(price, currency) },
      });
    }
  }

  return { rows, byPostId, streamProducts, recordingProducts };
}

/** Does an issue's source_ref point at this product? Refs arrive as a SourceRef
 *  object from transform and as a bare key/name string from resolve. */
function sameProduct(ref, p) {
  if (!ref) return false;
  if (typeof ref === 'object') return String(ref.id) === String(p._postId);
  const s = String(ref);
  return s === p.key || s === p.name || s === String(p._postId);
}

/** resolve keys bindings by the ids.sourceKey form AND by the bare Woo id. */
function bindingFor(bindings, p) {
  if (!bindings) return null;
  const get = k => (typeof bindings.get === 'function' ? bindings.get(k) : bindings[k]);
  return get(p.key) || get(String(p._postId)) || null;
}

/**
 * When is this thing purchasable?
 *
 * A live stream is the only product whose sale window is a HARD deadline: once
 * the window closes there is nothing to sell. Everything else stays on sale.
 */
function saleWindow({ p, kind, window, tz, now, ctx }) {
  const explicitFrom = p._woo.onSaleFrom ? isoOf(p._woo.onSaleFrom, tz) : null;
  const explicitUntil = p._woo.onSaleUntil ? isoOf(p._woo.onSaleUntil, tz) : null;

  if (kind !== 'live_stream') {
    return { from: explicitFrom, until: explicitUntil, active: !isPast(explicitUntil, now) };
  }

  const from = explicitFrom || window?.start || null;
  const until = explicitUntil || window?.end || null;
  const active = !isPast(until, now);

  if (until && !active) {
    addIssue(ctx, {
      severity: 'info', area: 'transform:products', source_ref: p.source,
      message: `Live stream "${truncate(p.name, 70)}" is migrated OFF SALE — its window closed ${until}.`,
      suggested_fix: 'This is the auto-off-sale rule. The recording (if any) stays on sale; only the live stream closes.',
    });
  }
  return { from, until, active };
}

function isoOf(value, tz) {
  const d = parseWpDate(value, { timezone: tz });
  return d ? toIso(d, tz) : null;
}

function isPast(iso, now) {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t < now.getTime();
}

/**
 * game_id -> {start, end}, so live-stream products borrow their sale window
 * from the game they sell.
 *
 * A game with no recorded window still gets a closing time, computed from its
 * start plus an assumed game length. Without it, a stream for a game played
 * last July stays on sale forever — the exact refund-generating bug the
 * auto-off-sale rule exists to prevent.
 */
export function windowIndex(gameRows, ctx) {
  const cfg = ctx?.config?.products || {};
  const lead = Number(cfg.streamWindowLeadMinutes ?? 60);
  const tail = Number(cfg.streamWindowTailMinutes ?? 30);
  const gameMin = Number(cfg.assumedGameMinutes ?? 150);
  const out = new Map();

  for (const g of gameRows || []) {
    let start = g.stream_window_start ?? null;
    let end = g.stream_window_end ?? null;
    const t = g.starts_at ? Date.parse(g.starts_at) : NaN;
    if (!end && Number.isFinite(t) && !g.time_is_estimated) {
      end = toIso(new Date(t + (gameMin + tail) * 60000), tzOf(ctx));
      if (!start) start = toIso(new Date(t - lead * 60000), tzOf(ctx));
    }
    if (start || end) out.set(g.id, { start, end, derived: !g.stream_window_end });
  }
  return out;
}
