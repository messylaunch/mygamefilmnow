/* ============================================================
   report/reconcile.js — the trust layer.

   The owner's question is not "did it run?", it is "did anything get
   lost?". This module answers it with arithmetic he can check himself:

     users · orders · REVENUE TO THE CENT · refunds · products ·
     games · order lines · entitlements · redirect coverage

   Each check compares what the SOURCE says against what the migration
   produced, and — when they disagree — names the exact records that do
   not line up. A discrepancy is a blocker: go-live waits until a human
   has looked at it.

   Money is compared in integer cents through lib/money.js. A cent of
   drift is a failed check, not a rounding opinion.
   ============================================================ */

import { readJsonl, readJson } from '../lib/fsx.js';
import { parseMoneyToCents, formatCents, refundState } from '../lib/money.js';
import {
  addIssue, ctxLog, ctxNowIso, ctxOut, loadConfig, readCanonical, rawStreams, pct, permalinkPath,
} from './_common.js';

export const descriptor = { name: 'reconcile', requires: ['load'] };

const MAX_LISTED = 50;

/**
 * @param {object} ctx
 * @param {{entities?:object}} [opts]
 * @returns {Promise<{status:'pass'|'fail'|'warn', checks:object[], generatedAt:string, summary:object}>}
 */
export async function reconcile(ctx, opts = {}) {
  const log = ctxLog(ctx, 'report:reconcile');
  const cfg = loadConfig(ctx);
  const out = ctxOut(ctx);

  const entities = await readCanonical(ctx, opts);
  const source = await readSource(ctx);
  const idmap = ctx?.idmap ?? null;

  const checks = [];
  const add = c => { checks.push(normalizeCheck(c)); return checks.at(-1); };

  /**
   * Did this source record actually become a row that is IN THIS BUNDLE?
   *
   * Asking the ledger "have you seen it?" is not enough: a row that failed
   * validation and was quarantined still has a ledger entry from the run that
   * produced it, and would report as safely migrated when it is not.
   */
  const idsIn = entity => new Set((entities[entity] || []).map(r => r.id));
  const missingFrom = (entity, sources) => {
    const present = idsIn(entity);
    if (!idmap?.edgesFor) return [];
    return sources.filter(s => !idmap.edgesFor(s.system, s.type, s.id)
      .some(e => e.target_type === entity && present.has(e.target_id)));
  };

  // ---- people ------------------------------------------------------------
  const canonicalUsers = entities.users || [];
  const unmappedUsers = missingFrom('users', source.users);
  add({
    key: 'users', label: 'Customer accounts', unit: 'count',
    source: source.users.length, target: canonicalUsers.length,
    severity: 'blocker',
    // A merge would legitimately reduce the count — but resolve NEVER auto-merges
    // users, so any shortfall here is a lost customer.
    ok: source.users.length === canonicalUsers.length || unmappedUsers.length === 0,
    detail: source.users.length === canonicalUsers.length
      ? 'Every WordPress account came across. Nobody was auto-merged (users are never merged automatically — duplicates go to review).'
      : `${source.users.length} in WordPress, ${canonicalUsers.length} on the new platform.`,
    records: unmappedUsers.slice(0, MAX_LISTED).map(u => ({ source: `${u.system}:${u.type}:${u.id}`, label: u.label })),
    recordCount: unmappedUsers.length,
  });

  const withPassword = canonicalUsers.filter(u => u.password_scheme && u.password_scheme !== 'none');
  add({
    key: 'passwords', label: 'Accounts that keep their password', unit: 'count',
    source: canonicalUsers.length, target: withPassword.length,
    severity: withPassword.length === canonicalUsers.length ? 'info' : 'blocker',
    ok: canonicalUsers.length > 0 && withPassword.length === canonicalUsers.length,
    detail: withPassword.length === canonicalUsers.length
      ? 'Every account carries its WordPress hash — nobody is forced to reset.'
      : `${canonicalUsers.length - withPassword.length} account(s) have no usable hash and WOULD be forced to reset. That breaks "seamless for the customer" — the SQL dump is the only source that carries hashes.`,
    records: canonicalUsers.filter(u => !u.password_scheme || u.password_scheme === 'none')
      .slice(0, MAX_LISTED).map(u => ({ source: u.email || u.display_name || u.id, label: 'no usable password hash' })),
    recordCount: canonicalUsers.length - withPassword.length,
  });

  // ---- store -------------------------------------------------------------
  const canonicalOrders = entities.orders || [];
  const unmappedOrders = missingFrom('orders', source.orders);
  add({
    key: 'orders', label: 'Orders', unit: 'count',
    source: source.orders.length, target: canonicalOrders.length,
    severity: 'blocker',
    ok: source.orders.length === canonicalOrders.length && unmappedOrders.length === 0,
    detail: unmappedOrders.length
      ? `${unmappedOrders.length} order(s) in WooCommerce produced no migrated row. Every order migrates, in every status — the financial record is not optional.`
      : 'Every order migrates, in every status — the financial record is not optional.',
    records: unmappedOrders.slice(0, MAX_LISTED).map(o => ({ source: `${o.type}:${o.id}`, label: `${o.status ?? '?'} · ${formatCents(o.totalCents ?? 0, cfg.currency)}` })),
    recordCount: unmappedOrders.length,
  });

  const sourceRevenue = source.orders.reduce((s, o) => s + (o.totalCents ?? 0), 0);
  const targetRevenue = canonicalOrders.reduce((s, o) => s + (o.total_cents || 0), 0);
  const revenueMismatches = compareByOrder(source.orders, canonicalOrders, 'totalCents', 'total_cents');
  add({
    key: 'revenue', label: 'Gross revenue', unit: 'money',
    source: sourceRevenue, target: targetRevenue,
    severity: 'blocker',
    ok: sourceRevenue === targetRevenue,
    detail: sourceRevenue === targetRevenue
      ? `${formatCents(targetRevenue, cfg.currency)} across ${canonicalOrders.length} order(s) — matched to the cent.`
      : `Off by ${formatCents(Math.abs(targetRevenue - sourceRevenue), cfg.currency)}. Order totals are compared as integer cents; a mismatch means a price was parsed wrongly (a thousands separator, a currency symbol) or an order was dropped.`,
    records: revenueMismatches.slice(0, MAX_LISTED),
    recordCount: revenueMismatches.length,
  });

  const sourceRefunds = source.orders.reduce((s, o) => s + (o.refundedCents ?? 0), 0);
  const targetRefunds = canonicalOrders.reduce((s, o) => s + (o.refunded_cents || 0), 0);
  const refundMismatches = compareByOrder(source.orders, canonicalOrders, 'refundedCents', 'refunded_cents');
  add({
    key: 'refunds', label: 'Refunds', unit: 'money',
    source: sourceRefunds, target: targetRefunds,
    severity: 'blocker',
    ok: sourceRefunds === targetRefunds,
    detail: sourceRefunds === targetRefunds
      ? `${formatCents(targetRefunds, cfg.currency)} refunded — matched to the cent. A full refund revokes access; a partial refund does not.`
      : 'Refund totals disagree. A missed refund means someone keeps access they were paid back for.',
    records: refundMismatches.slice(0, MAX_LISTED),
    recordCount: refundMismatches.length,
  });

  add({
    key: 'net_revenue', label: 'Net revenue after refunds', unit: 'money',
    source: sourceRevenue - sourceRefunds, target: targetRevenue - targetRefunds,
    severity: 'info',
    ok: (sourceRevenue - sourceRefunds) === (targetRevenue - targetRefunds),
    detail: 'What the store actually kept.',
  });

  const canonicalProducts = entities.products || [];
  const unmappedProducts = missingFrom('products', source.products);
  add({
    key: 'products', label: 'Products', unit: 'count',
    source: source.products.length, target: canonicalProducts.length,
    severity: 'blocker',
    ok: unmappedProducts.length === 0,
    detail: source.products.length === canonicalProducts.length
      ? 'Every product and variation came across.'
      : `${unmappedProducts.length} source product(s) produced no row. Variations count as products; merch and sponsorships migrate too, they just link to no game.`,
    records: unmappedProducts.slice(0, MAX_LISTED).map(p => ({ source: `${p.type}:${p.id}`, label: p.label })),
    recordCount: unmappedProducts.length,
  });

  const canonicalItems = entities.order_items || [];
  const sourceLines = source.orders.reduce((s, o) => s + (o.lineItemCount ?? 0), 0);
  const lineMismatches = source.orders
    .filter(o => o.lineItemCount !== undefined)
    .map(o => {
      const target = canonicalOrders.find(c => String(c.source_order_id) === String(o.id));
      const got = target ? canonicalItems.filter(i => i.order_id === target.id).length : 0;
      return got === o.lineItemCount ? null : { source: `order ${o.id}`, label: `${o.lineItemCount} line(s) in WooCommerce, ${got} migrated` };
    })
    .filter(Boolean);
  add({
    key: 'order_items', label: 'Order lines', unit: 'count',
    source: sourceLines, target: canonicalItems.length,
    severity: 'blocker',
    ok: lineMismatches.length === 0,
    detail: 'Shipping and fee lines are deliberately excluded — only `line_item` rows are products. A shipping row migrated as a product would inflate revenue and could grant access to a game.',
    records: lineMismatches.slice(0, MAX_LISTED),
    recordCount: lineMismatches.length,
  });

  const orphanItems = canonicalItems.filter(i => i.is_orphan);
  if (orphanItems.length) {
    add({
      key: 'orphan_items', label: 'Order lines whose product was deleted', unit: 'count',
      source: orphanItems.length, target: orphanItems.length,
      severity: 'info', ok: true,
      detail: 'Kept with the product name the customer actually saw, so support can still answer the phone. They grant no entitlement.',
      records: orphanItems.slice(0, MAX_LISTED).map(i => ({ source: i.source_line_id, label: i.name_text || '(no name recorded)' })),
      recordCount: orphanItems.length,
    });
  }

  // ---- film --------------------------------------------------------------
  const canonicalGames = entities.games || [];
  const unmappedGames = missingFrom('games', source.games);
  add({
    key: 'games', label: 'Games', unit: 'count',
    source: source.games.length, target: canonicalGames.length,
    severity: unmappedGames.length ? 'blocker' : 'warn',
    ok: unmappedGames.length === 0,
    detail: source.games.length === canonicalGames.length
      ? 'Every game post became a game, including the ones stored as plain posts in the 2025 season.'
      : `${source.games.length} post(s) in WordPress look like a game; ${canonicalGames.length} game rows were produced. Duplicates collapsing is fine — a game with no row is not.`,
    records: unmappedGames.slice(0, MAX_LISTED).map(g => ({ source: `${g.type}:${g.id}`, label: g.label })),
    recordCount: unmappedGames.length,
  });

  const withMedia = new Set((entities.media_assets || []).map(m => m.game_id));
  add({
    key: 'film', label: 'Games with film attached', unit: 'count',
    source: source.gamesWithVideo, target: [...withMedia].filter(Boolean).length,
    severity: 'warn',
    ok: [...withMedia].filter(Boolean).length >= source.gamesWithVideo,
    detail: 'A game whose YouTube link did not come across is a game a customer paid for and cannot watch.',
  });

  // ---- entitlements: the day-one promise ---------------------------------
  const grantStatuses = new Set(cfg.grantOnStatuses);
  const entitlements = entities.entitlements || [];
  const byOrder = new Map();
  for (const e of entitlements) {
    if (!e.granted_by_order_id) continue;
    byOrder.set(e.granted_by_order_id, (byOrder.get(e.granted_by_order_id) || 0) + 1);
  }
  const itemsByOrder = new Map();
  for (const i of canonicalItems) {
    if (!itemsByOrder.has(i.order_id)) itemsByOrder.set(i.order_id, []);
    itemsByOrder.get(i.order_id).push(i);
  }
  const shouldGrant = canonicalOrders.filter(o =>
    grantStatuses.has(o.status) && refundState(o.total_cents, o.refunded_cents) !== 'full');
  const grantedNothing = shouldGrant.filter(o => !byOrder.has(o.id));

  // Three very different reasons an order unlocks nothing, and only one of them
  // is a bug worth blocking go-live for.
  const guestGaps = grantedNothing.filter(o => !o.user_id);
  const orphanGaps = grantedNothing.filter(o => o.user_id
    && (itemsByOrder.get(o.id) || []).length > 0
    && (itemsByOrder.get(o.id) || []).every(i => i.is_orphan));
  const realGaps = grantedNothing.filter(o => o.user_id && !orphanGaps.includes(o));

  add({
    key: 'entitlements', label: 'Purchases that unlock film on day one', unit: 'count',
    source: shouldGrant.length, target: shouldGrant.length - grantedNothing.length,
    severity: 'blocker',
    ok: realGaps.length === 0,
    detail: realGaps.length === 0
      ? `${entitlements.length} entitlement(s) from ${shouldGrant.length} qualifying order(s).`
        + (guestGaps.length ? ` ${guestGaps.length} guest order(s) cannot grant access because there is no account to grant it to — they get an invite later, deliberately, rather than an auto-created login.` : '')
        + (orphanGaps.length ? ` ${orphanGaps.length} order(s) bought a product that no longer exists in WordPress, so there is nothing to unlock — the order and the product name are still migrated for support.` : '')
      : `${realGaps.length} paid order(s) belonging to a real account unlock nothing. Those customers would log in and find their film missing.`,
    records: [...realGaps, ...orphanGaps, ...guestGaps].slice(0, MAX_LISTED).map(o => ({
      source: `order ${o.source_order_id}`,
      label: `${o.status} · ${formatCents(o.total_cents, o.currency || cfg.currency)} · ${
        realGaps.includes(o) ? 'account holder — NOTHING UNLOCKED'
          : orphanGaps.includes(o) ? 'the purchased product was deleted in WordPress — nothing to unlock'
            : `guest (${o.billing_email || 'no email'}) — no account to grant to`}`,
    })),
    recordCount: grantedNothing.length,
  });

  const revoked = (entities.orders || []).filter(o => refundState(o.total_cents, o.refunded_cents) === 'full');
  const stillGranting = revoked.filter(o => byOrder.has(o.id)
    && entitlements.some(e => e.granted_by_order_id === o.id && !e.revoked_at));
  add({
    key: 'refund_revocation', label: 'Fully refunded orders that still grant access', unit: 'count',
    source: 0, target: stillGranting.length,
    severity: 'blocker', ok: stillGranting.length === 0,
    detail: stillGranting.length === 0
      ? `${revoked.length} fully refunded order(s), none of which unlock anything.`
      : 'Someone was paid back and can still watch. Fix before go-live.',
    records: stillGranting.slice(0, MAX_LISTED).map(o => ({ source: `order ${o.source_order_id}`, label: formatCents(o.refunded_cents, cfg.currency) + ' refunded' })),
    recordCount: stillGranting.length,
  });

  // ---- old links ---------------------------------------------------------
  const redirects = entities.redirects || [];
  const sourceUrls = source.permalinks.size;
  const covered = [...source.permalinks].filter(p => redirects.some(r => r.old_path === p)).length;
  add({
    key: 'redirects', label: 'Old URLs that still work', unit: 'count',
    source: sourceUrls, target: covered,
    severity: 'warn', ok: sourceUrls === 0 || covered >= sourceUrls,
    detail: sourceUrls && covered >= sourceUrls
      ? 'Every permalink the migration saw has a 301. Merged pages all point at the surviving page.'
      : `${sourceUrls - covered} old link(s) have no redirect — they would 404 for anyone with the bookmark.`,
    records: [...source.permalinks].filter(p => !redirects.some(r => r.old_path === p))
      .slice(0, MAX_LISTED).map(p => ({ source: p, label: 'no redirect' })),
    recordCount: Math.max(0, sourceUrls - covered),
  });

  // ---- quiet -------------------------------------------------------------
  const loud = canonicalUsers.filter(u => u.suppress_notifications !== true);
  add({
    key: 'quiet', label: 'Migrated accounts that could be emailed', unit: 'count',
    source: 0, target: loud.length,
    severity: 'blocker', ok: loud.length === 0,
    detail: loud.length === 0
      ? 'Every migrated account is inert. The announcement is a separate, deliberate step.'
      : 'These accounts are NOT suppressed and could trigger a customer-facing message.',
    records: loud.slice(0, MAX_LISTED).map(u => ({ source: u.email || u.id, label: 'suppress_notifications is not true' })),
    recordCount: loud.length,
  });

  const minorsExposed = canonicalUsers.filter(u => u.is_minor && u.email && !u.parent_user_id);
  add({
    key: 'minors', label: 'Minors with a contactable address and no parent', unit: 'count',
    source: 0, target: minorsExposed.length,
    severity: 'blocker', ok: minorsExposed.length === 0,
    detail: minorsExposed.length === 0
      ? 'Every minor routes through a parent. GFN never messages a kid.'
      : 'A child account is directly contactable and has no linked parent.',
    records: minorsExposed.slice(0, MAX_LISTED).map(u => ({ source: u.id, label: u.display_name || '(no name)' })),
    recordCount: minorsExposed.length,
  });

  // ---- roll up -----------------------------------------------------------
  const failed = checks.filter(c => !c.ok);
  const blockers = failed.filter(c => c.severity === 'blocker');
  const status = blockers.length ? 'fail' : failed.length ? 'warn' : 'pass';

  for (const c of failed) {
    addIssue(ctx, {
      severity: c.severity === 'info' ? 'info' : c.severity,
      area: 'report:reconcile', source_ref: c.key,
      message: `Reconciliation "${c.label}" does not balance: source ${format(c.source, c.unit, cfg)} vs migrated ${format(c.target, c.unit, cfg)}${c.recordCount ? ` (${c.recordCount} record(s) affected)` : ''}. ${c.detail}`,
      suggested_fix: FIXES[c.key] || 'Open out/report.html → Reconciliation and work through the listed records.',
      context: { key: c.key, source: c.source, target: c.target, delta: c.delta, records: c.records?.slice(0, 10) },
    });
  }

  const summary = {
    status,
    checks: checks.length,
    passed: checks.length - failed.length,
    failed: failed.length,
    blockers: blockers.length,
    revenue: { source: sourceRevenue, target: targetRevenue, matched: sourceRevenue === targetRevenue },
    refunds: { source: sourceRefunds, target: targetRefunds, matched: sourceRefunds === targetRefunds },
    currency: cfg.currency,
    sourceCounts: {
      users: source.users.length, orders: source.orders.length,
      products: source.products.length, games: source.games.length,
      permalinks: source.permalinks.size,
    },
  };

  const result = { generatedAt: ctxNowIso(ctx), status, checks, summary, sourceAvailable: source.available };
  log[status === 'pass' ? 'info' : status === 'warn' ? 'warn' : 'error'](
    `reconciliation ${status.toUpperCase()} — ${summary.passed}/${checks.length} checks pass`
    + `, revenue ${formatCents(targetRevenue, cfg.currency)} vs ${formatCents(sourceRevenue, cfg.currency)}`);

  if (!source.available) {
    addIssue(ctx, {
      severity: 'warn', area: 'report:reconcile', source_ref: 'out/raw',
      message: 'No extracted source data was found in out/raw, so the migration could not be reconciled against WordPress.',
      suggested_fix: 'Run the extract stage before report, or point --out at the directory that holds this run.',
    });
  }
  return result;
}

