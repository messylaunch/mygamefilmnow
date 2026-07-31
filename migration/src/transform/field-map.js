/* ============================================================
   transform/field-map.js — the adaptive meta-key mapper.

   Nothing downstream hard-codes `jet_division` or `team_city`. This
   module reads the site fingerprint's meta-key census (or, failing
   that, the raw records themselves) and works out which of THIS site's
   meta keys hold which canonical fact, using four rules in order:

     1. the owner's overrides in out/field-map.json      (always wins)
     2. ACF companion resolution                         (structural)
     3. a built-in synonym table                         (name-based)
     4. value-shape inference                            (content-based)

   Rule 2 matters more than it looks. ACF stores `team_city = Lakeland`
   plus a hidden `_team_city = field_5f3a1b2c3d4e5`. The `_` key carries
   NO DATA — reading it as the city gives every Lakeland team the city
   "field_5f3a1b2c3d4e5". It is also the pointer that lets a value
   stored under the raw key `field_5f3a1b2c3d4e5` be resolved back to
   `team_city`, which is how ACF repeaters and some importers write.

   The map is written to out/field-map.json on the first run. The owner
   edits the `overrides` block by hand, re-runs, and his answer sticks —
   the `auto` block is regenerated every time, `overrides` never is.
   ============================================================ */

import { readJson, writeJson, exists } from '../lib/fsx.js';
import { addIssue, asArray, logOf, nowIso } from './_common.js';

export const FIELD_MAP_VERSION = 1;

/* ------------------------------------------------------------------ the fields */

/**
 * Every canonical fact the transform stage knows how to read out of meta.
 * `synonyms` are matched against the NORMALIZED key (see normalizeKey).
 * `patterns` are regexes over the normalized key, tried after synonyms.
 * `shapes` are value-shape guesses that support this field when the key name
 * also carries the right hint word (`hints`).
 */
