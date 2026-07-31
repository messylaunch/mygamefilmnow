/* ============================================================
   load/emit-json.js — the canonical bundle.

   Reads out/canonical/<entity>.jsonl (whatever transform wrote), and:

     1. VALIDATES every row against schema/canonical.schema.json plus the
        machine facts in schema/types.js. A bad row is quarantined to
        out/canonical/_rejected.jsonl with the reason attached — never
        dropped, never silently repaired.
     2. CHECKS REFERENTIAL INTEGRITY the way the destination's foreign
        keys would, so a broken link surfaces here instead of halfway
        through a psql run with half the tables loaded.
     3. CLASSIFIES every row through the idmap: create / update /
        unchanged / conflict. This is the number the owner reads.
     4. REWRITES each entity file sorted by natural_key, so two runs over
        the same source produce byte-identical files (CONTRACTS §13).
     5. Emits out/canonical/bundle.json (schema-shaped) and
        out/gfn-migration-bundle.json (the manifest: counts, sha256 per
        file, schema version, run id, provenance).
   ============================================================ */

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { writeJsonl, writeJson, appendJsonl, exists, removeFile, readJson } from '../lib/fsx.js';
import { contentHash } from '../lib/hash.js';
import { stableId } from '../lib/ids.js';
import { ENTITY_ORDER, ENTITY_FILES, SCHEMA_VERSION, PII_ENTITIES } from '../../schema/types.js';
import {
  addIssue, countUp, ctxLog, ctxNowIso, ctxOut, ctxRunId, isDryRun,
  loadConfig, readCanonical, stableRow,
} from './_common.js';
import {
  loadSchema, validateEntityRow, validateValue, findDanglingReferences, findDuplicateKeys,
} from './validate.js';

/**
 * Entities the ledger does not track. They are derived from the rows that ARE
 * tracked (a redirect belongs to whatever page it points at) and they have no
 * uuid identity of their own — `redirects` is keyed on the old path, `idmap` is
 * the ledger, and `migration_issues` is this run's commentary.
 */
export const LEDGER_SKIP = new Set(['redirects', 'idmap', 'migration_issues']);

/**
 * Entities whose JSON Schema is closed (`additionalProperties: false`). Rows for
 * these are trimmed to exactly their allowed fields before validation, so a
 * stray bookkeeping field from an earlier run heals itself instead of
 * quarantining every redirect on the second run.
 */
export const CLOSED_SCHEMA = new Set(['redirects', 'idmap']);

const CLOSED_FIELDS = Object.freeze({
  redirects: ['old_path', 'new_path', 'status_code', 'note'],
  idmap: ['source_system', 'source_type', 'source_id', 'target_type', 'target_id',
    'content_hash', 'first_seen_at', 'last_seen_at'],
});

function sanitizeDerived(entity, row) {
  const allowed = CLOSED_FIELDS[entity];
  if (!allowed || !row || typeof row !== 'object') return row;
  const out = {};
  for (const k of allowed) if (row[k] !== undefined) out[k] = row[k];
  return out;
}

export const descriptor = {
  name: 'canonical',
  requires: ['transform'],
  writes: ['canonical/*.jsonl', 'canonical/bundle.json', 'gfn-migration-bundle.json'],
};

/**
 * CONTRACTS §4.4
 * @param {object} ctx
 * @param {{entities?:object, validate?:boolean, writeBundle?:boolean}} [opts]
 * @returns {Promise<{written:Record<string,number>, files:string[], plan:object,
 *                    rejected:number, counts:Record<string,number>, manifest:object}>}
 */