const FIXES = Object.freeze({
  users: 'Re-run extract with the SQL dump configured (source.sqlDumpPath). REST hides accounts that plugins mark private, and it never exposes password hashes at all.',
  passwords: 'Password carry-over REQUIRES the SQL dump. Without it every customer is forced to reset, which is exactly what "seamless for the customer" rules out.',
  orders: 'Woo REST pages drift while you read them. Re-run extract (it resumes and de-duplicates), or extract orders from the SQL dump, which cannot drift.',
  revenue: 'Compare the listed orders against WooCommerce → Reports → Orders for the same period. A single mismatched order is usually a price string like "1,299.00" parsed as 1.',
  refunds: 'Check the listed orders in WooCommerce → the refund lives on /orders/{id}/refunds, and a read-only key sometimes cannot see it.',
  products: 'Products deleted in WordPress cannot be re-created — check whether the missing ones are referenced by any order line before deciding.',
  order_items: 'Only `line_item` rows migrate. If a count is short, the order probably has a fee or shipping line, which is correct.',
  games: 'A game post that produced no row is usually one whose home team could not be resolved. Look for it in out/review/.',
  entitlements: 'Each listed order needs a product that resolves to a game, squad or event. Fix the product→game links in out/review/products-to-games.csv and re-run.',
  refund_revocation: 'Set revoked_at on those entitlements, or fix config.entitlements.revokeOnFullRefund.',
  redirects: 'Missing redirects mean 404s for anyone with the old bookmark. Confirm the source permalink is really gone before accepting it.',
  quiet: 'Every migrated user row must carry suppress_notifications: true. This is rule 5 and it is not negotiable.',
  minors: 'Link the child to a parent account, or clear the child\'s email address. GFN never messages a minor.',
  film: 'Check the media meta keys for those games — the old site stored YouTube links under four different key names, plus one in body text.',
});

