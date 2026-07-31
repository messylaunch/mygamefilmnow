/* ============================================================
   export.js — four files, because four different people need this data.

     canonical JSON  the platform (and migration/src/load) — matches
                     migration/schema/canonical.schema.json exactly
     CSV             the coach, in Excel, checking it against their email
     .ics per squad  the parents, in their phone calendar
     crew sheet CSV  the recorder, who has to physically be at the field

   The last one matters more than it sounds: a game with no camera assigned is
   not a product, it is a refund.
   ============================================================ */

import { stringifyCsv, cleanField, slugify, centsToDecimalString, toIso, DEFAULT_TZ } from './gfn.js';

export const BUNDLE_SCHEMA_VERSION = '1.0.0';

/* ------------------------------------------------------------------ JSON */

/**
 * The canonical bundle. Entities are emitted in ENTITY_ORDER so a loader can
 * insert straight down the file without FK trouble.
 */
export function toCanonicalBundle(plan, { catalog, sourceSystem = 'manual', generatedAt = new Date(), timezone = DEFAULT_TZ, newTeams = [], newSquads = [], organizations = [] } = {}) {
  const entities = {};
  const put = (name, rows) => { if (rows && rows.length) entities[name] = rows; };

  put('organizations', organizations);
  put('teams', newTeams);
  put('squads', newSquads);
  put('events', plan.entities.events);
  put('event_squads', plan.entities.event_squads);
  put('event_rounds', plan.entities.event_rounds);
  put('games', plan.entities.games);
  put('products', plan.entities.products);

  const counts = Object.fromEntries(Object.entries(entities).map(([k, v]) => [k, v.length]));

  return {
    meta: {
      schemaVersion: BUNDLE_SCHEMA_VERSION,
      generatedAt: toIso(generatedAt, timezone),
      source: { system: sourceSystem === 'csv' ? 'csv' : 'manual', extractedAt: toIso(generatedAt, timezone) },
      timezone,
      currency: plan.rules.currency,
      dryRun: true,
      counts,
      pipelineVersion: 'schedule-import/1.0.0',
    },
    entities,
    issues: (plan.blocked || []).map(b => ({
      id: `schedule-import:row:${b.rowIndex}`,
      severity: b.soft ? 'info' : 'blocker',
      area: 'schedule-import:plan',
      source_ref: `row:${b.rowIndex + 1}`,
      message: b.reason,
      resolved: false,
    })),
  };
}

/* ------------------------------------------------------------------ CSV */

const GAME_COLUMNS = [
  'date', 'time', 'event', 'round', 'division', 'home', 'away', 'venue',
  'stream', 'stream_window_start', 'stream_window_end', 'stream_price',
  'recording_price', 'bundle_price', 'status', 'confidence', 'game_id', 'source_line',
];

/** The Schedule-Grid-shaped CSV: one row per game, the columns admin.html shows. */
export function toGamesCsv(plan, rows, catalog, { timezone = DEFAULT_TZ } = {}) {
  const currency = plan.rules.currency;
  const out = plan.perGame.map(({ game, products, rowIndex }) => {
    const row = rows[rowIndex];
    const home = catalog.squadById.get(game.home_squad_id);
    const away = game.away_squad_id ? catalog.squadById.get(game.away_squad_id) : null;
    const price = kind => {
      const p = products.find(x => x.kind === kind);
      return p ? centsToDecimalString(p.price_cents, currency) : '';
    };
    return {
      date: game.starts_at ? game.starts_at.slice(0, 10) : '',
      time: game.time_is_estimated ? '' : localClock(game.starts_at, timezone),
      event: plan.event.name,
      round: row?.round || '',
      division: home?.divisionLabel || row?.division || '',
      home: home?.displayName || row?.homeText || '',
      away: away?.displayName || game.away_name_text || '',
      venue: game.venue || '',
      stream: game.is_stream_enabled ? 'yes' : 'no',
      stream_window_start: game.stream_window_start ? localClock(game.stream_window_start, timezone) : '',
      stream_window_end: game.stream_window_end ? localClock(game.stream_window_end, timezone) : '',
      stream_price: price('live_stream'),
      recording_price: price('recording'),
      bundle_price: price('bundle'),
      status: game.status,
      confidence: game._confidence,
      game_id: game.id,
      source_line: row?.line ?? '',
    };
  });
  return stringifyCsv(out, { columns: GAME_COLUMNS, bom: true });
}

const PRODUCT_COLUMNS = ['kind', 'name', 'price', 'currency', 'active', 'on_sale_until', 'game_id', 'squad_id', 'event_id', 'product_id', 'note'];

export function toProductsCsv(plan) {
  const rows = plan.entities.products.map(p => ({
    kind: p.kind,
    name: p.name,
    price: centsToDecimalString(p.price_cents, p.currency),
    currency: p.currency,
    active: p.active ? 'yes' : 'no',
    on_sale_until: p.on_sale_until || '',
    game_id: p.game_id || '',
    squad_id: p.squad_id || '',
    event_id: p.event_id || '',
    product_id: p.id,
    note: p._note || '',
  }));
  return stringifyCsv(rows, { columns: PRODUCT_COLUMNS, bom: true });
}

const CREW_COLUMNS = ['date', 'call_time', 'game_time', 'venue', 'matchup', 'division', 'event_round', 'cameras', 'crew', 'stream', 'notes', 'game_id'];

