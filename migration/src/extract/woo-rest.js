/* ============================================================
   extract/woo-rest.js — WooCommerce REST v3.

   Auth: a READ-ONLY consumer key/secret (WooCommerce → Settings →
   Advanced → REST API), sent as Basic auth. Some Apache/SiteGround
   configurations strip the Authorization header; set
   source.woo.useQueryAuth to fall back to query-string credentials
   over HTTPS.

   What it pulls: products (including variations, grouped children,
   downloadable/virtual flags, categories, tags, attributes and meta),
   orders in EVERY status with their line items, fees, shipping lines,
   coupon lines and refunds (walked from /orders/{id}/refunds),
   customers, coupons, and the report endpoints — used at the end to
   reconcile "how many rows do we think we got" against "how many rows
   does the store say it has".

   Pagination note that matters at scale: WooCommerce page numbers
   DRIFT. Page 3 of an order list is computed from an OFFSET, so a
   checkout that completes while we page shifts every later page and an
   order silently disappears from the export. Orders are therefore
   cursored on date + id, not paged by number.
   ============================================================ */

import { writeJson } from '../lib/fsx.js';
import {
  addIssue, asId, cleanHtml, cleanText, createCheckpoint, createSink, ctxLog, ctxOut,
  makeRecord, restRoot, runLimit, tryHttp,
} from './_common.js';
import { pageThrough, cursorThrough } from './wp-rest.js';

export const descriptor = {
  name: 'woo-rest',
  sources: ['woo'],
  requires: ['site-fingerprint'],
  streams: ['products', 'orders', 'customers', 'coupons'],
};

const WC = 'wc/v3';

function wcRoot(config) { return `${restRoot(config)}/${WC}`; }

/**
 * Credentials, one way or the other. Basic auth is the default because it keeps
 * the secret out of URLs (and therefore out of the disk cache and the logs);
 * query auth exists for hosts that strip Authorization headers.
 */
function wooAuth(ctx) {
  const woo = ctx.config?.source?.woo || {};
  if (woo.useQueryAuth && woo.key && woo.secret) {
    return { auth: null, query: { consumer_key: woo.key, consumer_secret: woo.secret } };
  }
  return { auth: 'woo', query: {} };
}

function hasWooCreds(ctx) {
  const w = ctx.config?.source?.woo || {};
  return Boolean(w.key && w.secret) || Boolean(ctx.config?.run?.useFixtures);
}

// ---------------------------------------------------------------- products

/**
 * Products, then every variation of every variable product.
 * A variation is its own RawRecord with `parentId` set — the transform stage
 * turns each one into its own `products` row with its own kind, which is what
 * makes order 5004 (bought variation 4073) grant BOTH stream and recording.
 */
export async function* extractProducts(ctx, opts = {}) {
  const log = ctxLog(ctx, 'extract:woo:products');
  const root = wcRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'products', opts));
  const cp = await createCheckpoint(ctx, 'woo-products');
  const limit = runLimit(ctx, opts);
  const { auth, query: authQuery } = wooAuth(ctx);
  const recon = reconState(ctx);
  let emitted = 0;

  if (!hasWooCreds(ctx)) {
    addIssue(ctx, {
      severity: 'warn', area: 'extract:woo:products', source_ref: root,
      message: 'No WooCommerce consumer key/secret configured — the store cannot be read over REST.',
      suggested_fix: 'WooCommerce → Settings → Advanced → REST API → Add key with permission "Read". Set WOO_KEY / WOO_SECRET. Or supply the SQL dump, which carries products and orders as posts/meta.',
    });
    await sink?.close();
    return;
  }

  const variableIds = [];
  const parentNames = new Map();
  let parents = 0;
  let variations = 0;
  for await (const { items, page, total } of pageThrough(ctx, `${root}/products`, {
    area: 'extract:woo:products', what: 'products', kind: 'woo', auth,
    query: { ...authQuery, status: 'any', orderby: 'id', order: 'asc', ...(opts.query || {}) },
    perPage: opts.perPage, startPage: cp.isDone('products') ? 1 : (cp.get('products')?.lastPage ?? 0) + 1,
  })) {
    if (total !== null && recon.expected.products === undefined) recon.expected.products = total;
    for (const p of items) {
      if (emitted >= limit) { log.warn(`--limit ${limit} reached`); await sink?.flush(); await cp.save(); return; }
      const rec = productToRecord(ctx, p, null);
      if (await writeOut(sink, rec)) { emitted++; parents++; yield rec; }
      parentNames.set(asId(p.id), rec.data.name);
      if (p.type === 'variable' || (Array.isArray(p.variations) && p.variations.length)) variableIds.push(asId(p.id));
    }
    cp.set('products', { lastPage: page, total });
    await cp.save();
  }
  cp.markDone('products');

  for (const pid of variableIds) {
    if (cp.isDone(`variations:${pid}`)) continue;
    for await (const { items } of pageThrough(ctx, `${root}/products/${pid}/variations`, {
      area: 'extract:woo:products', what: `variations of product ${pid}`, kind: 'woo', auth,
      query: { ...authQuery, status: 'any', orderby: 'id', order: 'asc' }, perPage: opts.perPage,
    })) {
      for (const v of items) {
        if (emitted >= limit) { await sink?.flush(); await cp.save(); return; }
        const rec = productToRecord(ctx, v, pid, parentNames.get(pid));
        if (await writeOut(sink, rec)) { emitted++; variations++; yield rec; }
      }
    }
    cp.markDone(`variations:${pid}`);
    await cp.save();
  }

  // Counted separately: the store's X-WP-Total counts PARENT products only,
  // so folding variations in here would report a permanent false mismatch.
  recon.actual.products = parents;
  recon.actual.variations = variations;
  await sink?.close();
  await cp.save();
}