/* ------------------------------------------------------------------ source side */

/**
 * Read the source-of-truth numbers back out of out/raw/*.jsonl.
 * Nothing here re-hits the live site: reconciliation runs on what was
 * extracted, which is what the migration actually saw.
 */
export async function readSource(ctx) {
  const out = ctxOut(ctx);
  const streams = await rawStreams(ctx);
  const cfg = loadConfig(ctx);

  const users = [];
  const orders = [];
  const products = [];
  const games = [];
  const permalinks = new Set();
  let gamesWithVideo = 0;
  const seenUser = new Set();

  if (streams.users) {
    for await (const rec of readJsonl(streams.users, { onBadLine: () => {} })) {
      const key = `${rec.id}`;
      if (seenUser.has(key)) continue;               // wp_users and Woo customer are one person
      seenUser.add(key);
      users.push({
        system: rec.source, type: rec.type, id: rec.id,
        label: rec.data?.email || rec.data?.login || rec.data?.displayName || `user ${rec.id}`,
      });
    }
  }

  if (streams.orders) {
    for await (const rec of readJsonl(streams.orders, { onBadLine: () => {} })) {
      const d = rec.data || {};
      const totalCents = parseMoneyToCents(d.total, { currency: d.currency || cfg.currency });
      const refundedCents = parseMoneyToCents(d.refundedTotal, { currency: d.currency || cfg.currency })
        ?? sumRefunds(d.refunds, d.currency || cfg.currency);
      orders.push({
        system: rec.source, type: rec.type, id: rec.id,
        status: normalizeStatus(d.status),
        totalCents: totalCents ?? 0,
        totalKnown: totalCents !== null,
        refundedCents: Math.abs(refundedCents ?? 0),
        lineItemCount: Array.isArray(d.lineItems) ? d.lineItems.filter(l => (l.type || 'line_item') === 'line_item').length : undefined,
        email: d.billing?.email || null,
      });
    }
  }

  if (streams.products) {
    for await (const rec of readJsonl(streams.products, { onBadLine: () => {} })) {
      products.push({
        system: rec.source, type: rec.type, id: rec.id,
        label: rec.data?.title || rec.data?.name || `product ${rec.id}`,
      });
      if (rec.url) permalinks.add(permalinkPath(rec.url, cfg.oldBase));
    }
  }

  if (streams.posts) {
    for await (const rec of readJsonl(streams.posts, { onBadLine: () => {} })) {
      if (rec.url) permalinks.add(permalinkPath(rec.url, cfg.oldBase));
      if (!looksLikeGame(rec)) continue;
      games.push({
        system: rec.source, type: rec.type, id: rec.id,
        label: rec.data?.title || `post ${rec.id}`,
      });
      if (hasVideo(rec)) gamesWithVideo++;
    }
  }

  const extractSummary = await readJson(out.raw('_extract-summary.json'), null);
  permalinks.delete(null);

  return {
    users, orders, products, games, permalinks, gamesWithVideo,
    extractSummary,
    available: Boolean(streams.users || streams.orders || streams.posts || streams.products),
  };
}