/** Who is filming what, where, when. Sorted by day then venue then time. */
export function toCrewCsv(plan, { timezone = DEFAULT_TZ } = {}) {
  const rows = plan.perGame
    .slice()
    // Sort on the instant, never on the printed clock — "10:45 AM" sorts
    // before "1:15 PM" as a string, which puts the day in the wrong order.
    .sort((a, b) => String(a.crew.start).localeCompare(String(b.crew.start))
      || String(a.crew.venue).localeCompare(String(b.crew.venue)))
    .map(g => ({
      date: g.crew.date,
      call_time: g.crew.call_time ? localClock(g.crew.call_time, timezone) : '',
      game_time: g.crew.start ? localClock(g.crew.start, timezone) : '',
      venue: g.crew.venue,
      matchup: g.crew.matchup,
      division: g.crew.division,
      event_round: g.crew.event_round,
      cameras: g.crew.cameras,
      crew: g.crew.crew || '— UNASSIGNED —',
      stream: g.crew.stream,
      notes: g.crew.notes,
      game_id: g.crew.game_id,
    }));
  return stringifyCsv(rows, { columns: CREW_COLUMNS, bom: true });
}

function localClock(iso, timezone) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(iso));
}

/* ------------------------------------------------------------------ ICS */

const ICS_PRODID = '-//GameFilmNow//Schedule Import 1.0//EN';

function icsEscape(s) {
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** RFC 5545 wants lines ≤75 octets, continued with a leading space. */
function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let cur = '';
  let len = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (len + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; len = 0; }
    cur += ch;
    len += n;
  }
  if (cur) out.push(cur);
  return out.map((l, i) => (i ? ` ${l}` : l)).join('\r\n');
}

function icsStamp(iso) {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/**
 * One calendar per squad — a parent subscribes to their kid's team, not to
 * the whole league.
 * @returns {Array<{squadId, name, filename, ics}>}
 */
export function toIcsPerSquad(plan, catalog, { timezone = DEFAULT_TZ, now = new Date(), defaultDurationMin = 120 } = {}) {
  const bySquad = new Map();
  for (const { game } of plan.perGame) {
    for (const id of [game.home_squad_id, game.away_squad_id]) {
      if (!id) continue;
      if (!bySquad.has(id)) bySquad.set(id, []);
      bySquad.get(id).push(game);
    }
  }

  const files = [];
  for (const [squadId, games] of bySquad) {
    const squad = catalog.squadById.get(squadId);
    const name = squad?.displayName || 'GFN Squad';
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:${ICS_PRODID}`, 'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      fold(`X-WR-CALNAME:${icsEscape(`${name} — ${plan.event.name}`)}`),
      `X-WR-TIMEZONE:${timezone}`,
    ];
    games.sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
    for (const g of games) {
      if (!g.starts_at) continue;
      const end = g.stream_window_end
        || new Date(Date.parse(g.starts_at) + defaultDurationMin * 60000).toISOString();
      const desc = [
        g.is_stream_enabled ? 'Live stream available on GameFilmNow.' : 'Recording available on GameFilmNow after the game.',
        g.time_is_estimated ? 'START TIME NOT CONFIRMED — check with the coach.' : '',
        `Event: ${plan.event.name}`,
      ].filter(Boolean).join('\\n');
      lines.push(
        'BEGIN:VEVENT',
        fold(`UID:${g.id}@mygamefilmnow.com`),
        `DTSTAMP:${icsStamp(now.toISOString())}`,
        `DTSTART:${icsStamp(g.starts_at)}`,
        `DTEND:${icsStamp(end)}`,
        fold(`SUMMARY:${icsEscape(g.title)}`),
        fold(`LOCATION:${icsEscape(g.venue || '')}`),
        fold(`DESCRIPTION:${desc}`),
        `STATUS:${g.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`,
        'TRANSP:OPAQUE',
        'END:VEVENT',
      );
    }
    lines.push('END:VCALENDAR');
    files.push({
      squadId, name,
      filename: `${slugify(name)}.ics`,
      ics: lines.join('\r\n') + '\r\n',
    });
  }
  return files;
}

/* ------------------------------------------------------------------ pack */

/** Everything, named, ready to hand to a download loop or write to disk. */
export function buildExportSet(plan, rows, catalog, opts = {}) {
  const stamp = (opts.now || new Date()).toISOString().slice(0, 10);
  const base = slugify(plan.event.name || 'schedule') || 'schedule';
  const files = [
    { name: `${base}-${stamp}.canonical.json`, type: 'application/json', body: JSON.stringify(toCanonicalBundle(plan, { catalog, ...opts }), null, 2) },
    { name: `${base}-${stamp}-games.csv`, type: 'text/csv', body: toGamesCsv(plan, rows, catalog, opts) },
    { name: `${base}-${stamp}-products.csv`, type: 'text/csv', body: toProductsCsv(plan) },
    { name: `${base}-${stamp}-crew-sheet.csv`, type: 'text/csv', body: toCrewCsv(plan, opts) },
  ];
  for (const f of toIcsPerSquad(plan, catalog, opts)) {
    files.push({ name: `${base}-${f.filename}`, type: 'text/calendar', body: f.ics });
  }
  return files;
}

export { cleanField };