export async function loadCanonical(ctx, opts = {}) {
  const log = ctxLog(ctx, 'load:canonical');
  const out = ctxOut(ctx);
  const cfg = loadConfig(ctx);
  await out.ensureAll?.();

  const schema = opts.validate === false ? null : await loadSchema();
  const entities = await readCanonical(ctx, opts);

  const rejectedPath = out.canonical('_rejected.jsonl');
  await removeFile(rejectedPath);           // this run's rejects, not last run's

  const accepted = {};
  const counts = {};
  const rejected = [];
  const warnings = [];

  // ---- 1 · validate ------------------------------------------------------
  for (const entity of ENTITY_ORDER) {
    const rows = entities[entity] || [];
    const keep = [];
    for (const raw of rows) {
      const row = sanitizeDerived(entity, raw);
      const result = schema
        ? validateEntityRow(entity, row, schema)
        : { ok: true, errors: [], warnings: [] };

      if (!result.ok) {
        rejected.push({ entity, errors: result.errors, row: redactIfPii(entity, row) });
        continue;
      }
      for (const w of result.warnings) warnings.push({ entity, id: row.id, warning: w });
      // content_hash is part of the entity envelope — but NOT on the derived
      // tables, whose schema is closed. Stamping one there would make the row
      // invalid on the next run, which is a self-inflicted data loss.
      if (!row.content_hash && !CLOSED_SCHEMA.has(entity)) row.content_hash = contentHash(row);
      keep.push(row);
    }
    accepted[entity] = keep;
    counts[entity] = keep.length;
  }

  // ---- 2 · duplicates and dangling references ----------------------------
  for (const entity of ENTITY_ORDER) {
    for (const dupe of findDuplicateKeys(accepted[entity])) {
      addIssue(ctx, {
        severity: 'blocker', area: 'load:canonical', source_ref: `${entity}:${dupe.key}`,
        message: `Two ${entity} rows share the natural key "${dupe.key}" — they would fight over one destination row on every run.`,
        suggested_fix: 'Either they are the same thing (merge them in resolve) or the natural key is missing a distinguishing field. Check out/review/.',
        context: { entity, key: dupe.key, ids: [dupe.first.id, dupe.second.id] },
      });
    }
  }

  const dangling = findDanglingReferences(accepted);
  for (const d of dangling.slice(0, 200)) {
    addIssue(ctx, {
      severity: 'blocker', area: 'load:canonical', source_ref: `${d.entity}:${d.row.id}`,
      message: `${d.entity}.${d.field} points at ${d.target} ${d.value}, which is not in this bundle — the destination's foreign key would reject the row.`,
      suggested_fix: `Re-run transform for ${d.target}, or clear ${d.entity}.${d.field} if the reference is genuinely gone.`,
      context: { entity: d.entity, field: d.field, value: d.value, target: d.target, natural_key: d.row.natural_key ?? null },
    });
  }
  if (dangling.length > 200) {
    addIssue(ctx, {
      severity: 'blocker', area: 'load:canonical', source_ref: 'bundle',
      message: `${dangling.length} rows point at entities that are not in this bundle (only the first 200 are itemised).`,
      suggested_fix: 'This is usually a stage that did not finish. Re-run the whole pipeline before loading.',
    });
  }

  // ---- 3 · classify through the idmap ------------------------------------
  const idmap = ctx?.idmap ?? null;
  const actions = {};
  const idMismatches = [];
  if (idmap?.record) {
    for (const entity of ENTITY_ORDER) {
      if (LEDGER_SKIP.has(entity)) continue;      // derived artifacts, not source rows
      const per = { create: 0, update: 0, unchanged: 0, conflict: 0 };
      for (const row of accepted[entity]) {
        const res = idmap.record(entity, row);
        per[res.action] = (per[res.action] || 0) + 1;
        row._action = res.action;
        if (res.idMismatch && entity !== 'redirects' && entity !== 'migration_issues') {
          idMismatches.push({ entity, id: row.id, natural_key: row.natural_key ?? null });
        }
      }
      actions[entity] = per;
      countUp(ctx, `load:${entity}`, accepted[entity].length);
    }
  }
  for (const m of idMismatches.slice(0, 25)) {
    addIssue(ctx, {
      severity: 'blocker', area: 'load:idmap', source_ref: `${m.entity}:${m.id}`,
      message: `${m.entity} row ${m.id} was not built with ids.stableId(entity, natural_key) — re-running the migration would insert a duplicate instead of updating it.`,
      suggested_fix: 'In transform, finish every entity with ids.withId(entity, row). Never randomUUID().',
      context: m,
    });
  }

  // ---- 3b · the ledger and the punch list are entities too ---------------
  // They are produced BY this stage rather than by transform, so they are
  // filled in here — the bundle is supposed to be the whole picture.
  // Live values win over whatever a previous run left on disk — a stale punch
  // list is worse than none.
  if (idmap?.toEntityRows) accepted.idmap = idmap.toEntityRows();
  if (ctx?.issues?.all) accepted.migration_issues = issueRows(ctx);
  counts.idmap = accepted.idmap.length;
  counts.migration_issues = accepted.migration_issues.length;

  // ---- 4 · write ---------------------------------------------------------
  const files = [];
  const written = {};
  for (const entity of ENTITY_ORDER) {
    const rows = [...accepted[entity]].sort(byNaturalKey);
    const file = out.canonical(ENTITY_FILES[entity]);
    if (!rows.length && !(await exists(file))) { written[entity] = 0; continue; }
    await writeJsonl(file, rows.map(r => stableRow(stripInternal(r))));
    written[entity] = rows.length;
    files.push(file);
  }

  if (rejected.length) {
    await appendJsonl(rejectedPath, rejected.map(r => ({
      quarantinedAt: ctxNowIso(ctx), runId: ctxRunId(ctx), ...r,
    })));
    files.push(rejectedPath);
    for (const r of rejected.slice(0, 50)) {
      addIssue(ctx, {
        severity: 'blocker', area: 'load:canonical', source_ref: `${r.entity}:${r.row?.natural_key ?? r.row?.id ?? '?'}`,
        message: `A ${singular(r.entity)} row failed validation and was quarantined: ${r.errors[0]}`,
        suggested_fix: `See out/canonical/_rejected.jsonl. Fix it in transform — this row will NOT reach the new platform.`,
        context: { entity: r.entity, errors: r.errors.slice(0, 5) },
      });
    }
  }

  const plan = idmap?.finish ? idmap.finish() : { byEntity: actions, totals: rollUp(actions) };

  // ---- 5 · bundle + manifest --------------------------------------------
  const total = Object.values(written).reduce((a, b) => a + b, 0);
  const bundle = {
    meta: bundleMeta(ctx, cfg, written),
    entities: Object.fromEntries(ENTITY_ORDER.map(e => [e, accepted[e].map(stripInternal)])),
  };

  let bundleFile = null;
  if (opts.writeBundle !== false && total <= cfg.bundleMaxRows) {
    bundleFile = out.canonical('bundle.json');
    await writeJson(bundleFile, bundle);
    files.push(bundleFile);
    if (schema) {
      const bundleErrors = validateBundle(bundle, schema);
      for (const e of bundleErrors.slice(0, 10)) {
        addIssue(ctx, {
          severity: 'blocker', area: 'load:canonical', source_ref: 'bundle.json',
          message: `out/canonical/bundle.json does not match canonical.schema.json: ${e.path} ${e.message}`,
          suggested_fix: 'The bundle header (meta) is built by load/emit-json.js — this is a pipeline bug, not a data problem.',
        });
      }
    }
  } else if (total > cfg.bundleMaxRows) {
    log.info(`bundle.json skipped — ${total} rows over the ${cfg.bundleMaxRows} row limit; use the JSONL files`);
  }

  const manifest = await writeManifest(ctx, {
    cfg, counts: written, files, plan, rejected: rejected.length,
    warnings: warnings.length, dangling: dangling.length, bundleFile,
  });

  await writeJson(out.state('load.json'), {
    runId: ctxRunId(ctx), generatedAt: ctxNowIso(ctx), dryRun: isDryRun(ctx),
    counts: written, actions: plan.byEntity ?? actions, plan,
    rejected: rejected.map(r => ({ entity: r.entity, errors: r.errors, natural_key: r.row?.natural_key ?? null })),
    warnings: warnings.slice(0, 500),
    dangling: dangling.slice(0, 200).map(d => ({ entity: d.entity, field: d.field, value: d.value, target: d.target, id: d.row.id })),
    idMismatches: idMismatches.slice(0, 200),
  });

  log.info(`canonical loaded — ${total} row(s) across ${Object.values(written).filter(Boolean).length} entities`
    + `${rejected.length ? `, ${rejected.length} quarantined` : ''}`);

  return { written, files, plan, rejected: rejected.length, counts: written, manifest, bundle };
}