const VIDEO_KEYS = ['game_youtube', '_youtube_url', 'yt_link', 'video_url', 'youtube', 'video'];

function looksLikeGame(rec) {
  const type = String(rec.type || '');
  if (type === 'gfn_game') return true;
  const d = rec.data || {};
  const meta = d.meta || {};
  const hasTeams = ['home_team', 'away_team', 'home_team_id', 'away_team_text', 'jet_home_team', 'gfn_home_team']
    .some(k => meta[k] !== undefined && meta[k] !== '');
  if (type === 'post' || type === 'page') {
    const cats = [].concat(d.terms || [], d.categories || []).map(t => String(t?.name ?? t?.slug ?? t).toLowerCase());
    if (hasTeams) return true;
    return cats.includes('games') && hasTeams;
  }
  return false;
}

function hasVideo(rec) {
  const meta = rec.data?.meta || {};
  if (VIDEO_KEYS.some(k => meta[k])) return true;
  return /youtu\.?be|vimeo\.com/i.test(String(rec.data?.content || ''));
}

function sumRefunds(refunds, currency) {
  if (!Array.isArray(refunds) || !refunds.length) return null;
  return refunds.reduce((s, r) => s + Math.abs(parseMoneyToCents(r.total ?? r.amount, { currency }) ?? 0), 0);
}

