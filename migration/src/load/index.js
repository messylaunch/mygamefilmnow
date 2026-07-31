/* ============================================================
   load/index.js — the load stage front door.

   Order is not negotiable:

     idmap ready → canonical (validate + classify) → SAFETY GATE
        → sql → csv → ghl → redirects → review → idmap saved

   The safety gate is the whole reason this stage has an orchestrator.
   Nothing is emitted until the run has been classified and checked for
   destructive surprises, because artifacts that look authoritative are
   exactly what got applied last time.
   ============================================================ */

import { writeJson, writeJsonl } from '../lib/fsx.js';
import { ENTITY_ORDER } from '../../schema/types.js';
import { addIssue, ctxLog, ctxNowIso, ctxOut, ctxRunId, isDryRun, loadConfig } from './_common.js';
import { openIdMap, createIdMap, DestructiveChangeError } from './idmap.js';
import { loadCanonical, readManifest, issueRows, writeManifest } from './emit-json.js';
import { emitSql, emitEntitySql } from './emit-sql.js';
import { emitCsvs, emitGhl, emitReviewCsvs } from './emit-csv.js';
import { emitRedirects } from './emit-redirects.js';

export { openIdMap, createIdMap, DestructiveChangeError, IDMAP_VERSION, isDeterministicId } from './idmap.js';
export { loadCanonical, readManifest, issueRows, writeManifest, LEDGER_SKIP } from './emit-json.js';
export { emitSql, emitEntitySql, literal, sqlText, quoteIdent } from './emit-sql.js';
export { emitCsvs, emitGhl, emitReviewCsvs, buildIndex, classifyContact, consentBasis, GHL_TAGS, GHL_CUSTOM_FIELDS } from './emit-csv.js';
export { emitRedirects, toPath, toTarget } from './emit-redirects.js';
export { loadSchema, validateEntityRow, findDanglingReferences, findDuplicateKeys, REFERENCES } from './validate.js';
export { TABLES, SQL_ENTITIES, columnNames, rowValues } from './columns.js';

export const descriptor = {
  name: 'load',
  requires: ['transform'],
  writes: ['canonical/', 'sql/', 'csv/', 'ghl/', 'redirects*', 'gfn-migration-bundle.json'],
};

/**
 * Run the whole load stage.
 * @param {object} ctx
 * @param {{entities?:object, force?:boolean, only?:string[], sqlMode?:string}} [opts]
 * @returns {Promise<object>} summary, also written to out/state/load.json
 */
