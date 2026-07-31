/* ============================================================
   load/idmap.js — the source→target ledger.

   THIS FILE IS THE FIX for "it just did not convert / overwrite".

   The previous migration had no memory. Every run was a first run, so
   rows were either duplicated or written past. This ledger gives the
   pipeline a memory that survives the process:

       (source_system, source_type, source_id)  ──► (target_type, target_id)
       + content_hash, first_seen_at, last_seen_at

   The relationship is many-to-many, and both directions matter:

     • MANY SOURCES → ONE TARGET is a merge. Four "Lakeland Eagles"
       posts become one team. Nothing is deleted to express that; the
       four ledger rows simply share a target_id, which is also what
       keeps all four old permalinks redirecting.
     • ONE SOURCE → MANY TARGETS is a fan-out. A `gfn_team` post is a
       team AND a squad; a game post is a game AND two event_squads
       rows; a WordPress user is an account AND several roles
       (CONTRACTS §4.3). Each of those is its own ledger edge.

   Four properties follow, and all four are load-bearing:

   1. IDEMPOTENCY.  target_id is ids.stableId(entity, natural_key) — a
      pure function of the data. Lose idmap.json entirely and the next
      run recomputes the same UUIDs, so the upserts still update instead
      of insert. The ledger is the fast path and the audit trail, never
      the source of truth for identity.
   2. CHANGE DETECTION.  content_hash separates create from update from
      unchanged. An unchanged row emits NO write.
   3. MERGES ARE PERMANENT.  When a row is re-parented or two targets
      collapse, the loser id is kept FOREVER as an alias pointing at the
      winner, so any id we ever handed out still resolves.
   4. NO SILENT DESTRUCTION.  Before anything is emitted the run is
      classified, and if it would orphan or re-parent more than
      `load.maxDestructivePercent` of the ledger (default 5%) it aborts
      with an explanation and demands --force.

   DRY RUN NOTE (the trap this avoids): a dry run must not tell the next
   real run "already done". A dry run reads out/idmap.json and writes
   out/idmap.dryrun.json. Only a --write run advances the real ledger.
   ============================================================ */

import { readJson, writeJson, appendJsonl, exists } from '../lib/fsx.js';
import { sourceKey as makeSourceKey, stableId, isUuid, shortRef } from '../lib/ids.js';
import { contentHash } from '../lib/hash.js';
import { nullLogger } from '../lib/log.js';

export const IDMAP_VERSION = 1;
export const DEFAULT_MAX_DESTRUCTIVE_PERCENT = 5;

/** create/update/unchanged are safe. conflict/orphan are the ones a human owns. */
export const ACTIONS = Object.freeze(['create', 'update', 'unchanged', 'conflict', 'orphan']);

export class DestructiveChangeError extends Error {
  constructor(message, report) {
    super(message);
    this.name = 'DestructiveChangeError';
    this.report = report;
  }
}

const SEP = '»';
const targetKey = (type, id) => `${type}|${id}`;
const groupKey = (sk, entity) => `${sk}${SEP}${entity}`;
const edgeKeyOf = (sk, entity, targetId) => `${sk}${SEP}${entity}${SEP}${targetId}`;

/**
 * @param {object} [opts]
 * @param {string} [opts.file]        out/idmap.json (read from)
 * @param {string} [opts.writeFile]   where save() writes (dry run → idmap.dryrun.json)
 * @param {string} [opts.logFile]     append-only audit, out/idmap.log.jsonl
 * @param {Date}   [opts.now]         ctx.now — ONE timestamp per run
 * @param {string} [opts.runId]
 * @param {object} [opts.log]
 * @param {number} [opts.maxDestructivePercent=5]
 * @param {boolean}[opts.force=false]
 * @param {boolean}[opts.dryRun]
 */