function productToRecord(ctx, p, parentId, parentName) {
  const isVariation = Boolean(parentId) || p.type === 'variation' || p.parent_id > 0 && p.name === undefined;
  const meta = {};
  for (const m of p.meta_data || []) if (m?.key) meta[m.key] = m.value;

  // Woo does not send a `name` on a variation. Reconstruct the label WordPress
  // itself stores ("<parent> - <attribute option>") so the product title still
  // says what was bought, and so it matches the SQL dump's post_title.
  const attrLabel = (p.attributes || [])
    .map(a => a.option ?? (a.options || []).join('/'))
    .filter(Boolean).join(', ');
  const derived = [parentName, attrLabel].filter(Boolean).join(' - ');

  const data = {
    postType: isVariation ? 'product_variation' : 'product',
    name: cleanText(p.name ?? '', { decode: true }) || cleanText(derived, { decode: true }),
    nameIsDerived: !p.name && Boolean(derived),
    attributeLabel: attrLabel || null,
    slug: p.slug || '',
    status: p.status || 'publish',
    type: p.type || (isVariation ? 'variation' : 'simple'),
    parentId: parentId ? asId(parentId) : (p.parent_id ? asId(p.parent_id) : null),
    permalink: p.permalink || null,
    sku: p.sku || null,
    price: p.price ?? null,
    regularPrice: p.regular_price ?? null,
    salePrice: p.sale_price || null,
    onSaleFrom: p.date_on_sale_from_gmt || p.date_on_sale_from || null,
    onSaleUntil: p.date_on_sale_to_gmt || p.date_on_sale_to || null,
    virtual: Boolean(p.virtual),
    downloadable: Boolean(p.downloadable),
    catalogVisibility: p.catalog_visibility || null,
    dateCreated: p.date_created || null,
    dateCreatedGmt: p.date_created_gmt || null,
    dateModifiedGmt: p.date_modified_gmt || null,
    description: cleanHtml(p.description || ''),
    shortDescription: cleanHtml(p.short_description || ''),
    categories: (p.categories || []).map(c => ({ id: asId(c.id), name: cleanText(c.name, { decode: true }), slug: c.slug })),
    tags: (p.tags || []).map(t => ({ id: asId(t.id), name: cleanText(t.name, { decode: true }), slug: t.slug })),
    attributes: (p.attributes || []).map(a => ({
      id: a.id ?? null, name: cleanText(a.name, { decode: true }),
      option: a.option ?? null, options: a.options || [], variation: Boolean(a.variation),
    })),
    variationIds: (p.variations || []).map(asId),
    groupedProductIds: (p.grouped_products || []).map(asId),
    crossSellIds: (p.cross_sell_ids || []).map(asId),
    upsellIds: (p.upsell_ids || []).map(asId),
    totalSales: p.total_sales ?? null,
    stockStatus: p.stock_status || null,
    meta,
  };
  return makeRecord(ctx, {
    source: 'woo', type: data.postType, id: asId(p.id),
    url: p.permalink || undefined, data, raw: p,
  });
}

// ---------------------------------------------------------------- orders