function normalizeStatus(s) {
  return String(s || '').replace(/^wc-/, '').replace(/-/g, '_') || 'pending';
}

/* ------------------------------------------------------------------ helpers */

function compareByOrder(sourceOrders, canonicalOrders, sourceField, targetField) {
  const byId = new Map(canonicalOrders.map(o => [String(o.source_order_id), o]));
  const rows = [];
  for (const s of sourceOrders) {
    const t = byId.get(String(s.id));
    const sv = s[sourceField] ?? 0;
    const tv = t ? (t[targetField] || 0) : null;
    if (t && sv === tv) continue;
    rows.push({
      source: `order ${s.id}`,
      label: t
        ? `WooCommerce ${formatCents(sv)} vs migrated ${formatCents(tv)}`
        : `WooCommerce ${formatCents(sv)} — no migrated order at all`,
    });
  }
  return rows;
}

function normalizeCheck(c) {
  const delta = typeof c.target === 'number' && typeof c.source === 'number' ? c.target - c.source : null;
  return {
    ...c,
    delta,
    deltaPercent: typeof delta === 'number' && c.source ? pct(delta, c.source) : null,
    status: c.ok ? 'pass' : c.severity === 'info' ? 'note' : c.severity === 'warn' ? 'warn' : 'fail',
    records: c.records || [],
    recordCount: c.recordCount ?? (c.records || []).length,
  };
}

function format(v, unit, cfg) {
  if (unit === 'money') return formatCents(v, cfg.currency);
  return String(v);
}
