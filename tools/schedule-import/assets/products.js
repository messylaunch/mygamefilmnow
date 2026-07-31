/* ============================================================
   products.js — confirmed rows -> games, products, passes.

   "We had to go and put all the teams in manually, all the games in manually,
   then we had to create products and stuff manually." This is the part that
   deletes the third sentence.

   Everything here is RULES, shown before anything is created. Nothing is
   invented per-game: one panel sets stream/recording/bundle prices, the stream
   window offsets and the pass prices, with per-division overrides, and the
   preview lists every product that would exist.

   Ids come from migration/src/lib/ids.js keyFor(), which means importing the
   same schedule twice produces the same uuids and upserts instead of
   duplicating — the same idempotency rule the migration runs on.
   ============================================================ */

import {
  keyFor, slugify, cleanField, canonicalLabel, parseAgeGroup,
  parseMoneyToCents, formatCents, toIso, DEFAULT_TZ, round3,
} from './gfn.js';

/**
 * Defaults chosen to match what the admin Schedule Grid already shows
 * (sites/app/admin.html): a 7:00 PM game streams 6:50 PM – 9:30 PM.
 */
export const DEFAULT_RULES = Object.freeze({
  currency: 'USD',
  timezone: DEFAULT_TZ,
  stream: { enabled: true, priceCents: 999 },
  recording: { enabled: true, priceCents: 799 },
  bundle: { enabled: true, mode: 'discount', discountPct: 25, priceCents: null, round: 'x99' },
  window: { leadMinutes: 10, trailMinutes: 150, postEndMinutes: 15 },
  teamPass: { enabled: true, priceCents: 4999 },
  tournamentPass: { enabled: true, priceCents: 1999 },
  /** { '12u': { streamCents, recordingCents, bundleCents, teamPassCents } } */
  divisionOverrides: {},
  crew: { callMinutesBefore: 45, cameras: 2 },
});

export function mergeRules(patch = {}) {
  const d = DEFAULT_RULES;
  return {
    ...d, ...patch,
    stream: { ...d.stream, ...(patch.stream || {}) },
    recording: { ...d.recording, ...(patch.recording || {}) },
    bundle: { ...d.bundle, ...(patch.bundle || {}) },
    window: { ...d.window, ...(patch.window || {}) },
    teamPass: { ...d.teamPass, ...(patch.teamPass || {}) },
    tournamentPass: { ...d.tournamentPass, ...(patch.tournamentPass || {}) },
    divisionOverrides: { ...(patch.divisionOverrides || {}) },
    crew: { ...d.crew, ...(patch.crew || {}) },
  };
}

/** Accepts "9.99", "$9.99", "1,299.00" or a number of cents. Never parseFloat. */
export function priceToCents(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Math.round(v);
  return parseMoneyToCents(v);
}

/** Prices that end in .99 read as prices; 13.49 reads as a rounding accident. */
export function snapPrice(cents, mode = 'x99') {
  if (cents === null || cents === undefined) return null;
  if (mode !== 'x99') return Math.round(cents);
  const snapped = Math.round(cents / 100) * 100 - 1;
  return snapped > 0 ? snapped : Math.max(0, Math.round(cents));
}

function pricesFor(divisionText, rules) {
  const key = parseAgeGroup(divisionText || '').key;
  const o = rules.divisionOverrides[key] || {};
  const stream = o.streamCents ?? rules.stream.priceCents;
  const recording = o.recordingCents ?? rules.recording.priceCents;
  let bundle = o.bundleCents ?? rules.bundle.priceCents;
  if (bundle === null || bundle === undefined) {
    bundle = rules.bundle.mode === 'discount'
      ? snapPrice((stream + recording) * (1 - (rules.bundle.discountPct || 0) / 100), rules.bundle.round)
      : stream + recording;
  }
  return {
    divisionKey: key,
    stream, recording, bundle,
    teamPass: o.teamPassCents ?? rules.teamPass.priceCents,
    tournamentPass: o.tournamentPassCents ?? rules.tournamentPass.priceCents,
    overridden: Boolean(rules.divisionOverrides[key]),
  };
}