export async function runLoad(ctx, opts = {}) {
  const log = ctxLog(ctx, 'load');
  const out = ctxOut(ctx);
  const cfg = loadConfig(ctx);
  await out.ensureAll?.();

  // The CLI normally supplies ctx.idmap; a `--only=load` re-run may not.
  if (!ctx.idmap) ctx.idmap = await openIdMap(ctx, { force: opts.force });

  // `--only` may name entities (teams, games) or emitters (sql, ghl). Only the
  // emitter form means anything here, and a list that names none of them must
  // NOT silently produce an empty load.
  const EMITTERS = ['sql', 'csv', 'ghl', 'redirects', 'review'];
  const asked = (opts.only || []).filter(n => EMITTERS.includes(n));
  const want = name => !asked.length || asked.includes(name);

  const result = {
    runId: ctxRunId(ctx), generatedAt: ctxNowIso(ctx), dryRun: isDryRun(ctx),
    counts: {}, files: [], stages: {},
  };

  // ---- 1 · canonical: validate, classify, rewrite ------------------------
  const canonical = await loadCanonical(ctx, opts);
  result.counts = canonical.written;
  result.files.push(...canonical.files);
  result.stages.canonical = { rows: sum(canonical.written), rejected: canonical.rejected };
  result.plan = canonical.plan;

  // ---- 2 · the safety gate ----------------------------------------------
  try {
    result.safety = ctx.idmap.assertSafe({
      force: opts.force ?? cfg.force,
      maxDestructivePercent: opts.maxDestructivePercent ?? cfg.maxDestructivePercent,
    });
  } catch (err) {
    if (!(err instanceof DestructiveChangeError)) throw err;
    addIssue(ctx, {
      severity: 'blocker', area: 'load:idmap', source_ref: 'idmap',
      message: err.message.split('\n')[0],
      suggested_fix: 'Read out/report.html → "What would change". Re-run extract with every source configured; use --force only once you have confirmed every removal.',
      context: err.report,
    });
    await ctx.idmap.save();
    await writeJson(out.state('load-aborted.json'), {
      runId: ctxRunId(ctx), at: ctxNowIso(ctx), reason: 'destructive-change-guard', report: err.report,
    });
    log.error(err.message);
    throw err;
  }
  if (result.safety?.forced) {
    addIssue(ctx, {
      severity: 'warn', area: 'load:idmap', source_ref: 'idmap',
      message: `--force was used: ${result.safety.count} record(s) will be removed or moved (${result.safety.percent}% of the ledger).`,
      suggested_fix: 'Confirm this against out/report.html before applying the SQL.',
      context: result.safety,
    });
  }

  // ---- 3 · emitters ------------------------------------------------------
  if (want('sql')) {
    const sql = await emitSql(ctx, { ...opts, mode: opts.sqlMode });
    result.files.push(...sql.files);
    result.stages.sql = { rows: sum(sql.written), mode: sql.mode, skippedUnchanged: sql.skipped };
  }
  if (want('csv')) {
    const csv = await emitCsvs(ctx, opts);
    result.files.push(...csv.files);
    result.stages.csv = { files: csv.files.length };
  }
  if (want('ghl')) {
    const ghl = await emitGhl(ctx, opts);
    result.files.push(...ghl.files);
    result.stages.ghl = { contacts: ghl.contacts, excluded: ghl.excluded, transmitted: false };
  }
  if (want('redirects')) {
    const red = await emitRedirects(ctx, opts);
    result.files.push(...red.files);
    result.stages.redirects = { count: red.written, conflicts: red.conflicts.length };
  }
  if (want('review')) {
    const review = await emitReviewCsvs(ctx, opts);
    result.files.push(...review.files);
    result.stages.review = { rows: review.written };
  }

  // ---- 4 · the punch list, once every emitter has had its say ------------
  // migration_issues is the only entity that is not final until the end of the
  // stage, so it is written last rather than mid-flight.
  const issues = issueRows(ctx);
  const issuesFile = out.canonical('migration_issues.jsonl');
  await writeJsonl(issuesFile, issues);
  result.files.push(issuesFile);
  result.counts.migration_issues = issues.length;
  if (want('sql')) result.files.push(await emitEntitySql(ctx, 'migration_issues', issues));
  result.stages.issues = {
    total: issues.length,
    blocker: issues.filter(i => i.severity === 'blocker').length,
    warn: issues.filter(i => i.severity === 'warn').length,
  };

  // ---- 5 · the ledger ----------------------------------------------------
  const saved = await ctx.idmap.save();
  result.idmap = { file: saved, ...ctx.idmap.stats(), dryRun: ctx.idmap.dryRun };

  // The manifest checksums every file this run produced, so it is rewritten
  // now that the file set is complete.
  result.manifest = await writeManifest(ctx, {
    cfg, counts: result.counts, files: [...new Set(result.files)], plan: result.plan,
    rejected: canonical.rejected, warnings: 0,
    dangling: 0, bundleFile: canonical.files.find(f => f.endsWith('bundle.json')) || null,
  });

  await writeJson(out.state('load-summary.json'), result);
  log.info(`load complete — ${sum(result.counts)} row(s), ${result.files.length} file(s)`
    + `${isDryRun(ctx) ? ' [DRY RUN: idmap preview only]' : ''}`);
  return result;
}

function sum(counts) {
  return Object.values(counts || {}).reduce((a, b) => a + (Number(b) || 0), 0);
}

export { ENTITY_ORDER };