/**
 * Every order, in EVERY status. `failed` and `cancelled` grant nothing but they
 * are still part of the financial record, and 5003's refund is the only thing
 * that explains why a customer got money back for a cancelled game.
 */
export async function* extractOrders(ctx, opts = {}) {
  const log = ctxLog(ctx, 'extract:woo:orders');
  const root = wcRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'orders', opts));
  const cp = await createCheckpoint(ctx, 'woo-orders');
  const limit = runLimit(ctx, opts);
  const { auth, query: authQuery } = wooAuth(ctx);
  const recon = reconState(ctx);
  let emitted = 0;

  if (!hasWooCreds(ctx)) { await sink?.close(); return; }

  // Capture the store's own count before we start, for the reconciliation.
  const head = await tryHttp(ctx, { area: 'extract:woo:orders', what: 'order count', kind: 'woo', severity: 'info' },
    () => ctx.http.getJson(`${root}/orders`, { auth, query: { ...authQuery, status: 'any', page: 1, per_page: 1 } }));
  if (head.ok && head.value.headers?.['x-wp-total'] !== undefined) recon.expected.orders = Number(head.value.headers['x-wp-total']);

  const seen = cp.get('seenIds') || [];
  const useCursor = opts.cursor !== false;
  const iter = useCursor
    ? cursorThrough(ctx, `${root}/orders`, {
      area: 'extract:woo:orders', what: 'orders', kind: 'woo', auth, seen,
      query: { ...authQuery, status: 'any', ...(opts.query || {}) },
      after: cp.get('after') || opts.after || null,
      dateOf: o => o.date_created_gmt || o.date_created || null,
      perPage: opts.perPage,
    })
    : simplePages(ctx, `${root}/orders`, { area: 'extract:woo:orders', what: 'orders', kind: 'woo', auth, query: { ...authQuery, status: 'any', orderby: 'id', order: 'asc' }, perPage: opts.perPage });

  let sinceSave = 0;
  for await (const { item } of iter) {
    if (emitted >= limit) { log.warn(`--limit ${limit} reached`); break; }
    const refunds = await fetchRefunds(ctx, root, item, { auth, authQuery });
    const rec = orderToRecord(ctx, item, refunds);
    if (await writeOut(sink, rec)) { emitted++; yield rec; }
    seen.push(asId(item.id));
    if (item.date_created_gmt) cp.set('after', item.date_created_gmt);
    if (++sinceSave >= 100) { cp.set('seenIds', seen.slice(-50000)); await cp.save(); sinceSave = 0; }
  }

  cp.set('seenIds', seen.slice(-50000));
  recon.actual.orders = emitted;
  await sink?.close();
  await cp.save();

  if (recon.expected.orders !== undefined && recon.expected.orders !== emitted) {
    addIssue(ctx, {
      severity: 'warn', area: 'extract:woo:orders', source_ref: `${root}/orders`,
      message: `Order count mismatch: the store reports ${recon.expected.orders}, we extracted ${emitted}.`,
      suggested_fix: 'Usually a status filter or an order created mid-run. Re-run extract (it resumes and de-duplicates); if the gap persists, extract orders from the SQL dump, which cannot drift.',
      context: { expected: recon.expected.orders, actual: emitted },
    });
  }
}

/** Page-number fallback for `--cursor=false`, shaped like cursorThrough. */
async function* simplePages(ctx, url, opts) {
  for await (const { items, page } of pageThrough(ctx, url, opts)) {
    for (const item of items) yield { item, window: 'pages', page };
  }
}

/**
 * Woo's inline `refunds` array carries only id/reason/total. The real detail —
 * which line items were refunded, when, and by whom — lives on
 * /orders/{id}/refunds, so we walk it whenever there is any sign of a refund.
 */
