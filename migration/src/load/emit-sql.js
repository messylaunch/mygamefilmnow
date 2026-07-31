/* ============================================================
   load/emit-sql.js — PostgreSQL/Supabase load files.

   Everything here exists to make applying the migration BORING:

     out/sql/000-schema.sql     the DDL (a copy of schema/canonical.sql)
     out/sql/010-organizations.sql … in ENTITY_ORDER, FK-safe
     out/sql/apply.sql          runs them in order, ON_ERROR_STOP
     out/sql/rollback.sql       undoes exactly what this run created
     out/sql/csv/<entity>.csv   \copy payloads for very large tables
     out/sql/copy.sql           stage-table + upsert path for those CSVs

   Three rules the generated SQL never breaks:

   1. NEVER a bare INSERT. Every statement is
        INSERT … ON CONFLICT (natural_key) DO UPDATE SET …
      so applying twice updates in place. That is the fix for
      "it did not convert / overwrite".
   2. Each file is ONE transaction, with SET CONSTRAINTS ALL DEFERRED so
      self-referencing rows (users.parent_user_id, product variations)
      can land together.
   3. Text is dollar-quoted whenever it contains a quote or a backslash,
      with a tag proven absent from the value. No escaping guesswork, no
      dependence on standard_conforming_strings.

   An UNCHANGED row emits no statement at all (see `mode`).
   ============================================================ */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileAtomic, ensureDir } from '../lib/fsx.js';
import { ENTITY_ORDER } from '../../schema/types.js';
import { TABLES, NEVER_UPDATE, SQL_ENTITIES } from './columns.js';
import {
  ctxLog, ctxNowIso, ctxOut, ctxRunId, isDryRun, loadConfig, readCanonical,
} from './_common.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DDL_PATH = path.resolve(HERE, '../../schema/canonical.sql');

export const descriptor = {
  name: 'sql',
  requires: ['canonical'],
  writes: ['sql/*.sql', 'sql/csv/*.csv'],
};

/**
 * CONTRACTS §4.4
 * @param {object} ctx
 * @param {{entities?:object, mode?:'auto'|'full'|'delta', copyCsv?:boolean}} [opts]
 * @returns {Promise<{written:Record<string,number>, files:string[], mode:string, skipped:number}>}
 */
