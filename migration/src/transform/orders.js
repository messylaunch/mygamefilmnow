/* ============================================================
   transform/orders.js — purchase history, and the entitlements it grants.

   This is the module that decides whether a parent who paid $9.99 in
   July 2025 can press play on day one. Everything else is bookkeeping;
   this is the promise.

   The rules, and why each one exists:

     • Grant only on the statuses the owner configured (completed,
       processing). A `failed` order grants nothing — but it is still
       migrated, because the financial record is not optional.
     • A FULL refund revokes. A PARTIAL refund does not, and on a
       multi-line order it revokes only the line that was refunded.
       Revoking a whole order because one $5 line came back is how you
       take film away from someone who still owns it.
     • A deleted product does NOT delete the purchase. WooCommerce
       snapshots the item name and price on the line at checkout, which
       is exactly why order_itemmeta matters — support has to be able to
       answer the phone about a product that no longer exists.
     • A shipping row is not a product. Counting it inflates revenue and
       can grant film nobody paid for.
     • A $0.00 comp order still grants access.
   ============================================================ */

import { sourceKey } from '../lib/ids.js';
import {
  parseMoneyToCents, sumCents, refundState, formatCents, multiplyCents,
} from '../lib/money.js';
import { parseWpDate, toIso } from '../lib/dates.js';
import { cleanField, truncate } from '../lib/text.js';
import {
  addIssue, cleanOrNull, currencyOf, firstNonEmpty, nowIso, sourceRefOf, tzOf,
} from './_common.js';
import { KIND_TO_SCOPE } from './products.js';
import { emitShellUser } from './users.js';

/** Woo/WP status -> the canonical enum. */
export const STATUS_MAP = Object.freeze({
  pending: 'pending', 'pending-payment': 'pending', 'checkout-draft': 'pending', draft: 'pending',
  processing: 'processing',
  'on-hold': 'on_hold', on_hold: 'on_hold', onhold: 'on_hold',
  completed: 'completed', complete: 'completed',
  cancelled: 'cancelled', canceled: 'cancelled', trash: 'cancelled',
  refunded: 'refunded',
  'partially-refunded': 'partially_refunded', partially_refunded: 'partially_refunded', 'partial-refund': 'partially_refunded',
  failed: 'failed',
});

const COMP_RE = /\b(comp|complimentary|manual|free|no charge|admin)\b/i;

export function mapOrderStatus(status, ctx, sourceRef) {
  const raw = String(status ?? '').trim().toLowerCase().replace(/^wc-/, '');
  const hit = STATUS_MAP[raw];
  if (hit) return hit;
  addIssue(ctx, {
    severity: 'warn', area: 'transform:orders', source_ref: sourceRef,
    message: `Order status "${status}" is not one this migration knows; recorded as "pending" so it grants nothing.`,
    suggested_fix: 'If this status should grant access, add it to config entitlements.grantOnStatuses and map it in transform/orders.js STATUS_MAP.',
  });
  return 'pending';
}

/** Which payment rail this was, for the `orders.source` enum. */
export function detectOrderSource(data, totalCents) {
  const hay = `${data.paymentMethodTitle ?? ''} ${data.paymentMethod ?? ''} ${data.createdVia ?? ''}`;
  if (COMP_RE.test(hay) && (totalCents === 0 || totalCents === null)) return 'comp';
  if (COMP_RE.test(hay)) return 'manual';
  return 'woocommerce';
}

/* ------------------------------------------------------------------ emit */

/**
 * @param {EntityBucket} bucket
 * @param {Array} orderRecords  RawRecords of type shop_order
 * @param {object} ctx
 * @param {object} refs
 * @param {Map} refs.productsByPostId   Woo post id -> canonical product row
 * @param {Map} refs.usersByWpId
 * @param {Map} refs.usersByEmail
 * @returns {{orders:Array, items:Array, entitlements:Array, money:object}}
 */
