/* ============================================================
   transform/media.js — find EVERY video, wherever it was hidden.

   On a site this age a game's film lives in one of eight places, and
   which one depends on who uploaded it and in which year:

     • a dedicated meta field  (game_youtube, _youtube_url, yt_link, video_url)
     • WordPress's oEmbed cache (_oembed_<hash>, an <iframe> blob)
     • an <iframe> or <a> pasted into the post body
     • a bare URL typed into the body or the excerpt
     • a Gutenberg block comment   <!-- wp:embed {"url":"…"} -->
     • a shortcode                 [embed]…[/embed], [youtube id=…], [video src=…]
     • the product description that sells the game
     • the featured image / bracket photo

   Missing any one of them means a customer who paid has nothing to
   watch, so this module reads all of them and normalizes the result to
   ONE row per video: `provider_id` collapses youtu.be/X, /embed/X,
   /live/X and watch?v=X into a single asset.

   Dead links are KEPT (`is_dead_link: true`), never deleted — the owner
   decides what to re-upload.
   ============================================================ */

import { parseDurationSeconds } from '../lib/dates.js';
import { checkExists } from '../lib/http.js';
import { cleanField, truncate } from '../lib/text.js';
import { addIssue, asArray, countUp, firstNonEmpty } from './_common.js';

export const VIDEO_ROLES = Object.freeze(['full_recording', 'live_stream', 'clip', 'highlight', 'thumbnail', 'bracket_photo']);

/* ------------------------------------------------------------------ providers */