export function createIdMap(opts = {}) {
  const now = opts.now instanceof Date ? opts.now : new Date();
  const nowIso = now.toISOString();
  const log = opts.log || nullLogger;

  const state = {
    file: opts.file || null,
    writeFile: opts.writeFile || opts.file || null,
    logFile: opts.logFile || null,
    runId: opts.runId || nowIso.replace(/[:.]/g, '-'),
    dryRun: opts.dryRun ?? false,
    maxDestructivePercent: Number.isFinite(Number(opts.maxDestructivePercent))
      ? Number(opts.maxDestructivePercent) : DEFAULT_MAX_DESTRUCTIVE_PERCENT,
    force: Boolean(opts.force),

    edges: new Map(),           // edgeKey        -> IdMapEntry
    byGroup: new Map(),         // sourceKey»entity -> Set<edgeKey>
    bySource: new Map(),        // sourceKey      -> Set<edgeKey>
    byTarget: new Map(),        // entity|uuid    -> Set<edgeKey>
    primary: new Map(),         // sourceKey      -> entity (headline target)
    aliases: new Map(),         // loser id       -> {to, target_type, reason, at}

    covered: new Set(),         // 'system|type' processed this run
    seenEdges: new Set(),
    seenGroups: new Map(),      // sourceKey»entity -> Set<targetId> produced THIS run
    targetsThisRun: new Map(),  // entity|uuid -> {entity, id, action, natural_key}
    priorEdgeCount: 0,

    conflicts: [],
    orphans: [],
    aliasEvents: [],
    pendingLog: [],
    runs: [],
    finished: false,
  };

  // ---------------------------------------------------------------- internals

  const srcOf = e => makeSourceKey(e.source_system, e.source_type, e.source_id);
  const keyOf = e => edgeKeyOf(srcOf(e), e.target_type, e.target_id);

  function index(entry) {
    const sk = srcOf(entry);
    const k = keyOf(entry);
    state.edges.set(k, entry);
    push(state.byGroup, groupKey(sk, entry.target_type), k);
    push(state.bySource, sk, k);
    push(state.byTarget, targetKey(entry.target_type, entry.target_id), k);
    if (!state.primary.has(sk)) state.primary.set(sk, entry.target_type);
  }

  function deindex(entry) {
    const sk = srcOf(entry);
    const k = keyOf(entry);
    state.edges.delete(k);
    drop(state.byGroup, groupKey(sk, entry.target_type), k);
    drop(state.bySource, sk, k);
    drop(state.byTarget, targetKey(entry.target_type, entry.target_id), k);
  }

  function push(map, key, value) {
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(value);
  }

  function drop(map, key, value) {
    const set = map.get(key);
    if (!set) return;
    set.delete(value);
    if (!set.size) map.delete(key);
  }

  function audit(rec) {
    state.pendingLog.push({ ts: nowIso, run_id: state.runId, dry_run: state.dryRun, ...rec });
  }

  /** The headline edge for a source row — its primary entity, oldest target. */
  function primaryEntry(system, type, id) {
    const sk = makeSourceKey(system, type, id);
    const entity = state.primary.get(sk);
    const keys = (entity && state.byGroup.get(groupKey(sk, entity))) || state.bySource.get(sk);
    if (!keys || !keys.size) return null;
    return state.edges.get([...keys][0]) || null;
  }

  // ---------------------------------------------------------------- public API

  const api = {
    get version() { return IDMAP_VERSION; },
    get size() { return state.edges.size; },
    get file() { return state.file; },
    get writeFile() { return state.writeFile; },
    get dryRun() { return state.dryRun; },
    get priorEntryCount() { return state.priorEdgeCount; },

    /** Load out/idmap.json. A missing file is a first run, not an error. */
    async load(file = state.file) {
      state.file = file || state.file;
      if (!state.writeFile) state.writeFile = state.file;
      if (!state.file || !(await exists(state.file))) return api;

      const raw = await readJson(state.file, {});
      // Tolerate both shapes: this module's document and a bare array of rows
      // (what an older or hand-written ledger looks like).
      const doc = Array.isArray(raw) ? { entries: raw } : (raw || {});

      for (const entry of doc.entries || []) {
        if (!entry?.source_system || !entry?.target_id || !entry?.target_type) continue;
        index({
          source_system: String(entry.source_system),
          source_type: String(entry.source_type),
          source_id: String(entry.source_id),
          target_type: String(entry.target_type),
          target_id: String(entry.target_id),
          content_hash: entry.content_hash ?? null,
          source_url: entry.source_url ?? null,
          first_seen_at: entry.first_seen_at || nowIso,
          last_seen_at: entry.last_seen_at || entry.first_seen_at || nowIso,
          last_run_id: entry.last_run_id ?? null,
        });
      }
      for (const [sk, entity] of Object.entries(doc.primary || {})) state.primary.set(sk, entity);
      for (const a of doc.aliases || []) {
        if (!a?.from || !a?.to) continue;
        state.aliases.set(String(a.from), {
          to: String(a.to), target_type: a.target_type ?? null,
          reason: a.reason ?? null, at: a.at ?? nowIso,
        });
      }
      state.runs = Array.isArray(doc.runs) ? doc.runs.slice(-19) : [];
      state.priorEdgeCount = state.edges.size;
      log.debug?.(`idmap loaded — ${state.edges.size} edge(s) from ${state.primary.size} source row(s), ${state.aliases.size} alias(es)`);
      return api;
    },

    key: (system, type, id) => makeSourceKey(system, type, id),

    /**
     * CONTRACTS §6. Without `entity` this answers with the source row's primary
     * target; with it, the first edge into that entity.
     */
    get(system, type, id, entity = null) {
      if (!entity) return primaryEntry(system, type, id);
      const keys = state.byGroup.get(groupKey(makeSourceKey(system, type, id), entity));
      return keys && keys.size ? state.edges.get([...keys][0]) || null : null;
    },

    /** Every canonical row this source record produced. */
    edgesFor(system, type, id) {
      const keys = state.bySource.get(makeSourceKey(system, type, id));
      return keys ? [...keys].map(k => state.edges.get(k)).filter(Boolean) : [];
    },

    seen(system, type, id, entity = null) {
      return Boolean(api.get(system, type, id, entity));
    },

    /**
     * Resume check: known AND identical content hash.
     * The hash stored here is the CANONICAL row's hash, so an extractor calling
     * this with a raw-record hash can only ever fail to skip — never skip
     * something it should have re-read.
     */
    unchanged(system, type, id, hash, entity = null) {
      const e = api.get(system, type, id, entity);
      if (!e || hash === undefined || hash === null) return false;
      return e.content_hash === hash;
    },

    /** Every source row that became this target, oldest first. Drives redirects. */
    targetsFor(target_type, target_id) {
      const resolved = api.resolveTarget(target_id);
      const keys = state.byTarget.get(targetKey(target_type, resolved))
        || state.byTarget.get(targetKey(target_type, target_id));
      if (!keys) return [];
      return [...keys]
        .map(k => state.edges.get(k))
        .filter(Boolean)
        .sort((a, b) => String(a.first_seen_at).localeCompare(String(b.first_seen_at))
          || a.source_id.localeCompare(b.source_id, undefined, { numeric: true }))
        .map(e => ({ system: e.source_system, type: e.source_type, id: e.source_id, url: e.source_url }));
    },

    /**
     * Record one source→target edge.
     * @returns {{action:'create'|'update'|'unchanged', entry:object, previous:object|null}}
     */
    set(system, type, id, value = {}) {
      const { target_type, target_id, content_hash = null, url = null } = value;
      if (!target_type) throw new TypeError('idmap.set: target_type required');
      if (!target_id) throw new TypeError('idmap.set: target_id required');

      const sk = makeSourceKey(system, type, id);
      const k = edgeKeyOf(sk, target_type, target_id);
      state.covered.add(`${system}|${type}`);
      state.seenEdges.add(k);
      push(state.seenGroups, groupKey(sk, target_type), target_id);

      const previous = state.edges.get(k) || null;
      const action = !previous ? 'create'
        : (previous.content_hash !== null && previous.content_hash === content_hash) ? 'unchanged'
          : 'update';

      const entry = {
        source_system: String(system),
        source_type: String(type),
        source_id: String(id),
        target_type,
        target_id,
        content_hash,
        source_url: url ?? previous?.source_url ?? null,
        first_seen_at: previous?.first_seen_at || nowIso,
        last_seen_at: nowIso,
        last_run_id: state.runId,
      };
      index(entry);

      if (action !== 'unchanged') {
        audit({
          action, source_system: entry.source_system, source_type: entry.source_type,
          source_id: entry.source_id, target_type, target_id, content_hash,
        });
      }
      return { action, entry, previous };
    },

    /**
     * The call the load stage makes: record a whole canonical row and get back
     * what WOULD happen to it in the destination.
     *
     * Per-edge actions roll up to one per-row action, because "how many rows
     * will be created?" is the number the owner reads.
     *
     * @param {string} entity  canonical entity name ('teams')
     * @param {object} row     a canonical row with id / natural_key / _source
     * @returns {{action:string, target_id:string, hash:string, refs:object[], idMismatch:boolean}}
     */
    record(entity, row) {
      const target_id = row?.id;
      if (!target_id) throw new TypeError(`idmap.record(${entity}): row has no id`);
      const hash = row.content_hash || contentHash(row);

      // Safety net for rule 4: the id MUST be the deterministic one. A random
      // id here means the natural key was bypassed and every future run would
      // insert a duplicate. Report it; never silently rewrite it.
      let idMismatch = true;
      if (row.natural_key) {
        try { idMismatch = stableId(entity, row.natural_key) !== target_id; } catch { idMismatch = true; }
      }

      const refs = normalizeRefs(row, entity);
      const tk = targetKey(entity, target_id);
      // Snapshot BEFORE the set() calls index this target: "did anything
      // already point here?" is what separates a create from an update.
      const knownTarget = state.byTarget.has(tk);

      const actions = refs.map(r => api.set(r.system, r.type, r.id, {
        target_type: entity, target_id, content_hash: hash, url: r.url,
      }).action);

      let action;
      if (!knownTarget) action = 'create';
      else if (actions.length && actions.every(a => a === 'unchanged')) action = 'unchanged';
      else action = 'update';

      const prior = state.targetsThisRun.get(tk);
      if (prior) action = rankAction(prior.action) >= rankAction(action) ? prior.action : action;
      state.targetsThisRun.set(tk, {
        entity, id: target_id, action, hash,
        natural_key: row.natural_key ?? null,
        duplicate: Boolean(prior),
      });

      return { action, target_id, hash, refs, idMismatch, knownTarget };
    },

    /**
     * Merge bookkeeping: the loser id keeps resolving to the winner. Forever.
     * Called by resolve's merge decisions and by finish() on a re-parent.
     */
    alias(fromId, toId, meta = {}) {
      if (!fromId || !toId || fromId === toId) return null;
      const existing = state.aliases.get(fromId);
      if (existing && existing.to === toId) return existing;

      const finalTo = api.resolveTarget(toId);           // collapse A→B, B→C into A→C
      const rec = {
        to: finalTo, target_type: meta.target_type ?? null,
        reason: meta.reason ?? null, at: meta.at || nowIso,
      };
      state.aliases.set(fromId, rec);
      for (const [, v] of state.aliases) if (v.to === fromId) v.to = finalTo;

      state.aliasEvents.push({ from: fromId, ...rec });
      audit({ action: 'alias', from: fromId, to: finalTo, reason: rec.reason });

      // Any surviving edge still pointing at the loser now points at the winner,
      // so the next run reads "unchanged" instead of inventing a conflict.
      for (const entry of [...state.edges.values()]) {
        if (entry.target_id !== fromId) continue;
        deindex(entry);
        entry.target_id = finalTo;
        index(entry);
      }
      return rec;
    },

    /** Follow the alias chain to the surviving id. */
    resolveTarget(id) {
      let cur = id;
      for (let i = 0; i < 16 && state.aliases.has(cur); i++) cur = state.aliases.get(cur).to;
      return cur;
    },

    aliases() {
      return [...state.aliases.entries()].map(([from, v]) => ({ from, ...v }));
    },

    /**
     * Close the run: work out what moved and what disappeared.
     *
     *   re-parented — the source still exists but produced a DIFFERENT target
     *                 row than last time (its natural key changed). The old id
     *                 becomes a permanent alias for the new one.
     *   orphaned    — the source record was not seen at all this run, in a
     *                 source type this run DID read. Scoped that way so a
     *                 `--only=teams` run never reports every order as gone.
     */
    finish() {
      // Idempotent: the re-parent pass below REMOVES the stale edges it reports,
      // so running it twice would quietly empty the conflict list.
      if (state.finished) return api.plan();
      state.conflicts = [];
      state.orphans = [];

      for (const [gk, targetIds] of state.seenGroups) {
        const known = state.byGroup.get(gk);
        if (!known) continue;
        for (const edgeKey of [...known]) {
          const entry = state.edges.get(edgeKey);
          if (!entry || targetIds.has(entry.target_id)) continue;
          const moved = [...targetIds];
          state.conflicts.push({
            source: { system: entry.source_system, type: entry.source_type, id: entry.source_id },
            from: { target_type: entry.target_type, target_id: entry.target_id },
            to: { target_type: entry.target_type, target_id: moved.length === 1 ? moved[0] : null, candidates: moved },
            kind: 're-parented',
            first_seen_at: entry.first_seen_at,
          });
          deindex(entry);
          if (moved.length === 1) {
            api.alias(entry.target_id, moved[0], {
              target_type: entry.target_type,
              reason: `${entry.source_system}:${entry.source_type}:${entry.source_id} now resolves here`,
            });
          }
        }
      }

      for (const [k, entry] of state.edges) {
        if (state.seenEdges.has(k)) continue;
        if (!state.covered.has(`${entry.source_system}|${entry.source_type}`)) continue;
        if (state.seenGroups.has(groupKey(srcOf(entry), entry.target_type))) continue;   // handled above
        state.orphans.push({
          source: { system: entry.source_system, type: entry.source_type, id: entry.source_id },
          target_type: entry.target_type, target_id: entry.target_id,
          first_seen_at: entry.first_seen_at, last_seen_at: entry.last_seen_at,
        });
      }
      state.orphans.sort((a, b) => `${a.source.type}${a.source.id}`
        .localeCompare(`${b.source.type}${b.source.id}`, undefined, { numeric: true }));

      state.finished = true;
      return api.plan();
    },

    /**
     * What this run would do, per entity — the "what happens if I run this for
     * real" table. create/update/unchanged count TARGET ROWS; conflict and
     * orphan count SOURCE rows that moved or vanished, which is a different
     * dimension and is labelled as such in the report.
     */
    plan() {
      const byEntity = {};
      const blank = () => ({ create: 0, update: 0, unchanged: 0, conflict: 0, orphan: 0, total: 0 });
      for (const t of state.targetsThisRun.values()) {
        byEntity[t.entity] ||= blank();
        byEntity[t.entity][t.action] += 1;
        byEntity[t.entity].total += 1;
      }
      for (const c of state.conflicts) {
        byEntity[c.from.target_type] ||= blank();
        byEntity[c.from.target_type].conflict += 1;
      }
      for (const o of state.orphans) {
        byEntity[o.target_type] ||= blank();
        byEntity[o.target_type].orphan += 1;
      }

      const totals = blank();
      for (const counts of Object.values(byEntity)) {
        for (const k of Object.keys(totals)) totals[k] += counts[k] || 0;
      }

      const scopedExisting = [...state.edges.values()]
        .filter(e => state.covered.has(`${e.source_system}|${e.source_type}`)).length || state.edges.size;
      const destructive = state.orphans.length + state.conflicts.length;

      return {
        runId: state.runId,
        dryRun: state.dryRun,
        byEntity, totals,
        sourceRows: state.seenGroups.size,
        ledgerRows: state.edges.size,
        priorLedgerRows: state.priorEdgeCount,
        scopedExisting,
        destructive: {
          orphans: state.orphans.length,
          reparented: state.conflicts.length,
          count: destructive,
          percent: scopedExisting ? Math.round((destructive / scopedExisting) * 10000) / 100 : 0,
          threshold: state.maxDestructivePercent,
        },
        conflicts: state.conflicts,
        orphans: state.orphans,
        aliases: api.aliases(),
        merges: api.merges(),
      };
    },

    /** Targets with more than one source row — every merge, with its sources. */
    merges() {
      const out = [];
      for (const [tk, keys] of state.byTarget) {
        const sources = new Map();
        for (const k of keys) {
          const e = state.edges.get(k);
          if (!e) continue;
          sources.set(srcOf(e), { system: e.source_system, type: e.source_type, id: e.source_id, url: e.source_url });
        }
        if (sources.size < 2) continue;
        const i = tk.indexOf('|');
        out.push({
          target_type: tk.slice(0, i), target_id: tk.slice(i + 1), count: sources.size,
          sources: [...sources.values()].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true })),
        });
      }
      return out.sort((a, b) => b.count - a.count || a.target_id.localeCompare(b.target_id));
    },

    /**
     * Refuse destructive surprises. Throws DestructiveChangeError unless the
     * caller passes force (CLI `--force`).
     */
    assertSafe(options = {}) {
      if (!state.finished) api.finish();
      const plan = api.plan();
      const force = options.force ?? state.force;
      const threshold = Number.isFinite(Number(options.maxDestructivePercent))
        ? Number(options.maxDestructivePercent) : state.maxDestructivePercent;
      const d = plan.destructive;

      const unsafe = state.priorEdgeCount > 0 && d.count > 0 && d.percent > threshold;
      const report = {
        ...d, threshold, safe: !unsafe, forced: Boolean(force && unsafe),
        examples: { orphans: plan.orphans.slice(0, 10), reparented: plan.conflicts.slice(0, 10) },
      };
      if (!unsafe) return report;

      if (force) {
        log.warn?.(`idmap: ${d.count} destructive change(s) (${d.percent}% > ${threshold}%) applied because --force was given`);
        return report;
      }

      throw new DestructiveChangeError([
        `Refusing to load: this run would remove or move ${d.count} of ${plan.scopedExisting} known source records (${d.percent}%, limit ${threshold}%).`,
        '',
        `  ${d.orphans} record(s) present in a previous run are missing from this one — they would be dropped.`,
        `  ${d.reparented} record(s) now resolve to a DIFFERENT row than before — they would move.`,
        '',
        'That usually means the source was read incompletely — a partial SQL dump,',
        'a blocked REST route, an interrupted extract, or a --limit left on — not',
        'that the owner deleted half his site.',
        '',
        'What to do:',
        '  1. Open out/report.html → "What would change" and confirm each row.',
        '  2. Re-run extract without --limit and with every source configured.',
        '  3. If the removals are genuinely correct, re-run with --force.',
        '',
        ...plan.orphans.slice(0, 5).map(o => `  gone:  ${o.source.system}:${o.source.type}:${o.source.id} → ${o.target_type} ${shortRef(o.target_id)}`),
        ...plan.conflicts.slice(0, 5).map(c => `  moved: ${c.source.system}:${c.source.type}:${c.source.id} ${shortRef(c.from.target_id)} → ${c.to.target_id ? shortRef(c.to.target_id) : '(several)'}`),
      ].join('\n'), report);
    },

    /**
     * Persist. A dry run writes the preview file so it can never convince the
     * next real run that the work is already done.
     */
    async save(options = {}) {
      const file = options.file || state.writeFile || state.file;
      if (!file) return null;
      if (!state.finished) api.finish();

      const plan = api.plan();
      const runs = [...state.runs, {
        run_id: state.runId, at: nowIso, dry_run: state.dryRun,
        counts: plan.totals, destructive: plan.destructive,
      }].slice(-20);

      await writeJson(file, {
        '//': 'GameFilmNow migration ledger. One row per (source record → canonical row). Several rows sharing a target_id is a merge; one source with several rows is a fan-out. Deleting this file is safe — ids are deterministic and it rebuilds — but you lose change detection and the audit trail.',
        version: IDMAP_VERSION,
        updatedAt: nowIso,
        dryRun: state.dryRun,
        counts: { entries: state.edges.size, sourceRows: state.primary.size, aliases: state.aliases.size },
        runs,
        aliases: api.aliases().sort((a, b) => a.from.localeCompare(b.from)),
        // A source row's headline entity, so the destination's idmap table
        // (UNIQUE on the source triple) stays stable from run to run.
        primary: Object.fromEntries([...state.primary.entries()].sort((a, b) => a[0].localeCompare(b[0]))),
        entries: api.entries(),
      });

      if (state.logFile && state.pendingLog.length) {
        await appendJsonl(state.logFile, state.pendingLog);
        state.pendingLog = [];
      }
      return file;
    },

    /** Ledger rows, sorted so two runs produce byte-identical files. */
    entries() {
      return [...state.edges.values()].sort((a, b) =>
        a.source_system.localeCompare(b.source_system)
        || a.source_type.localeCompare(b.source_type)
        || a.source_id.localeCompare(b.source_id, undefined, { numeric: true })
        || a.target_type.localeCompare(b.target_type)
        || a.target_id.localeCompare(b.target_id));
    },

    /**
     * Rows shaped for the canonical `idmap` entity / SQL table.
     * PRIMARY edges only: that table is UNIQUE on the source triple, so the
     * extra edges live in out/idmap.json — which is the authoritative ledger.
     */
    toEntityRows() {
      const seen = new Set();
      const rows = [];
      for (const e of api.entries()) {
        const sk = srcOf(e);
        if (state.primary.get(sk) !== e.target_type || seen.has(sk)) continue;
        seen.add(sk);
        rows.push({
          source_system: e.source_system,
          source_type: e.source_type,
          source_id: e.source_id,
          target_type: e.target_type,
          target_id: e.target_id,
          content_hash: e.content_hash ?? null,
          first_seen_at: e.first_seen_at,
          last_seen_at: e.last_seen_at,
        });
      }
      return rows;
    },

    /** What this run decided for one canonical row. */
    actionFor(entity, id) {
      return state.targetsThisRun.get(targetKey(entity, id))?.action || null;
    },

    changedIds(entity) {
      const out = new Set();
      for (const t of state.targetsThisRun.values()) {
        if (t.entity === entity && t.action !== 'unchanged') out.add(t.id);
      }
      return out;
    },

    stats() {
      return {
        entries: state.edges.size,
        sourceRows: state.primary.size,
        aliases: state.aliases.size,
        seenThisRun: state.seenEdges.size,
        conflicts: state.conflicts.length,
        orphans: state.orphans.length,
        merges: api.merges().length,
      };
    },

    /** Test seam: forget everything (does not touch disk). */
    _reset() {
      for (const m of [state.edges, state.byGroup, state.bySource, state.byTarget,
        state.primary, state.aliases, state.seenGroups, state.targetsThisRun]) m.clear();
      state.covered.clear(); state.seenEdges.clear();
      state.conflicts = []; state.orphans = []; state.aliasEvents = []; state.pendingLog = [];
      state.priorEdgeCount = 0; state.finished = false;
      return api;
    },
  };

  return api;
}