export async function emitSql(ctx, opts = {}) {
  const log = ctxLog(ctx, 'load:sql');
  const out = ctxOut(ctx);
  const cfg = loadConfig(ctx);
  const idmap = ctx?.idmap ?? null;
  await ensureDir(out.sql());

  const entities = await readCanonical(ctx, opts);
  const mode = resolveMode(opts.mode || cfg.sqlMode, idmap);

  const files = [];
  const written = {};
  let skipped = 0;

  // ---- 000-schema.sql ----------------------------------------------------
  const ddl = await readFile(DDL_PATH, 'utf8');
  const schemaFile = out.sql('000-schema.sql');
  await writeFileAtomic(schemaFile, [
    banner(ctx, 'Schema — apply this FIRST, once. Re-appliable: every object is IF NOT EXISTS / OR REPLACE.'),
    ddl,
  ].join('\n'));
  files.push(schemaFile);

  // ---- one file per entity, in FK order ----------------------------------
  const applyLines = [];
  for (const [index, entity] of SQL_ENTITIES.entries()) {
    const def = TABLES[entity];
    let rows = entities[entity] || [];
    if (entity === 'idmap' && !rows.length && idmap?.toEntityRows) rows = idmap.toEntityRows();
    if (entity === 'migration_issues' && !rows.length) rows = [];

    const all = def.sort ? [...rows].sort(def.sort) : rows;
    const changed = mode === 'full' || !idmap?.actionFor
      ? all
      : all.filter(r => idmap.actionFor(entity, r.id) !== 'unchanged');
    skipped += all.length - changed.length;

    const num = String((index + 1) * 10).padStart(3, '0');
    const file = out.sql(`${num}-${entity}.sql`);
    const sql = renderEntityFile(ctx, entity, changed, { mode, total: all.length });
    await writeFileAtomic(file, sql);
    files.push(file);
    written[entity] = changed.length;
    applyLines.push(`\\echo '── ${entity} (${changed.length} row${changed.length === 1 ? '' : 's'})'`);
    applyLines.push(`\\i ${num}-${entity}.sql`);
  }

  // ---- apply.sql / rollback.sql -----------------------------------------
  const applyFile = out.sql('apply.sql');
  await writeFileAtomic(applyFile, [
    banner(ctx, 'Apply the whole load, in foreign-key order. Each file is its own transaction.'),
    '-- Usage:',
    "--   psql \"$DATABASE_URL\" -v ON_ERROR_STOP=1 -f apply.sql",
    '--',
    '-- Safe to run twice: every statement is an upsert keyed on natural_key.',
    '',
    '\\set ON_ERROR_STOP on',
    '\\timing on',
    '',
    "\\echo '── schema'",
    '\\i 000-schema.sql',
    '',
    ...applyLines,
    '',
    // redirects / idmap / migration_issues are rebuilt every run, so they are
    // not evidence that there is real data to apply.
    ...(mode === 'delta' && !Object.entries(written)
      .some(([e, n]) => n > 0 && !['redirects', 'idmap', 'migration_issues'].includes(e))
      ? ["\\echo ''",
        "\\echo 'NOTHING TO APPLY: every row is unchanged since the last run.'",
        "\\echo 'If this database has never had a load applied, re-run with --sql-mode=full.'",
        '']
      : []),
    "\\echo 'load complete'",
    '',
  ].join('\n'));
  files.push(applyFile);

  const rollbackFile = out.sql('rollback.sql');
  await writeFileAtomic(rollbackFile, renderRollback(ctx, entities, idmap, mode));
  files.push(rollbackFile);

  // ---- \copy payloads for very large tables ------------------------------
  if (opts.copyCsv ?? cfg.copyCsv) {
    await ensureDir(out.sql('csv'));
    const copyLines = [];
    for (const entity of SQL_ENTITIES) {
      const def = TABLES[entity];
      let rows = entities[entity] || [];
      if (entity === 'idmap' && !rows.length && idmap?.toEntityRows) rows = idmap.toEntityRows();
      if (!rows.length) continue;
      const csvFile = out.sql(path.join('csv', `${entity}.csv`));
      await writeFileAtomic(csvFile, renderCopyCsv(entity, def.sort ? [...rows].sort(def.sort) : rows));
      files.push(csvFile);
      copyLines.push(renderCopyBlock(entity, rows.length));
    }
    const copyFile = out.sql('copy.sql');
    await writeFileAtomic(copyFile, [
      banner(ctx, 'Bulk path for very large tables: \\copy into a staging table, then upsert.'),
      '-- Why not \\copy straight into the table? COPY cannot upsert. Staging first',
      '-- keeps the load idempotent, which is the whole point of this migration.',
      '--',
      '-- Usage:',
      "--   psql \"$DATABASE_URL\" -v ON_ERROR_STOP=1 -f copy.sql",
      '--',
      "-- CSV convention: an UNQUOTED empty field is NULL; a quoted empty field (\"\")",
      "-- is the empty string. Literal backslash-N is just text — CSV mode does no",
      '-- backslash processing, so \\N in a game title survives intact.',
      '',
      '\\set ON_ERROR_STOP on',
      'BEGIN;',
      'SET CONSTRAINTS ALL DEFERRED;',
      '',
      ...copyLines,
      'COMMIT;',
      '',
    ].join('\n'));
    files.push(copyFile);
  }

  if (isDryRun(ctx)) {
    log.info(`sql written (DRY RUN preview) — ${files.length} file(s), mode=${mode}${skipped ? `, ${skipped} unchanged row(s) skipped` : ''}`);
  } else {
    log.info(`sql written — ${files.length} file(s), mode=${mode}${skipped ? `, ${skipped} unchanged row(s) skipped` : ''}`);
  }
  return { written, files, mode, skipped };
}

/**
 * Re-render ONE entity's file. Used at the end of the load stage for
 * `migration_issues`, which is only complete once every other emitter has had
 * its say.
 */
export async function emitEntitySql(ctx, entity, rows, opts = {}) {
  const out = ctxOut(ctx);
  const def = TABLES[entity];
  if (!def) throw new TypeError(`emitEntitySql: no table mapping for "${entity}"`);
  await ensureDir(out.sql());
  const index = SQL_ENTITIES.indexOf(entity);
  const num = String((index + 1) * 10).padStart(3, '0');
  const file = out.sql(`${num}-${entity}.sql`);
  const list = def.sort ? [...rows].sort(def.sort) : rows;
  await writeFileAtomic(file, renderEntityFile(ctx, entity, list, { mode: opts.mode || 'full', total: list.length }));
  return file;
}

/* ------------------------------------------------------------------ rendering */

function resolveMode(mode, idmap) {
  if (mode === 'full' || mode === 'delta') return mode;
  // auto: a first run has nothing to compare against, so it is a full load.
  return idmap?.priorEntryCount ? 'delta' : 'full';
}