const YT_HOST = /(?:^|\.)(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i;
const YT_ID = /^[A-Za-z0-9_-]{6,24}$/;
const VIMEO_HOST = /(?:^|\.)vimeo\.com$/i;
const BUNNY_IFRAME = /(?:^|\.)(?:iframe\.mediadelivery\.net|mediadelivery\.net)$/i;
const BUNNY_CDN = /\.b-cdn\.net$/i;
const VIDEO_FILE = /\.(mp4|m3u8|mpd|mov|webm|mkv|avi|m4v)(?:$|[?#])/i;
const IMAGE_FILE = /\.(jpe?g|png|gif|webp|avif|svg)(?:$|[?#])/i;

/** Tracking / playlist junk that must not survive into the canonical URL. */
const DROP_PARAMS = new Set([
  'list', 'index', 'si', 'feature', 'ab_channel', 'pp', 'app', 'utm_source', 'utm_medium',
  'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'themeRefresh', 'rel', 'ecver',
]);
const TIME_PARAMS = ['t', 'start', 'time_continue', 'begin'];

/** '1h2m3s' | '45s' | '90' | '01:30' -> seconds. */
export function parseTimeOffset(value) {
  if (value === null || value === undefined || value === '') return null;
  const s = String(value).trim().toLowerCase();
  if (/^\d+$/.test(s)) return Number(s);
  const hms = s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s?)?$/);
  if (hms && (hms[1] || hms[2] || hms[3])) {
    return Math.round((Number(hms[1] || 0)) * 3600 + (Number(hms[2] || 0)) * 60 + Number(hms[3] || 0));
  }
  const clock = parseDurationSeconds(s);
  return clock ?? null;
}

function safeUrl(input) {
  const raw = String(input ?? '').trim().replace(/^<|>$/g, '').replace(/[.,;:'")\]]+$/, '');
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : (/^\/\//.test(raw) ? `https:${raw}` : null);
  if (!withScheme) return null;
  try { return new URL(withScheme); } catch { return null; }
}

/**
 * One video URL, in any shape, reduced to its identity.
 * @returns {{kind:string, provider_id:string|null, url:string, start_offset_s:number|null,
 *            isImage:boolean, hostHint:string, original:string}|null}
 */
export function normalizeMediaUrl(input) {
  const u = safeUrl(input);
  if (!u) return null;
  const host = u.hostname.toLowerCase();
  const original = String(input).trim();

  let start = null;
  for (const p of TIME_PARAMS) {
    const v = u.searchParams.get(p);
    if (v) { start = parseTimeOffset(v); if (start !== null) break; }
  }
  if (start === null && u.hash) {
    const m = u.hash.match(/[#&]t=([^&]+)/i);
    if (m) start = parseTimeOffset(m[1]);
  }

  // ---- YouTube ----------------------------------------------------------
  if (YT_HOST.test(host)) {
    let id = null;
    if (host.endsWith('youtu.be')) id = u.pathname.split('/').filter(Boolean)[0] || null;
    if (!id && u.searchParams.get('v')) id = u.searchParams.get('v');
    if (!id) {
      const m = u.pathname.match(/\/(?:embed|live|shorts|v|e)\/([^/?#]+)/i);
      if (m) id = m[1];
    }
    if (!id && u.pathname === '/attribution_link') {
      const inner = u.searchParams.get('u');
      if (inner) return normalizeMediaUrl(`https://www.youtube.com${decodeURIComponent(inner)}`);
    }
    if (id && YT_ID.test(id)) {
      return {
        kind: 'youtube', provider_id: id,
        url: `https://www.youtube.com/watch?v=${id}`,
        start_offset_s: start, isImage: false,
        hostHint: /\/live\//i.test(u.pathname) ? 'live' : /\/shorts\//i.test(u.pathname) ? 'shorts' : 'watch',
        original,
      };
    }
    return null;                                   // a channel/playlist page is not a video
  }

  // ---- Vimeo ------------------------------------------------------------
  if (VIMEO_HOST.test(host)) {
    const parts = u.pathname.split('/').filter(Boolean);
    const idx = parts.findIndex(p => /^\d{6,12}$/.test(p));
    if (idx >= 0) {
      const id = parts[idx];
      const unlistedHash = parts[idx + 1] && /^[0-9a-f]{6,}$/i.test(parts[idx + 1]) ? parts[idx + 1] : null;
      return {
        kind: 'vimeo', provider_id: id,
        url: unlistedHash ? `https://vimeo.com/${id}/${unlistedHash}` : `https://vimeo.com/${id}`,
        start_offset_s: start, isImage: false,
        hostHint: unlistedHash ? 'unlisted' : 'watch', original,
      };
    }
    return null;
  }

  // ---- Bunny (what GFN itself streams on) --------------------------------
  if (BUNNY_IFRAME.test(host)) {
    const m = u.pathname.match(/\/(?:embed|play)\/(\d+)\/([0-9a-f-]{16,})/i);
    if (m) {
      return {
        kind: 'bunny_vod', provider_id: m[2],
        url: `https://iframe.mediadelivery.net/embed/${m[1]}/${m[2]}`,
        start_offset_s: start, isImage: false, hostHint: 'bunny', original,
      };
    }
  }
  if (BUNNY_CDN.test(host)) {
    const guid = u.pathname.split('/').filter(Boolean)[0] || null;
    const live = /live/i.test(host) || /live/i.test(u.pathname);
    return {
      kind: live ? 'bunny_live' : 'bunny_vod', provider_id: guid,
      url: u.toString(), start_offset_s: start, isImage: false, hostHint: live ? 'live' : 'bunny', original,
    };
  }

  // ---- plain files ------------------------------------------------------
  const isImage = IMAGE_FILE.test(u.pathname);
  if (VIDEO_FILE.test(u.pathname) || isImage) {
    for (const p of [...u.searchParams.keys()]) if (DROP_PARAMS.has(p)) u.searchParams.delete(p);
    return {
      kind: 'file', provider_id: null, url: u.toString(),
      start_offset_s: start, isImage,
      hostHint: /\.m3u8$/i.test(u.pathname) ? 'live' : 'file', original,
    };
  }

  return null;
}

/* ------------------------------------------------------------------ scraping */

const BLOCK_URL = /<!--\s*wp:(?:core\/)?(?:embed|video|youtube|html)[^>]*?"url"\s*:\s*"([^"]+)"/gi;
const SHORTCODE_EMBED = /\[embed[^\]]*\]([\s\S]*?)\[\/embed\]/gi;
const SHORTCODE_ATTR = /\[(youtube|vimeo|video|bunny|jwplayer)[^\]]*?(?:id|src|url|video)\s*=\s*["']?([^"'\]\s]+)/gi;
const SHORTCODE_BARE = /\[(youtube|vimeo)\s+([A-Za-z0-9_-]{6,24})\s*\]/gi;
const IFRAME_SRC = /<iframe[^>]+src\s*=\s*["']([^"']+)["']/gi;
const SOURCE_SRC = /<(?:source|video|embed)[^>]+src\s*=\s*["']([^"']+)["']/gi;
const ANCHOR_HREF = /<a[^>]+href\s*=\s*["']([^"']+)["']/gi;
const IMG_SRC = /<img[^>]+src\s*=\s*["']([^"']+)["']/gi;
const BARE_URL = /(?<!["'=])\bhttps?:\/\/[^\s<>"')\][]+/gi;

/** `[youtube id=dQw4w9WgXcQ]` gives an ID, not a URL. Rebuild the URL. */
function fromShortcodeValue(tag, value) {
  const v = String(value ?? '').trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v) || v.startsWith('//')) return v;
  if (/^youtube$/i.test(tag) && /^[A-Za-z0-9_-]{6,24}$/.test(v)) return `https://www.youtube.com/watch?v=${v}`;
  if (/^vimeo$/i.test(tag) && /^\d{6,12}$/.test(v)) return `https://vimeo.com/${v}`;
  return null;
}

/**
 * Every URL an HTML/text blob contains, tagged with how it was written.
 * @returns {Array<{url:string, via:string}>}
 */
export function scrapeUrls(text) {
  const src = String(text ?? '');
  if (!src) return [];
  const out = [];
  const push = (url, via) => { if (url) out.push({ url: String(url).trim(), via }); };

  for (const m of src.matchAll(BLOCK_URL)) push(m[1], 'block');
  for (const m of src.matchAll(SHORTCODE_EMBED)) push(m[1].trim(), 'shortcode');
  for (const m of src.matchAll(SHORTCODE_ATTR)) push(fromShortcodeValue(m[1], m[2]), 'shortcode');
  for (const m of src.matchAll(SHORTCODE_BARE)) push(fromShortcodeValue(m[1], m[2]), 'shortcode');
  for (const m of src.matchAll(IFRAME_SRC)) push(m[1], 'iframe');
  for (const m of src.matchAll(SOURCE_SRC)) push(m[1], 'video-tag');
  for (const m of src.matchAll(ANCHOR_HREF)) push(m[1], 'anchor');
  for (const m of src.matchAll(IMG_SRC)) push(m[1], 'img');
  for (const m of src.matchAll(BARE_URL)) push(m[0], 'text');
  return out;
}

/* ------------------------------------------------------------------ roles */

const ROLE_WORDS = [
  [/bracket/i, 'bracket_photo'],
  [/thumb|poster|cover|featured|screenshot/i, 'thumbnail'],
  [/highlight|reel|mixtape/i, 'highlight'],
  [/\bclip\b|shorts|snippet/i, 'clip'],
  [/live[_\s-]?stream|livestream|\blive\b|broadcast/i, 'live_stream'],
  [/record|replay|\bvod\b|full[_\s-]?game|film/i, 'full_recording'],
];

/**
 * What KIND of thing this link is, from every scrap of context we have:
 * the meta key it came from, the URL shape and the surrounding text.
 */
export function classifyRole(normalized, context = {}) {
  const hay = [context.key, context.via, context.hint, normalized?.original, context.text]
    .filter(Boolean).join(' ');

  if (normalized?.isImage) {
    if (/bracket/i.test(hay)) return 'bracket_photo';
    return 'thumbnail';
  }
  if (normalized?.hostHint === 'live') return 'live_stream';
  if (normalized?.hostHint === 'shorts') return 'clip';

  for (const [re, role] of ROLE_WORDS) {
    if (re.test(hay)) return role === 'bracket_photo' || role === 'thumbnail' ? 'full_recording' : role;
  }
  return 'full_recording';
}

/* ------------------------------------------------------------------ liveness */

const KNOWN_PROVIDERS = /(youtube|youtu\.be|vimeo|mediadelivery|b-cdn|wistia|jwplayer|dailymotion|facebook|twitch)/i;

/**
 * Offline dead-link heuristic, deliberately narrow: a plain-http file on some
 * OTHER domain that is not a video provider. That is what a link to a retired
 * self-hosted server looks like, and it is the only pattern we will flag
 * without a network check. Flagged, never deleted.
 */
export function probablyDead(normalized, siteHost) {
  if (!normalized || normalized.kind !== 'file') return false;
  const u = safeUrl(normalized.url);
  if (!u) return false;
  if (u.protocol !== 'http:') return false;
  if (KNOWN_PROVIDERS.test(u.hostname)) return false;
  if (siteHost && u.hostname.toLowerCase().endsWith(String(siteHost).toLowerCase().replace(/^www\./, ''))) return false;
  return VIDEO_FILE.test(u.pathname) || IMAGE_FILE.test(u.pathname);
}

/**
 * Optional network verification. GET/HEAD only — `ctx.http` refuses anything
 * else, which is exactly rule 3. Off unless config.media.verifyLinks is true.
 */
export async function verifyMediaLinks(ctx, assets) {
  const cfg = ctx?.config?.media || {};
  if (!cfg.verifyLinks || !ctx?.http || ctx?.config?.run?.offline) return assets;
  for (const a of assets) {
    if (a.kind === 'youtube' || a.kind === 'vimeo') continue;      // oEmbed would be a second request per row
    try {
      const ok = await checkExists(ctx.http, a.url, { timeoutMs: cfg.verifyTimeoutMs ?? 8000 });
      if (!ok) a.is_dead_link = true;
    } catch { /* an unreachable check is not evidence of a dead link */ }
  }
  return assets;
}

/* ------------------------------------------------------------------ harvest */

/**
 * Harvest every media asset attached to one record.
 *
 * @param {object} ctx
 * @param {object} opts
 * @param {object} opts.view        applyFieldMap() view of the record
 * @param {object} opts.data        RawRecord.data
 * @param {object} opts.sourceRef
 * @param {string[]} [opts.extraText]   product descriptions, excerpts, anything else
 * @param {string} [opts.hint]          'game' | 'event' | 'product'
 * @returns {Array<{kind,provider_id,url,role,visibility,start_offset_s,duration_s,
 *                  is_dead_link,_confidence,_via,_key}>}
 */
export function harvestMedia(ctx, opts = {}) {
  const { view, data = {}, sourceRef, hint = 'game' } = opts;
  const siteHost = hostOf(ctx?.config?.source?.wpUrl);
  const seen = new Map();
  const out = [];

  const consider = (raw, context) => {
    const n = normalizeMediaUrl(raw);
    if (!n) return;
    const dedupe = `${n.kind}|${n.provider_id || n.url}`;
    if (seen.has(dedupe)) {
      const first = seen.get(dedupe);
      // A second sighting can still upgrade visibility: a link that is BOTH in
      // meta and in the body is a published link, not a private one.
      if (first.visibility === 'unlisted' && context.visibility && context.visibility !== 'unlisted') {
        first.visibility = context.visibility;
      }
      return;
    }
    const role = context.role || classifyRole(n, context);
    const asset = {
      kind: n.kind,
      provider_id: n.provider_id,
      url: n.url,
      role,
      visibility: context.visibility || defaultVisibility(role),
      start_offset_s: n.start_offset_s,
      duration_s: context.duration_s ?? null,
      is_dead_link: probablyDead(n, siteHost),
      _confidence: context.confidence ?? 1,
      _via: context.via || 'meta',
      _key: context.key || null,
      _original: n.original !== n.url ? n.original : undefined,
    };
    seen.set(dedupe, asset);
    out.push(asset);

    if (asset.is_dead_link) {
      addIssue(ctx, {
        severity: 'warn', area: 'transform:media', source_ref: sourceRef,
        message: `The only copy of this film is on a host that looks retired: ${truncate(asset.url, 90)}`,
        suggested_fix: 'Nothing was deleted — the link is migrated with is_dead_link=true. Re-upload the file (or point it at the YouTube/Bunny copy) and re-run.',
        context: { url: asset.url, via: asset._via },
      });
    }
    if (asset.visibility === 'unlisted' && asset._via === 'text') {
      addIssue(ctx, {
        severity: 'info', area: 'transform:media', source_ref: sourceRef,
        message: `Found a video link written only in the post text — migrated as UNLISTED so it is not published publicly.`,
        suggested_fix: 'If this film should be on sale, add it as the game\'s video field; if it is staff-only, leave it unlisted.',
        context: { url: asset.url },
      });
    }
    countUp(ctx, `transform:media:${asset.role}`);
  };

  const duration = view?.get ? parseDurationSeconds(view.get('game.duration')) : null;

  // ---- 1. mapped fields (highest trust) ---------------------------------
  if (view?.all) {
    for (const v of view.all('game.video')) {
      for (const one of splitList(v)) consider(one, { key: view.keyFor('game.video'), via: 'meta', duration_s: duration, visibility: 'entitled' });
    }
    for (const v of view.all('game.thumbnail')) {
      for (const one of splitList(v)) consider(one, { key: 'thumbnail', via: 'meta', role: 'thumbnail', visibility: 'public' });
    }
    for (const v of view.all('event.bracket_photo')) {
      for (const one of splitList(v)) consider(one, { key: 'bracket_photo', via: 'meta', role: 'bracket_photo', visibility: 'public' });
    }
    for (const v of view.all('team.logo')) {
      for (const one of splitList(v)) consider(one, { key: 'logo', via: 'meta', role: 'thumbnail', visibility: 'public' });
    }
  }

  // ---- 2. any other meta value that IS a video URL -----------------------
  // A site can always have a key nobody has ever seen before. The value shape
  // is the backstop, and it is why an unknown key never loses a customer's film.
  for (const [key, value] of Object.entries(view?.meta || data.meta || {})) {
    if (/^_oembed_time_/i.test(key)) continue;
    if (view?.ignored?.has(key)) continue;          // the owner said this key is not film
    for (const one of asArray(value)) {
      const str = typeof one === 'string' ? one : '';
      if (!str) continue;
      if (/^_oembed_/i.test(key) || /<iframe|<video|<a\s/i.test(str)) {
        for (const found of scrapeUrls(str)) consider(found.url, { key, via: `oembed:${found.via}`, visibility: 'entitled' });
        continue;
      }
      for (const piece of splitList(str)) {
        if (/^https?:\/\//i.test(piece)) consider(piece, { key, via: 'meta', visibility: 'entitled', confidence: 0.9 });
      }
    }
  }

  // ---- 3. the post body, the excerpt, product copy -----------------------
  const bodies = [
    ['content', data.content],
    ['excerpt', data.excerpt],
    ['description', data.description],
    ['shortDescription', data.shortDescription],
    ...asArray(opts.extraText).map((t, i) => [`extra${i}`, t]),
  ];
  for (const [where, body] of bodies) {
    if (!body) continue;
    for (const found of scrapeUrls(body)) {
      consider(found.url, {
        key: where, via: found.via,
        text: hint,
        // A link that exists ONLY in prose was never published as a product.
        // fixtures/README #3: it must not become a public video on the new site.
        visibility: found.via === 'text' || found.via === 'anchor' ? 'unlisted' : 'entitled',
        confidence: 0.85,
      });
    }
  }

  return out;
}

function defaultVisibility(role) {
  return role === 'bracket_photo' || role === 'thumbnail' ? 'public' : 'entitled';
}

/** Meta fields hold one URL, or several separated by | , or newline. */
function splitList(v) {
  if (Array.isArray(v)) return v.flatMap(splitList);
  const s = cleanField(v);
  if (!s) return [];
  if (/^https?:\/\/\S+$/.test(s)) return [s];
  return s.split(/[\s|,;]+/).filter(x => /^https?:\/\//i.test(x));
}

function hostOf(url) {
  try { return new URL(String(url)).hostname; } catch { return null; }
}

/** The best single asset for a purpose, used by games.js for status derivation. */
export function pickAsset(assets, role) {
  return firstNonEmpty(
    (assets || []).find(a => a.role === role && !a.is_dead_link),
    (assets || []).find(a => a.role === role),
  );
}