export const FIELD_SPECS = Object.freeze({
  // ---- team -------------------------------------------------------------
  'team.city': { synonyms: ['team_city', 'city', 'town', 'hometown', 'team_town', 'location_city'], label: 'team city' },
  'team.state': { synonyms: ['team_state', 'state', 'province', 'team_st', 'location_state'], label: 'team state' },
  'team.division': {
    synonyms: ['team_division', 'division', 'age_group', 'agegroup', 'age', 'age_division', 'squad', 'level', 'team_level', 'grade', 'grade_level', 'bracket'],
    shapes: ['division'], label: 'division / age group',
  },
  'team.program_type': { synonyms: ['program_type', 'program', 'org_type', 'team_type', 'affiliation', 'organization_type'], label: 'program type' },
  'team.league': { synonyms: ['league', 'league_name', 'organization', 'org', 'org_name', 'association', 'club', 'conference'], label: 'league / organization' },
  'team.venue': { synonyms: ['home_venue', 'venue', 'home_field', 'field', 'park', 'stadium', 'home_park'], label: 'home venue' },
  'team.color_primary': { synonyms: ['team_color_1', 'team_color', 'color_primary', 'primary_color', 'color1', 'colour_primary'], shapes: ['color_hex'], hints: ['color', 'colour'], label: 'primary colour' },
  'team.color_secondary': { synonyms: ['team_color_2', 'color_secondary', 'secondary_color', 'color2', 'colour_secondary'], label: 'secondary colour' },
  'team.abbr': { synonyms: ['abbr', 'abbreviation', 'short_name', 'team_abbr', 'initials', 'code'], label: 'abbreviation' },
  'team.logo': { synonyms: ['logo', 'team_logo', 'logo_url', 'crest', 'badge'], shapes: ['image_url'], hints: ['logo', 'crest', 'badge'], label: 'logo' },
  'team.sport': { synonyms: ['sport', 'team_sport', 'activity'], label: 'sport' },
  'team.gender': { synonyms: ['gender', 'team_gender', 'boys_girls'], label: 'gender' },
  'team.coach_name': { synonyms: ['coach_name', 'coach', 'head_coach', 'manager', 'coach_full_name'], label: 'coach name' },
  'team.coach_email': { synonyms: ['coach_email', 'contact_email', 'manager_email'], shapes: ['email'], hints: ['coach', 'manager', 'contact'], label: 'coach email' },
  'team.roster': { synonyms: ['roster', 'players', 'player_names', 'lineup'], label: 'roster' },
  'team.mailing_list': { synonyms: ['mailing_list', 'subscribers', 'followers', 'team_emails', 'notify_list'], label: 'team mailing list' },
  'team.season_year': { synonyms: ['season', 'season_year', 'year'], label: 'season year' },

  // ---- game -------------------------------------------------------------
  'game.date': {
    synonyms: ['game_date', 'game_datetime', 'date', 'event_date', 'match_date', 'start_date', 'start_time', 'game_start', 'kickoff', 'first_pitch', 'datetime'],
    shapes: ['datetime', 'date', 'date_us', 'unix_timestamp'], hints: ['date', 'time', 'start', 'kickoff', 'pitch'], label: 'game date/time',
  },
  'game.time': { synonyms: ['game_time', 'time', 'start_time_of_day'], shapes: ['time_of_day'], hints: ['time'], label: 'game time of day' },
  'game.home_team': {
    synonyms: ['home_team', 'home_team_id', 'home', 'home_squad', 'team_home', 'home_team_ref'],
    hints: ['home'], shapes: ['post_id_reference'], label: 'home team',
  },
  'game.away_team': {
    synonyms: ['away_team', 'away_team_id', 'away', 'away_squad', 'team_away', 'visitor', 'visiting_team', 'opponent_id'],
    hints: ['away', 'visitor', 'opponent'], shapes: ['post_id_reference'], label: 'away team',
  },
  'game.away_text': { synonyms: ['away_team_text', 'opponent', 'opponent_name', 'away_name', 'non_gfn_opponent'], label: 'away opponent (free text)' },
  'game.home_score': { synonyms: ['home_score', 'score_home', 'home_runs', 'home_points'], hints: ['home'], shapes: ['score'], label: 'home score' },
  'game.away_score': { synonyms: ['away_score', 'score_away', 'away_runs', 'away_points', 'visitor_score'], hints: ['away', 'visitor'], shapes: ['score'], label: 'away score' },
  'game.score_text': { synonyms: ['score', 'final_score', 'result', 'final'], label: 'score (free text)' },
  'game.venue': { synonyms: ['venue', 'game_venue', 'field', 'location', 'site', 'park'], label: 'venue' },
  'game.status': { synonyms: ['game_status', 'status', 'state', 'game_state'], label: 'game status' },
  'game.video': {
    synonyms: ['game_youtube', 'youtube_url', 'youtube', 'yt_link', 'yt_url', 'video_url', 'video', 'film_url', 'stream_url', 'game_video', 'vimeo_url', 'recording_url', 'embed_url', 'media_url'],
    shapes: ['youtube_url', 'vimeo_url', 'video_url'], label: 'video link',
  },
  'game.thumbnail': { synonyms: ['thumbnail', 'thumb', 'poster', 'cover_image', 'game_thumbnail'], shapes: ['image_url'], hints: ['thumb', 'poster', 'cover'], label: 'thumbnail' },
  'game.duration': { synonyms: ['duration', 'video_length', 'length', 'runtime'], label: 'video duration' },
  'game.stream_start': { synonyms: ['stream_start', 'live_start', 'stream_window_start', 'broadcast_start'], hints: ['stream', 'live', 'broadcast'], label: 'stream window start' },
  'game.stream_end': { synonyms: ['stream_end', 'live_end', 'stream_window_end', 'broadcast_end'], hints: ['stream', 'live', 'broadcast'], label: 'stream window end' },
  'game.stream_price': { synonyms: ['stream_price', 'live_price', 'livestream_price'], shapes: ['price'], hints: ['stream', 'live'], label: 'live stream price' },
  'game.recording_price': { synonyms: ['recording_price', 'replay_price', 'vod_price'], shapes: ['price'], hints: ['record', 'replay', 'vod'], label: 'recording price' },
  'game.bundle_price': { synonyms: ['bundle_price', 'combo_price'], shapes: ['price'], hints: ['bundle', 'combo'], label: 'bundle price' },
  'game.round_label': { synonyms: ['round_label', 'round', 'round_name', 'day_label', 'bracket_round'], label: 'tournament round' },
  'game.event_ref': { synonyms: ['tournament_id', 'tournament', 'event_id', 'event', 'season_id', 'tournament_ref'], label: 'event / tournament reference' },
  'game.league': { synonyms: ['league', 'league_name', 'league_id'], label: 'league on the game' },
  'game.division': { synonyms: ['division', 'age_group', 'game_division'], label: 'division on the game' },
  'game.is_cancelled': { synonyms: ['cancelled', 'canceled', 'is_cancelled', 'postponed'], label: 'cancelled flag' },

  // ---- event ------------------------------------------------------------
  'event.dates': { synonyms: ['tournament_dates', 'event_dates', 'dates', 'date_range', 'season_dates'], shapes: ['date_range'], label: 'event date range' },
  'event.start_date': { synonyms: ['tournament_start', 'event_start', 'start_date', 'season_start'], label: 'event start' },
  'event.end_date': { synonyms: ['tournament_end', 'event_end', 'end_date', 'season_end'], label: 'event end' },
  'event.venue': { synonyms: ['tournament_venue', 'event_venue', 'venue', 'complex', 'host_site'], label: 'event venue' },
  'event.rounds': { synonyms: ['rounds', 'round_list', 'schedule', 'days', 'tournament_rounds'], label: 'rounds' },
  'event.bracket_photo': { synonyms: ['bracket_photo', 'bracket', 'bracket_image', 'bracket_url'], shapes: ['image_url'], hints: ['bracket'], label: 'bracket photo' },
  'event.tournament_pass_price': { synonyms: ['tournament_pass_price', 'tourney_pass_price', 'event_pass_price'], shapes: ['price'], hints: ['tournament', 'tourney'], label: 'tournament pass price' },
  'event.team_pass_price': { synonyms: ['team_pass_price', 'season_pass_price'], shapes: ['price'], hints: ['team_pass', 'season_pass'], label: 'team pass price' },
  'event.kind': { synonyms: ['event_type', 'event_kind', 'type'], label: 'event kind' },

  // ---- product ----------------------------------------------------------
  'product.game_ref': { synonyms: ['game_id', 'gfn_game_id', 'linked_game', 'game', 'game_ref', 'related_game'], shapes: ['post_id_reference'], hints: ['game'], label: 'linked game' },
  'product.squad_ref': { synonyms: ['squad_id', 'team_id', 'linked_team', 'gfn_squad_id'], label: 'linked squad' },
  'product.event_ref': { synonyms: ['event_id', 'tournament_id', 'gfn_event_id'], label: 'linked event' },

  // ---- user -------------------------------------------------------------
  'user.phone': { synonyms: ['billing_phone', 'phone', 'mobile', 'cell', 'phone_number', 'telephone', 'sms_number'], shapes: ['phone'], hints: ['phone', 'mobile', 'cell', 'tel'], label: 'phone' },
  'user.city': { synonyms: ['billing_city', 'city'], label: 'user city' },
  'user.state': { synonyms: ['billing_state', 'state'], label: 'user state' },
  'user.parent_email': { synonyms: ['parent_email', 'gfn_parent_email', 'guardian_email', 'parent_contact'], shapes: ['email'], hints: ['parent', 'guardian'], label: 'parent email' },
  'user.jersey': { synonyms: ['jersey', 'gfn_jersey', 'jersey_number', 'number', 'uniform_number'], hints: ['jersey', 'uniform'], label: 'jersey number' },
  'user.position': { synonyms: ['position', 'player_position', 'pos'], label: 'position' },
  'user.team_refs': { synonyms: ['team_ids', 'gfn_team_ids', 'teams', 'coach_teams', 'my_teams'], shapes: ['post_id_list'], hints: ['team'], label: 'team references' },
  'user.marketing_opt_in': { synonyms: ['marketing_opt_in', 'gfn_marketing_opt_in', 'email_opt_in', 'newsletter', 'subscribed', 'mailing_opt_in'], hints: ['opt_in', 'newsletter', 'subscribe', 'marketing'], label: 'marketing consent' },
  'user.sms_opt_in': { synonyms: ['sms_opt_in', 'text_opt_in', 'sms_consent', 'text_alerts'], hints: ['sms', 'text'], label: 'SMS consent' },
  'user.birthdate': { synonyms: ['birthdate', 'birth_date', 'dob', 'date_of_birth'], hints: ['birth', 'dob'], label: 'date of birth' },
  'user.age': { synonyms: ['age', 'player_age'], label: 'age' },
  'user.grad_year': { synonyms: ['grad_year', 'graduation_year', 'class_of'], label: 'graduation year' },
  'user.is_minor': { synonyms: ['is_minor', 'minor', 'is_child', 'youth'], label: 'minor flag' },
});