export function emitOrders(bucket, orderRecords, ctx, refs = {}) {
  const {
    productsByPostId = new Map(), usersByWpId = new Map(), usersByEmail = new Map(),
  } = refs;
  const currency = currencyOf(ctx);
  const tz = tzOf(ctx);
  const entCfg = ctx?.config?.entitlements || {};
  const grantOn = new Set(entCfg.grantOnStatuses || ['completed', 'processing']);
  const revokeOnFull = entCfg.revokeOnFullRefund !== false;
  const keepOnPartial = entCfg.keepOnPartialRefund !== false;
  const neverExpire = entCfg.neverExpire !== false;

  const orders = [];
  const items = [];
  const entitlements = [];
  const money = { grossCents: 0, refundedCents: 0, netCents: 0, mismatches: [] };

  for (const rec of orderRecords) {
    const data = rec.data || {};
    const sourceRef = sourceRefOf(rec);
    const status = mapOrderStatus(data.status, ctx, sourceRef);
    const totalCents = parseMoneyToCents(data.total, { currency });
    const source = detectOrderSource(data, totalCents);
    const placedRaw = firstNonEmpty(data.dateCreatedGmt, data.dateCreated, data.datePaidGmt);
    const placedAt = placedRaw
      ? toIso(parseWpDate(placedRaw, { timezone: tz, gmt: Boolean(data.dateCreatedGmt) }), tz)
      : null;

    const lineItems = (data.lineItems || []).filter(li => (li.type ?? 'line_item') === 'line_item');
    const lineTotals = lineItems.map(li => parseMoneyToCents(li.total ?? li.subtotal, { currency }) ?? 0);
    const subtotalCents = sumCents(lineItems.map(li => li.subtotal ?? li.total));
    const refundedCents = Math.abs(parseMoneyToCents(data.refundedTotal, { currency }) ?? 0);
    const state = refundState(totalCents ?? 0, refundedCents);

    const billingEmail = cleanField(data.billing?.email ?? '').toLowerCase() || null;
    const billingName = cleanOrNull([data.billing?.firstName, data.billing?.lastName].filter(Boolean).join(' '));

    // ---- who bought it -----------------------------------------------------
    let userRow = data.customerId ? usersByWpId.get(String(data.customerId)) : null;
    let guestMatched = false;
    if (!userRow && billingEmail) {
      userRow = usersByEmail.get(billingEmail) || null;
      guestMatched = Boolean(userRow);
    }
    const isGuest = Boolean(data.isGuest ?? !data.customerId);
    if (isGuest && guestMatched) {
      addIssue(ctx, {
        severity: 'info', area: 'transform:orders', source_ref: sourceRef,
        message: `Order ${rec.id} was a guest checkout, but ${billingEmail} matches an existing account — attached to it.`,
        suggested_fix: 'No action needed. This is how a returning customer who forgot to log in keeps their purchase history.',
      });
    }

    const orderRow = bucket.add('orders', {
      user_id: userRow?.id ?? null,
      source,
      source_order_id: String(data.number ?? rec.id),
      placed_at: placedAt,
      status,
      subtotal_cents: subtotalCents,
      total_cents: totalCents ?? 0,
      currency: (data.currency || currency).toUpperCase(),
      refunded_cents: refundedCents,
      billing_email: billingEmail,
      billing_name: billingName,
      is_guest: isGuest,
      _source: [sourceRef],
      _confidence: 1,
      _payment_method: cleanOrNull(data.paymentMethodTitle),
      _refund_state: state,
    });
    if (!orderRow) continue;
    orders.push(orderRow);

    money.grossCents += totalCents ?? 0;
    money.refundedCents += refundedCents;

    // ---- reconcile the arithmetic -----------------------------------------
    const shipping = firstNonEmpty(
      data.shippingTotal,
      sumCents((data.shippingLines || []).map(s => s.total)) || null,
    );
    const computed = sumCents(lineTotals)
      + (typeof shipping === 'number' ? shipping : (parseMoneyToCents(shipping, { currency }) ?? 0))
      + sumCents((data.feeLines || []).map(f => f.total))
      + (parseMoneyToCents(data.totalTax, { currency }) ?? 0)
      - (parseMoneyToCents(data.discountTotal, { currency }) ?? 0);
    if (totalCents !== null && Math.abs(computed - totalCents) > 1) {
      money.mismatches.push({ order: rec.id, computed, recorded: totalCents });
      addIssue(ctx, {
        severity: 'warn', area: 'transform:orders', source_ref: sourceRef,
        message: `Order ${rec.id} does not add up: its lines total ${formatCents(computed, currency)} but the order says ${formatCents(totalCents, currency)}.`,
        suggested_fix: 'Usually a coupon or tax line the extractor could not see. Both numbers are migrated as-is — check this order in WooCommerce before trusting the revenue report.',
        context: { computed, recorded: totalCents },
      });
    }

    // ---- which lines were refunded ----------------------------------------
    const refundedLineIds = new Set();
    const refundedProductIds = new Set();
    for (const refund of data.refunds || []) {
      for (const li of refund.lineItems || []) {
        if (li.id) refundedLineIds.add(String(li.id));
        if (li.productId) refundedProductIds.add(String(li.productId));
      }
    }
    const haveLineDetail = refundedLineIds.size > 0 || refundedProductIds.size > 0;
    if (state === 'partial' && !haveLineDetail && lineItems.length > 1) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:entitlements', source_ref: sourceRef,
        message: `Order ${rec.id} was partially refunded (${formatCents(refundedCents, currency)} of ${formatCents(totalCents, currency)}) but the refund does not say WHICH item came back, and the order has ${lineItems.length} items. All of them kept their access.`,
        suggested_fix: 'Check the refund in WooCommerce and revoke the right entitlement by hand in out/review/. Keeping access is the recoverable mistake; taking it away wrongly is not.',
        context: { refundedCents, totalCents, lines: lineItems.length },
      });
    }

    // ---- lines + entitlements ---------------------------------------------
    const grants = grantOn.has(status);
    if (!grants && lineItems.length) {
      addIssue(ctx, {
        severity: 'info', area: 'transform:entitlements', source_ref: sourceRef,
        message: `Order ${rec.id} is "${status}" — migrated in full, but it grants no access.`,
        suggested_fix: `Only ${[...grantOn].join(' / ')} orders grant access. Change config entitlements.grantOnStatuses if that is wrong.`,
      });
    }

    for (const li of lineItems) {
      const lineId = String(li.id ?? `${rec.id}-${items.length}`);
      const productPostId = li.variationId ? String(li.variationId) : (li.productId ? String(li.productId) : null);
      const productRow = productPostId
        ? (productsByPostId.get(productPostId) || (li.productId ? productsByPostId.get(String(li.productId)) : null))
        : null;
      const qty = Number(li.quantity ?? 1) || 1;
      const lineTotal = parseMoneyToCents(li.total ?? li.subtotal, { currency }) ?? 0;
      const unit = parseMoneyToCents(li.price, { currency })
        ?? (qty ? Math.round(lineTotal / qty) : lineTotal);
      const isOrphan = Boolean(productPostId) && !productRow;

      const itemRow = bucket.add('order_items', {
        order_id: orderRow.id,
        product_id: productRow?.id ?? null,
        source_line_id: lineId,
        qty,
        unit_price_cents: unit,
        // Woo snapshots the name at checkout. It is the ONLY record of what a
        // deleted product actually was, so it is preserved verbatim.
        total_cents: lineTotal,
        name_text: cleanOrNull(li.name),
        is_orphan: isOrphan,
        _source: [sourceRef],
        _confidence: isOrphan ? 0.7 : 1,
        _product_source_id: productPostId,
      });
      if (itemRow) items.push(itemRow);

      if (isOrphan) {
        addIssue(ctx, {
          severity: 'warn', area: 'transform:order_items', source_ref: sourceRef,
          message: `Order ${rec.id} contains "${truncate(li.name || 'an item', 60)}" (product #${productPostId}), which no longer exists in WordPress. The line is migrated from the checkout snapshot so support can still answer the phone — but it grants nothing.`,
          suggested_fix: 'If the customer should still have access, re-create the product, link it to the game, and re-run — the entitlement will appear.',
          context: { productId: productPostId, paid: formatCents(lineTotal, currency) },
        });
        continue;
      }
      if (!grants || !productRow) continue;

      // ---- refund attribution ---------------------------------------------
      if (state === 'full' && revokeOnFull) continue;
      const thisLineRefunded = haveLineDetail
        && (refundedLineIds.has(lineId) || (productPostId && refundedProductIds.has(productPostId)));
      if (state !== 'none' && thisLineRefunded) {
        addIssue(ctx, {
          severity: 'info', area: 'transform:entitlements', source_ref: sourceRef,
          message: `"${truncate(li.name || '', 60)}" on order ${rec.id} was refunded — no access granted for that line. The rest of the order is untouched.`,
          suggested_fix: 'No action needed.',
        });
        continue;
      }
      if (state === 'partial' && !keepOnPartial) continue;

      // ---- what does it unlock? -------------------------------------------
      const scope = KIND_TO_SCOPE[productRow.kind] ?? null;
      if (!scope) continue;                        // merch, sponsor, unknown: grants nothing

      const scopeId = scope === 'game' ? productRow.game_id
        : scope === 'squad_season' ? productRow.squad_id
          : scope === 'event' ? productRow.event_id
            : null;

      // ---- who owns it ------------------------------------------------------
      let owner = userRow;
      if (!owner) {
        if (!billingEmail) {
          addIssue(ctx, {
            severity: 'blocker', area: 'transform:entitlements', source_ref: sourceRef,
            message: `Order ${rec.id} paid for "${truncate(li.name || '', 60)}" but has no account and no billing email — nobody can be given access.`,
            suggested_fix: 'Find the buyer in WooCommerce, add their email to the order, and re-run.',
          });
          continue;
        }
        owner = emitShellUser(bucket, { email: billingEmail, name: billingName, sourceRef }, ctx);
        if (owner) { usersByEmail.set(billingEmail, owner); userRow = owner; orderRow.user_id = owner.id; }
        if (!owner) continue;
      }

      if ((scope === 'game' || scope === 'squad_season' || scope === 'event') && !scopeId) {
        addIssue(ctx, {
          severity: 'blocker', area: 'transform:entitlements', source_ref: sourceRef,
          message: `${owner.email || owner.display_name} paid ${formatCents(lineTotal, currency)} for "${truncate(li.name || productRow.name, 60)}", but that product is not linked to a ${scope.replace('_', ' ')} — so the entitlement grants nothing until it is.`,
          suggested_fix: 'Link the product in out/review/products-to-games.csv and re-run. The purchase record is already safe; only the link is missing.',
          context: { product: productRow.name, kind: productRow.kind, scope },
        });
      }

      const ent = bucket.add('entitlements', {
        user_id: owner.id,
        scope_type: scope,
        scope_id: scopeId ?? null,
        granted_by_order_id: orderRow.id,
        granted_at: placedAt || nowIso(ctx),
        expires_at: neverExpire ? null : null,
        source: source === 'comp' ? 'comp' : source === 'manual' ? 'manual' : 'woocommerce',
        _source: [sourceRef],
        _confidence: scopeId || scope === 'player_pass' || scope === 'highlight_mode' ? 1 : 0.5,
        _product_id: productRow.id,
        _line_id: lineId,
      });
      if (ent) entitlements.push(ent);
    }
  }

  money.netCents = money.grossCents - money.refundedCents;
  return { orders, items, entitlements, money };
}

export { sourceKey, multiplyCents };