/** isoDate fields hold a calendar day, never an instant. */
function dateOnly(v) {
  if (!v) return null;
  const s = String(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

function eventSlugOf(event) {
  return slugify(event.slug || event.name || 'imported-schedule');
}

function shiftIso(iso, minutes, timezone) {
  if (!iso) return null;
  return toIso(new Date(Date.parse(iso) + minutes * 60000), timezone);
}

/* ------------------------------------------------------------------ plan */

/**
 * @param {Array} rows       parse.js rows
 * @param {Array} matches    match.js matchRows()
 * @param {object} event     match.js detectEvent(), possibly edited by staff
 * @param {object} catalog   catalog.js buildCatalog()
 * @param {object} rulesIn
 * @returns {{entities:object, perGame:Array, summary:object, blocked:Array}}
 */
export function planImport(rows, matches, event, catalog, rulesIn = {}, opts = {}) {
  const rules = mergeRules(rulesIn);
  const tz = rules.timezone;
  const orgId = event.orgId || null;
  // canonical.schema.json's sourceSystem enum: a delimited paste is 'csv',
  // anything hand-typed is 'manual'. The real provenance lives in `type`.
  const sys = opts.sourceSystem === 'csv' ? 'csv' : 'manual';
  const srcRef = (type, id) => ({ system: sys, type: `schedule-import:${type}`, id: String(id), url: null });

  // ---- event ----
  const eventRow = {
    org_id: orgId,
    kind: event.kind || 'season',
    name: cleanField(event.name) || 'Imported Schedule',
    slug: slugify(event.slug || event.name || 'imported-schedule'),
    // schema/canonical.schema.json says isoDate — a date, not a timestamp.
    start_date: dateOnly(event.startDate),
    end_date: dateOnly(event.endDate),
    venue: event.venue || null,
    bracket_photo_url: event.bracketPhotoUrl || null,
    season_year: event.seasonYear ?? null,
    _source: srcRef('event', eventSlugOf(event)),
    _confidence: event.confidence ?? 1,
  };
  Object.assign(eventRow, keyFor('events', eventRow));

  // ---- rounds ----
  const roundRows = [];
  const roundIdByLabel = new Map();
  for (const r of event.rounds || []) {
    const row = {
      event_id: eventRow.id, label: r.label,
      day_index: r.day_index ?? null, sort: r.sort ?? roundRows.length,
      round_date: dateOnly(r.round_date),
      _source: srcRef('round', r.label),
      _confidence: 1,
    };
    Object.assign(row, keyFor('event_rounds', row));
    roundRows.push(row);
    roundIdByLabel.set(normalizeRound(r.label), row.id);
  }

  // ---- games ----
  const games = [];
  const perGame = [];
  const blocked = [];
  const squadsInEvent = new Map();

  rows.forEach((row, i) => {
    const m = matches[i];
    const homePick = m?.home?.pick || null;
    const awayPick = m?.away?.pick || null;

    if (!row.isPlayable) {
      blocked.push({ rowIndex: i, reason: `${row.status.toUpperCase()} — nothing to sell.`, soft: true });
      return;
    }
    if (!homePick?.squadId) {
      const unknownHost = /^\s*(tbd|tba|open)\s*$/i.test(row.homeText || '');
      blocked.push({
        rowIndex: i,
        soft: unknownHost,
        reason: unknownHost
          ? `Host is "${row.homeText}" — this slot exists on the bracket but has no team yet. Import it once the matchup is set.`
          : homePick
            ? `${homePick.team.name} has no ${row.division || 'division'} squad yet — create it, then this row imports.`
            : `"${row.homeText || '(blank)'}" has not been matched to a GFN squad — pick one in the grid, or create the team.`,
      });
      return;
    }
    if (!row.dateIso) {
      blocked.push({ rowIndex: i, reason: 'No date — a game cannot be scheduled or sold without one.' });
      return;
    }

    const homeSquad = catalog.squadById.get(homePick.squadId) || homePick.squad;
    const awaySquad = awayPick?.squadId ? (catalog.squadById.get(awayPick.squadId) || awayPick.squad) : null;
    const divisionText = row.division || homeSquad?.divisionLabel || '';
    const p = pricesFor(divisionText, rules);

    // When the sheet gave a real end time, trust it (plus a short cushion for
    // extra innings / overtime). Otherwise fall back to the rule's trail.
    const streamStart = row.hasTime ? shiftIso(row.dateIso, -rules.window.leadMinutes, tz) : null;
    const streamEnd = !row.hasTime ? null
      : row.endIso ? shiftIso(row.endIso, rules.window.postEndMinutes ?? 15, tz)
        : shiftIso(row.dateIso, rules.window.trailMinutes, tz);
    const streamOk = Boolean(rules.stream.enabled && row.hasTime && streamStart && streamEnd);

    const title = `${homeSquad?.displayName || row.homeText} vs ${awaySquad?.displayName || row.awayText || 'TBD'}`;
    const game = {
      event_id: eventRow.id,
      round_id: roundIdByLabel.get(normalizeRound(row.round)) || null,
      home_squad_id: homeSquad.id,
      away_squad_id: awaySquad?.id || null,
      away_name_text: awaySquad ? null : (cleanField(row.awayText) || 'TBD'),
      starts_at: row.dateIso,
      time_is_estimated: !row.hasTime,
      venue: cleanField(row.venue) || homeSquad?.venue || null,
      status: row.status === 'cancelled' ? 'cancelled' : 'scheduled',
      home_score: null,
      away_score: null,
      stream_window_start: streamOk ? streamStart : null,
      stream_window_end: streamOk ? streamEnd : null,
      is_stream_enabled: streamOk,
      is_recording_enabled: Boolean(rules.recording.enabled),
      slug: slugify(`${homeSquad?.displayName || row.homeText}-vs-${awaySquad?.displayName || row.awayText || 'tbd'}-${row.dateKey}`),
      title,
      _source: srcRef('row', row.line),
      _confidence: round3(Math.min(row.confidence, m?.home?.confidence ?? 1, awayPick ? m.away.confidence : 1)),
    };
    Object.assign(game, keyFor('games', game));
    games.push(game);

    for (const s of [homeSquad, awaySquad]) if (s) squadsInEvent.set(s.id, s);

    const products = buildGameProducts(game, p, rules, { title, divisionText, srcRef });
    perGame.push({
      rowIndex: i, game, products, prices: p,
      crew: crewLine(game, row, rules, homeSquad, awaySquad),
    });
  });

  // ---- passes ----
  const eventSquads = [];
  const passProducts = [];
  for (const squad of squadsInEvent.values()) {
    const p = pricesFor(squad.divisionLabel, rules);
    const es = {
      event_id: eventRow.id,
      squad_id: squad.id,
      team_pass_price_cents: eventRow.kind === 'season' && rules.teamPass.enabled ? p.teamPass : null,
      tournament_pass_price_cents: eventRow.kind === 'tournament' && rules.tournamentPass.enabled ? p.tournamentPass : null,
      seed: null,
      _source: srcRef('event_squad', squad.id),
      _confidence: 1,
    };
    Object.assign(es, keyFor('event_squads', es));
    eventSquads.push(es);

    if (eventRow.kind === 'season' && rules.teamPass.enabled) {
      passProducts.push(makeProduct({
        source: srcRef('product', 'team_pass'),
        kind: 'team_pass',
        name: `${squad.displayName} — Team Pass (${eventRow.name})`,
        squad_id: squad.id,
        price_cents: p.teamPass,
        currency: rules.currency,
        active: true,
        note: 'Covers every game this squad plays in this season.',
      }));
    }
    if (eventRow.kind === 'tournament' && rules.tournamentPass.enabled) {
      passProducts.push(makeProduct({
        source: srcRef('product', 'tournament_pass'),
        kind: 'tournament_pass',
        name: `${squad.displayName} — ${eventRow.name} Tournament Pass`,
        squad_id: squad.id,
        event_id: eventRow.id,
        price_cents: p.tournamentPass,
        currency: rules.currency,
        active: true,
        note: "Covers all of this squad's games in this tournament.",
      }));
    }
  }

  const gameProducts = perGame.flatMap(g => g.products);
  const products = [...gameProducts, ...passProducts];

  const summary = {
    rowsIn: rows.length,
    games: games.length,
    blocked: blocked.filter(b => !b.soft).length,
    skipped: blocked.filter(b => b.soft).length,
    squads: squadsInEvent.size,
    products: products.length,
    byKind: countBy(products, p => p.kind),
    grossIfSoldOnce: products.reduce((t, p) => t + (p.price_cents || 0), 0),
    streams: games.filter(g => g.is_stream_enabled).length,
    noWindow: games.filter(g => !g.is_stream_enabled).length,
  };

  return {
    entities: {
      events: [eventRow],
      event_rounds: roundRows,
      event_squads: eventSquads,
      games,
      products,
    },
    event: eventRow,
    perGame,
    blocked,
    rules,
    summary,
  };
}

function normalizeRound(label) {
  return slugify(String(label || '')).replace(/-+/g, '-');
}

function buildGameProducts(game, p, rules, { title, divisionText, srcRef }) {
  const out = [];
  const make = spec => makeProduct({ ...spec, source: srcRef('product', spec.kind) });
  if (rules.stream.enabled && game.is_stream_enabled) {
    out.push(make({
      kind: 'live_stream',
      name: `${title} — Live Stream`,
      game_id: game.id,
      price_cents: p.stream,
      currency: rules.currency,
      on_sale_from: null,
      on_sale_until: game.stream_window_end,
      active: true,
      note: `On sale until ${game.stream_window_end}. Removes itself at window end; the page then points buyers at the recording.`,
    }));
  }
  if (rules.recording.enabled) {
    out.push(make({
      kind: 'recording',
      name: `${title} — Recording`,
      game_id: game.id,
      price_cents: p.recording,
      currency: rules.currency,
      active: false,
      note: 'Created inactive on purpose — it goes on sale when an editor marks the recording delivered (72h SLA).',
    }));
  }
  if (rules.bundle.enabled && rules.stream.enabled && rules.recording.enabled && game.is_stream_enabled) {
    out.push(make({
      kind: 'bundle',
      name: `${title} — Stream + Recording`,
      game_id: game.id,
      price_cents: p.bundle,
      currency: rules.currency,
      on_sale_until: game.stream_window_end,
      active: true,
      note: `Saves ${formatCents(p.stream + p.recording - p.bundle, rules.currency)} versus buying both.`,
    }));
  }
  if (divisionText && p.overridden) {
    for (const o of out) o.note += ` (${canonicalLabel(parseAgeGroup(divisionText)) || divisionText} price override)`;
  }
  return out;
}

function makeProduct({
  kind, name, game_id = null, squad_id = null, event_id = null,
  price_cents, currency = 'USD', on_sale_from = null, on_sale_until = null,
  active = true, note = '', source = null,
}) {
  const row = {
    kind,
    name: cleanField(name),
    slug: slugify(`${kind}-${name}`),
    game_id, squad_id, event_id,
    price_cents: price_cents ?? null,
    currency,
    on_sale_from, on_sale_until,
    active,
    parent_product_id: null,
    sku: null,
    _source: source || { system: 'manual', type: 'schedule-import:rule', id: kind, url: null },
    _confidence: 1,
    _note: note,
  };
  Object.assign(row, keyFor('products', row));
  return row;
}

/** Who is filming what, where, when — a game with no camera is not a product. */
function crewLine(game, row, rules, homeSquad, awaySquad) {
  const call = game.starts_at
    ? new Date(Date.parse(game.starts_at) - rules.crew.callMinutesBefore * 60000).toISOString()
    : null;
  return {
    game_id: game.id,
    date: game.starts_at ? game.starts_at.slice(0, 10) : '',
    start: game.starts_at,
    call_time: call ? toIso(new Date(call), rules.timezone) : null,
    venue: game.venue || '',
    matchup: game.title,
    division: homeSquad?.divisionLabel || row.division || '',
    event_round: row.round || '',
    cameras: rules.crew.cameras,
    crew: cleanField(row.crew) || '',
    stream: game.is_stream_enabled ? 'YES' : 'no',
    notes: [row.status !== 'scheduled' ? row.status.toUpperCase() : '', game.time_is_estimated ? 'TIME UNCONFIRMED' : '']
      .filter(Boolean).join(' · '),
  };
}

function countBy(list, fn) {
  const out = {};
  for (const v of list) {
    const k = fn(v);
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}

/** Human-readable "here is exactly what will be created" list for the preview. */
export function describePlan(plan) {
  const lines = [];
  const { summary, event, rules } = plan;
  lines.push(`${event.kind === 'tournament' ? 'Tournament' : 'Season'}: ${event.name}`);
  lines.push(`${summary.games} game${summary.games === 1 ? '' : 's'} · ${summary.squads} squad${summary.squads === 1 ? '' : 's'} · ${summary.products} products`);
  for (const [kind, n] of Object.entries(summary.byKind)) {
    lines.push(`  ${n} × ${kind.replace(/_/g, ' ')}`);
  }
  if (summary.noWindow) lines.push(`  ${summary.noWindow} game(s) get NO live stream — no confirmed start time.`);
  if (summary.blocked) lines.push(`  ${summary.blocked} row(s) cannot import yet.`);
  lines.push(`Stream window: game time −${rules.window.leadMinutes} min to +${rules.window.trailMinutes} min.`);
  return lines;
}
