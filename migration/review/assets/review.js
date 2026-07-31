/* ============================================================
   GFN Migration — human review console.

   Zero dependencies, no build step, opens from file:// or over
   `python3 -m http.server`. It reads out/review/review-bundle.json
   (CONTRACTS.md §7) and writes out/review/decisions.json, which
   src/resolve/index.js loadDecisions() re-applies on EVERY future run.

   Nothing in here talks to WordPress, GoHighLevel, or any network.
   ============================================================ */
(() => {
  'use strict';

  /* ------------------------------------------------------------------ utils */

  const $ = sel => document.querySelector(sel);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = n => `${Math.round((Number(n) || 0) * 100)}%`;
  const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const money = c => (c === null || c === undefined || c === '' ? '—'
    : `$${(Number(c) / 100).toFixed(2)}`);
  const titleCase = s => String(s || '').replace(/[-_:]/g, ' ').replace(/\b\w/g, m => m.toUpperCase());
  const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;

  /* ------------------------------------------------------------- constants */

  /** Where a bundle can come from, best first. */
  const BUNDLE_PATHS = ['../out/review/review-bundle.json', 'sample-bundle.json'];
  const ISSUES_PATH = '../out/issues.jsonl';
  const RESOLVE_STATE_PATH = '../out/state/resolve.json';

  /** Mirror of src/resolve/team.js TEAM_SIGNAL_WEIGHTS. Overridden by bundle.weights. */
  const DEFAULT_WEIGHTS = {
    mascot: 0.16, city: 0.20, org: 0.16, venue: 0.10, roster: 0.14,
    opponents: 0.08, slug: 0.08, author: 0.04, color: 0.04,
  };
  const DEFAULT_THRESHOLDS = { autoMerge: 0.92, autoAccept: 0.86, review: 0.72 };

  /** schema/types.js PRODUCT_KINDS. */
  const PRODUCT_KINDS = ['live_stream', 'recording', 'bundle', 'team_pass', 'tournament_pass',
    'player_pass', 'highlight_mode', 'merch', 'sponsor', 'other'];
  /** Kinds that must never carry a game/squad/event scope. */
  const NO_SCOPE_KINDS = new Set(['player_pass', 'highlight_mode', 'merch', 'sponsor', 'other']);
  const DIVISION_SUGGESTIONS = ['6U', '8U', '10U', '12U', '14U', 'Coach Pitch', 'Minors', 'Majors',
    'Senior League', 'JV', 'Varsity', '7th Grade', '8th Grade'];

  const SCREENS = [
    { id: 'overview', label: 'Overview' },
    { id: 'teams', label: 'Teams', areas: ['resolve:teams', 'resolve:teams:blocked'], secs: 25 },
    { id: 'squads', label: 'Squads', areas: ['resolve:squads'], secs: 15 },
    { id: 'events', label: 'Events', areas: ['resolve:events', 'resolve:orgs', 'resolve:games'], secs: 20 },
    { id: 'products', label: 'Products', areas: ['resolve:products'], secs: 20 },
    { id: 'users', label: 'Users', areas: ['resolve:users'], secs: 35 },
    { id: 'other', label: 'Other', areas: [], secs: 20 },
    { id: 'issues', label: 'Issues' },
  ];
  const QUEUE_SCREENS = SCREENS.filter(s => Array.isArray(s.areas));
  const screenById = id => SCREENS.find(s => s.id === id) || SCREENS[0];

  const SIGNAL_HELP = {
    name: 'How alike the two names are once case, punctuation and the age code are stripped.',
    normEqual: 'The normalized names are identical.',
    tokenSet: 'Same words, any order.',
    mascot: 'Last significant word — in practice, the mascot.',
    city: 'Both records name a city. 0 means DIFFERENT cities, which is a hard block.',
    org: 'Same league / organization.',
    venue: 'Same home venue.',
    roster: 'Share of player names in common. The strongest real-world evidence.',
    opponents: 'Share of opponents in common.',
    slug: 'Old WordPress permalink similarity.',
    author: 'Same WordPress author — coaches create their own duplicates.',
    color: 'Team colour similarity.',
    support: 'Weighted total of every corroborating signal above.',
    supportCeiling: 'How far corroboration is allowed to lift the name score.',
    rosterOverlap: 'Share of players on both squads.',
    plusAddressBase: 'Same inbox once the +tag is removed.',
    samePhone: 'Identical phone number once normalized to E.164.',
    samePasswordHash: 'Byte-identical password hash — almost certainly the same person.',
    nameSimilarity: 'Display-name similarity.',
    dateMatch: 'The date in the product title matches the game date.',
    matchScore: 'Overall product → game match.',
  };

  /* ------------------------------------------------------------------ state */

  const store = {
    bundle: null,
    origin: 'none',              // 'live' | 'sample' | 'file' | 'none'
    originPath: '',
    entries: [],
    byId: new Map(),
    issues: [],
    decisions: new Map(),        // id -> {action, kind?, note?, price_cents?, decidedBy, decidedAt}
    deferred: new Set(),
    issuesDone: new Set(),
    undo: [],
    screen: 'overview',
    cursor: {},
    focus: {},                   // screen -> entry id currently on screen
    lastDecided: null,
    search: '',
    show: {},                    // per-screen filter: 'open' | 'all' | 'decided'
    issueFilter: { severity: 'all', area: 'all', show: 'all' },
    listOpen: false,
    picked: null,                // game key picked for round assignment
    storageKey: 'gfn-review:unknown',
  };

  const thresholds = () => ({ ...DEFAULT_THRESHOLDS, ...(store.bundle?.thresholds || {}) });
  const weights = () => ({ ...DEFAULT_WEIGHTS, ...(store.bundle?.weights || {}) });

  /* --------------------------------------------------------------- storage */

  function save() {
    try {
      localStorage.setItem(store.storageKey, JSON.stringify({
        v: 1,
        updatedAt: new Date().toISOString(),
        decisions: [...store.decisions],
        deferred: [...store.deferred],
        issuesDone: [...store.issuesDone],
        cursor: store.cursor,
      }));
    } catch { /* private mode / quota — the export button still works */ }
  }

  function restore() {
    let raw = null;
    try { raw = localStorage.getItem(store.storageKey); } catch { return; }
    if (!raw) return;
    try {
      const doc = JSON.parse(raw);
      for (const [id, v] of doc.decisions || []) store.decisions.set(id, v);
      for (const id of doc.deferred || []) store.deferred.add(id);
      for (const id of doc.issuesDone || []) store.issuesDone.add(id);
      store.cursor = doc.cursor || {};
      toast(`Picked up where you left off — ${plural(store.decisions.size, 'decision')} already made.`);
    } catch { /* corrupt entry — start clean rather than crash */ }
  }

  /* --------------------------------------------------------------- loading */

  async function fetchText(path) {
    try {
      const res = await fetch(path, { cache: 'no-store' });
      if (!res.ok) return null;
      return await res.text();
    } catch { return null; }            // file:// blocks fetch in Chrome; that is expected
  }

  async function boot() {
    for (const path of BUNDLE_PATHS) {
      const text = await fetchText(path);
      if (!text) continue;
      try {
        adoptBundle(JSON.parse(text), path.includes('/out/') ? 'live' : 'sample', path);
        break;
      } catch (err) {
        toast(`${path} is not valid JSON (${err.message}).`, 'bad');
      }
    }
    if (!store.bundle && window.__GFN_SAMPLE_BUNDLE) {
      // file:// with fetch blocked. The inlined copy keeps the demo clickable.
      adoptBundle(window.__GFN_SAMPLE_BUNDLE, 'sample', 'assets/sample-bundle.js (inlined)');
    }
    if (store.bundle && store.origin === 'live') await loadSidecars();
    if (!store.bundle) { store.screen = 'overview'; render(); return; }
    render();
  }

  /** Optional extras that make the console richer but are never required. */
  async function loadSidecars() {
    const issuesText = await fetchText(ISSUES_PATH);
    if (issuesText && !store.issues.length) {
      store.issues = issuesText.split('\n').filter(Boolean).map(line => {
        try { return JSON.parse(line); } catch { return null; }
      }).filter(Boolean);
    }
    // out/state/resolve.json keeps the full Conflict objects, including the source
    // record buildReviewQueue() trims off. Use it to enrich the merge cards.
    const stateText = await fetchText(RESOLVE_STATE_PATH);
    if (!stateText) return;
    try {
      const doc = JSON.parse(stateText);
      const conflicts = doc.conflicts || doc.resolve?.conflicts || [];
      const byId = new Map(conflicts.map(c => [c.id, c]));
      for (const entry of store.entries) {
        const c = byId.get(entry.id);
        if (c && !entry.record) entry.record = c.record;
      }
    } catch { /* enrichment only */ }
  }

  function adoptBundle(bundle, origin, path) {
    store.bundle = bundle;
    store.origin = origin;
    store.originPath = path;
    store.storageKey = `gfn-review:${bundle.runId || origin}`;
    store.entries = (bundle.queue || []).map((e, i) => normalizeEntry(e, i));
    store.byId = new Map(store.entries.map(e => [e.id, e]));
    store.issues = (bundle.issues || []).map((iss, i) => ({ ...iss, _id: issueId(iss, i) }));
    store.decisions = new Map();
    store.deferred = new Set();
    store.issuesDone = new Set();
    store.undo = [];
    // Decisions already recorded in the bundle come first; localStorage wins.
    for (const e of store.entries) if (e.decision && e.decision.action) store.decisions.set(e.id, e.decision);
    restore();
  }

  function normalizeEntry(e, i) {
    const options = (e.options || []).map(o => ({
      ...o,
      score: num(o.score, 0),
      signals: o.signals || {},
      reasons: (o.reasons || []).map(r => (typeof r === 'string' ? r : (r.why || r.code || ''))),
    }));
    return {
      ...e,
      _i: i,
      id: String(e.id ?? `entry-${i}`),
      area: e.area || 'unknown',
      reason: e.reason || 'below-auto-threshold',
      subject: e.subject || e.question || '(unnamed)',
      options,
      signals: e.signals || options[0]?.signals || {},
      confidence: num(e.confidence, options[0]?.score ?? 0),
      context: e.context || {},
      _screen: screenForArea(e.area || ''),
      _blocked: e.reason === 'blocked' || options.some(o => o.blocked),
    };
  }

  function screenForArea(area) {
    const hit = QUEUE_SCREENS.find(s => s.areas.includes(area));
    return hit ? hit.id : 'other';
  }

  function issueId(iss, i) {
    return `${iss.area || '?'}|${iss.source_ref || '?'}|${(iss.message || '').slice(0, 60)}|${i}`;
  }

  /* --------------------------------------------------------------- queries */

  function statusOf(entry) {
    if (store.decisions.has(entry.id)) return 'decided';
    if (store.deferred.has(entry.id)) return 'deferred';
    if (entry.status === 'auto-accepted') return 'auto';
    return 'pending';
  }
  const isOpen = e => { const s = statusOf(e); return s === 'pending' || s === 'deferred'; };

  function searchHit(entry, q) {
    if (!q) return true;
    const hay = [entry.subject, entry.question, entry.id, entry.area, entry.recommended,
      ...(entry.options || []).map(o => o.label)].join(' ').toLowerCase();
    return hay.includes(q);
  }

  function entriesFor(screenId) {
    return store.entries.filter(e => e._screen === screenId);
  }

  /** The list on screen. The entry you are LOOKING at never disappears under your
   *  cursor just because you answered it — that is how an edit used to land on
   *  the next card. It drops out as soon as you move on. */
  function visible(screenId) {
    const q = store.search.trim().toLowerCase();
    const show = store.show[screenId] || 'open';
    const focusId = store.focus[screenId];
    return entriesFor(screenId).filter(e => {
      if (!searchHit(e, q)) return false;
      // The card you are on, and the one you just answered, always stay put:
      // K steps back onto it, and its "apply to all similar" button is still there.
      if (e.id === focusId || e.id === store.lastDecided) return true;
      if (show === 'open') return isOpen(e);
      if (show === 'decided') return statusOf(e) === 'decided';
      return true;
    });
  }

  function currentEntry(screenId) {
    const list = visible(screenId);
    if (!list.length) return null;
    let idx = list.findIndex(e => e.id === store.focus[screenId]);
    if (idx < 0) idx = clamp(num(store.cursor[screenId], 0), 0, list.length - 1);
    store.cursor[screenId] = idx;
    store.focus[screenId] = list[idx].id;
    return list[idx];
  }

  function move(screenId, delta) {
    const list = visible(screenId);
    if (!list.length) return;
    let idx = list.findIndex(e => e.id === store.focus[screenId]);
    if (idx < 0) idx = clamp(num(store.cursor[screenId], 0), 0, list.length - 1);
    const next = clamp(idx + delta, 0, list.length - 1);
    store.cursor[screenId] = next;
    store.focus[screenId] = list[next].id;
  }

  function openCount(screenId) { return entriesFor(screenId).filter(isOpen).length; }
  function pendingCount(screenId) {
    return entriesFor(screenId).filter(e => statusOf(e) === 'pending').length;
  }

  function estimateSeconds() {
    let s = 0;
    for (const sc of QUEUE_SCREENS) s += openCount(sc.id) * (sc.secs || 20);
    return s;
  }
  function fmtDuration(sec) {
    if (sec <= 0) return 'nothing left';
    if (sec < 90) return 'about a minute';
    const m = Math.round(sec / 60);
    if (m < 60) return `about ${m} min`;
    const h = Math.floor(m / 60);
    return `about ${h}h ${m % 60}m`;
  }

  /* ------------------------------------------------------------- decisions */

  function decide(id, patch, label) {
    const prev = store.decisions.has(id) ? store.decisions.get(id) : undefined;
    const wasDeferred = store.deferred.has(id);
    store.decisions.set(id, {
      ...patch,
      decidedBy: 'review-ui',
      decidedAt: new Date().toISOString(),
    });
    store.deferred.delete(id);
    store.undo.push({ label: label || 'decision', changes: [{ id, prev, wasDeferred }] });
    save();
  }

  function applyMany(list, label) {
    const changes = [];
    for (const { id, patch } of list) {
      changes.push({ id, prev: store.decisions.get(id), wasDeferred: store.deferred.has(id) });
      store.decisions.set(id, { ...patch, decidedBy: 'review-ui', decidedAt: new Date().toISOString() });
      store.deferred.delete(id);
    }
    if (changes.length) store.undo.push({ label, changes });
    save();
    return changes.length;
  }

  function clearDecision(id) {
    const prev = store.decisions.get(id);
    if (prev === undefined) return;
    store.decisions.delete(id);
    store.undo.push({ label: 'cleared', changes: [{ id, prev }] });
    save();
  }

  function undo() {
    const frame = store.undo.pop();
    if (!frame) { toast('Nothing to undo.'); return; }
    for (const c of frame.changes) {
      if (c.issue !== undefined) {
        if (c.prev) store.issuesDone.add(c.issue); else store.issuesDone.delete(c.issue);
        continue;
      }
      if (c.prev === undefined) store.decisions.delete(c.id); else store.decisions.set(c.id, c.prev);
      if (c.wasDeferred) store.deferred.add(c.id); else store.deferred.delete(c.id);
    }
    save();
    toast(`Undone: ${frame.label} (${plural(frame.changes.length, 'change')}).`);
    render();
  }

  /** Entries the same rule plausibly applies to. Target-key answers are excluded —
   *  "the same game" is never the right answer for a different product. */
  function similarTo(entry) {
    const action = store.decisions.get(entry.id)?.action;
    if (!action || !['MERGE', 'SEPARATE', 'SKIP', 'LINK'].includes(action)) return [];
    const blockCode = (entry.context?.blockedBy || []).join(',');
    return store.entries.filter(o => o.id !== entry.id
      && o.area === entry.area
      && o.reason === entry.reason
      && (o.context?.blockedBy || []).join(',') === blockCode
      && statusOf(o) === 'pending');
  }

  /** Jump to the next thing that still needs an answer. If there isn't one, stay
   *  put — the card you just answered keeps its "apply to all similar" button. */
  function advance(screenId) {
    const list = visible(screenId);
    const idx = list.findIndex(e => e.id === store.focus[screenId]);
    const next = list.find((e, i) => i > idx && isOpen(e)) || list.find(e => isOpen(e));
    if (next) {
      store.focus[screenId] = next.id;
      store.cursor[screenId] = list.indexOf(next);
    }
  }

  /* ------------------------------------------------------------------- ui */

  function toast(msg, kind = '', action = null) {
    const wrap = $('#toasts');
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.innerHTML = `<span>${esc(msg)}</span>`
      + (action ? `<button data-act="${esc(action.act)}"${action.id ? ` data-id="${esc(action.id)}"` : ''}>${esc(action.label)}</button>` : '')
      + '<button data-act="dismiss">Ok</button>';
    wrap.appendChild(el);
    setTimeout(() => el.remove(), action ? 12000 : 6000);
  }

  function openModal(title, html) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = html;
    $('#modal').classList.add('open');
  }
  function closeModal() { $('#modal').classList.remove('open'); }

  function render() {
    renderTabs();
    const chip = $('#bundleChip');
    chip.className = `bundle-chip ${store.origin === 'live' ? 'live' : store.origin === 'none' ? '' : 'sample'}`;
    chip.textContent = store.origin === 'live' ? `live bundle · ${store.entries.length}`
      : store.origin === 'none' ? 'no bundle — click to load'
        : `${store.origin} bundle · ${store.entries.length}`;
    $('#undoBtn').disabled = store.undo.length === 0;

    const host = $('#screen');
    if (!store.bundle) { host.innerHTML = renderNoBundle(); return; }
    const id = store.screen;
    host.innerHTML = id === 'overview' ? renderOverview()
      : id === 'issues' ? renderIssues()
        : renderQueue(id);
    const cur = host.querySelector('.qrow.current');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }

  function renderTabs() {
    $('#tabs').innerHTML = SCREENS.map(s => {
      let n = '';
      if (s.id === 'issues') {
        const open = store.issues.filter(i => !store.issuesDone.has(i._id)).length;
        n = `<span class="n ${open ? '' : 'zero'}">${open}</span>`;
      } else if (s.areas) {
        const open = openCount(s.id);
        if (!open && !entriesFor(s.id).length && s.id === 'other') return '';
        n = `<span class="n ${open ? '' : 'zero'}">${open}</span>`;
      }
      return `<button class="tab ${store.screen === s.id ? 'active' : ''}" data-act="tab" data-id="${s.id}">${esc(s.label)}${n}</button>`;
    }).join('');
  }

  /* ---------------------------------------------------------- no bundle */

  function renderNoBundle() {
    return `
    <div class="stack">
      <div class="dropzone" id="drop">
        <div class="empty">
          <div class="big">Load a review bundle</div>
          <p>This page looks for <span class="mono">../out/review/review-bundle.json</span> first, then
             <span class="mono">sample-bundle.json</span>.</p>
          <p class="muted" style="margin:.6rem 0 1rem">Opened straight from disk, your browser blocks
             those reads (<span class="mono">file://</span> + CORS). Drop the file here or pick it —
             that always works.</p>
          <button class="btn btn-primary" data-act="load">Choose review-bundle.json…</button>
        </div>
      </div>
      <div class="panel"><div class="panel-body">
        <h4>Or serve the folder (no install, no network)</h4>
        <pre class="code">cd migration
python3 -m http.server 8080
# then open http://localhost:8080/review/</pre>
      </div></div>
    </div>`;
  }

  /* ---------------------------------------------------------- overview */

  function renderOverview() {
    const all = store.entries;
    const decided = all.filter(e => statusOf(e) === 'decided').length;
    const auto = all.filter(e => statusOf(e) === 'auto').length;
    const deferredN = all.filter(e => statusOf(e) === 'deferred').length;
    const need = all.filter(e => statusOf(e) === 'pending').length;
    const blocked = all.filter(e => e._blocked && isOpen(e)).length;
    const openIssues = store.issues.filter(i => !store.issuesDone.has(i._id));
    const blockerIssues = openIssues.filter(i => i.severity === 'blocker').length;
    const done = all.length ? (decided + auto) / all.length : 1;
    const t = thresholds();

    const buckets = new Array(10).fill(0);
    for (const e of all) buckets[clamp(Math.floor(num(e.confidence) * 10), 0, 9)]++;
    const peak = Math.max(1, ...buckets);

    const stats = store.bundle?.stats?.entities;
    const entityRows = stats ? Object.entries(stats).map(([k, v]) => `
      <tr><td><b>${esc(k)}</b></td>
        <td class="mono">${v.source ?? '—'}</td>
        <td class="mono"><b>${v.canonical ?? '—'}</b></td>
        <td class="muted">${esc(v.note || '')}</td></tr>`).join('') : '';

    const areaRows = QUEUE_SCREENS.map(s => {
      const list = entriesFor(s.id);
      if (!list.length) return '';
      const o = list.filter(isOpen).length;
      return `<tr>
        <td><b>${esc(s.label)}</b><div class="muted" style="font-size:.76rem">${esc((s.areas || []).join(', ') || 'everything else')}</div></td>
        <td class="mono">${list.length}</td>
        <td class="mono"><b style="color:${o ? 'var(--yellow)' : 'var(--green)'}">${o}</b></td>
        <td class="mono">${Math.round((s.secs || 20) * o / 60) || '<1'} min</td>
        <td><button class="btn btn-ghost btn-sm" data-act="tab" data-id="${s.id}">${o ? 'Work these' : 'Review'}</button></td>
      </tr>`;
    }).join('');

    return `
    <div class="stack">
      ${store.origin !== 'live' ? `<div class="callout warn"><span class="h">Sample data</span>
        You are looking at <span class="mono">${esc(store.originPath)}</span> — a worked example built from
        <span class="mono">migration/fixtures/</span>. Run the pipeline, then reload this page to see the real
        thing from <span class="mono">out/review/review-bundle.json</span>. Decisions you make now are stored
        under the sample's run id and will not collide with a real run.</div>` : ''}

      <div class="tiles">
        <div class="tile hero">
          <div class="k">Decisions that need you</div>
          <div class="v">${need}</div>
          <div class="sub">${fmtDuration(estimateSeconds())} to clear${deferredN ? ` · ${deferredN} skipped for later` : ''}</div>
        </div>
        <div class="tile">
          <div class="k">Answered</div>
          <div class="v">${decided}</div>
          <div class="sub">${auto} auto-accepted by the pipeline</div>
        </div>
        <div class="tile ${blocked ? 'danger' : ''}">
          <div class="k">Hard-blocked pairs</div>
          <div class="v">${blocked}</div>
          <div class="sub">the guards refused these — confirm the refusal</div>
        </div>
        <div class="tile ${blockerIssues ? 'danger' : ''}">
          <div class="k">Blocker issues</div>
          <div class="v">${blockerIssues}</div>
          <div class="sub">${openIssues.length} open issues in total</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Progress</h3><span class="muted">${decided + auto} of ${all.length}</span></div>
        <div class="panel-body">
          <div class="bar ${done >= 1 ? 'good' : ''}"><span style="width:${Math.round(done * 100)}%"></span></div>
          <p class="muted" style="margin-top:.6rem;font-size:.86rem">
            Progress is saved in this browser as you go — close the tab whenever you like.
            When you are done, press <b>Export decisions.json</b> and drop the file at
            <span class="mono">migration/out/review/decisions.json</span>, then re-run
            <span class="mono">node src/cli/migrate.js resolve</span>. Every future run replays your answers.
          </p>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Confidence of everything in the queue</h3>
          <span class="muted">auto-merge ≥ ${t.autoMerge} · review ≥ ${t.review}</span></div>
        <div class="panel-body">
          <div class="hist">
            ${buckets.map((n, i) => {
      const lo = i / 10, cls = lo >= t.autoAccept ? 'hi' : lo >= t.review ? 'mid' : 'lo';
      return `<div class="col" title="${plural(n, 'decision')} between ${lo.toFixed(1)} and ${(lo + 0.1).toFixed(1)}">
                <span class="cnt">${n || ''}</span>
                <span class="stem ${cls}" style="height:${Math.round((n / peak) * 100)}%"></span>
                <span class="lbl">${lo.toFixed(1)}</span></div>`;
    }).join('')}
          </div>
          <div class="hist-legend">
            <span><i style="background:var(--green)"></i>≥ ${t.autoAccept} — safe to accept in bulk</span>
            <span><i style="background:var(--yellow)"></i>${t.review}–${t.autoAccept} — read it</span>
            <span><i style="background:var(--red)"></i>below ${t.review} — probably two different things</span>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Where the work is</h3></div>
        <div class="panel-body flush"><div class="tablewrap"><table class="grid">
          <thead><tr><th>Queue</th><th>Total</th><th>Open</th><th>Est.</th><th></th></tr></thead>
          <tbody>${areaRows || '<tr><td colspan="5" class="muted">Nothing in the queue.</td></tr>'}</tbody>
        </table></div></div>
      </div>

      ${entityRows ? `<div class="panel">
        <div class="panel-head"><h3>What came over</h3><span class="muted">source → canonical</span></div>
        <div class="panel-body flush"><div class="tablewrap"><table class="grid">
          <thead><tr><th>Entity</th><th>In WordPress</th><th>On GFN</th><th>Why the difference</th></tr></thead>
          <tbody>${entityRows}</tbody>
        </table></div></div>
      </div>` : ''}
    </div>`;
  }

  /* ------------------------------------------------------------- queue ui */

  function renderQueue(screenId) {
    const sc = screenById(screenId);
    const list = visible(screenId);
    const all = entriesFor(screenId);
    const entry = currentEntry(screenId);
    const show = store.show[screenId] || 'open';
    const idx = num(store.cursor[screenId], 0);

    // Blocked pairs are never bulk-acceptable, at any score. That refusal is the
    // whole point of the guards.
    const bulkAt = min => all.filter(e => statusOf(e) === 'pending' && !e._blocked
      && num(e.confidence) >= min && ['MERGE', 'SEPARATE', 'LINK', 'SKIP'].includes(e.recommended));
    const bulkable = bulkAt(0.95);
    const bulkAuto = bulkAt(thresholds().autoAccept);

    const head = `
      <div class="panel">
        <div class="panel-head">
          <div>
            <h3>${esc(sc.label)} — ${plural(openCount(screenId), 'open decision')}</h3>
            <div class="muted" style="font-size:.8rem">${esc(screenBlurb(screenId))}</div>
          </div>
          <div class="filters">
            ${['open', 'decided', 'all'].map(v => `<button class="chip ${show === v ? 'on' : ''}" data-act="show" data-v="${v}">${v === 'open' ? 'Needs you' : titleCase(v)}</button>`).join('')}
            ${pendingCount(screenId) ? `<button class="btn btn-ghost btn-sm" data-act="bulk" data-min="0.95"
              ${bulkable.length ? '' : 'disabled title="Nothing open scores that high — these all need reading."'}>Accept all ≥ 0.95 (${bulkable.length})</button>` : ''}
            ${bulkAuto.length > bulkable.length ? `<button class="btn btn-ghost btn-sm" data-act="bulk" data-min="${thresholds().autoAccept}">≥ ${thresholds().autoAccept} (${bulkAuto.length})</button>` : ''}
          </div>
        </div>
      </div>`;

    if (!all.length) {
      return head + `<div class="panel" style="margin-top:1rem"><div class="empty">
        <div class="big">Nothing to decide</div>
        <p>The resolver answered every ${esc(sc.label.toLowerCase())} question on its own.</p></div></div>`;
    }
    if (!list.length) {
      return head + `<div class="panel" style="margin-top:1rem"><div class="empty">
        <div class="big">All clear</div>
        <p>No ${show === 'open' ? 'open' : show} items match${store.search ? ' your search' : ''}.
        <button class="btn btn-ghost btn-sm" data-act="show" data-v="all">Show all ${all.length}</button></p>
      </div></div>`;
    }

    return `${head}
    <div class="queue" style="margin-top:1rem">
      <div class="qlist ${store.listOpen ? 'open' : ''}">
        <div class="qlist-head">
          <span class="t">${list.length} shown</span>
          <span class="t">${plural(openCount(screenId), 'open')}</span>
        </div>
        <div class="qlist-scroll">
          ${list.map((e, i) => {
      const st = statusOf(e);
      return `<button class="qrow ${i === idx ? 'current' : ''}" data-act="goto" data-i="${i}">
              <span class="dot ${e._blocked ? 'blocked' : st}"></span>
              <span><span class="t">${esc(e.subject)}</span><br><span class="s">${esc(shortReason(e))}</span></span>
              <span class="c">${st === 'decided' ? '✓' : pct(e.confidence)}</span>
            </button>`;
    }).join('')}
        </div>
      </div>
      <div class="stack">
        <div class="pager">
          <button class="btn btn-dark btn-sm" data-act="prev">← Prev</button>
          <span class="who">${idx + 1} / ${list.length} · ${esc(entry.subject)}</span>
          <button class="btn btn-dark btn-sm" data-act="togglelist">List</button>
          <button class="btn btn-dark btn-sm" data-act="next">Next →</button>
        </div>
        ${screenId === 'squads' ? renderSquadTable() : ''}
        ${screenId === 'events' ? renderRoundsBoard() : ''}
        ${renderCard(entry, screenId)}
      </div>
    </div>`;
  }

  function screenBlurb(id) {
    return ({
      teams: 'Same team under two spellings → one team. Same mascot at a different level → two teams. Age never merges a team.',
      squads: 'A squad is team × division × season. Players attach here.',
      events: 'Every game belongs to exactly one event. Tournaments are rounds and days — never a bracket.',
      products: 'What the buyer actually paid for. A merch item bound to a game grants film nobody paid for.',
      users: 'Two accounts, one human. Nothing is merged automatically — merging is unrecoverable after go-live.',
      other: 'Everything the resolver escalated that does not fit the other queues.',
    })[id] || '';
  }

  function shortReason(e) {
    const map = {
      'blocked': 'guards refused the merge',
      'below-auto-threshold': 'scored below auto-merge',
      'ambiguous-tie': 'two candidates scored alike',
      'unbound': 'nothing to bind it to',
      'missing-division': 'no division recorded',
      'carry-forward': 'same squad, next season?',
      'aged-up': 'same kids, older division?',
    };
    return `${map[e.reason] || e.reason} · ${e.area.replace('resolve:', '')}`;
  }

  /* ------------------------------------------------------------ card shell */

  function renderCard(entry, screenId) {
    const st = statusOf(entry);
    const decision = store.decisions.get(entry.id);
    const body = screenId === 'teams' ? teamBody(entry)
      : screenId === 'users' ? userBody(entry)
        : screenId === 'products' ? productBody(entry)
          : screenId === 'squads' ? squadBody(entry)
            : screenId === 'events' ? eventBody(entry)
              : genericBody(entry);

    const sim = decision ? similarTo(entry) : [];

    return `<div class="card" data-entry="${esc(entry.id)}">
      <div class="card-head">
        <div class="eyebrow">
          <span class="pill ${st === 'decided' ? 'green' : st === 'auto' ? 'blue' : entry._blocked ? 'red' : 'yellow'}">${st === 'auto' ? 'auto-accepted' : st}</span>
          <span class="pill">${esc(entry.area)}</span>
          <span class="pill">${esc(entry.reason)}</span>
          <span class="pill ${entry.confidence >= thresholds().autoAccept ? 'green' : entry.confidence >= thresholds().review ? 'yellow' : 'red'}">confidence ${pct(entry.confidence)}</span>
        </div>
        <div class="q">${esc(entry.question || entry.subject)}</div>
      </div>
      <div class="card-body">
        ${decision ? `<div class="decided-banner">
            <b>Answered:</b> <span class="mono">${esc(decisionLabel(entry, decision))}</span>
            ${decision.note ? `<span class="muted">— ${esc(decision.note)}</span>` : ''}
            <span class="spacer" style="flex:1"></span>
            ${sim.length ? `<button class="btn btn-ghost btn-sm" data-act="similar">Apply to all ${sim.length} similar</button>` : ''}
            <button class="btn btn-ghost btn-sm" data-act="clear">Change</button>
          </div>` : ''}
        ${body}
        <div class="field">
          <label for="note-${esc(entry.id)}">Note (kept with the decision)</label>
          <input id="note-${esc(entry.id)}" data-in="note" type="text" placeholder="why you decided this — future you will want it"
                 value="${esc(decision?.note || '')}">
        </div>
      </div>
      <div class="actions">${cardActions(entry, screenId)}</div>
    </div>`;
  }

  function decisionLabel(entry, d) {
    if (!d) return '';
    const opt = (entry.options || []).find(o => o.key === d.action);
    const bits = [];
    if (d.action === 'SKIP') bits.push('skip — leave unbound');
    else if (d.action) bits.push(opt ? opt.label : d.action);
    if (d.kind) bits.push(`kind=${d.kind}`);
    if (d.price_cents !== undefined && d.price_cents !== null) bits.push(money(d.price_cents));
    return bits.filter(Boolean).join(' · ') || 'no change';
  }

  function cardActions(entry, screenId) {
    const rec = entry.recommended;
    const btns = [];
    const accept = label => `<button class="btn btn-primary" data-act="accept">${label}<span class="kbd">↵</span></button>`;

    if (screenId === 'teams') {
      btns.push(`<button class="btn ${rec === 'MERGE' ? 'btn-primary' : 'btn-dark'}" data-act="decide" data-action="MERGE">Merge — one team<span class="kbd">M</span></button>`);
      btns.push(`<button class="btn ${rec === 'SEPARATE' ? 'btn-primary' : 'btn-dark'}" data-act="decide" data-action="SEPARATE">Keep separate<span class="kbd">X</span></button>`);
      if (ageSplit(entry)) {
        btns.push(`<button class="btn btn-good" data-act="decide" data-action="MERGE" data-note="one team, two squads — age groups stay separate">One team, two squads</button>`);
      }
    } else if (screenId === 'users') {
      btns.push(`<button class="btn btn-dark" data-act="decide" data-action="MERGE">Same person — merge<span class="kbd">M</span></button>`);
      btns.push(`<button class="btn ${rec === 'SEPARATE' ? 'btn-primary' : 'btn-dark'}" data-act="decide" data-action="SEPARATE">Different people<span class="kbd">X</span></button>`);
    } else if (screenId === 'squads' && entry.reason === 'missing-division') {
      btns.push(accept(rec ? `Set division: ${esc(rec)}` : 'Accept'));
      btns.push(`<button class="btn btn-dark" data-act="decide" data-action="SKIP" data-note="leave the division null for now">Leave null</button>`);
    } else if (screenId === 'squads') {
      btns.push(`<button class="btn ${rec === 'LINK' ? 'btn-primary' : 'btn-dark'}" data-act="decide" data-action="LINK">Link — same squad<span class="kbd">M</span></button>`);
      btns.push(`<button class="btn btn-dark" data-act="decide" data-action="SEPARATE">Different squads<span class="kbd">X</span></button>`);
    } else {
      if (rec) btns.push(accept(`Accept: ${esc(optLabel(entry, rec))}`));
      btns.push(`<button class="btn btn-dark" data-act="decide" data-action="SKIP">Skip — leave as-is</button>`);
    }

    btns.push('<span class="spacer"></span>');
    btns.push(`<button class="btn btn-ghost" data-act="defer">Later<span class="kbd">S</span></button>`);
    btns.push(`<button class="btn btn-ghost" data-act="next">Next<span class="kbd">J</span></button>`);
    return btns.join('');
  }

  function optLabel(entry, key) {
    const o = (entry.options || []).find(x => x.key === key);
    return o ? o.label : key;
  }

  /* ------------------------------------------------------------- team card */

  function levelsOf(entry) {
    const s = entry.signals || {};
    const l = s.levels || s.levelClasses;
    if (Array.isArray(l) && l.length === 2 && l[0] !== l[1]) return l;
    return null;
  }

  function ageCodesOf(entry) {
    const raw = entry.signals?.ageCodes;
    let a = null, b = null;
    if (raw && !Array.isArray(raw)) { a = raw.a; b = raw.b; }
    else if (Array.isArray(raw) && raw.length === 2) { [a, b] = raw; }
    const norm = v => (Array.isArray(v) ? v.join('/') : (v ?? null));
    const A = norm(a), B = norm(b);
    if (A && B && A !== B) return [A, B];
    // fall back to the division strings on the two records
    const dA = entry.record?.division, dB = entry.options?.[0]?.record?.division;
    if (dA && dB && dA !== dB) return [dA, dB];
    return null;
  }

  /** "One team, two squads" is only the right story when the names are the SAME
   *  club once the age code is stripped. Two loosely similar names that happen to
   *  carry different divisions are just two teams. */
  function sameClubName(entry) {
    const s = { ...(entry.signals || {}), ...(entry.options?.[0]?.signals || {}) };
    return Boolean(s.normEqual) || num(s.tokenSet) >= 0.95 || num(s.name) >= 0.9;
  }
  const ageSplit = entry => Boolean(ageCodesOf(entry)) && !levelsOf(entry) && sameClubName(entry);

  /** Product questions whose answer is a KIND, not a game. link-products.js reads
   *  `decision.kind`; putting a kind in `action` would be read as a game id. */
  const isKindQuestion = entry => entry._screen === 'products'
    && entry.options.length > 0 && entry.options.every(o => PRODUCT_KINDS.includes(o.key));

  /** Turn "the owner picked option X" into a decision the resolvers understand. */
  function patchForOption(entry, key) {
    const prev = store.decisions.get(entry.id) || {};
    if (isKindQuestion(entry)) {
      // Empty action = "no opinion on the game"; link-products falls back to its
      // matcher, and for merch/sponsor/player_pass the kind alone kills the scope.
      return { ...prev, kind: key, action: '' };
    }
    return { ...prev, action: key };
  }

  function teamBody(entry) {
    const opt = entry.options[0] || {};
    const levels = levelsOf(entry);
    const ages = ageCodesOf(entry);
    const A = entry.record || { display: entry.subject };
    const B = opt.record || { display: opt.label };

    const callout = levels
      ? `<div class="callout danger"><span class="h">Level conflict — these are different organizations</span>
           <b>${esc(levels[0])}</b> versus <b>${esc(levels[1])}</b>. Same city and same mascot is exactly how
           a high-school program and a little-league program look from the outside. The guards refused this
           merge on purpose; merging would put a varsity team's film in a 10U team's store.
           ${entry.context?.explain ? `<br><span class="muted">${esc(entry.context.explain)}</span>` : ''}
         </div>`
      : ages
        ? `<div class="callout warn"><span class="h">Same team, different age groups</span>
             <b>${esc(ages[0])}</b> and <b>${esc(ages[1])}</b> are the same club fielding two squads.
             The right answer is <b>one team with two squads</b> — the age code moves off the team and onto
             the squad. Merging here never merges the squads: the age guard blocks that outright.
           </div>`
        : '';

    return `
      ${callout}
      <div class="versus">
        ${teamSide('A · keep this one', A, B, 'a')}
        <div class="vs">vs</div>
        ${teamSide('B · candidate', B, A, 'b')}
      </div>
      ${signalsBlock(entry, opt)}
      ${siblingsBlock(entry)}`;
  }

  function teamSide(kicker, rec, other, cls) {
    const clash = (k) => (rec[k] && other[k] && String(rec[k]).toLowerCase() !== String(other[k]).toLowerCase());
    const row = (label, key, fmt) => {
      const v = rec[key];
      if (v === undefined) return '';
      const shown = v === null || v === '' ? null : (fmt ? fmt(v) : esc(v));
      return `<dt>${esc(label)}</dt><dd class="${shown === null ? 'miss' : clash(key) ? 'clash' : ''}">${shown === null ? 'not recorded' : shown}</dd>`;
    };
    const colors = (rec.colorPrimary || rec.colorSecondary)
      ? `<dt>Colours</dt><dd><span class="swatches">
          ${[rec.colorPrimary, rec.colorSecondary].filter(Boolean).map(c => `<i class="swatch" style="background:${esc(c)}"></i>`).join('')}
          <span class="mono">${esc([rec.colorPrimary, rec.colorSecondary].filter(Boolean).join(' '))}</span></span></dd>` : '';
    const src = rec.source
      ? `${esc(rec.source.system)}:${esc(rec.source.type)}:${esc(rec.source.id)}${rec.source.url ? ` · <a href="${esc(rec.source.url)}" target="_blank" rel="noopener">old page ↗</a>` : ''}`
      : '<span class="muted">source not in the bundle</span>';

    return `<div class="side ${cls}">
      <div class="side-k">${esc(kicker)}</div>
      <div class="side-name">${esc(rec.display || rec.name || '—')}</div>
      <div class="side-src">${src}</div>
      ${rec.nameVariants?.length > 1 ? `<div class="variants">${rec.nameVariants.map(v => `<span>${esc(v)}</span>`).join('')}</div>` : ''}
      <dl class="kv">
        ${row('City', 'city')}
        ${row('League', 'league')}
        ${row('Division', 'division')}
        ${row('Level', 'level')}
        ${row('Venue', 'venue')}
        ${row('Coach', 'coach')}
        ${colors}
        ${rec.games !== undefined ? `<dt>Games</dt><dd>${esc(rec.games)}</dd>` : ''}
        ${rec.rosterSize !== undefined ? `<dt>Roster</dt><dd>${plural(num(rec.rosterSize), 'player')}</dd>` : ''}
        ${rec.seasonYears?.length ? `<dt>Seasons</dt><dd>${esc(rec.seasonYears.join(', '))}</dd>` : ''}
        ${rec.note ? `<dt>Note</dt><dd class="muted">${esc(rec.note)}</dd>` : ''}
      </dl>
    </div>`;
  }

  /** Other pending questions about the same subject — "merge into a different candidate". */
  function siblingsBlock(entry) {
    const sibs = store.entries.filter(o => o.id !== entry.id && o._screen === entry._screen
      && o.subject === entry.subject && statusOf(o) !== 'decided');
    if (!sibs.length) return '';
    return `<div class="panel"><div class="panel-head"><h3>Other candidates for “${esc(entry.subject)}”</h3></div>
      <div class="panel-body"><div class="opts">
        ${sibs.map(s => `<button class="opt" data-act="instead" data-id="${esc(s.id)}">
          <span class="num">↔</span>
          <span><span class="l">${esc(s.options[0]?.label || s.subject)}</span>
            <span class="sub">${esc(shortReason(s))}</span></span>
          <span class="sc">${pct(s.confidence)}</span>
        </button>`).join('')}
      </div>
      <p class="muted" style="margin-top:.6rem;font-size:.82rem">Picking one of these marks the pair on screen
        <b>separate</b> and the pair you pick <b>merge</b>. Both answers are exported.</p>
      </div></div>`;
  }

  /* ----------------------------------------------------------- signals ui */

  function signalsBlock(entry, opt) {
    const sig = { ...(entry.signals || {}), ...(opt?.signals || {}) };
    const w = weights();
    const rows = [];
    for (const [k, v] of Object.entries(sig)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'ageCodes' || k === 'levels' || k === 'levelClasses' || k === 'cities') {
        const pair = Array.isArray(v) ? v : [v.a, v.b];
        const flag = k === 'levels' || k === 'levelClasses';
        rows.push(`<div class="sig ${flag ? 'flag' : ''}">
          <span class="n" title="${esc(SIGNAL_HELP[k] || '')}">${esc(k)}</span>
          <span class="txt">${esc(pair.map(x => (Array.isArray(x) ? x.join('/') : String(x ?? '—'))).join('  ↔  '))}${flag ? ' — hard block' : ''}</span>
        </div>`);
        continue;
      }
      if (typeof v === 'number') {
        const cls = v >= 0.85 ? 'hi' : v <= 0.25 ? 'lo' : '';
        rows.push(`<div class="sig">
          <span class="n" title="${esc(SIGNAL_HELP[k] || '')}">${esc(k)}</span>
          <span class="track"><i class="${cls}" style="width:${Math.round(clamp(v, 0, 1) * 100)}%"></i></span>
          <span class="v">${v <= 1 ? pct(v) : esc(v)}</span>
          <span class="w">${w[k] ? `w ${w[k]}` : ''}</span>
        </div>`);
        continue;
      }
      rows.push(`<div class="sig">
        <span class="n" title="${esc(SIGNAL_HELP[k] || '')}">${esc(k)}</span>
        <span class="txt">${esc(typeof v === 'object' ? JSON.stringify(v) : v)}</span>
      </div>`);
    }
    const reasons = (opt?.reasons || []).filter(Boolean);
    return `<div class="panel">
      <div class="panel-head"><h3>Signals that fired</h3>
        <span class="muted">score ${pct(opt?.score ?? entry.confidence)} · auto-merges at ${thresholds().autoMerge}</span></div>
      <div class="panel-body">
        <div class="signals">${rows.join('') || '<span class="muted">No signals recorded.</span>'}</div>
        ${reasons.length ? `<div class="callout danger" style="margin-top:.8rem"><span class="h">Why the guards refused</span>${reasons.map(esc).join('<br>')}</div>` : ''}
      </div>
    </div>`;
  }

  /* ------------------------------------------------------------ user card */

  function userBody(entry) {
    const opt = entry.options[0] || {};
    const A = entry.record || { email: entry.subject };
    const B = opt.record || { email: opt.label };
    const moves = entry.context?.moves;

    const side = (kicker, u, cls) => `<div class="side ${cls}">
      <div class="side-k">${esc(kicker)}</div>
      <div class="side-name" style="font-size:1.05rem;text-transform:none">${esc(u.email || u.displayName || '—')}</div>
      <div class="side-src">${u.source ? `${esc(u.source.system)}:${esc(u.source.type)}:${esc(u.source.id)}` : ''}</div>
      <dl class="kv">
        ${u.displayName ? `<dt>Name</dt><dd>${esc(u.displayName)}</dd>` : ''}
        ${u.login ? `<dt>Login</dt><dd class="mono">${esc(u.login)}</dd>` : ''}
        ${u.phone ? `<dt>Phone</dt><dd>${esc(u.phone)}</dd>` : ''}
        ${u.registered ? `<dt>Joined</dt><dd>${esc(u.registered)}</dd>` : ''}
        ${u.roles?.length ? `<dt>Roles</dt><dd>${esc(u.roles.join(', '))}</dd>` : ''}
        ${u.passwordScheme ? `<dt>Password</dt><dd>${esc(u.passwordScheme)} — carries over</dd>` : ''}
        ${u.orders !== undefined ? `<dt>Orders</dt><dd>${esc(u.orders)}</dd>` : ''}
        ${u.entitlements !== undefined ? `<dt>Can watch</dt><dd>${plural(num(u.entitlements), 'entitlement')}</dd>` : ''}
        ${u.spend_cents !== undefined ? `<dt>Spent</dt><dd>${money(u.spend_cents)}</dd>` : ''}
      </dl>
    </div>`;

    return `
      <div class="callout danger"><span class="h">Merging people is one-way</span>
        Nothing here is merged automatically. Merge only when you are sure it is one human — after go-live,
        un-merging two people who shared a surname is not something the platform can do for you.</div>
      <div class="versus">
        ${side('A · keeps the account', A, 'a')}
        <div class="vs">vs</div>
        ${side('B · folds into A', B, 'b')}
      </div>
      ${moves ? `<div class="panel"><div class="panel-head"><h3>What moves to A if you merge</h3>
        <span class="muted">nothing is deleted</span></div>
        <div class="panel-body">
          <div class="tiles" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr))">
            ${['orders', 'order_items', 'entitlements', 'follows'].map(k => moves[k] === undefined ? '' :
      `<div class="tile"><div class="k">${esc(k.replace('_', ' '))}</div><div class="v" style="font-size:1.6rem">${esc(moves[k])}</div></div>`).join('')}
            ${moves.spend_cents !== undefined ? `<div class="tile"><div class="k">Purchase history</div><div class="v" style="font-size:1.6rem">${money(moves.spend_cents)}</div></div>` : ''}
          </div>
          ${moves.detail?.length ? `<ul style="margin:.8rem 0 0 1.1rem;font-size:.88rem">${moves.detail.map(d => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
        </div></div>` : ''}
      ${signalsBlock(entry, opt)}`;
  }

  /* --------------------------------------------------------- product card */

  function productBody(entry) {
    const p = entry.record || { name: entry.subject };
    const d = store.decisions.get(entry.id) || {};
    const kindQ = isKindQuestion(entry);
    const kind = d.kind ?? (kindQ ? entry.recommended : null) ?? p.kind ?? 'other';
    const price = d.price_cents ?? p.price_cents ?? null;
    const chosen = kindQ ? kind : (d.action ?? entry.recommended);
    const top = entry.options.find(o => o.key === chosen) || (kindQ ? null : entry.options[0]);

    const scopeWarn = NO_SCOPE_KINDS.has(kind)
      ? `<div class="callout ${kind === 'merch' || kind === 'sponsor' ? 'warn' : ''}">
           <span class="h">${esc(kind)} — no game, on purpose</span>
           A ${esc(kind)} product must not be bound to a game. Binding it would grant film to anyone who
           bought a hat.</div>`
      : '';

    return `
      ${scopeWarn}
      <div class="versus">
        <div class="side a">
          <div class="side-k">WooCommerce product</div>
          <div class="side-name" style="font-size:1.1rem;text-transform:none">${esc(p.name || entry.subject)}</div>
          <div class="side-src">${p.source ? `${esc(p.source.system)}:${esc(p.source.type)}:${esc(p.source.id)}` : ''}
            ${p.source?.url ? ` · <a href="${esc(p.source.url)}" target="_blank" rel="noopener">old page ↗</a>` : ''}</div>
          <dl class="kv">
            ${p.sku ? `<dt>SKU</dt><dd class="mono">${esc(p.sku)}</dd>` : ''}
            ${p.categories?.length ? `<dt>Categories</dt><dd>${esc(p.categories.join(', '))}</dd>` : ''}
            ${p.status ? `<dt>Status</dt><dd class="${p.status === 'deleted' ? 'clash' : ''}">${esc(p.status)}</dd>` : ''}
            ${p.note ? `<dt>Note</dt><dd class="muted">${esc(p.note)}</dd>` : ''}
          </dl>
          <div class="editrow" style="margin-top:.7rem">
            <div class="field"><label for="kind-${esc(entry.id)}">Product kind</label>
              <select id="kind-${esc(entry.id)}" data-in="kind">
                ${PRODUCT_KINDS.map(k => `<option value="${k}" ${k === kind ? 'selected' : ''}>${k}</option>`).join('')}
              </select></div>
            <div class="field"><label for="price-${esc(entry.id)}">Price (USD)</label>
              <input id="price-${esc(entry.id)}" data-in="price" type="number" step="0.01" min="0"
                     value="${price === null ? '' : (price / 100).toFixed(2)}"></div>
          </div>
        </div>
        <div class="vs">sells</div>
        <div class="side b">
          <div class="side-k">${kindQ ? 'Answer' : 'Matched to'}</div>
          <div class="side-name" style="font-size:1.05rem;text-transform:none">${esc(top ? top.label : (kindQ ? kind : 'nothing yet'))}</div>
          <div style="margin-top:.6rem">
            <div class="bar"><span style="width:${Math.round(clamp(num(top?.score, 0), 0, 1) * 100)}%"></span></div>
            <div class="muted" style="font-size:.78rem;margin-top:.3rem">match confidence ${pct(top?.score ?? 0)}
              ${entry.context?.explain ? `· ${esc(entry.context.explain)}` : ''}</div>
          </div>
          ${entry.options.length ? `<div class="field" style="margin-top:.7rem">
            <label for="alt-${esc(entry.id)}">Alternatives</label>
            <select id="alt-${esc(entry.id)}" data-in="target">
              ${entry.options.map(o => `<option value="${esc(o.key)}" ${o.key === chosen ? 'selected' : ''}>${esc(o.label)}${isKindQuestion(entry) ? '' : ` — ${pct(o.score)}`}</option>`).join('')}
              <option value="SKIP" ${chosen === 'SKIP' ? 'selected' : ''}>— no game: leave this product unbound —</option>
            </select></div>` : `<p class="muted" style="margin-top:.6rem;font-size:.85rem">
              No candidate games matched. If someone bought this, they currently have nothing to watch —
              pick the kind on the left, or mark it SKIP and fix the game first.</p>`}
        </div>
      </div>
      ${entry.options.length ? `<div class="panel"><div class="panel-head"><h3>${kindQ ? 'What is this product?' : 'Candidate games'}</h3>
        <span class="muted">press 1–${Math.min(9, entry.options.length)} to pick</span></div>
        <div class="panel-body"><div class="opts">
          ${entry.options.map((o, i) => `<button class="opt ${o.key === chosen ? 'chosen' : ''}" data-act="pick" data-key="${esc(o.key)}">
            <span class="num">${i + 1}</span>
            <span><span class="l">${esc(o.label)}</span><span class="sub">${esc(signalSummary(o.signals))}</span></span>
            <span class="sc">${pct(o.score)}</span>
          </button>`).join('')}
        </div></div></div>` : ''}
      ${entry.context?.orders?.length ? `<div class="callout warn"><span class="h">Already sold</span>
        ${plural(entry.context.orders.length, 'order')} bought this product (${esc(entry.context.orders.join(', '))}).
        Whatever you bind it to is what those customers will be able to watch on day one.</div>` : ''}`;
  }

  function signalSummary(sig) {
    return Object.entries(sig || {}).filter(([, v]) => v !== null && v !== undefined && v !== false)
      .slice(0, 4)
      .map(([k, v]) => `${k} ${typeof v === 'number' ? (v <= 1 ? pct(v) : v) : v}`)
      .join(' · ');
  }

  /* ----------------------------------------------------------- squad card */

  function squadBody(entry) {
    if (entry.reason === 'missing-division') {
      const d = store.decisions.get(entry.id) || {};
      const chosen = d.action ?? entry.recommended ?? '';
      const sugg = entry.context?.suggestions?.length ? entry.context.suggestions : DIVISION_SUGGESTIONS;
      return `
        <div class="callout warn"><span class="h">A guessed division is worse than none</span>
          This squad has no division anywhere in WordPress. ${entry.context?.minedFrom
          ? `The pipeline mined one from ${esc(entry.context.minedFrom)} and gave it confidence ${pct(entry.confidence)}.`
          : 'Nothing could be mined from the game titles.'}
          Confirm it, correct it, or leave it null and set it in the Schedule Grid after go-live.</div>
        <dl class="kv">
          <dt>Team</dt><dd>${esc(entry.record?.team || entry.subject)}</dd>
          <dt>Season</dt><dd>${esc(entry.context?.season ?? entry.record?.seasonYear ?? '—')}</dd>
          <dt>Recorded division</dt><dd class="miss">${esc(entry.context?.divisionRaw ?? 'not recorded')}</dd>
        </dl>
        <div class="field"><label for="div-${esc(entry.id)}">Division / age group</label>
          <input id="div-${esc(entry.id)}" data-in="division" type="text" value="${esc(chosen)}" placeholder="12U, Majors, Varsity…">
        </div>
        <div class="chips">${sugg.map(s => `<button class="chip ${s === chosen ? 'on' : ''}" data-act="division" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        <p class="muted" style="font-size:.82rem">The label is kept verbatim; the pipeline canonicalises it
          (<span class="mono">12U</span>, <span class="mono">12-U</span> and <span class="mono">12 and Under</span>
          all become one squad, <span class="mono">12u</span>).</p>`;
    }

    const opt = entry.options[0] || {};
    const A = entry.record || {};
    const B = opt.record || {};
    const side = (k, s, cls) => `<div class="side ${cls}">
      <div class="side-k">${esc(k)}</div>
      <div class="side-name" style="font-size:1.1rem">${esc(s.divisionLabel || s.division_label || '—')}</div>
      <dl class="kv">
        <dt>Team</dt><dd>${esc(s.team || '—')}</dd>
        <dt>Season</dt><dd>${esc(s.seasonYear ?? s.season_year ?? '—')}</dd>
        ${s.rosterSize !== undefined ? `<dt>Roster</dt><dd>${plural(num(s.rosterSize), 'player')}</dd>` : ''}
      </dl></div>`;
    return `
      <div class="callout"><span class="h">${entry.reason === 'aged-up' ? 'Same kids, older division' : 'Same squad, next season'}</span>
        Linking keeps the film history following the players. It does <b>not</b> merge the two squads —
        a squad is always team × division × season.</div>
      <div class="versus">${side('Earlier', A, 'a')}<div class="vs">→</div>${side('Later', B, 'b')}</div>
      ${signalsBlock(entry, opt)}`;
  }

  /** The confirm-the-parse table that sits above the squad queue. */
  function renderSquadTable() {
    const squads = store.bundle?.squads;
    if (!squads?.length) return '';
    const q = store.search.trim().toLowerCase();
    const rows = squads.filter(s => !q || `${s.team} ${s.divisionLabel} ${s.seasonYear}`.toLowerCase().includes(q));
    return `<div class="panel">
      <div class="panel-head"><h3>Parsed divisions — ${rows.length} squads</h3>
        <span class="muted">source label → canonical key</span></div>
      <div class="panel-body flush"><div class="tablewrap"><table class="grid">
        <thead><tr><th>Team</th><th>Season</th><th>Label in WordPress</th><th>Canonical</th><th>Conf.</th><th>Fix</th></tr></thead>
        <tbody>${rows.map(s => {
      const d = s.decisionId ? store.decisions.get(s.decisionId) : null;
      const label = d?.action || s.divisionLabel;
      const key = d?.action ? `${String(d.action).toLowerCase().replace(/[^a-z0-9]+/g, '-')} (yours)` : (s.divisionNorm?.key ?? null);
      return `<tr>
          <td><b>${esc(s.team)}</b>${s.flag ? `<div class="muted" style="font-size:.75rem">⚠ ${esc(s.flag)}</div>` : ''}</td>
          <td class="mono">${esc(s.seasonYear ?? '—')}</td>
          <td>${label ? esc(label) : '<span class="muted">not recorded</span>'}</td>
          <td>${key ? `<span class="pill ${d ? 'green' : ''}">${esc(key)}</span>` : '<span class="pill red">null</span>'}</td>
          <td class="mono">${pct(s.confidence ?? 1)}</td>
          <td>${s.decisionId ? `<input class="mono" style="width:9rem;font-size:.8rem;padding:.3rem .4rem;background:var(--surface-2);color:var(--ink);border:1.5px solid var(--line);border-radius:6px"
                 data-in="squadfix" data-id="${esc(s.decisionId)}" value="${esc(d?.action || '')}" placeholder="${esc(s.divisionLabel || 'set division')}">` : ''}</td>
        </tr>`;
    }).join('')}</tbody>
      </table></div></div>
    </div>`;
  }

  /* ----------------------------------------------------------- event card */

  function eventBody(entry) {
    const isKind = /:kind\|/.test(entry.id);
    const d = store.decisions.get(entry.id);
    const chosen = d?.action ?? entry.recommended;

    if (isKind) {
      return `
        <div class="callout"><span class="h">Season or tournament?</span>
          A <b>season</b> runs for weeks across several venues. A <b>tournament</b> is a handful of days in one
          place, organised by rounds — never a bracket tree. Getting this wrong is what buried the tournament
          games last time.</div>
        <div class="opts">
          ${entry.options.map((o, i) => `<button class="opt ${o.key === chosen ? 'chosen' : ''}" data-act="pick" data-key="${esc(o.key)}">
            <span class="num">${i + 1}</span>
            <span><span class="l">${esc(o.label)}</span><span class="sub">${esc(signalSummary(o.signals))}</span></span>
            <span class="sc">${pct(o.score)}</span></button>`).join('')}
        </div>
        ${entry.record ? `<dl class="kv">
          ${entry.record.description ? `<dt>Description</dt><dd>${esc(entry.record.description)}</dd>` : ''}
          ${entry.record.games !== undefined ? `<dt>Games</dt><dd>${esc(entry.record.games)}</dd>` : ''}
          ${entry.record.venues?.length ? `<dt>Venues</dt><dd>${esc(entry.record.venues.join(', '))}</dd>` : ''}
          ${entry.record.firstGame ? `<dt>First game</dt><dd>${esc(entry.record.firstGame)}</dd>` : ''}
          ${entry.record.lastGame ? `<dt>Last game</dt><dd>${esc(entry.record.lastGame)}</dd>` : ''}
        </dl>` : ''}
        ${signalsBlock(entry, entry.options[0])}`;
    }

    return `
      <div class="callout"><span class="h">One game, one event</span>
        A game belongs to exactly one season or tournament. Pick the one the owner would name if you asked him
        “where was this game?”.</div>
      ${entry.record ? `<dl class="kv">
        <dt>Game</dt><dd>${esc(entry.record.title || entry.subject)}</dd>
        ${entry.record.startsAt ? `<dt>Starts</dt><dd class="mono">${esc(entry.record.startsAt)}</dd>` : ''}
        ${entry.record.venue ? `<dt>Venue</dt><dd>${esc(entry.record.venue)}</dd>` : ''}
        ${entry.record.homeSquad ? `<dt>Home</dt><dd>${esc(entry.record.homeSquad)}</dd>` : ''}
        ${entry.record.awaySquad ? `<dt>Away</dt><dd>${esc(entry.record.awaySquad)}</dd>` : ''}
      </dl>` : ''}
      <div class="opts">
        ${entry.options.map((o, i) => `<button class="opt ${o.key === chosen ? 'chosen' : ''}" data-act="pick" data-key="${esc(o.key)}">
          <span class="num">${i + 1}</span>
          <span><span class="l">${esc(o.label)}</span><span class="sub">${esc(signalSummary(o.signals))}</span></span>
          <span class="sc">${pct(o.score)}</span></button>`).join('')}
      </div>
      ${signalsBlock(entry, entry.options[0])}`;
  }

  /** Rounds board — tap a game, tap a round (or drag on a desktop). */
  function renderRoundsBoard() {
    const events = (store.bundle?.events || []).filter(e => e.rounds?.length);
    if (!events.length) return '';
    return events.map(ev => {
      const games = ev.games || [];
      const roundOf = g => store.decisions.get(`games:round|${g.key}`)?.action ?? g.round ?? null;
      const chip = g => {
        const moved = Boolean(store.decisions.get(`games:round|${g.key}`));
        return `<div class="gchip ${store.picked === g.key ? 'picked' : ''} ${roundOf(g) ? '' : 'unassigned'}"
             draggable="true" data-act="pickgame" data-key="${esc(g.key)}" title="${esc(g.title)}">
          <span class="gt">${esc(g.title)}</span>
          <span class="gm">${esc((g.startsAt || '').slice(5, 16).replace('T', ' '))}${moved ? ' ·moved' : ''}</span>
        </div>`;
      };
      const unassigned = games.filter(g => !roundOf(g));
      return `<div class="panel">
        <div class="panel-head">
          <h3>${esc(ev.name)} <span class="pill ${ev.kind === 'tournament' ? 'yellow' : ''}">${esc(ev.kind)}</span></h3>
          <span class="muted">${esc(ev.startDate || '')}${ev.endDate ? ` → ${esc(ev.endDate)}` : ''} · ${plural(games.length, 'game')}</span>
        </div>
        <div class="panel-body">
          ${ev.flag ? `<div class="callout warn" style="margin-bottom:.8rem"><span class="h">Check this</span>${esc(ev.flag)}</div>` : ''}
          <p class="muted" style="font-size:.82rem;margin-bottom:.7rem">
            ${store.picked ? 'Now tap the round it belongs to.' : 'Tap a game, then tap its round. Drag also works on a desktop.'}
            Rounds and days only — GFN never builds a bracket tree.</p>
          <div class="rounds">
            ${ev.rounds.map(r => `<div class="round" data-act="round" data-round="${esc(r.label)}">
              <div class="rh"><b>${esc(r.label)}</b><small>day ${esc(r.dayIndex ?? '—')}</small></div>
              ${games.filter(g => roundOf(g) === r.label).map(chip).join('') || '<div class="muted" style="font-size:.8rem">drop a game here</div>'}
            </div>`).join('')}
            ${unassigned.length ? `<div class="round" data-act="round" data-round="__none__" style="border-color:rgba(255,77,77,.5)">
              <div class="rh"><b>No round yet</b><small>${unassigned.length}</small></div>
              ${unassigned.map(chip).join('')}
            </div>` : ''}
          </div>
        </div>
      </div>`;
    }).join('');
  }

  /* --------------------------------------------------------- generic card */

  function genericBody(entry) {
    const d = store.decisions.get(entry.id);
    const chosen = d?.action ?? entry.recommended;
    return `
      ${entry.context?.explain ? `<div class="callout"><span class="h">Why you are being asked</span>${esc(entry.context.explain)}</div>` : ''}
      ${entry.options.length ? `<div class="opts">
        ${entry.options.map((o, i) => `<button class="opt ${o.key === chosen ? 'chosen' : ''} ${o.blocked ? 'blocked' : ''}" data-act="pick" data-key="${esc(o.key)}">
          <span class="num">${i + 1}</span>
          <span><span class="l">${esc(o.label)}</span><span class="sub">${esc(signalSummary(o.signals))}</span></span>
          <span class="sc">${pct(o.score)}</span></button>`).join('')}
      </div>` : '<p class="muted">The resolver produced no candidates for this one.</p>'}
      ${signalsBlock(entry, entry.options[0])}`;
  }

  /* ---------------------------------------------------------------- issues */

  function renderIssues() {
    const areas = [...new Set(store.issues.map(i => i.area))].sort();
    const f = store.issueFilter;
    const q = store.search.trim().toLowerCase();
    const list = store.issues.filter(i => {
      if (f.severity !== 'all' && i.severity !== f.severity) return false;
      if (f.area !== 'all' && i.area !== f.area) return false;
      if (f.show === 'open' && store.issuesDone.has(i._id)) return false;
      if (q && !`${i.message} ${i.suggested_fix} ${i.area} ${i.source_ref}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const count = sev => store.issues.filter(i => i.severity === sev && !store.issuesDone.has(i._id)).length;

    if (!store.issues.length) {
      return `<div class="panel"><div class="empty">
        <div class="big">No issues in this bundle</div>
        <p>Issues stream to <span class="mono">out/issues.jsonl</span> as the pipeline runs. Serve this folder
        over HTTP (or load the file with the bundle picker) and they show up here.</p></div></div>`;
    }

    return `<div class="stack">
      <div class="tiles">
        <div class="tile ${count('blocker') ? 'danger' : ''}"><div class="k">Blockers</div><div class="v">${count('blocker')}</div><div class="sub">go-live is unsafe until these are decided</div></div>
        <div class="tile"><div class="k">Warnings</div><div class="v">${count('warn')}</div><div class="sub">migrated, but verify</div></div>
        <div class="tile"><div class="k">Info</div><div class="v">${count('info')}</div><div class="sub">no action needed</div></div>
        <div class="tile"><div class="k">Marked resolved</div><div class="v">${store.issuesDone.size}</div><div class="sub">by you, in this browser</div></div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <h3>${list.length} shown</h3>
          <div class="filters">
            ${['all', 'blocker', 'warn', 'info'].map(s => `<button class="chip ${f.severity === s ? 'on' : ''}" data-act="ifilter" data-k="severity" data-v="${s}">${titleCase(s)}</button>`).join('')}
            <select data-in="iarea" style="background:var(--surface-2);color:var(--ink);border:1.5px solid var(--line);border-radius:8px;padding:.3rem .5rem;font-size:.8rem">
              <option value="all">every area</option>
              ${areas.map(a => `<option value="${esc(a)}" ${f.area === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}
            </select>
            <button class="chip ${f.show === 'open' ? 'on' : ''}" data-act="ifilter" data-k="show" data-v="${f.show === 'all' ? 'open' : 'all'}">${f.show === 'all' ? 'Hide resolved' : 'Show resolved'}</button>
          </div>
        </div>
        <div class="panel-body flush">
          ${list.map(i => {
      const done = store.issuesDone.has(i._id);
      return `<div class="issue ${done ? 'done' : ''}">
              <span class="pill ${i.severity === 'blocker' ? 'red' : i.severity === 'warn' ? 'yellow' : ''}">${esc(i.severity)}</span>
              <div>
                <div class="msg">${esc(i.message)}</div>
                ${i.suggested_fix ? `<div class="fix"><b>Fix:</b> ${esc(i.suggested_fix)}</div>` : ''}
                <div class="meta">${esc(i.area)} · <span class="mono">${esc(typeof i.source_ref === 'object' ? JSON.stringify(i.source_ref) : i.source_ref)}</span></div>
              </div>
              <button class="btn ${done ? 'btn-ghost' : 'btn-dark'} btn-sm" data-act="issue" data-id="${esc(i._id)}">${done ? 'Reopen' : 'Mark resolved'}</button>
            </div>`;
    }).join('') || '<div class="empty">Nothing matches those filters.</div>'}
        </div>
      </div>
    </div>`;
  }

  /* ---------------------------------------------------------------- export */

  function buildDecisionsDoc() {
    const table = {};
    for (const [id, v] of [...store.decisions].sort((a, b) => a[0].localeCompare(b[0]))) {
      const { action, kind, note, price_cents, decidedBy, decidedAt } = v;
      table[id] = {
        action,
        ...(kind ? { kind } : {}),
        ...(note ? { note } : {}),
        ...(price_cents !== undefined && price_cents !== null ? { price_cents } : {}),
        decidedBy: decidedBy || 'review-ui',
        decidedAt: decidedAt || new Date().toISOString(),
      };
    }
    return {
      '//': 'Human decisions for the resolve stage. Written by the GFN review console (migration/review/index.html). Save this file as migration/out/review/decisions.json — src/resolve/index.js loadDecisions() re-applies it on EVERY run.',
      version: 1,
      generatedAt: new Date().toISOString(),
      bundleRunId: store.bundle?.runId || null,
      bundleSource: store.originPath,
      decisions: table,
    };
  }

  function exportDecisions() {
    const doc = buildDecisionsDoc();
    const json = JSON.stringify(doc, null, 2);
    const n = Object.keys(doc.decisions).length;
    const preview = json.length > 2400 ? `${json.slice(0, 2400)}\n…` : json;
    openModal('Export decisions.json', `
      <div class="callout ${n ? 'ok' : 'warn'}"><span class="h">${plural(n, 'decision')} ready</span>
        ${n ? 'Nothing has been sent anywhere — this is a file on your disk.' : 'You have not answered anything yet. Exporting now writes an empty table, which is harmless.'}</div>
      <div class="editrow">
        <button class="btn btn-primary" data-act="download">Download decisions.json</button>
        <button class="btn btn-ghost" data-act="copy">Copy JSON</button>
        <button class="btn btn-ghost" data-act="import">Import a decisions.json…</button>
      </div>
      <h4>Then</h4>
      <pre class="code">mv ~/Downloads/decisions.json migration/out/review/decisions.json
cd migration
node src/cli/migrate.js resolve --source=fixtures --offline   # dry run first
node src/cli/migrate.js all                                   # then the real thing</pre>
      <p class="muted" style="font-size:.85rem">Your answers outrank the scores and are replayed on every future
      run, so re-extracting the live site never asks you the same question twice.</p>
      <h4>Preview</h4>
      <pre class="code" id="exportPreview">${esc(preview)}</pre>`);
    window.__gfnExportJson = json;
  }

  function download(name, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function ingestFile(file) {
    const text = await file.text();
    let doc;
    try { doc = JSON.parse(text); } catch {
      // a .jsonl (issues) file
      const rows = text.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
      if (rows.length && rows[0].severity) {
        store.issues = rows.map((iss, i) => ({ ...iss, _id: issueId(iss, i) }));
        toast(`Loaded ${plural(rows.length, 'issue')} from ${file.name}.`, 'good');
        render();
        return;
      }
      toast(`${file.name} is not JSON I can read.`, 'bad');
      return;
    }
    if (Array.isArray(doc.queue)) {
      adoptBundle(doc, 'file', file.name);
      toast(`Loaded ${plural(store.entries.length, 'decision')} from ${file.name}.`, 'good');
      store.screen = 'overview';
      render();
      return;
    }
    if (doc.decisions && typeof doc.decisions === 'object') {
      let n = 0;
      for (const [id, v] of Object.entries(doc.decisions)) {
        if (!id || id.startsWith('//')) continue;
        store.decisions.set(id, typeof v === 'string' ? { action: v } : v);
        n++;
      }
      save();
      toast(`Merged ${plural(n, 'decision')} from ${file.name}.`, 'good');
      render();
      return;
    }
    if (Array.isArray(doc.issues)) {
      store.issues = doc.issues.map((iss, i) => ({ ...iss, _id: issueId(iss, i) }));
      toast(`Loaded ${plural(store.issues.length, 'issue')}.`, 'good');
      render();
      return;
    }
    toast(`${file.name} is not a review bundle, an issues file or a decisions file.`, 'bad');
  }

  /* ----------------------------------------------------------------- help */

  function showHelp() {
    openModal('Keyboard, and how this fits together', `
      <table class="keytable">
        <tr><td><span class="kbd">J</span> / <span class="kbd">K</span></td><td>next / previous decision</td></tr>
        <tr><td><span class="kbd">↵</span></td><td>accept the recommendation</td></tr>
        <tr><td><span class="kbd">M</span> / <span class="kbd">X</span></td><td>merge / keep separate</td></tr>
        <tr><td><span class="kbd">1</span>–<span class="kbd">9</span></td><td>pick that candidate</td></tr>
        <tr><td><span class="kbd">S</span></td><td>skip for later (not exported)</td></tr>
        <tr><td><span class="kbd">A</span></td><td>apply your last answer to every similar question</td></tr>
        <tr><td><span class="kbd">U</span></td><td>undo — the whole stack, including bulk actions</td></tr>
        <tr><td><span class="kbd">/</span></td><td>search</td></tr>
        <tr><td><span class="kbd">E</span></td><td>export decisions.json</td></tr>
        <tr><td><span class="kbd">Esc</span></td><td>close this</td></tr>
      </table>
      <h4>The loop</h4>
      <pre class="code">migrate.js resolve  →  out/review/review-bundle.json  →  this page
                                                        ↓
migrate.js resolve  ←  out/review/decisions.json   ←  Export</pre>
      <p class="muted" style="font-size:.86rem">Answers are keyed by a stable decision id, so they survive a
      re-extract of the live site. Nothing you do here writes to WordPress, and nothing here can send an email
      or a text to a customer.</p>
      <h4>The two team cases that matter</h4>
      <p style="font-size:.88rem"><b>Same club, two age groups</b> (Winter Haven Storm 10U + 12U) → one team,
      two squads. Merging the team never merges the squads.<br>
      <b>Same mascot, different level</b> (Lakeland Dreadnaughts vs Lakeland Little League Dreadnaughts) →
      two teams. The console shows the level clash in red; that refusal is deliberate.</p>`);
  }

  /* --------------------------------------------------------------- events */

  function currentScreenEntry() {
    const sc = screenById(store.screen);
    return sc.areas ? currentEntry(store.screen) : null;
  }

  function applyDecision(entry, patch, opts = {}) {
    decide(entry.id, patch, opts.label || `${entry.subject}: ${patch.action || patch.kind || ''}`);
    store.lastDecided = entry.id;
    const sibs = similarTo(entry);
    toast(`${entry.subject} → ${decisionLabel(entry, store.decisions.get(entry.id))}`, 'good',
      sibs.length ? { act: 'similar', id: entry.id, label: `Apply to ${sibs.length} similar (A)` } : null);
    if (!opts.stay) advance(store.screen);
    render();
  }

  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const entry = currentScreenEntry();

    switch (act) {
      case 'tab':
        store.screen = el.dataset.id; store.listOpen = false; render(); return;
      case 'goto': {
        const target = visible(store.screen)[Number(el.dataset.i)];
        if (target) { store.focus[store.screen] = target.id; store.cursor[store.screen] = Number(el.dataset.i); }
        store.listOpen = false; render(); return;
      }
      case 'next': case 'prev':
        move(store.screen, act === 'next' ? 1 : -1); render(); return;
      case 'togglelist': store.listOpen = !store.listOpen; render(); return;
      case 'show': store.show[store.screen] = el.dataset.v; store.cursor[store.screen] = 0; render(); return;
      case 'accept': if (entry) acceptRecommended(entry); return;
      case 'decide':
        if (entry) applyDecision(entry, { action: el.dataset.action, ...(el.dataset.note ? { note: el.dataset.note } : {}) });
        return;
      case 'pick':
        if (entry) applyDecision(entry, patchForOption(entry, el.dataset.key));
        return;
      case 'division':
        if (entry) applyDecision(entry, { action: el.dataset.v });
        return;
      case 'instead': {
        const other = store.byId.get(el.dataset.id);
        if (!entry || !other) return;
        applyMany([
          { id: entry.id, patch: { action: 'SEPARATE', note: `merged into "${other.options[0]?.label || other.subject}" instead` } },
          { id: other.id, patch: { action: 'MERGE', note: 'chosen over another candidate in the review console' } },
        ], `merge ${entry.subject} with a different candidate`);
        toast(`Kept apart here; merged with ${other.options[0]?.label || other.subject}.`, 'good');
        advance(store.screen); render(); return;
      }
      case 'defer':
        if (!entry) return;
        store.deferred.add(entry.id); save(); advance(store.screen); render(); return;
      case 'clear':
        if (!entry) return;
        clearDecision(entry.id); render(); return;
      case 'similar': {
        const src = el.dataset.id ? store.byId.get(el.dataset.id) : entry;
        if (!src) return;
        const d = store.decisions.get(src.id);
        const sibs = similarTo(src);
        if (!d || !sibs.length) { toast('Nothing similar is still open.'); return; }
        const n = applyMany(sibs.map(s => ({ id: s.id, patch: { action: d.action, note: `rule applied from "${src.subject}"` } })),
          `apply ${d.action} to ${sibs.length} similar`);
        toast(`Applied ${d.action} to ${plural(n, 'similar decision')}. Press U to undo all of them.`, 'good');
        render(); return;
      }
      case 'bulk': {
        const min = Number(el.dataset.min || 0.95);
        const list = entriesFor(store.screen).filter(e => statusOf(e) === 'pending' && !e._blocked
          && num(e.confidence) >= min && ['MERGE', 'SEPARATE', 'LINK', 'SKIP'].includes(e.recommended));
        if (!list.length) { toast('Nothing above that score is still open.'); return; }
        openModal(`Accept ${list.length} recommendations ≥ ${min}?`, `
          <div class="callout warn"><span class="h">Read this list</span>
            Hard-blocked pairs are never included — those always need a human.</div>
          <div class="opts">${list.slice(0, 40).map(e => `<div class="opt">
              <span class="num">${pct(e.confidence)}</span>
              <span><span class="l">${esc(e.subject)}</span><span class="sub">${esc(e.question || '')}</span></span>
              <span class="sc">${esc(e.recommended)}</span></div>`).join('')}
            ${list.length > 40 ? `<p class="muted">…and ${list.length - 40} more.</p>` : ''}</div>
          <div class="editrow"><button class="btn btn-primary" data-act="bulk-go" data-min="${min}">Accept all ${list.length}</button>
            <button class="btn btn-ghost" data-act="close">Cancel</button></div>`);
        return;
      }
      case 'bulk-go': {
        const min = Number(el.dataset.min || 0.95);
        const list = entriesFor(store.screen).filter(e => statusOf(e) === 'pending' && !e._blocked
          && num(e.confidence) >= min && ['MERGE', 'SEPARATE', 'LINK', 'SKIP'].includes(e.recommended));
        const n = applyMany(list.map(e => ({ id: e.id, patch: { action: e.recommended, note: `bulk-accepted at ≥ ${min}` } })),
          `bulk accept ${list.length} ≥ ${min}`);
        closeModal();
        toast(`Accepted ${plural(n, 'recommendation')}. Press U to undo the whole batch.`, 'good');
        render(); return;
      }
      case 'pickgame': {
        const key = el.dataset.key;
        store.picked = store.picked === key ? null : key;
        render(); return;
      }
      case 'round': {
        if (!store.picked) { toast('Tap a game first, then a round.'); return; }
        const round = el.dataset.round;
        const gkey = store.picked;
        decide(`games:round|${gkey}`, round === '__none__'
          ? { action: 'SKIP', kind: 'round', note: 'unassigned from every round' }
          : { action: round, kind: 'round', note: 'round set in the review console' },
        `round for ${gkey}`);
        store.picked = null;
        toast(round === '__none__' ? 'Game unassigned.' : `Moved to ${round}.`, 'good');
        render(); return;
      }
      case 'issue': {
        const id = el.dataset.id;
        const was = store.issuesDone.has(id);
        if (was) store.issuesDone.delete(id); else store.issuesDone.add(id);
        store.undo.push({ label: was ? 'reopened an issue' : 'resolved an issue', changes: [{ issue: id, prev: was }] });
        save(); render(); return;
      }
      case 'ifilter':
        store.issueFilter[el.dataset.k] = el.dataset.v; render(); return;
      case 'undo': undo(); return;
      case 'export': exportDecisions(); return;
      case 'download': download('decisions.json', window.__gfnExportJson || JSON.stringify(buildDecisionsDoc(), null, 2)); return;
      case 'copy':
        navigator.clipboard?.writeText(window.__gfnExportJson || '')
          .then(() => toast('decisions.json copied to the clipboard.', 'good'))
          .catch(() => toast('Clipboard blocked — use Download instead.', 'bad'));
        return;
      case 'load': case 'import': $('#filepick').click(); return;
      case 'help': showHelp(); return;
      case 'close': closeModal(); return;
      case 'dismiss': el.closest('.toast')?.remove(); return;
      default: return;
    }
  });

  function acceptRecommended(entry) {
    const rec = entry.recommended;
    if (!rec) { toast('No recommendation on this one — pick an answer.', 'bad'); return; }
    const prev = store.decisions.get(entry.id) || {};
    applyDecision(entry, { ...prev, action: rec });
  }

  /* Text and number fields commit on `change` (blur / Enter), never on every
     keystroke — re-rendering mid-word would eat the caret. */
  document.addEventListener('change', ev => {
    const el = ev.target.closest('[data-in]');
    if (!el) return;
    const what = el.dataset.in;
    const entry = currentScreenEntry();

    if (what === 'iarea') { store.issueFilter.area = el.value; render(); return; }
    if (what === 'squadfix') {
      const id = el.dataset.id;
      const v = el.value.trim();
      if (!v) { clearDecision(id); } else { decide(id, { action: v, note: 'division confirmed in the review console' }, `division for ${id}`); }
      render(); return;
    }
    if (!entry) return;
    const prev = store.decisions.get(entry.id) || {};

    if (what === 'note') {
      if (!el.value.trim() && !prev.action) return;
      decide(entry.id, { ...prev, action: prev.action ?? entry.recommended ?? 'SKIP', note: el.value.trim() }, 'note');
      renderKeepFocus(el); return;
    }
    if (what === 'kind') {
      // A no-scope kind (merch, sponsor, player pass…) drops any game binding:
      // an empty action means "no opinion", which is what the resolver wants.
      decide(entry.id, {
        ...prev,
        kind: el.value,
        action: NO_SCOPE_KINDS.has(el.value) ? '' : (prev.action ?? ''),
      }, 'product kind');
      render(); return;
    }
    if (what === 'price') {
      const cents = el.value === '' ? null : Math.round(Number(el.value) * 100);
      decide(entry.id, { ...prev, action: prev.action ?? entry.recommended ?? '', price_cents: cents }, 'price');
      renderKeepFocus(el); return;
    }
    if (what === 'target') { applyDecision(entry, { ...prev, action: el.value }, { stay: true }); return; }
    if (what === 'division') {
      if (!el.value.trim()) return;
      applyDecision(entry, { action: el.value.trim() }); return;
    }
  });

  function renderKeepFocus(el) {
    const id = el.id, pos = el.selectionStart;
    render();
    const again = id && document.getElementById(id);
    if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch { /* number inputs */ } }
  }

  /* search */
  $('#search').addEventListener('input', e => {
    store.search = e.target.value;
    for (const k of Object.keys(store.cursor)) store.cursor[k] = 0;
    render();
  });

  /* file picker + drag & drop */
  $('#filepick').addEventListener('change', async e => {
    for (const f of e.target.files) await ingestFile(f);
    e.target.value = '';
  });
  document.addEventListener('dragover', e => {
    if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); document.querySelector('#drop')?.classList.add('over'); }
    const round = e.target.closest?.('.round');
    if (round && store.picked) { e.preventDefault(); round.classList.add('over'); }
  });
  document.addEventListener('dragleave', e => {
    e.target.closest?.('.round')?.classList.remove('over');
    if (e.target.id === 'drop') e.target.classList.remove('over');
  });
  document.addEventListener('dragstart', e => {
    const chip = e.target.closest?.('.gchip');
    if (chip) { store.picked = chip.dataset.key; e.dataTransfer.setData('text/plain', chip.dataset.key); }
  });
  document.addEventListener('drop', async e => {
    const round = e.target.closest?.('.round');
    if (round && store.picked) {
      e.preventDefault();
      round.classList.remove('over');
      round.click();
      return;
    }
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    document.querySelector('#drop')?.classList.remove('over');
    for (const f of e.dataTransfer.files) await ingestFile(f);
  });

  /* keyboard */
  document.addEventListener('keydown', e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if (e.key === 'Escape') { closeModal(); if (typing) e.target.blur(); return; }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === '/') { e.preventDefault(); $('#search').focus(); return; }
    if (e.key === '?') { showHelp(); return; }
    if (e.key.toLowerCase() === 'u') { undo(); return; }
    if (e.key.toLowerCase() === 'e') { exportDecisions(); return; }

    const sc = screenById(store.screen);
    if (!sc.areas) return;
    const entry = currentEntry(store.screen);
    const list = visible(store.screen);

    if (e.key.toLowerCase() === 'j' || e.key === 'ArrowDown') { e.preventDefault(); move(store.screen, 1); render(); return; }
    if (e.key.toLowerCase() === 'k' || e.key === 'ArrowUp') { e.preventDefault(); move(store.screen, -1); render(); return; }
    if (!entry) return;
    if (e.key.toLowerCase() === 'a') {
      const src = store.lastDecided ? store.byId.get(store.lastDecided) : null;
      if (!src) { toast('Answer something first, then A applies the same rule to the similar ones.'); return; }
      const d = store.decisions.get(src.id);
      const sibs = similarTo(src);
      if (!d || !sibs.length) { toast('Nothing similar is still open.'); return; }
      const n = applyMany(sibs.map(s => ({ id: s.id, patch: { action: d.action, note: `rule applied from "${src.subject}"` } })),
        `apply ${d.action} to ${sibs.length} similar`);
      toast(`Applied ${d.action} to ${plural(n, 'similar decision')}. Press U to undo all of them.`, 'good');
      render(); return;
    }
    if (e.key === 'Enter') { e.preventDefault(); acceptRecommended(entry); return; }
    if (e.key.toLowerCase() === 's') { store.deferred.add(entry.id); save(); advance(store.screen); render(); return; }
    if (e.key.toLowerCase() === 'm') { applyDecision(entry, { action: store.screen === 'squads' && entry.reason !== 'missing-division' ? 'LINK' : 'MERGE' }); return; }
    if (e.key.toLowerCase() === 'x') { applyDecision(entry, { action: 'SEPARATE' }); return; }
    if (/^[1-9]$/.test(e.key)) {
      const opt = entry.options[Number(e.key) - 1];
      if (opt) applyDecision(entry, patchForOption(entry, opt.key));
      return;
    }
  });

  /* ------------------------------------------------------------------ go */

  boot();
})();