export const FIELD_NAMES = Object.freeze(Object.keys(FIELD_SPECS));

/**
 * Keys handled explicitly elsewhere. They are neither mapped nor reported as
 * unmapped — otherwise every WooCommerce install fills the review list with
 * `_price` and `_edit_lock`.
 */
const HANDLED_ELSEWHERE = [
  /^_?(edit_lock|edit_last|wp_page_template|thumbnail_id|wp_old_slug|wp_old_date|pingme|encloseme|menu_item_)/i,
  /^_(price|regular_price|sale_price|sale_price_dates_|sku|virtual|downloadable|stock|manage_stock|backorders|sold_individually|weight|length|width|height|tax_status|tax_class|purchase_note|default_attributes|product_attributes|product_image_gallery|children|upsell_ids|crosssell_ids|visibility|featured|wc_|children)/i,
  /^total_sales$/i,
  /^_(customer_user|order_|billing_|shipping_|payment_method|transaction_id|created_via|cart_|refund_|recorded_|download_|new_order_email_sent|paid_date|date_paid|date_completed|completed_date|prices_include_tax|order_stock_reduced|order_version|order_currency|order_key)/i,
  /^attribute_/i,
  /^(first_name|last_name|nickname|description|rich_editing|comment_shortcuts|admin_color|use_ssl|show_admin_bar_front|locale|syntax_highlighting|wp_capabilities|wp_user_level|wp_dashboard_quick_press_last_post_id)$/i,
  // Billing fields the user builder reads straight off the record. Phone, city
  // and state are NOT here — those are mapped, because sites rename them.
  /^billing_(email|first_name|last_name|company|address_1|address_2|postcode|country)$/i,
  /^_yoast|^_aioseo|^rank_math|^_elementor|^_et_|^_wpb_|^_oembed_time_/i,
];