/* ------------------------------------------------------------------ issues */

/**
 * The Issue collector's contents, shaped as `migration_issues` rows with a
 * deterministic id — so re-running updates the same rows instead of piling up
 * a new copy of the punch list every time.
 */
export function issueRows(ctx) {
  const all = ctx?.issues?.all?.() || [];
  const seen = new Set();
  const rows = [];
  for (const i of all) {
    const source_ref = typeof i.source_ref === 'object' && i.source_ref !== null
      ? `${i.source_ref.system}:${i.source_ref.type}:${i.source_ref.id}`
      : (i.source_ref ?? null);
    const key = `${i.area}|${source_ref ?? ''}|${i.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      id: stableId('migration_issues', key),
      severity: i.severity || 'info',
      area: i.area || 'unknown',
      source_ref,
      message: i.message,
      suggested_fix: i.suggested_fix ?? null,
      context: i.context ?? null,
      resolved: Boolean(i.resolved),
    });
  }
  return rows;
}

/* ------------------------------------------------------------------ manifest */

export async function writeManifest(ctx, { cfg, counts, files, plan, rejected, warnings, dangling, bundleFile }) {
  const out = ctxOut(ctx);
  const checksums = {};
  for (const f of files) {
    try {
      const buf = await readFile(f);
      checksums[path.relative(out.dir, f).split(path.sep).join('/')] = {
        sha256: createHash('sha256').update(buf).digest('hex'),
        bytes: buf.length,
      };
    } catch { /* a file we could not read is reported by its own emitter */ }
  }

  const manifest = {
    '//': 'The manifest for one migration run. Hand this to whoever applies the load; the checksums prove the files are the ones this run produced.',
    schemaVersion: SCHEMA_VERSION,
    bundleVersion: 1,
    runId: ctxRunId(ctx),
    generatedAt: ctxNowIso(ctx),
    dryRun: isDryRun(ctx),
    quiet: {
      suppressNotifications: cfg.quiet,
      ghlTransmitted: false,
      emailsSent: 0,
      note: 'Rule 5: a migration run never contacts a customer. Every emitted user row carries suppress_notifications = true, and out/ghl/ is files only.',
    },
    source: {
      system: ctx?.config?.source?.system ?? 'wordpress',
      wpUrl: ctx?.config?.source?.wpUrl || null,
      fixtures: Boolean(ctx?.config?.run?.useFixtures),
      offline: Boolean(ctx?.config?.run?.offline),
      sqlDump: Boolean(ctx?.config?.source?.sqlDumpPath),
      wxr: Boolean(ctx?.config?.source?.wxrPath),
    },
    timezone: cfg.timezone,
    currency: cfg.currency,
    counts,
    totals: {
      rows: Object.values(counts).reduce((a, b) => a + b, 0),
      rejected, warnings, danglingReferences: dangling,
    },
    idmap: plan?.totals ? {
      actions: plan.totals,
      byEntity: plan.byEntity,
      destructive: plan.destructive ?? null,
      merges: (plan.merges || []).length,
      aliases: (plan.aliases || []).length,
    } : null,
    files: Object.keys(checksums).sort(),
    checksums,
    bundle: bundleFile ? path.relative(out.dir, bundleFile).split(path.sep).join('/') : null,
    applyOrder: ENTITY_ORDER,
  };

  await writeJson(out.root('gfn-migration-bundle.json'), manifest);
  return manifest;
}

function bundleMeta(ctx, cfg, counts) {
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: ctxNowIso(ctx),
    source: {
      system: sourceSystemOf(ctx),
      wpUrl: ctx?.config?.source?.wpUrl || '',
      extractedAt: ctxNowIso(ctx),
    },
    timezone: cfg.timezone,
    currency: cfg.currency,
    dryRun: isDryRun(ctx),
    counts,
    pipelineVersion: `gfn-migration/${SCHEMA_VERSION}`,
  };
}

function sourceSystemOf(ctx) {
  if (ctx?.config?.source?.sqlDumpPath) return 'sqldump';
  if (ctx?.config?.source?.wxrPath) return 'wxr';
  return 'wp';
}

function validateBundle(bundle, schema) {
  // The envelope only: every row was validated individually a moment ago, and
  // re-walking them here would double the cost of a big run for nothing.
  const shallow = { meta: bundle.meta, entities: Object.fromEntries(Object.keys(bundle.entities).map(k => [k, []])) };
  return validateValue(shallow, schema, schema);
}

/* ------------------------------------------------------------------ helpers */

function byNaturalKey(a, b) {
  const ka = a.natural_key ?? a.old_path ?? a.id ?? '';
  const kb = b.natural_key ?? b.old_path ?? b.id ?? '';
  return String(ka).localeCompare(String(kb), undefined, { numeric: true }) || String(a.id ?? '').localeCompare(String(b.id ?? ''));
}

/** `_action` is this run's bookkeeping — it must not leak into the bundle. */
function stripInternal(row) {
  if (!row || typeof row !== 'object') return row;
  const { _action, ...rest } = row;
  return rest;
}

/** Quarantined PII never lands in a file the owner might email around. */
function redactIfPii(entity, row) {
  if (!PII_ENTITIES.includes(entity)) return row;
  const clone = { ...row };
  for (const k of ['email', 'billing_email', 'phone', 'password_hash', 'first_name', 'last_name', 'display_name', 'billing_name']) {
    if (clone[k]) clone[k] = maskValue(String(clone[k]));
  }
  return clone;
}

function maskValue(s) {
  if (s.includes('@')) {
    const [u, d] = s.split('@');
    return `${u.slice(0, 2)}***@${d}`;
  }
  return s.length <= 3 ? '***' : `${s.slice(0, 2)}***`;
}

function rollUp(actions) {
  const totals = { create: 0, update: 0, unchanged: 0, conflict: 0, orphan: 0, total: 0 };
  for (const per of Object.values(actions)) {
    for (const [k, v] of Object.entries(per)) { totals[k] = (totals[k] || 0) + v; totals.total += v; }
  }
  return totals;
}

function singular(entity) {
  return entity.replace(/ies$/, 'y').replace(/s$/, '');
}

/** Re-read a manifest written by an earlier run (used by report/). */
export async function readManifest(ctx) {
  const out = ctxOut(ctx);
  return readJson(out.root('gfn-migration-bundle.json'), null);
}