function banner(ctx, what) {
  const dry = isDryRun(ctx);
  return [
    '-- =============================================================================',
    '-- GameFilmNow migration — generated file. Do not edit by hand.',
    `-- ${what}`,
    `-- run: ${ctxRunId(ctx)}   generated: ${ctxNowIso(ctx)}`,
    dry
      ? '-- MODE: DRY RUN PREVIEW. Nothing has been applied anywhere. Re-run the'
        + '\n--       pipeline with --write to record the load in out/idmap.json.'
      : '-- MODE: write run. Applying this file is the deliberate step; the pipeline',
    dry ? '' : '--       itself still contacted nobody (rule 5).',
    '-- =============================================================================',
    '',
  ].filter(Boolean).join('\n');
}

function renderEntityFile(ctx, entity, rows, { mode, total }) {
  const def = TABLES[entity];
  const cols = def.columns.map(([name]) => name);
  const updatable = cols.filter(c => !def.conflict.includes(c) && !NEVER_UPDATE.has(c) && !(def.neverUpdate || []).includes(c));

  const head = [
    banner(ctx, `${def.table}: ${rows.length} row(s)${mode === 'delta' && total !== rows.length ? ` of ${total} (${total - rows.length} unchanged, skipped)` : ''}`),
    `-- Conflict target: (${def.conflict.join(', ')})`,
    '-- Every statement is an upsert. Applying this file twice changes nothing the',
    '-- second time — that is what makes re-running the migration safe.',
    '',
    'BEGIN;',
    'SET CONSTRAINTS ALL DEFERRED;',
    '',
  ].join('\n');

  if (!rows.length) {
    return `${head}-- nothing to do for ${def.table} in this run.\n\nCOMMIT;\n`;
  }

  const statements = rows.map(row => {
    const values = def.columns.map(([, get, type]) => literal(safeGet(get, row), type));
    const setClause = updatable.map(c => `  ${quoteIdent(c)} = EXCLUDED.${quoteIdent(c)}`);
    if (def.touchUpdatedAt) setClause.push('  updated_at = now()');
    return [
      `INSERT INTO ${def.table} (${cols.map(quoteIdent).join(', ')})`,
      `VALUES (${values.join(', ')})`,
      `ON CONFLICT (${def.conflict.map(quoteIdent).join(', ')}) DO UPDATE SET`,
      setClause.join(',\n'),
      ';',
    ].join('\n');
  });

  return `${head}${statements.join('\n\n')}\n\nCOMMIT;\n`;
}

function renderRollback(ctx, entities, idmap, mode) {
  const created = {};
  for (const entity of SQL_ENTITIES) {
    const rows = entities[entity] || [];
    created[entity] = idmap?.actionFor
      ? rows.filter(r => idmap.actionFor(entity, r.id) === 'create')
      : rows;
  }
  const totalCreated = Object.values(created).reduce((a, r) => a + r.length, 0);
  const updated = idmap?.actionFor
    ? SQL_ENTITIES.flatMap(e => (entities[e] || []).filter(r => idmap.actionFor(e, r.id) === 'update')).length
    : 0;

  const blocks = [];
  for (const entity of [...SQL_ENTITIES].reverse()) {
    const def = TABLES[entity];
    const rows = created[entity];
    if (!rows.length) continue;
    const key = def.keyField === null ? null : (def.keyField || 'id');
    if (!key) {
      // idmap: keyed on the source triple.
      const preds = rows.map(r => `(source_system = ${literal(r.source_system, 'text')} AND source_type = ${literal(r.source_type, 'text')} AND source_id = ${literal(r.source_id, 'text')})`);
      blocks.push(`-- ${def.table}: ${rows.length}\nDELETE FROM ${def.table} WHERE\n  ${preds.join('\n  OR ')};`);
      continue;
    }
    const ids = rows.map(r => literal(r[key], key === 'id' && entity !== 'migration_issues' ? 'uuid' : 'text'));
    blocks.push(`-- ${def.table}: ${rows.length}\nDELETE FROM ${def.table} WHERE ${quoteIdent(key)} IN (\n  ${chunk(ids, 6).map(c => c.join(', ')).join(',\n  ')}\n);`);
  }

  return [
    banner(ctx, 'Rollback for THIS run only.'),
    '-- WHAT THIS UNDOES',
    `--   ${totalCreated} row(s) this run CREATED are deleted, in reverse foreign-key order.`,
    '--',
    '-- WHAT IT CANNOT UNDO',
    `--   ${updated} row(s) this run UPDATED. An upsert overwrites the previous values,`,
    '--   and they are not stored anywhere in this bundle. If you need those back,',
    '--   restore from the database snapshot you took before applying — always take',
    '--   one:  pg_dump "$DATABASE_URL" > pre-migration.sql',
    '--',
    `--   mode: ${mode}. Cascades apply: deleting a squad removes its games.`,
    '',
    '\\set ON_ERROR_STOP on',
    'BEGIN;',
    'SET CONSTRAINTS ALL DEFERRED;',
    '',
    blocks.length ? blocks.join('\n\n') : '-- this run created nothing; there is nothing to roll back.',
    '',
    'COMMIT;',
    '',
  ].join('\n');
}