/**
 * Open the ledger for a ctx. THE entry point the CLI uses to build ctx.idmap.
 *   ctx.idmap = await openIdMap(ctx);
 */
export async function openIdMap(ctx, opts = {}) {
  const out = ctx?.out ?? null;
  const dryRun = opts.dryRun ?? ctx?.dryRun ?? ctx?.config?.run?.dryRun ?? true;
  const file = opts.file ?? out?.idmap ?? null;
  const writeFile = dryRun && file ? file.replace(/\.json$/, '.dryrun.json') : file;
  const map = createIdMap({
    file,
    writeFile,
    logFile: opts.logFile ?? (out ? out.root('idmap.log.jsonl') : null),
    now: ctx?.now,
    runId: ctx?.runId,
    log: ctx?.log,
    dryRun,
    force: opts.force ?? ctx?.config?.load?.force ?? false,
    maxDestructivePercent: opts.maxDestructivePercent
      ?? ctx?.config?.load?.maxDestructivePercent
      ?? DEFAULT_MAX_DESTRUCTIVE_PERCENT,
  });
  await map.load();
  return map;
}

// ---------------------------------------------------------------- helpers

function normalizeRefs(row, entity) {
  const s = row?._source;
  const list = Array.isArray(s) ? s : s ? [s] : [];
  const refs = list
    .filter(r => r && r.system && r.type !== undefined && r.id !== undefined && r.id !== null)
    .map(r => ({ system: String(r.system), type: String(r.type), id: String(r.id), url: r.url ?? null }));
  if (refs.length) return refs;
  // A derived row (an entitlement, a synthesized season) still needs a ledger
  // edge, or a re-run cannot tell "unchanged" from "new".
  return [{ system: 'manual', type: entity, id: String(row.natural_key || row.id), url: null }];
}

function rankAction(a) {
  return { conflict: 4, create: 3, update: 2, unchanged: 1 }[a] ?? 0;
}

/** True when `id` is the deterministic id for (entity, natural_key). */
export function isDeterministicId(entity, naturalKey, id) {
  if (!isUuid(id) || !naturalKey) return false;
  try { return stableId(entity, naturalKey) === id; } catch { return false; }
}