async function fetchRefunds(ctx, root, order, { auth, authQuery }) {
  const inline = Array.isArray(order.refunds) ? order.refunds : [];
  const looksRefunded = inline.length > 0 || /refund/i.test(order.status || '');
  if (!looksRefunded) return [];

  const out = [];
  const r = await tryHttp(ctx, { area: 'extract:woo:orders', what: `refunds for order ${order.id}`, kind: 'woo', severity: 'info' },
    () => ctx.http.getJson(`${root}/orders/${order.id}/refunds`, { auth, query: { ...authQuery, page: 1, per_page: 100 } }));
  if (r.ok && Array.isArray(r.value.json)) {
    for (const ref of r.value.json) {
      out.push({
        id: asId(ref.id), reason: cleanText(ref.reason, { decode: true }) || null,
        total: ref.total ?? ref.amount ?? null, amount: ref.amount ?? ref.total ?? null,
        dateCreated: ref.date_created || null, dateCreatedGmt: ref.date_created_gmt || null,
        refundedBy: ref.refunded_by ? asId(ref.refunded_by) : null,
        refundedPayment: ref.refunded_payment ?? null,
        lineItems: (ref.line_items || []).map(li => ({
          id: asId(li.id), productId: li.product_id ? asId(li.product_id) : null,
          quantity: li.quantity ?? null, total: li.total ?? null, name: cleanText(li.name, { decode: true }),
        })),
        _detail: 'orders/{id}/refunds',
      });
    }
    return out;
  }
  // Degrade to the summary Woo already gave us rather than losing the refund.
  addIssue(ctx, {
    severity: 'info', area: 'extract:woo:orders', source_ref: `order ${order.id}`,
    message: `Could not read the refund detail for order ${order.id}; falling back to the summary on the order itself.`,
    suggested_fix: 'The refund total still migrates. For line-level refund detail, ensure the Woo key has read access to /orders/{id}/refunds.',
  });
  return inline.map(ref => ({
    id: asId(ref.id), reason: cleanText(ref.reason, { decode: true }) || null,
    total: ref.total ?? ref.amount ?? null, lineItems: [], _detail: 'order.refunds (summary only)',
  }));
}

function orderToRecord(ctx, o, refunds) {
  const meta = {};
  for (const m of o.meta_data || []) if (m?.key) meta[m.key] = m.value;

  const data = {
    postType: 'shop_order',
    number: String(o.number ?? o.id),
    orderKey: o.order_key || null,
    status: o.status || null,
    currency: o.currency || null,
    dateCreated: o.date_created || null,
    dateCreatedGmt: o.date_created_gmt || null,
    datePaid: o.date_paid || null,
    datePaidGmt: o.date_paid_gmt || null,
    dateCompletedGmt: o.date_completed_gmt || null,
    dateModifiedGmt: o.date_modified_gmt || null,
    customerId: o.customer_id !== undefined ? asId(o.customer_id) : null,
    isGuest: !o.customer_id || String(o.customer_id) === '0',
    parentId: o.parent_id ? asId(o.parent_id) : null,
    createdVia: o.created_via || null,
    paymentMethod: o.payment_method || null,
    paymentMethodTitle: cleanText(o.payment_method_title, { decode: true }) || null,
    transactionId: o.transaction_id || null,
    customerNote: cleanText(o.customer_note, { decode: true }) || null,
    total: o.total ?? null,
    totalTax: o.total_tax ?? null,
    discountTotal: o.discount_total ?? null,
    shippingTotal: o.shipping_total ?? null,
    prices_include_tax: Boolean(o.prices_include_tax),
    billing: normalizeAddress(o.billing),
    shipping: normalizeAddress(o.shipping),
    lineItems: (o.line_items || []).map(li => ({
      id: asId(li.id), type: 'line_item',
      name: cleanText(li.name, { decode: true }),
      productId: li.product_id ? asId(li.product_id) : null,
      variationId: li.variation_id ? asId(li.variation_id) : null,
      quantity: li.quantity ?? 1,
      subtotal: li.subtotal ?? null, total: li.total ?? null,
      totalTax: li.total_tax ?? null, sku: li.sku || null, price: li.price ?? null,
      meta: Object.fromEntries((li.meta_data || []).map(m => [m.key, m.value])),
    })),
    shippingLines: (o.shipping_lines || []).map(s => ({
      id: asId(s.id), type: 'shipping', name: cleanText(s.method_title, { decode: true }),
      methodId: s.method_id || null, total: s.total ?? null,
    })),
    feeLines: (o.fee_lines || []).map(f => ({
      id: asId(f.id), type: 'fee', name: cleanText(f.name, { decode: true }), total: f.total ?? null,
    })),
    couponLines: (o.coupon_lines || []).map(c => ({
      id: asId(c.id), type: 'coupon', code: cleanText(c.code, { decode: true }), discount: c.discount ?? null,
    })),
    taxLines: (o.tax_lines || []).map(t => ({ id: asId(t.id), rateCode: t.rate_code, total: t.tax_total ?? null })),
    refunds,
    refundedTotal: refunds.reduce((sum, r) => sum + Math.abs(Number(r.total ?? r.amount ?? 0) || 0), 0).toFixed(2),
    meta,
    suppress_notifications: true,
  };
  return makeRecord(ctx, {
    source: 'woo', type: 'shop_order', id: asId(o.id),
    url: `${restRoot(ctx.config)}/${WC}/orders/${o.id}`, data, raw: o,
  });
}

