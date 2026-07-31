/* ============================================================
   load/emit-csv.js — CSVs for humans, ops, and GoHighLevel.

   Three products, one module:

   1. out/csv/<entity>.csv — a flat export of every canonical entity, for
      eyeballing in Excel and for support to search.
   2. out/ghl/ — the GoHighLevel contact import. FILES ONLY. Nothing in
      this repo has ever called GHL and this function does not either.
   3. out/review/*.csv — the human decision queue, when the resolve stage
      published one and has not already written the files itself.

   ── THE GHL EXPORT IS A LOADED GUN, SO IT IS BUILT COLD ──────────────
   An import into GHL can fire workflows. A migrated audience is exactly
   the audience you must NOT blast. So the export is deliberately inert:

     • every contact carries the tag `migrated` and
       do_not_contact_until_golive = TRUE
     • EVERY minor is hard-excluded. Not flagged — excluded. GFN never
       messages a kid (docs/GHL-INTEGRATION.md §5, GAMEPLAN roles)
     • every contact with no provable consent basis is hard-excluded
     • every exclusion is written to out/ghl/excluded.csv WITH ITS
       REASON, so nothing disappears quietly
     • out/ghl/README.md spells out the import settings that keep it
       quiet, and the separate, deliberate step to go live later
   ─────────────────────────────────────────────────────────────────────
   ============================================================ */

import path from 'node:path';
import { writeFileAtomic, ensureDir, writeJson, readJson, exists } from '../lib/fsx.js';
import { stringify as toCsv } from '../lib/csv.js';
import { centsToDecimalString } from '../lib/money.js';
import { shortRef } from '../lib/ids.js';
import { ENTITY_ORDER } from '../../schema/types.js';
import {
  addIssue, ctxLog, ctxNowIso, ctxOut, ctxRunId, loadConfig, readCanonical, firstSource,
} from './_common.js';

export const descriptor = {
  name: 'csv',
  requires: ['canonical'],
  writes: ['csv/*.csv', 'ghl/*.csv', 'ghl/README.md', 'review/*.csv'],
};

/** Tag vocabulary from docs/GHL-INTEGRATION.md §5. */
export const GHL_TAGS = Object.freeze({
  migrated: 'migrated',
  parent: 'parent',
  coach: 'coach',
  fan: 'fan',
  scout: 'scout',
  lead: 'lead',
  booster: 'booster',
  top20: 'top20',
  consentSigned: 'consent-signed',
  player: id => `player-${id}`,
  team: id => `team-${id}`,
});

/** Custom fields GHL needs to exist before the import (same doc, §5 checklist). */
export const GHL_CUSTOM_FIELDS = Object.freeze([
  'game_title', 'game_link', 'game_day', 'game_time', 'team_name',
  'opponent', 'score', 'player_first', 'reason_name',
]);

const GHL_COLUMNS = Object.freeze([
  'first_name', 'last_name', 'full_name', 'email', 'phone', 'city', 'state',
  'tags', 'do_not_contact_until_golive', 'marketing_opt_in', 'sms_opt_in',
  'consent_basis', 'contact_type', 'lifetime_value', 'orders', 'last_order_at',
  'gfn_user_id', 'wp_user_id', 'source',
  ...GHL_CUSTOM_FIELDS,
]);

/* ------------------------------------------------------------------ entity CSVs */

/**
 * @returns {Promise<{written:Record<string,number>, files:string[]}>}
 */
export async function emitCsvs(ctx, opts = {}) {
  const out = ctxOut(ctx);
  const cfg = loadConfig(ctx);
  const dir = out.root('csv');
  await ensureDir(dir);

  const entities = await readCanonical(ctx, opts);
  const files = [];
  const written = {};

  for (const entity of ENTITY_ORDER) {
    const rows = entities[entity] || [];
    if (!rows.length) continue;
    const flat = rows.map(flatten);
    const columns = unionColumns(flat);
    const file = path.join(dir, `${entity}.csv`);
    await writeFileAtomic(file, toCsv(flat, { columns, bom: cfg.csvBom }));
    files.push(file);
    written[entity] = rows.length;
  }

  ctxLog(ctx, 'load:csv').info(`csv written — ${files.length} file(s)`);
  return { written, files };
}

