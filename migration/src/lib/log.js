/* ============================================================
   log.js — leveled logger, counters, timers, JSONL audit trail
   Node built-ins only. No colors unless stderr is a TTY.

   Everything the pipeline says out loud goes through here so a
   run can be replayed from out/logs/*.jsonl after the fact.
   ============================================================ */

import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const LEVELS = { silent: 0, error: 1, warn: 2, info: 3, debug: 4 };
const LEVEL_NAMES = ['silent', 'error', 'warn', 'info', 'debug'];

const C = {
  reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m',
  red: '\x1b[31m', yellow: '\x1b[33m', green: '\x1b[32m',
  cyan: '\x1b[36m', gray: '\x1b[90m', magenta: '\x1b[35m',
};
const NO_C = Object.fromEntries(Object.keys(C).map(k => [k, '']));

/** Human-readable duration: 950ms, 3.2s, 4m 07s, 1h 12m */
export function formatDuration(ms) {
  if (ms == null || Number.isNaN(ms)) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const s = Math.round(ms / 1000);
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`;
}

/** 1234567 -> "1,234,567" */
export function formatCount(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Rough byte formatter for cache/report lines. */
export function formatBytes(n) {
  if (n < 1024) return `${n}B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)}KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)}MB`;
  return `${(n / 1024 ** 3).toFixed(2)}GB`;
}

/**
 * @param {object} [opts]
 * @param {'silent'|'error'|'warn'|'info'|'debug'} [opts.level='info']
 * @param {string} [opts.scope]        prefix tag, e.g. 'extract:posts'
 * @param {string} [opts.jsonlPath]    audit file, e.g. out/logs/run-2026-07-29.jsonl
 * @param {boolean} [opts.color]       default: auto (stderr TTY)
 * @param {(line:string)=>void} [opts.write]  default: process.stderr.write
 */
export function createLogger(opts = {}) {
  const state = {
    level: LEVELS[opts.level] ?? LEVELS.info,
    scope: opts.scope || '',
    jsonlPath: opts.jsonlPath || null,
    color: opts.color ?? Boolean(process.stderr.isTTY),
    write: opts.write || (s => process.stderr.write(s)),
    counters: opts.counters || new Map(),   // shared across children
    started: opts.started || Date.now(),
    jsonlReady: opts.jsonlReady || { done: false },
  };
  const c = () => (state.color ? C : NO_C);

  function audit(rec) {
    if (!state.jsonlPath) return;
    try {
      if (!state.jsonlReady.done) {
        mkdirSync(dirname(state.jsonlPath), { recursive: true });
        state.jsonlReady.done = true;
      }
      appendFileSync(state.jsonlPath, JSON.stringify(rec) + '\n');
    } catch { /* logging must never take the run down */ }
  }

  function emit(levelName, msg, data) {
    const lvl = LEVELS[levelName];
    const rec = {
      ts: new Date().toISOString(), level: levelName,
      scope: state.scope || undefined, msg,
      ...(data !== undefined ? { data } : {}),
    };
    audit(rec);
    if (lvl > state.level) return;
    const k = c();
    const tint = { error: k.red, warn: k.yellow, info: k.cyan, debug: k.gray }[levelName] || '';
    const el = k.gray + String(formatDuration(Date.now() - state.started)).padStart(6) + k.reset;
    const tag = state.scope ? `${k.magenta}${state.scope}${k.reset} ` : '';
    let line = `${el} ${tint}${levelName.padEnd(5)}${k.reset} ${tag}${msg}`;
    if (data !== undefined) line += ` ${k.dim}${inlineData(data)}${k.reset}`;
    state.write(line + '\n');
  }

  const log = {
    get level() { return LEVEL_NAMES[state.level]; },
    setLevel(name) { state.level = LEVELS[name] ?? state.level; return log; },
    isEnabled(name) { return (LEVELS[name] ?? 99) <= state.level; },

    error: (msg, data) => emit('error', msg, data),
    warn: (msg, data) => emit('warn', msg, data),
    info: (msg, data) => emit('info', msg, data),
    debug: (msg, data) => emit('debug', msg, data),

    /** Always-visible headline (still respects `silent`). */
    banner(msg) {
      if (state.level === LEVELS.silent) return;
      const k = c();
      state.write(`\n${k.bold}${k.yellow}▌ ${msg}${k.reset}\n`);
      audit({ ts: new Date().toISOString(), level: 'info', kind: 'banner', msg });
    },

    /** Namespaced child; shares counters, audit file and start time. */
    child(scope) {
      return createLogger({
        ...opts,
        level: LEVEL_NAMES[state.level],
        scope: state.scope ? `${state.scope}:${scope}` : scope,
        jsonlPath: state.jsonlPath, color: state.color, write: state.write,
        counters: state.counters, started: state.started, jsonlReady: state.jsonlReady,
      });
    },

    /** Route the audit trail to a file (call once out/ is known). */
    attachJsonl(path) { state.jsonlPath = path; state.jsonlReady = { done: false }; return log; },

    // ---- progress counters -------------------------------------------------
    count(name, n = 1) {
      state.counters.set(name, (state.counters.get(name) || 0) + n);
      return state.counters.get(name);
    },
    get(name) { return state.counters.get(name) || 0; },
    counters() { return Object.fromEntries([...state.counters.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1)); },
    resetCounters() { state.counters.clear(); },

    /**
     * Throttled progress line. Call per item; prints at most every `everyMs`.
     *   const p = log.progress('posts', total); for (…) p.tick(); p.done();
     */
    progress(label, total = null, everyMs = 1500) {
      let n = 0, last = 0, t0 = Date.now();
      return {
        tick(step = 1) {
          n += step;
          const now = Date.now();
          if (now - last < everyMs) return n;
          last = now;
          const rate = n / Math.max(1, (now - t0) / 1000);
          const pct = total ? ` (${Math.floor((n / total) * 100)}%)` : '';
          emit('info', `${label} ${formatCount(n)}${total ? `/${formatCount(total)}` : ''}${pct}`,
            { rate: `${rate.toFixed(1)}/s` });
          return n;
        },
        get n() { return n; },
        done(extra) {
          emit('info', `${label} done — ${formatCount(n)} in ${formatDuration(Date.now() - t0)}`, extra);
          return n;
        },
      };
    },

    // ---- timing ------------------------------------------------------------
    /** const stop = log.time('extract'); … stop();  → logs + returns ms */
    time(label, level = 'info') {
      const t0 = Date.now();
      return (data) => {
        const ms = Date.now() - t0;
        emit(level, `${label} — ${formatDuration(ms)}`, data);
        return ms;
      };
    },

    async timed(label, fn) {
      const stop = log.time(label);
      try { return await fn(); } finally { stop(); }
    },

    /** Total wall time since the root logger was created. */
    elapsed() { return Date.now() - state.started; },

    /** Raw audit record (used for machine-readable run events). */
    audit(kind, data) { audit({ ts: new Date().toISOString(), level: 'info', kind, ...data }); },
  };

  return log;
}

function inlineData(data) {
  if (data == null) return '';
  if (typeof data !== 'object') return String(data);
  try {
    const s = JSON.stringify(data);
    return s.length > 300 ? s.slice(0, 297) + '…' : s;
  } catch { return '[unserializable]'; }
}

/** A logger that swallows everything — handy in unit tests. */
export const nullLogger = createLogger({ level: 'silent', write: () => {} });