function renderCopyBlock(entity, count) {
  const def = TABLES[entity];
  const cols = def.columns.map(([name]) => quoteIdent(name)).join(', ');
  const updatable = def.columns.map(([n]) => n)
    .filter(c => !def.conflict.includes(c) && !NEVER_UPDATE.has(c) && !(def.neverUpdate || []).includes(c));
  const set = updatable.map(c => `  ${quoteIdent(c)} = EXCLUDED.${quoteIdent(c)}`);
  if (def.touchUpdatedAt) set.push('  updated_at = now()');

  return [
    `-- ${def.table} — ${count} row(s)`,
    `CREATE TEMP TABLE stage_${def.table} (LIKE ${def.table} INCLUDING DEFAULTS) ON COMMIT DROP;`,
    `\\copy stage_${def.table} (${cols}) FROM 'csv/${entity}.csv' WITH (FORMAT csv, HEADER true)`,
    `INSERT INTO ${def.table} (${cols})`,
    `SELECT ${cols} FROM stage_${def.table}`,
    `ON CONFLICT (${def.conflict.map(quoteIdent).join(', ')}) DO UPDATE SET`,
    `${set.join(',\n')};`,
    '',
  ].join('\n');
}

/**
 * Postgres COPY-CSV writer.
 *
 * Deliberately NOT lib/csv.js: that one is tuned for humans opening files in
 * Excel (it neutralises leading `=`/`-` and cannot express "NULL vs empty
 * string"), and both behaviours would corrupt a database load.
 */
function renderCopyCsv(entity, rows) {
  const def = TABLES[entity];
  const head = def.columns.map(([name]) => pgCell(name)).join(',');
  const body = rows.map(row => def.columns.map(([, get, type]) => pgCell(renderCopyValue(safeGet(get, row), type))).join(','));
  return `${[head, ...body].join('\n')}\n`;
}

function renderCopyValue(value, type) {
  if (value === null || value === undefined) return null;        // unquoted empty = NULL
  if (type === 'bool') return value ? 'true' : 'false';
  if (type === 'json') return JSON.stringify(value);
  if (type === 'int') return String(Math.trunc(Number(value)));
  if (type === 'num') return String(Number(value));
  return String(value);
}

function pgCell(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return `"${s.split('"').join('""')}"`;                          // always quoted → never ambiguous
}

/* ------------------------------------------------------------------ literals */

/** Identifiers are ours (never user input), but quote them anyway — `sort` is a keyword. */
export function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

/**
 * One SQL literal. Text containing a quote or a backslash is dollar-quoted with
 * a tag proven absent from the value, so nothing can escape the string.
 */
export function literal(value, type = 'text') {
  if (value === null || value === undefined) return 'NULL';
  if (value === '') return type === 'text' ? "''" : 'NULL';   // '' is a real text value; it is not a uuid
  switch (type) {
    case 'bool': return value ? 'TRUE' : 'FALSE';
    case 'int': {
      const n = Math.trunc(Number(value));
      return Number.isFinite(n) ? String(n) : 'NULL';
    }
    case 'num': {
      const n = Number(value);
      return Number.isFinite(n) ? String(n) : 'NULL';
    }
    case 'json': return `${sqlText(JSON.stringify(value))}::jsonb`;
    case 'uuid': return `${sqlText(String(value))}::uuid`;
    case 'date':
    case 'ts':
    default: return sqlText(String(value));
  }
}

export function sqlText(s) {
  if (!/['\\]/.test(s)) return `'${s}'`;
  let tag = 'gfn';
  while (s.includes(`$${tag}$`)) tag += 'x';
  return `$${tag}$${s}$${tag}$`;
}

function safeGet(get, row) {
  try { return get(row); } catch { return null; }
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** Entities we can emit SQL for, in apply order. Exported for the report. */
export { SQL_ENTITIES, ENTITY_ORDER };