function flatten(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === null || v === undefined) { out[k] = ''; continue; }
    if (k === '_source') {
      const refs = Array.isArray(v) ? v : [v];
      out.source_system = refs[0]?.system ?? '';
      out.source_type = refs[0]?.type ?? '';
      out.source_id = refs.map(r => r?.id).filter(Boolean).join(' + ');
      out.source_url = refs[0]?.url ?? '';
      continue;
    }
    if (k === '_mergedFrom') { out.merged_from = (Array.isArray(v) ? v : [v]).map(m => `${m.name ?? '?'} (${m.score ?? '?'})`).join(' | '); continue; }
    if (k === 'division_norm') {
      out.division_key = v.key ?? ''; out.division_level = v.level ?? '';
      out.division_age_min = v.age_min ?? ''; out.division_age_max = v.age_max ?? '';
      continue;
    }
    out[k] = typeof v === 'object' ? JSON.stringify(v) : v;
  }
  return out;
}

function unionColumns(rows) {
  const seen = new Set();
  for (const r of rows) for (const k of Object.keys(r)) seen.add(k);
  // id / natural_key first, bookkeeping last — how a human reads a sheet.
  const first = ['id', 'natural_key', 'name', 'display_name', 'slug', 'email'].filter(c => seen.has(c));
  const last = ['content_hash', '_confidence', 'source_system', 'source_type', 'source_id', 'source_url', 'merged_from'].filter(c => seen.has(c));
  const middle = [...seen].filter(c => !first.includes(c) && !last.includes(c)).sort();
  return [...first, ...middle, ...last];
}

/* ------------------------------------------------------------------ GHL */

/**
 * CONTRACTS §4.4 — writes files, transmits nothing.
 * @returns {Promise<{contacts:number, excluded:number, files:string[], tags:object}>}
 */