/* ------------------------------------------------------------------ keys */

const PREFIXES = /^(jet|jetengine|acf|wpcf|pods|mb|metabox|gfn|custom|the|my|fw|cmb2?|rw)[-_]/;

/**
 * Comparison form of a meta key. Leading underscores, plugin prefixes and
 * punctuation all disappear so `_jet_team_city`, `jet_team_city` and
 * `Team City` all normalize to `team_city`.
 */
export function normalizeKey(key) {
  let k = String(key ?? '').trim().toLowerCase();
  k = k.replace(/^_+/, '');
  k = k.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const stripped = k.replace(PREFIXES, '');
  return stripped || k;
}

/** Both the stripped and unstripped forms — a site really can use `gfn_game_id`. */
function keyForms(key) {
  const raw = String(key ?? '').trim().toLowerCase().replace(/^_+/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const norm = normalizeKey(key);
  return raw === norm ? [norm] : [norm, raw];
}

const ACF_KEY_RE = /^field_[0-9a-z]{6,}$/i;

/* ------------------------------------------------------------------ value shapes */

const SHAPE_TESTS = [
  ['acf_field_key', v => ACF_KEY_RE.test(v)],
  ['php_serialized', v => /^[aOsibdN]:[-0-9]/.test(v)],
  ['json', v => /^[[{]/.test(v.trim()) && isJson(v)],
  ['youtube_url', v => /(?:youtube\.com|youtu\.be)\//i.test(v)],
  ['vimeo_url', v => /vimeo\.com\//i.test(v)],
  ['video_url', v => /\.(mp4|m3u8|mov|webm|mkv|avi)(\?|#|$)/i.test(v)],
  ['image_url', v => /\.(jpe?g|png|gif|webp|avif|svg)(\?|#|$)/i.test(v)],
  ['url', v => /^https?:\/\//i.test(v)],
  ['email', v => /^[^@\s]+@[^@\s.]+\.[a-z]{2,}$/i.test(v)],
  ['color_hex', v => /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v)],
  ['datetime', v => /^\d{4}-\d{2}-\d{2}[T ]\d{1,2}:\d{2}/.test(v)],
  ['date', v => /^\d{4}-\d{2}-\d{2}$/.test(v)],
  ['date_us', v => /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(v)],
  ['date_range', v => /[-–—]|\bto\b/i.test(v) && /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(v)],
  ['time_of_day', v => /^\d{1,2}:\d{2}\s*(am|pm)?$/i.test(v)],
  ['unix_timestamp', v => /^\d{9,11}$/.test(v)],
  ['price', v => /^\$?\s*-?[\d,]+(\.\d{1,2})?$/.test(v) && /[.,]/.test(v)],
  ['phone', v => v.replace(/\D/g, '').length >= 10 && /^[+()\d\s.-]+$/.test(v)],
  ['division', v => /^\s*(\d{1,2}\s*[-\s]?u|u\s*\d{1,2}|\d{1,2}\s*(and|&)\s*under|varsity|jv|junior varsity|majors|minors|coach[- ]pitch|t-?ball|senior league|junior league|\d{1,2}(st|nd|rd|th)\s+grade)\s*$/i.test(v)],
  ['post_id_list', v => /^\s*\d+(\s*,\s*\d+)+\s*$/.test(v)],
  ['post_id_reference', v => /^\d{1,9}$/.test(v)],
  ['boolean', v => /^(0|1|yes|no|true|false|on|off)$/i.test(v)],
  ['html', v => /<\/?(p|div|br|span|img|a|h[1-6]|iframe)\b/i.test(v)],
];

function isJson(v) { try { JSON.parse(v); return true; } catch { return false; } }

/**
 * Best guess at what a set of sample values IS. Deliberately the same
 * vocabulary the extract probe uses, so a fingerprint's `guess` and a locally
 * inferred guess are interchangeable.
 */
export function inferShape(values) {
  const vals = asArray(values)
    .map(v => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)))
    .filter(v => v !== '');
  if (!vals.length) return { shape: 'empty', confidence: 0.4 };
  for (const [shape, test] of SHAPE_TESTS) {
    const hits = vals.filter(v => { try { return test(v); } catch { return false; } }).length;
    if (hits / vals.length >= 0.6) return { shape, confidence: Number((hits / vals.length).toFixed(2)) };
  }
  return { shape: vals.every(v => v.length <= 80) ? 'short_text' : 'text', confidence: 0.5 };
}

/* ------------------------------------------------------------------ census */

/**
 * Normalize whatever census we can get hold of into
 *   Map<key, {key, count, examples[], shape, hiddenFromRest, types:Set}>
 */
export function censusFrom({ fingerprint, samples } = {}) {
  const census = new Map();
  const touch = (key, type) => {
    let e = census.get(key);
    if (!e) census.set(key, (e = { key, count: 0, examples: [], shape: null, shapeConfidence: 0, hiddenFromRest: key.startsWith('_'), types: new Set() }));
    if (type) e.types.add(type);
    return e;
  };

  for (const [type, bucket] of Object.entries(fingerprint?.metaCensus?.byType || {})) {
    for (const k of bucket.keys || []) {
      const e = touch(k.key, type);
      e.count += k.count || 0;
      for (const x of k.examples || []) if (e.examples.length < 8) e.examples.push(x);
      if (k.guess && (k.guessConfidence ?? 0) > e.shapeConfidence) {
        e.shape = k.guess; e.shapeConfidence = k.guessConfidence ?? 0.5;
      }
      if (k.hiddenFromRest) e.hiddenFromRest = true;
    }
  }

  for (const s of samples || []) {
    for (const [k, v] of Object.entries(s.meta || {})) {
      const e = touch(k, s.type);
      e.count++;
      for (const one of asArray(v)) {
        const str = one === null || one === undefined ? '' : typeof one === 'object' ? JSON.stringify(one) : String(one);
        if (str && e.examples.length < 8 && !e.examples.includes(str)) e.examples.push(str.slice(0, 160));
      }
    }
  }

  for (const e of census.values()) {
    if (!e.shape) {
      const g = inferShape(e.examples);
      e.shape = g.shape; e.shapeConfidence = g.confidence;
    }
    e.types = [...e.types];
  }
  return census;
}

/* ------------------------------------------------------------------ build */

/**
 * @typedef {object} FieldMap
 * @property {Map<string,{field:string, confidence:number, why:string}>} byKey
 * @property {Map<string,string[]>} byField             field -> keys, best first
 * @property {Map<string,string>}   acfFieldKeys        'field_5f3a…' -> 'team_city'
 * @property {Set<string>}          ignore              keys that carry no data
 * @property {object}               doc                 what gets written to out/
 * @property {string[]}             unmapped
 */

/**
 * @param {object} ctx
 * @param {{fingerprint?:object, samples?:Array<{type:string, meta:object}>, path?:string, write?:boolean}} [opts]
 * @returns {Promise<FieldMap>}
 */
export async function buildFieldMap(ctx, opts = {}) {
  const log = logOf(ctx, 'transform:field-map');
  const path = opts.path || (ctx?.out?.root ? ctx.out.root('field-map.json') : null);
  const census = censusFrom(opts);

  const existing = path && await exists(path) ? await readJson(path, {}) : {};
  const overrides = normalizeOverrides(existing.overrides);

  const byKey = new Map();
  const acfFieldKeys = new Map();
  const ignore = new Set();
  const auto = {};
  const unmapped = [];

  // ---- rule 2 (structural): ACF companions ------------------------------
  for (const e of census.values()) {
    if (!e.key.startsWith('_')) continue;
    const looksAcf = e.shape === 'acf_field_key' || e.examples.some(v => ACF_KEY_RE.test(String(v)));
    if (!looksAcf) continue;
    const owner = e.key.slice(1);
    ignore.add(e.key);
    for (const v of e.examples) if (ACF_KEY_RE.test(String(v))) acfFieldKeys.set(String(v).toLowerCase(), owner);
    auto[e.key] = { field: null, confidence: 1, why: `ACF field-key companion for "${owner}" — carries no data` };
  }

  // ---- rules 3 + 4 -------------------------------------------------------
  const synonymIndex = buildSynonymIndex();

  for (const e of census.values()) {
    if (ignore.has(e.key)) continue;
    if (overrides[e.key] !== undefined) continue;            // rule 1, applied below
    if (HANDLED_ELSEWHERE.some(re => re.test(e.key))) continue;

    const decided = decideField(e, synonymIndex);
    if (decided) {
      byKey.set(e.key, decided);
      auto[e.key] = decided;
    } else if (e.shape !== 'empty' && e.shape !== 'php_serialized') {
      unmapped.push(e.key);
    }
  }

  // ---- rule 1: the owner's file wins ------------------------------------
  for (const [key, field] of Object.entries(overrides)) {
    if (field === 'ignore' || field === null) { ignore.add(key); byKey.delete(key); continue; }
    if (!FIELD_SPECS[field]) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:field-map', source_ref: `out/field-map.json#${key}`,
        message: `field-map.json maps "${key}" to "${field}", which is not a field this migration knows.`,
        suggested_fix: `Use one of: ${FIELD_NAMES.join(', ')} — or "ignore" to drop the key.`,
      });
      continue;
    }
    byKey.set(key, { field, confidence: 1, why: 'set by hand in out/field-map.json' });
  }

  const byField = new Map();
  for (const [key, v] of byKey) {
    if (!v.field) continue;
    if (!byField.has(v.field)) byField.set(v.field, []);
    byField.get(v.field).push(key);
  }
  for (const [field, keys] of byField) {
    keys.sort((a, b) => (byKey.get(b).confidence - byKey.get(a).confidence)
      || Number(a.startsWith('_')) - Number(b.startsWith('_'))
      || a.localeCompare(b));
    byField.set(field, keys);
  }

  const doc = {
    '//': 'Which of THIS site\'s meta keys hold which canonical GFN fact. Regenerated every run EXCEPT the "overrides" block, which is yours: add `"<meta_key>": "<canonical.field>"` (or "ignore") and re-run. Your answers always win.',
    version: FIELD_MAP_VERSION,
    generatedAt: nowIso(ctx),
    knownFields: Object.fromEntries(Object.entries(FIELD_SPECS).map(([k, v]) => [k, v.label])),
    overrides,
    auto: Object.fromEntries(Object.entries(auto).sort((a, b) => a[0].localeCompare(b[0]))),
    acfFieldKeys: Object.fromEntries([...acfFieldKeys]),
    unmapped: unmapped.sort().map(k => ({
      key: k,
      seenOn: census.get(k)?.types ?? [],
      looksLike: census.get(k)?.shape ?? 'unknown',
      example: census.get(k)?.examples?.[0] ?? null,
    })),
  };

  if (path && opts.write !== false) await writeJson(path, doc);

  if (unmapped.length) {
    addIssue(ctx, {
      severity: 'info', area: 'transform:field-map', source_ref: 'out/field-map.json',
      message: `${unmapped.length} meta key(s) on this site were not recognised and are being ignored.`,
      suggested_fix: 'Open out/field-map.json, look at "unmapped", and move anything that matters into "overrides". Then re-run — nothing is lost, it just is not migrated yet.',
      context: { keys: unmapped.slice(0, 40) },
    });
  }
  log.info(`field map: ${byKey.size} key(s) mapped, ${acfFieldKeys.size} ACF field key(s), ${unmapped.length} unmapped`);

  return { byKey, byField, acfFieldKeys, ignore, doc, unmapped, census, path };
}

function normalizeOverrides(raw) {
  const out = {};
  for (const [k, v] of Object.entries(raw || {})) {
    if (!k || k.startsWith('//')) continue;
    out[k] = v === null ? 'ignore' : String(v);
  }
  return out;
}

function buildSynonymIndex() {
  const index = new Map();
  for (const [field, spec] of Object.entries(FIELD_SPECS)) {
    for (const syn of spec.synonyms || []) {
      const n = normalizeKey(syn);
      if (!index.has(n)) index.set(n, []);
      index.get(n).push(field);
    }
  }
  return index;
}

/** Synonym first (name evidence), then shape + hint (content evidence). */
function decideField(entry, synonymIndex) {
  for (const form of keyForms(entry.key)) {
    const hit = synonymIndex.get(form);
    if (hit?.length) {
      const field = pickSynonym(hit, entry);
      return { field, confidence: hit.length === 1 ? 1 : 0.9, why: `key "${entry.key}" is a known synonym for ${field}` };
    }
  }

  const norm = normalizeKey(entry.key);
  for (const [field, spec] of Object.entries(FIELD_SPECS)) {
    if (!spec.shapes?.includes(entry.shape)) continue;
    const hints = spec.hints || spec.synonyms || [];
    if (!hints.some(h => norm.includes(normalizeKey(h)))) continue;
    return {
      field,
      confidence: Math.min(0.8, 0.5 + (entry.shapeConfidence || 0.5) * 0.3),
      why: `values look like ${entry.shape} and the key name mentions ${field.split('.')[1]}`,
    };
  }

  // Shape alone, for the classes where the shape IS the meaning.
  const SHAPE_ONLY = { youtube_url: 'game.video', vimeo_url: 'game.video', date_range: 'event.dates' };
  if (SHAPE_ONLY[entry.shape]) {
    return { field: SHAPE_ONLY[entry.shape], confidence: 0.75, why: `every sampled value is a ${entry.shape}` };
  }
  return null;
}

/** Disambiguate a key that is a synonym for several fields (`division`, `venue`). */
function pickSynonym(fields, entry) {
  const types = (entry.types || []).join(' ').toLowerCase();
  const prefer = types.includes('game') ? 'game.' : types.includes('tournament') || types.includes('event') ? 'event.'
    : types.includes('team') ? 'team.' : types.includes('product') ? 'product.' : types.includes('user') ? 'user.' : null;
  if (prefer) {
    const hit = fields.find(f => f.startsWith(prefer));
    if (hit) return hit;
  }
  return fields[0];
}

/* ------------------------------------------------------------------ apply */

/**
 * A per-record view: canonical field name -> value, with the messy keys, the
 * ACF indirection and JetEngine's serialized container already resolved.
 *
 * @param {FieldMap} fieldMap
 * @param {object} data     RawRecord.data (needs `meta`, optionally `metaDecoded`)
 * @returns {{get:(f:string)=>any, all:(f:string)=>any[], keyFor:(f:string)=>string|null,
 *            has:(f:string)=>boolean, meta:object, unmapped:string[], acfManaged:string[]}}
 */
export function applyFieldMap(fieldMap, data) {
  const meta = flattenMeta(data, fieldMap);
  const values = new Map();          // field -> [{key, value}]
  const unmapped = [];
  const acfManaged = [];

  for (const [key, raw] of Object.entries(meta)) {
    if (fieldMap.ignore.has(key)) { acfManaged.push(key.replace(/^_/, '')); continue; }
    const hit = fieldMap.byKey.get(key)
      || fieldMap.byKey.get(key.replace(/^_/, ''))
      || fieldMap.byKey.get(`_${key}`);
    if (!hit?.field) {
      if (!HANDLED_ELSEWHERE.some(re => re.test(key))) unmapped.push(key);
      continue;
    }
    if (!values.has(hit.field)) values.set(hit.field, []);
    values.get(hit.field).push({ key, value: raw, confidence: hit.confidence });
  }

  // Best key first: highest confidence, non-underscore key, then declared order.
  for (const [field, list] of values) {
    const order = fieldMap.byField.get(field) || [];
    list.sort((a, b) => b.confidence - a.confidence
      || Number(a.key.startsWith('_')) - Number(b.key.startsWith('_'))
      || (order.indexOf(a.key) - order.indexOf(b.key)));
    values.set(field, list);
  }

  const pick = field => (values.get(field) || []).find(x => !isBlank(x.value)) || null;

  return {
    meta,
    unmapped,
    acfManaged,
    // Keys the owner (or ACF detection) said carry no data. Callers that scan
    // raw values as a backstop — media harvesting — must honour it, otherwise
    // "ignore" in field-map.json would not actually ignore anything.
    ignored: fieldMap.ignore,
    fields: values,
    has: field => Boolean(pick(field)),
    keyFor: field => pick(field)?.key ?? null,
    get: field => {
      const hit = pick(field);
      return hit ? unwrap(hit.value) : null;
    },
    all: field => (values.get(field) || []).map(x => unwrap(x.value)).filter(v => !isBlank(v)),
  };
}

function isBlank(v) {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return !v.trim();
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function unwrap(v) {
  if (Array.isArray(v)) return v.length === 1 ? v[0] : v;
  return v;
}

/**
 * Meta as a flat key -> value map, with two indirections resolved:
 *   • a value stored under its ACF field key (`field_5f3a…`) is renamed back
 *     to the human key the companion meta declared
 *   • JetEngine's `_jet_engine_meta` container is unpacked so its `fields`
 *     become first-class keys
 */
export function flattenMeta(data, fieldMap) {
  const out = {};
  const meta = data?.meta && typeof data.meta === 'object' ? data.meta : {};
  const decoded = data?.metaDecoded && typeof data.metaDecoded === 'object' ? data.metaDecoded : {};

  for (const [k, v] of Object.entries(meta)) {
    const acfOwner = fieldMap?.acfFieldKeys?.get(String(k).toLowerCase());
    out[acfOwner || k] = out[acfOwner || k] ?? v;
  }

  // A PHP-serialized meta value is useless as a string: `a:1:{i:0;i:101;}` is
  // not a team id. Wherever the extractor managed to decode one, the decoded
  // value REPLACES the string, so `get('user.team_refs')` returns [101].
  for (const [k, v] of Object.entries(decoded)) {
    if (v === null || v === undefined || typeof v !== 'object') continue;
    // JetEngine wraps the real fields in a container: {post_type, fields:{…}}.
    const container = !Array.isArray(v) && v.fields && typeof v.fields === 'object' ? v.fields : null;
    if (container) {
      for (const [ck, cv] of Object.entries(container)) if (out[ck] === undefined) out[ck] = cv;
      continue;
    }
    out[`${k}__decoded`] = v;
    if (out[k] === undefined || typeof out[k] === 'string') out[k] = v;
  }

  return out;
}

/** True when the key is one this module deliberately leaves to another module. */
export function isHandledElsewhere(key) {
  return HANDLED_ELSEWHERE.some(re => re.test(String(key)));
}