function normalizeAddress(a) {
  if (!a || typeof a !== 'object') return null;
  const out = {
    firstName: cleanText(a.first_name, { decode: true }) || null,
    lastName: cleanText(a.last_name, { decode: true }) || null,
    company: cleanText(a.company, { decode: true }) || null,
    address1: cleanText(a.address_1, { decode: true }) || null,
    address2: cleanText(a.address_2, { decode: true }) || null,
    city: cleanText(a.city, { decode: true }) || null,
    state: a.state || null, postcode: a.postcode || null, country: a.country || null,
    email: a.email || null, phone: a.phone || null,
  };
  return Object.values(out).some(v => v !== null) ? out : null;
}

// ---------------------------------------------------------------- customers

export async function* extractCustomers(ctx, opts = {}) {
  const root = wcRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'customers', opts));
  const cp = await createCheckpoint(ctx, 'woo-customers');
  const { auth, query: authQuery } = wooAuth(ctx);
  const recon = reconState(ctx);
  let count = 0;
  if (!hasWooCreds(ctx)) { await sink?.close(); return; }

  for await (const { items, page, total } of pageThrough(ctx, `${root}/customers`, {
    area: 'extract:woo:customers', what: 'customers', kind: 'woo', auth,
    query: { ...authQuery, role: 'all', orderby: 'id', order: 'asc' }, perPage: opts.perPage,
    startPage: cp.isDone('customers') ? 1 : (cp.get('customers')?.lastPage ?? 0) + 1,
  })) {
    if (total !== null && recon.expected.customers === undefined) recon.expected.customers = total;
    for (const c of items) {
      const data = {
        email: c.email || null,
        firstName: cleanText(c.first_name, { decode: true }) || null,
        lastName: cleanText(c.last_name, { decode: true }) || null,
        username: c.username || null,
        role: c.role || null,
        dateCreated: c.date_created || null,
        dateCreatedGmt: c.date_created_gmt || null,
        billing: normalizeAddress(c.billing),
        shipping: normalizeAddress(c.shipping),
        isPayingCustomer: Boolean(c.is_paying_customer),
        ordersCount: c.orders_count ?? null,
        totalSpent: c.total_spent ?? null,
        avatar: c.avatar_url || null,
        meta: Object.fromEntries((c.meta_data || []).map(m => [m.key, m.value])),
        // A Woo customer IS a wp_user; the SQL extractor supplies the hash.
        passwordHash: null, passwordScheme: 'none',
        passwordNote: 'WooCommerce REST does not expose password hashes either. Use the SQL dump.',
        suppress_notifications: true,
      };
      const rec = makeRecord(ctx, { source: 'woo', type: 'customer', id: asId(c.id), data, raw: c });
      if (await writeOut(sink, rec)) { count++; yield rec; }
    }
    cp.set('customers', { lastPage: page, total });
    await cp.save();
  }
  cp.markDone('customers');
  recon.actual.customers = count;
  await sink?.close();
  await cp.save();
}

// ---------------------------------------------------------------- coupons

export async function* extractCoupons(ctx, opts = {}) {
  const root = wcRoot(ctx.config);
  const sink = opts.sink ?? (opts.write === false ? null : await createSink(ctx, 'coupons', opts));
  const { auth, query: authQuery } = wooAuth(ctx);
  const recon = reconState(ctx);
  let count = 0;
  if (!hasWooCreds(ctx)) { await sink?.close(); return; }

  for await (const { items, total } of pageThrough(ctx, `${root}/coupons`, {
    area: 'extract:woo:coupons', what: 'coupons', kind: 'woo', auth, severity: 'info',
    query: { ...authQuery, orderby: 'id', order: 'asc' }, perPage: opts.perPage,
  })) {
    if (total !== null && recon.expected.coupons === undefined) recon.expected.coupons = total;
    for (const c of items) {
      const data = {
        code: cleanText(c.code, { decode: true }), amount: c.amount ?? null,
        discountType: c.discount_type || null, description: cleanHtml(c.description || ''),
        dateExpiresGmt: c.date_expires_gmt || null, usageCount: c.usage_count ?? null,
        usageLimit: c.usage_limit ?? null, individualUse: Boolean(c.individual_use),
        productIds: (c.product_ids || []).map(asId), excludedProductIds: (c.excluded_product_ids || []).map(asId),
        emailRestrictions: c.email_restrictions || [],
        meta: Object.fromEntries((c.meta_data || []).map(m => [m.key, m.value])),
      };
      const rec = makeRecord(ctx, { source: 'woo', type: 'shop_coupon', id: asId(c.id), data, raw: c });
      if (await writeOut(sink, rec)) { count++; yield rec; }
    }
  }
  recon.actual.coupons = count;
  await sink?.close();
}