export async function emitGhl(ctx, opts = {}) {
  const log = ctxLog(ctx, 'load:ghl');
  const out = ctxOut(ctx);
  const cfg = loadConfig(ctx);
  await ensureDir(out.ghl());

  const entities = await readCanonical(ctx, opts);
  const users = entities.users || [];
  const index = buildIndex(entities);

  const contacts = [];
  const excluded = [];
  const tagCounts = new Map();

  for (const user of users) {
    const decision = classifyContact(user, index, cfg);
    if (!decision.include) {
      excluded.push({
        gfn_user_id: user.id,
        wp_user_id: user.wp_user_id ?? '',
        display_name: user.display_name ?? [user.first_name, user.last_name].filter(Boolean).join(' '),
        email: decision.reason === 'is-minor' ? '(withheld — minor)' : user.email ?? '',
        reason: decision.reason,
        explanation: EXCLUSION_REASONS[decision.reason] || decision.reason,
        what_to_do: EXCLUSION_FIX[decision.reason] || 'Review before adding this contact by hand.',
      });
      continue;
    }
    const row = buildContact(user, index, cfg);
    for (const t of row.tags.split(',').map(s => s.trim()).filter(Boolean)) {
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
    contacts.push(row);
  }

  contacts.sort((a, b) => String(a.email || a.phone).localeCompare(String(b.email || b.phone)));

  const files = [];
  const contactsFile = out.ghl('contacts.csv');
  await writeFileAtomic(contactsFile, toCsv(contacts, { columns: GHL_COLUMNS, bom: cfg.csvBom }));
  files.push(contactsFile);

  const excludedFile = out.ghl('excluded.csv');
  await writeFileAtomic(excludedFile, toCsv(
    excluded.length ? excluded : [{ gfn_user_id: '', wp_user_id: '', display_name: '', email: '', reason: '', explanation: '', what_to_do: '' }],
    { columns: ['gfn_user_id', 'wp_user_id', 'display_name', 'email', 'reason', 'explanation', 'what_to_do'], bom: cfg.csvBom },
  ));
  files.push(excludedFile);

  const tagRows = [...tagCounts.entries()]
    .map(([tag, count]) => ({ tag, count, ...describeTag(tag, index) }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  const tagsFile = out.ghl('tags.csv');
  await writeFileAtomic(tagsFile, toCsv(
    tagRows.length ? tagRows : [{ tag: '', count: 0, kind: '', refers_to: '', gfn_id: '' }],
    { columns: ['tag', 'count', 'kind', 'refers_to', 'gfn_id'], bom: cfg.csvBom },
  ));
  files.push(tagsFile);

  const fieldsFile = out.ghl('custom-fields.csv');
  await writeFileAtomic(fieldsFile, toCsv(
    GHL_CUSTOM_FIELDS.map(f => ({ field_key: f, type: 'Text', used_by: CUSTOM_FIELD_USE[f] || 'automation merge field' }))
      .concat([{ field_key: 'do_not_contact_until_golive', type: 'Checkbox / Text', used_by: 'MIGRATION SAFETY — every workflow must exclude contacts where this is TRUE' }]),
    { columns: ['field_key', 'type', 'used_by'], bom: cfg.csvBom },
  ));
  files.push(fieldsFile);

  const readme = out.ghl('README.md');
  await writeFileAtomic(readme, ghlReadme(ctx, { contacts: contacts.length, excluded, tagRows, cfg }));
  files.push(readme);

  const minors = excluded.filter(e => e.reason === 'is-minor').length;
  if (minors) {
    addIssue(ctx, {
      severity: 'info', area: 'load:ghl', source_ref: 'ghl/contacts.csv',
      message: `${minors} minor account(s) were excluded from the GoHighLevel export by policy — GFN never messages a kid, the parent gets everything.`,
      suggested_fix: 'Nothing to do. Confirm each minor has a linked parent contact in out/csv/family_links.csv.',
    });
  }
  const noConsent = excluded.filter(e => e.reason === 'no-provable-consent').length;
  if (noConsent) {
    addIssue(ctx, {
      severity: 'warn', area: 'load:ghl', source_ref: 'ghl/excluded.csv',
      message: `${noConsent} contact(s) were excluded from the GoHighLevel export because nothing in WordPress proves they agreed to be contacted.`,
      suggested_fix: 'Leave them out. If you have consent evidence elsewhere (a signed form, a booster sheet), add those contacts by hand with the evidence recorded.',
    });
  }

  log.info(`ghl export — ${contacts.length} contact(s), ${excluded.length} excluded, ${tagRows.length} tag(s); NOTHING transmitted`);
  return { contacts: contacts.length, excluded: excluded.length, files, tags: Object.fromEntries(tagCounts), excludedRows: excluded };
}

const EXCLUSION_REASONS = Object.freeze({
  'is-minor': 'This account belongs to a child. GameFilmNow never sends a minor an email or a text — the parent receives everything.',
  'no-contact-details': 'No email address and no phone number, so there is nothing to import.',
  'no-provable-consent': 'Nothing in the WordPress data shows this person agreed to be contacted, and they never bought anything.',
  'suppressed': 'The record is flagged do-not-contact at the source.',
});

const EXCLUSION_FIX = Object.freeze({
  'is-minor': 'Nothing. Check the parent appears in contacts.csv instead.',
  'no-contact-details': 'If you have their email on paper, add it in the new platform — not here.',
  'no-provable-consent': 'Leave them out of the first send. Invite them from the platform, where the opt-in is recorded.',
  'suppressed': 'Leave them out.',
});

const CUSTOM_FIELD_USE = Object.freeze({
  game_title: 'Purchase Receipt (A), Game Week (B)',
  game_link: 'Purchase Receipt (A), Game Week (B), Recording-Ready (C)',
  game_day: 'Game Week (B)',
  game_time: 'Game Week (B)',
  team_name: 'Game Week (B), Recording-Ready (C), Referral (E)',
  opponent: 'Game Week (B), Recording-Ready (C)',
  score: 'Recording-Ready (C)',
  player_first: 'Referral / Family Signup (E)',
  reason_name: 'Game Week (B) — "because you follow …"',
});

/**
 * Include or exclude, and why. Order matters: the minor check runs first so a
 * kid can never be included by some other rule.
 */
export function classifyContact(user, index, cfg) {
  if (user.is_minor) return { include: false, reason: 'is-minor' };
  if (looksLikeMinor(user, index)) return { include: false, reason: 'is-minor' };
  if (!user.email && !user.phone) return { include: false, reason: 'no-contact-details' };
  if (user.do_not_contact) return { include: false, reason: 'suppressed' };

  const basis = consentBasis(user, index, cfg);
  if (!basis) return { include: false, reason: 'no-provable-consent' };
  return { include: true, basis };
}

/**
 * "Provable" means: something in the source says so. In descending strength.
 * A purchase is a transactional relationship, not marketing consent — it is
 * accepted by default (that is how the receipts and links get delivered) and
 * can be switched off with config.ghl.requireExplicitOptIn.
 */
export function consentBasis(user, index, cfg) {
  if (user.marketing_opt_in) return 'marketing_opt_in';
  if (user.sms_opt_in) return 'sms_opt_in';
  if (index.consentSignedUserIds.has(user.id)) return 'parent_consent_signed';
  if (!cfg.ghl.requireExplicitOptIn && index.ordersByUser.has(user.id)) return 'transactional_purchase';
  return null;
}

function looksLikeMinor(user, index) {
  // A user with a player profile that is not their own adult account, or a
  // display name carrying an age, is treated as a child until a human says
  // otherwise. Over-excluding here is cheap; under-excluding is not.
  if (/\(age\s*\d+\)/i.test(user.display_name || '')) return true;
  const profiles = index.playerProfilesByUser.get(user.id) || [];
  return profiles.some(p => p.consent_status === 'pending' && !user.email);
}

function buildContact(user, index, cfg) {
  const tags = new Set([GHL_TAGS.migrated]);
  const roles = index.rolesByUser.get(user.id) || [];
  for (const r of roles) {
    if (r.role === 'coach') tags.add(GHL_TAGS.coach);
    if (r.role === 'parent') tags.add(GHL_TAGS.parent);
    if (r.role === 'fan') tags.add(GHL_TAGS.fan);
    if (r.role === 'scout') tags.add(GHL_TAGS.scout);
  }

  const teamIds = new Set();
  for (const r of roles) {
    if (r.scope_type === 'squad' && index.teamOfSquad.has(r.scope_id)) teamIds.add(index.teamOfSquad.get(r.scope_id));
    if (r.scope_type === 'team' && r.scope_id) teamIds.add(r.scope_id);
  }
  for (const ent of index.entitlementsByUser.get(user.id) || []) {
    const teamId = teamForScope(ent, index);
    if (teamId) teamIds.add(teamId);
  }
  for (const f of index.followsByUser.get(user.id) || []) {
    if (f.target_type === 'team') teamIds.add(f.target_id);
    if (f.target_type === 'squad' && index.teamOfSquad.has(f.target_id)) teamIds.add(index.teamOfSquad.get(f.target_id));
  }

  const childProfiles = (index.childrenOf.get(user.id) || [])
    .flatMap(childId => index.playerProfilesByUser.get(childId) || []);
  const ownProfiles = index.playerProfilesByUser.get(user.id) || [];
  const players = [...childProfiles, ...ownProfiles];
  for (const p of players) {
    tags.add(GHL_TAGS.player(tagId(p.id, p, cfg)));
    if (index.teamOfSquad.has(p.squad_id)) teamIds.add(index.teamOfSquad.get(p.squad_id));
    if (p.consent_status === 'granted') tags.add(GHL_TAGS.consentSigned);
  }
  if (childProfiles.length) tags.add(GHL_TAGS.parent);

  for (const teamId of teamIds) {
    const team = index.teams.get(teamId);
    if (team) tags.add(GHL_TAGS.team(tagId(teamId, team, cfg)));
  }

  const orders = index.ordersByUser.get(user.id) || [];
  const spend = orders.reduce((sum, o) => sum + Math.max(0, (o.total_cents || 0) - (o.refunded_cents || 0)), 0);
  const lastOrder = orders.map(o => o.placed_at).filter(Boolean).sort().at(-1) || '';
  const primaryTeam = [...teamIds].map(id => index.teams.get(id)).filter(Boolean)[0] || null;
  const firstPlayer = players[0] || null;

  return {
    first_name: user.first_name || splitName(user.display_name).first || '',
    last_name: user.last_name || splitName(user.display_name).last || '',
    full_name: user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' '),
    email: user.email || '',
    phone: user.phone || '',
    city: user.city || '',
    state: user.state || '',
    tags: [...tags].join(', '),
    // The safety belt: every workflow filters on this until go-live day.
    do_not_contact_until_golive: 'TRUE',
    marketing_opt_in: user.marketing_opt_in ? 'TRUE' : 'FALSE',
    sms_opt_in: user.sms_opt_in ? 'TRUE' : 'FALSE',
    consent_basis: consentBasis(user, index, cfg) || '',
    contact_type: roles.map(r => r.role).filter((v, i, a) => a.indexOf(v) === i).join(' + ') || 'fan',
    lifetime_value: centsToDecimalString(spend || 0, cfg.currency),
    orders: String(orders.length),
    last_order_at: lastOrder,
    gfn_user_id: user.id,
    wp_user_id: user.wp_user_id ?? '',
    source: firstSource(user)?.system ?? 'wp',
    // Custom fields: only populated where the migration genuinely knows the
    // value. A blank is honest; a guess becomes a wrong text message.
    game_title: '', game_link: '', game_day: '', game_time: '',
    team_name: primaryTeam?.name || '',
    opponent: '', score: '',
    player_first: firstPlayer ? splitName(firstPlayer.display_name).first : '',
    reason_name: firstPlayer?.display_name || primaryTeam?.name || '',
  };
}

function tagId(uuid, row, cfg) {
  if (cfg.ghl.tagIdStyle === 'short') return shortRef(uuid);
  if (cfg.ghl.tagIdStyle === 'slug' && row?.slug) return row.slug;
  return uuid;
}

function teamForScope(ent, index) {
  if (ent.scope_type === 'squad_season') return index.teamOfSquad.get(ent.scope_id) || null;
  if (ent.scope_type === 'game') {
    const game = index.games.get(ent.scope_id);
    return game ? index.teamOfSquad.get(game.home_squad_id) || null : null;
  }
  return null;
}

function describeTag(tag, index) {
  const m = /^(player|team)-(.+)$/.exec(tag);
  if (!m) return { kind: 'type', refers_to: TAG_MEANING[tag] || '', gfn_id: '' };
  const [, kind, id] = m;
  if (kind === 'team') {
    const team = index.teams.get(id) || [...index.teams.values()].find(t => shortRef(t.id) === id || t.slug === id);
    return { kind: 'team', refers_to: team?.name || '(unknown team)', gfn_id: team?.id || id };
  }
  const player = index.playerProfiles.get(id) || [...index.playerProfiles.values()].find(p => shortRef(p.id) === id);
  return { kind: 'player', refers_to: player?.display_name || '(unknown player)', gfn_id: player?.id || id };
}

const TAG_MEANING = Object.freeze({
  migrated: 'Imported by the WordPress migration. Every workflow should exclude this tag until go-live.',
  parent: 'Parent of at least one player',
  coach: 'Coaches at least one squad',
  fan: 'Follower / customer',
  scout: 'Scout account',
  'consent-signed': 'A linked player has signed parent consent',
  lead: 'start. form submission',
  booster: 'Team fundraising contact',
  top20: "On a player's Top-20 list",
});

function splitName(display) {
  const s = String(display || '').replace(/\s*\(age\s*\d+\)\s*/i, '').trim();
  if (!s) return { first: '', last: '' };
  const parts = s.split(/\s+/);
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

function ghlReadme(ctx, { contacts, excluded, tagRows, cfg }) {
  const byReason = {};
  for (const e of excluded) byReason[e.reason] = (byReason[e.reason] || 0) + 1;
  const teamTags = tagRows.filter(t => t.kind === 'team').length;
  const playerTags = tagRows.filter(t => t.kind === 'player').length;

  return `# GoHighLevel import — how to do this WITHOUT texting everyone

Generated ${ctxNowIso(ctx)} · run \`${ctxRunId(ctx)}\`

**Nothing here has been sent anywhere.** This folder is files on your disk. The migration
never calls GoHighLevel, never sends an email, and never sends a text. Importing these
files is a separate, deliberate step that you control — and the files are built so that
even a careless import stays quiet.

| File | What it is |
|---|---|
| \`contacts.csv\` | ${contacts} contact(s), ready to import |
| \`excluded.csv\` | ${excluded.length} contact(s) deliberately left out, each with the reason |
| \`tags.csv\` | every tag used, what it refers to, and how many contacts carry it |
| \`custom-fields.csv\` | the custom fields to create in GHL before importing |

## Who is NOT in contacts.csv, and why

${Object.entries(byReason).length
    ? Object.entries(byReason).map(([reason, n]) => `- **${n} × ${reason}** — ${EXCLUSION_REASONS[reason]}`).join('\n')
    : '- Nobody was excluded in this run.'}

Minors are excluded by policy, not by accident. GameFilmNow never messages a kid; the
parent receives everything. If a child appears in \`contacts.csv\`, that is a bug — stop
and report it.

## Before you import (5 minutes, once)

1. **Create the custom fields** in *Settings → Custom Fields* — all of them in
   \`custom-fields.csv\`. The important one is **\`do_not_contact_until_golive\`**.
2. **Pause every workflow** that has a *Contact Created*, *Contact Tag Added*, or
   *Contact Updated* trigger: *Automation → Workflows → …→ Publish toggle off*.
   This is the single step that prevents a blast.
3. **Add the safety filter** to every workflow you intend to keep running:
   \`If do_not_contact_until_golive is TRUE → End\`. Belt and braces: even if a workflow
   is re-published by mistake, migrated contacts fall out of it.

## The import

1. *Contacts → Import Contacts → Upload* \`contacts.csv\`.
2. Map the columns. \`tags\` maps to **Tags** (comma separated). \`do_not_contact_until_golive\`
   maps to the custom field of the same name.
3. **Turn OFF** "Add to workflow" and any "Send welcome" option on the import screen.
4. Deduplicate on **email**, then on **phone**. Every row also carries \`gfn_user_id\`,
   which is the permanent link back to the new platform — keep it.
5. Import. Then spot-check ten contacts against \`contacts.csv\`.

## Tags you are importing

- \`migrated\` — on **every** contact. Use it as the exclusion filter everywhere.
- ${teamTags} team tag(s) \`team-{id}\` and ${playerTags} player tag(s) \`player-{id}\`
  (ids are ${cfg.ghl.tagIdStyle === 'uuid' ? 'the new platform UUIDs' : cfg.ghl.tagIdStyle}; \`tags.csv\` decodes them to names).
- Role tags: \`parent\`, \`coach\`, \`fan\`, \`scout\`, plus \`consent-signed\` where a parent
  has already signed.
- \`top20\`, \`booster\` and \`lead\` are **not** applied by the migration — nothing in
  WordPress proves membership of those lists. They get applied by the platform later,
  when someone actually joins one.

## Going live later (the deliberate step)

When you are ready to announce — and not before:

1. Write the announcement and send it to **yourself** first.
2. In GHL, *Contacts → filter \`do_not_contact_until_golive = TRUE\`* → **Bulk update** that
   field to FALSE **for the segment you are announcing to**, not for everybody at once.
   Do one team first. Watch the replies.
3. Re-publish the workflows you paused, in this order: Purchase Receipt, Recording-Ready,
   Game Week. Leave the referral flows until last.
4. Compliance: the first text to any contact must end with "Reply STOP to opt out", and
   never text a number whose \`sms_opt_in\` column is FALSE.

## Consent

\`consent_basis\` records *why* each contact is allowed to be here:

| Basis | Meaning |
|---|---|
| \`marketing_opt_in\` | they ticked the box in WordPress |
| \`sms_opt_in\` | they opted in to texts |
| \`parent_consent_signed\` | a signed Player Pass consent covers this parent |
| \`transactional_purchase\` | they bought something — receipts and their own film links only, not marketing${cfg.ghl.requireExplicitOptIn ? ' (currently DISABLED by config.ghl.requireExplicitOptIn)' : ''} |

Anyone with no basis at all is in \`excluded.csv\`. Leave them there.
`;
}

/* ------------------------------------------------------------------ review CSVs */

/**
 * CONTRACTS §4.4. The resolve stage owns the review queue; this writes the
 * human-editable form of it when it has not already been written, and never
 * overwrites a file the owner may have edited.
 */
export async function emitReviewCsvs(ctx, opts = {}) {
  const out = ctxOut(ctx);
  const cfg = loadConfig(ctx);
  await ensureDir(out.review());

  const queue = opts.queue
    || ctx?.cache?.get?.('resolve:review')
    || (await readJson(out.state('resolve.json'), {}))?.review
    || null;
  if (!queue || !queue.length) return { written: 0, files: [] };

  const groups = new Map();
  for (const entry of queue) {
    const file = REVIEW_FILES[entry.area] || 'review-other.csv';
    if (!groups.has(file)) groups.set(file, []);
    groups.get(file).push(entry);
  }

  const files = [];
  let written = 0;
  for (const [name, entries] of groups) {
    const target = out.review(name);
    if (await exists(target) && !opts.overwrite) continue;      // never clobber an edited sheet
    const rows = entries.map(e => ({
      id: e.id,
      DECISION: e.decision?.action || '',
      subject: e.subject,
      question: e.question || '',
      recommended: e.recommended || '',
      confidence: e.confidence ?? '',
      reason: e.reason || '',
      status: e.status || '',
      option_1: e.options?.[0]?.label ?? '', score_1: e.options?.[0]?.score ?? '',
      option_2: e.options?.[1]?.label ?? '', score_2: e.options?.[1]?.score ?? '',
      option_3: e.options?.[2]?.label ?? '', score_3: e.options?.[2]?.score ?? '',
      signals: JSON.stringify(e.signals || {}),
      NOTE: e.decision?.note || '',
    }));
    await writeFileAtomic(target, toCsv(rows, { bom: cfg.csvBom }));
    files.push(target);
    written += rows.length;
  }

  const bundle = out.review('review-bundle.json');
  await writeJson(bundle, {
    '//': 'Machine form of the review queue. Answer in the DECISION column of the CSVs (MERGE / SEPARATE / SKIP / a natural key) and re-run resolve — answers are re-applied on every future run.',
    generatedAt: ctxNowIso(ctx), runId: ctxRunId(ctx), count: queue.length, queue,
  });
  files.push(bundle);
  return { written, files };
}

const REVIEW_FILES = Object.freeze({
  'resolve:teams': 'teams-to-merge.csv',
  'resolve:teams:blocked': 'teams-blocked.csv',
  'resolve:squads': 'squads-to-review.csv',
  'resolve:events': 'events-to-review.csv',
  'resolve:games': 'games-to-review.csv',
  'resolve:products': 'products-to-games.csv',
  'resolve:users': 'users-duplicates.csv',
  'transform:games': 'games-missing-time.csv',
});

/* ------------------------------------------------------------------ index */

/** One pass over the bundle, so the GHL build is O(n) instead of O(n²). */
export function buildIndex(entities) {
  const byId = rows => new Map((rows || []).map(r => [r.id, r]));
  const group = (rows, key) => {
    const m = new Map();
    for (const r of rows || []) {
      const k = r[key];
      if (!k) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return m;
  };

  const teams = byId(entities.teams);
  const squads = byId(entities.squads);
  const teamOfSquad = new Map([...squads.values()].map(s => [s.id, s.team_id]));
  const playerProfiles = byId(entities.player_profiles);

  const childrenOf = new Map();
  for (const u of entities.users || []) {
    if (!u.parent_user_id) continue;
    if (!childrenOf.has(u.parent_user_id)) childrenOf.set(u.parent_user_id, []);
    childrenOf.get(u.parent_user_id).push(u.id);
  }

  const consentSignedUserIds = new Set();
  for (const p of entities.player_profiles || []) {
    if (p.consent_status !== 'granted') continue;
    const child = (entities.users || []).find(u => u.id === p.user_id);
    if (child?.parent_user_id) consentSignedUserIds.add(child.parent_user_id);
    if (p.user_id) consentSignedUserIds.add(p.user_id);
  }

  return {
    teams, squads, teamOfSquad, playerProfiles,
    games: byId(entities.games),
    events: byId(entities.events),
    orders: byId(entities.orders),
    rolesByUser: group(entities.user_roles, 'user_id'),
    ordersByUser: group(entities.orders, 'user_id'),
    entitlementsByUser: group(entities.entitlements, 'user_id'),
    followsByUser: group(entities.follows, 'user_id'),
    playerProfilesByUser: group(entities.player_profiles, 'user_id'),
    childrenOf, consentSignedUserIds,
  };
}