// ---------------------------------------------------------------- reconcile

function reconState(ctx) {
  let s = ctx.cache?.get?.('extract:woo:recon');
  if (!s) { s = { expected: {}, actual: {}, reports: {} }; ctx.cache?.set?.('extract:woo:recon', s); }
  return s;
}

/**
 * Ask the store to count itself, then compare. This is the difference between
 * "the migration ran" and "the migration is complete": if Woo says 1,284 orders
 * and we wrote 1,281, somebody needs to know before go-live, not after.
 * @returns {Promise<object>} written to out/raw/woo-reconciliation.json
 */
export async function reconcile(ctx, opts = {}) {
  const root = wcRoot(ctx.config);
  const { auth, query: authQuery } = wooAuth(ctx);
  const recon = reconState(ctx);
  const log = ctxLog(ctx, 'extract:woo:reconcile');

  const reports = [
    ['orders', 'reports/orders/totals'],
    ['products', 'reports/products/totals'],
    ['customers', 'reports/customers/totals'],
    ['coupons', 'reports/coupons/totals'],
    ['reviews', 'reports/reviews/totals'],
    ['sales', 'reports/sales'],
  ];
  for (const [name, path] of reports) {
    const r = await tryHttp(ctx, { area: 'extract:woo:reconcile', what: `report ${path}`, kind: 'woo', severity: 'info' },
      () => ctx.http.getJson(`${root}/${path}`, { auth, query: { ...authQuery, ...(name === 'sales' ? { period: opts.period || 'year' } : {}) } }));
    recon.reports[name] = r.ok ? r.value.json : { error: r.error.message, status: r.error.status };
  }

  // Woo's orders/totals is per status — the truest "how many orders exist".
  const byStatus = Array.isArray(recon.reports.orders) ? recon.reports.orders : [];
  const statusTotal = byStatus.reduce((n, s) => n + (Number(s.total) || 0), 0);
  if (statusTotal) recon.expected.ordersFromReport = statusTotal;

  const summary = {
    generatedAt: new Date(ctx?.now ?? Date.now()).toISOString(),
    expected: recon.expected,
    actual: recon.actual,
    ordersByStatus: byStatus.map(s => ({ status: s.slug, label: s.name, total: Number(s.total) || 0 })),
    reports: recon.reports,
    mismatches: [],
  };
  for (const key of ['products', 'orders', 'customers', 'coupons']) {
    const exp = recon.expected[key];
    const act = recon.actual[key];
    if (exp !== undefined && act !== undefined && exp !== act) summary.mismatches.push({ entity: key, expected: exp, actual: act, delta: act - exp });
  }
  if (recon.expected.ordersFromReport && recon.actual.orders !== undefined && recon.expected.ordersFromReport !== recon.actual.orders) {
    summary.mismatches.push({ entity: 'orders (status report)', expected: recon.expected.ordersFromReport, actual: recon.actual.orders, delta: recon.actual.orders - recon.expected.ordersFromReport });
  }

  for (const m of summary.mismatches) {
    addIssue(ctx, {
      severity: 'warn', area: 'extract:woo:reconcile', source_ref: m.entity,
      message: `${m.entity}: store says ${m.expected}, extraction produced ${m.actual} (${m.delta > 0 ? '+' : ''}${m.delta}).`,
      suggested_fix: 'Re-run extract to pick up anything created mid-run (it resumes and de-duplicates). A persistent gap means a status filter or a permissions gap — cross-check against the SQL dump.',
      context: m,
    });
  }

  await writeJson(ctxOut(ctx).raw('woo-reconciliation.json'), summary);
  log.info(`reconciliation written — ${summary.mismatches.length} mismatch(es)`);
  return summary;
}

// ---------------------------------------------------------------- shared

async function writeOut(sink, rec) {
  if (!sink) return true;
  return sink.write(rec);
}
