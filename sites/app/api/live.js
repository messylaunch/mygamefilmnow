/* /api/live — live games.
   The camera operator streams with OBS to YouTube (unlisted) for now; Staff Desk → Live has the Go Live / End button.
   Until Go Live, buyers see the promo loop. After End, the live can't be watched again (no replay) — the edited
   recording goes on sale instead.

   GET  ?game=g1                       → { state:'pre'|'live'|'ended', startedAt, endedAt }   (anyone)
   GET  ?all=1                         → { games }        (staff with 'live')
   POST {action:'set', game, team, away?, state?, url?, title?}     (staff 'live') → { game }
        url = the YouTube live link (or an .m3u8 / .mp4 link). state 'live' = Go Live, 'ended' = End.
   POST {action:'watch', game, device, take?}   (customer) → { source } · 403 no ticket · 409 { busy } watching on another device
   POST {action:'leave', game}                  (customer) → { ok }
   POST {action:'chat_list', game, after?}      (anyone)   → { messages, hidden, me? }
   POST {action:'chat_send', game, text}        (customer) → { message } · 403 { muted }
   POST {action:'chat_report', id}              (customer) → { verdict }
   POST {action:'chat_queue'}                   (staff 'cases') → { reports }
   POST {action:'chat_decide', report, keep?, unmute?}  (staff 'cases') → { ok }
   One account = one live stream at a time (3 devices can be signed in). Chat: 4 warnings → muted. */
const L = require('./_lib');
const D = require('./_db');
const M = require('./_mod');
const { customer } = require('./account');

const BEAT_S = 45;                 // a device "holds" the stream while it checked in within 45 s
const MUTE_AT = 4;
const BAD = /\b(f+u+c+k+|sh[i1]t+|b[i1]tch|a+ss+hole|dumb ?ass|retard|stupid|idiot|loser|trash|sucks?|garbage|worst|fat|ugly|kill)\b/i;
const LINK = /(https?:\/\/|www\.|\.com\b|\.net\b|@[a-z0-9_]{3,})/i;
const PHONE = /(\d[\s.-]?){7,}/;

const gid = s => String(s || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);

function source(url) {
  url = String(url || '').trim();
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/) || url.match(/^([A-Za-z0-9_-]{11})$/);
  if (yt) return { type: 'youtube', id: yt[1] };
  if (/^https:\/\/\S+\.m3u8(\?\S*)?$/i.test(url)) return { type: 'hls', url };
  if (/^https:\/\/\S+\.(mp4|webm)(\?\S*)?$/i.test(url)) return { type: 'file', url };
  return false;
}
const pubState = g => g ? { state: g.state, startedAt: g.startedAt || null, endedAt: g.endedAt || null, title: g.title || '' } : { state: 'pre', startedAt: null, endedAt: null };

/* does this account hold a ticket for the live? (stream, bundle, team pass, tournament pass, coach of the team, admin) */
async function ticket(a, game, g) {
  if (a.role === 'admin') return true;
  const teams = [g.team, g.away].filter(Boolean);
  if (a.role === 'coach' && (a.coach_of || []).some(t => teams.includes(t))) return true;
  const keys = ['stream_' + game, 'bundle_' + game].concat(teams.map(t => 'pass_' + t));
  const r = await D.one(`SELECT 1 AS ok FROM purchases WHERE account_id=$1 AND refunded_at IS NULL
      AND (product_key = ANY($2::text[]) OR (product_key LIKE 'tpass\\_%' AND split_part(product_key,'_',3) = ANY($3::text[]))) LIMIT 1`, [a.id, keys, teams]);
  return !!r;
}

async function strikes(accountId) {
  return (await D.one(`SELECT warnings, muted_at FROM chat_strikes WHERE account_id=$1`, [accountId])) || { warnings: 0, muted_at: null };
}
async function warn(accountId) {
  const r = await D.one(`INSERT INTO chat_strikes(account_id, warnings, last_at) VALUES($1,1,now())
      ON CONFLICT (account_id) DO UPDATE SET warnings = chat_strikes.warnings + 1, last_at = now() RETURNING warnings`, [accountId]);
  if (r.warnings >= MUTE_AT) await D.q(`UPDATE chat_strikes SET muted_at = COALESCE(muted_at, now()) WHERE account_id=$1`, [accountId]);
  return r.warnings;
}
const short = n => { const p = String(n || 'Fan').trim().split(/\s+/); return p[0] + (p[1] ? ' ' + p[1][0] + '.' : ''); };

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    if (req.method === 'GET') {
      const q = new URL(req.url, 'http://x').searchParams;
      const all = await L.readDoc('live', {});
      if (q.get('all')) {
        const st = await L.caller(req);
        if (!L.can(st, 'live')) return L.send(res, 401, { error: 'Staff sign-in needed.' });
        return L.send(res, 200, { games: all, ai: M.on(), db: D.configured() });
      }
      res.setHeader('Cache-Control', 'public, max-age=5');
      return L.send(res, 200, pubState(all[gid(q.get('game'))]));
    }
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST' });
    const b = await L.body(req), act = b.action, game = gid(b.game);

    /* ---- the operator: Go Live / End ---- */
    if (act === 'set') {
      const st = await L.caller(req);
      if (!L.can(st, 'live')) return L.send(res, 401, { error: 'Staff sign-in needed.' });
      if (!game) return L.send(res, 400, { error: 'Which game?' });
      const all = await L.readDoc('live', {});
      const g = all[game] || { state: 'pre' };
      if (b.team !== undefined) g.team = gid(b.team);
      if (b.away !== undefined) g.away = gid(b.away);
      if (b.title !== undefined) g.title = L.clean(b.title, 120);
      if (b.url !== undefined) {
        const s = source(b.url);
        if (s === false) return L.send(res, 400, { error: 'Paste the YouTube live link (or an https .m3u8 / .mp4 link).' });
        g.source = s;
      }
      if (b.state === 'live') {
        if (!g.source) return L.send(res, 400, { error: 'Paste the stream link first.' });
        if (g.state === 'ended') return L.send(res, 400, { error: 'This live already ended — lives can\'t restart (no replays). Make a new game for a second stream.' });
        g.state = 'live'; g.startedAt = g.startedAt || Date.now(); g.by = st.name;
      } else if (b.state === 'ended') {
        g.state = 'ended'; g.endedAt = Date.now(); g.source = null; g.endedBy = st.name; // the link is gone: no replay
      } else if (b.state === 'pre' && g.state !== 'ended') g.state = 'pre';
      all[game] = g;
      await L.writeDoc('live', all);
      await L.audit(st, 'live', b.state === 'live' ? 'live-started' : b.state === 'ended' ? 'live-ended' : b.url !== undefined ? 'live-link-saved' : 'live-changed', g.title || game, { game });
      if (D.configured()) await D.q(`INSERT INTO audit_log(who, action, target, detail) VALUES($1,$2,$3,$4)`, ['staff:' + st.name, 'live-' + g.state, game, { team: g.team || null }]).catch(() => {});
      return L.send(res, 200, { game: g });
    }

    /* ---- staff: chat reports ---- */
    if (act === 'chat_queue' || act === 'chat_decide') {
      const st = await L.caller(req);
      if (!L.can(st, 'cases')) return L.send(res, 401, { error: 'Staff sign-in needed.' });
      if (!D.configured()) return L.send(res, 200, { reports: [], notReady: true });
      if (act === 'chat_queue') {
        const rows = await D.q(`SELECT r.id, r.at, r.ai_verdict, r.ai_reason, r.status, r.decided_by, m.id AS mid, m.game_id, m.text, m.name, m.account_id, m.hidden_at,
            COALESCE(s.warnings,0) AS warnings, s.muted_at
          FROM chat_reports r JOIN chat_messages m ON m.id = r.message_id LEFT JOIN chat_strikes s ON s.account_id = m.account_id
          ORDER BY (r.status = 'open') DESC, r.at DESC LIMIT 80`);
        return L.send(res, 200, { reports: rows, ai: M.on() });
      }
      const r = await D.one(`SELECT r.*, m.account_id, m.hidden_at FROM chat_reports r JOIN chat_messages m ON m.id=r.message_id WHERE r.id=$1`, [+b.report || 0]);
      if (!r) return L.send(res, 404, { error: 'No such report.' });
      if (b.keep) {
        await D.q(`UPDATE chat_messages SET hidden_at=NULL, hidden_why=NULL WHERE id=$1`, [r.message_id]);
        if (r.hidden_at) await D.q(`UPDATE chat_strikes SET warnings = GREATEST(warnings-1,0), muted_at = CASE WHEN warnings-1 < $2 THEN NULL ELSE muted_at END WHERE account_id=$1`, [r.account_id, MUTE_AT]);
        await D.q(`UPDATE chat_reports SET status='kept', decided_by=$2, decided_at=now() WHERE message_id=$1`, [r.message_id, st.name]);
      } else if (b.unmute) {
        await D.q(`UPDATE chat_strikes SET warnings=0, muted_at=NULL WHERE account_id=$1`, [r.account_id]);
      } else {
        if (!r.hidden_at) { await D.q(`UPDATE chat_messages SET hidden_at=now(), hidden_why='Removed by staff' WHERE id=$1`, [r.message_id]); await warn(r.account_id); }
        await D.q(`UPDATE chat_reports SET status='removed', decided_by=$2, decided_at=now() WHERE message_id=$1`, [r.message_id, st.name]);
      }
      await D.q(`INSERT INTO audit_log(who, action, target, detail) VALUES($1,$2,$3,$4)`, ['staff:' + st.name, b.keep ? 'chat-kept' : b.unmute ? 'chat-unmuted' : 'chat-removed', r.account_id, { message: r.message_id }]);
      await L.audit(st, 'live chat', b.keep ? 'chat-kept' : b.unmute ? 'chat-unmuted' : 'chat-removed', 'Report ' + r.id);
      return L.send(res, 200, { ok: true });
    }

    /* ---- the chat list is open to anyone who can see the page ---- */
    if (act === 'chat_list') {
      if (!D.configured()) return L.send(res, 200, { messages: [], hidden: [], off: true });
      const after = Math.max(0, +b.after || 0);
      const rows = await D.q(`SELECT id, name, text, extract(epoch from at)*1000 AS at, account_id FROM chat_messages
          WHERE game_id=$1 AND hidden_at IS NULL AND id > $2 ORDER BY id DESC LIMIT 60`, [game, after]);
      const hid = await D.q(`SELECT id FROM chat_messages WHERE game_id=$1 AND hidden_at > now() - interval '10 minutes'`, [game]);
      let me = null;
      const c = await customer(req).catch(() => null);
      if (c) { const s = await strikes(c.a.id); me = { warnings: s.warnings, muted: !!s.muted_at, id: c.a.id }; }
      return L.send(res, 200, { messages: rows.reverse().map(r => ({ id: +r.id, name: r.name, text: r.text, at: Math.round(+r.at), mine: !!(me && r.account_id === me.id) })),
        hidden: hid.map(r => +r.id), me: me && { warnings: me.warnings, muted: me.muted } });
    }

    /* ---- everything below needs a signed-in customer ---- */
    if (!D.configured()) {
      if (act === 'watch') { // before accounts are switched on: the page decides (demo / soft launch)
        const g = (await L.readDoc('live', {}))[game];
        if (!g || g.state !== 'live' || !g.source) return L.send(res, 409, { notLive: true, state: pubState(g).state });
        return L.send(res, 200, { source: g.source, open: true });
      }
      if (act === 'leave') return L.send(res, 200, { ok: true });
      return L.send(res, 503, { error: 'Chat opens when accounts are switched on.', notReady: true });
    }
    const me = await customer(req);
    if (!me) return L.send(res, 401, { error: 'Sign in to watch and chat.', signedOut: true });
    const a = me.a;

    if (act === 'watch') {
      const g = (await L.readDoc('live', {}))[game];
      if (!g || g.state !== 'live' || !g.source) return L.send(res, 409, { notLive: true, state: pubState(g).state });
      if (!(await ticket(a, game, g))) return L.send(res, 403, { error: 'This live needs a stream ticket or a Team Pass.', noTicket: true });
      const dev = me.s.device_id;
      const cur = await D.one(`SELECT device_id, game_id, extract(epoch from (now()-beat_at)) AS age FROM live_watch WHERE account_id=$1`, [a.id]);
      if (cur && cur.device_id !== dev && +cur.age < BEAT_S && !b.take) {
        const d = await D.one(`SELECT name, icon FROM devices WHERE account_id=$1 AND id=$2`, [a.id, cur.device_id]);
        return L.send(res, 409, { busy: true, device: d ? (d.icon + ' ' + d.name) : 'another device', error: 'This account is watching a live on another device. One live stream at a time.' });
      }
      await D.q(`INSERT INTO live_watch(account_id, device_id, game_id, beat_at) VALUES($1,$2,$3,now())
          ON CONFLICT (account_id) DO UPDATE SET device_id=EXCLUDED.device_id, game_id=EXCLUDED.game_id, beat_at=now()`, [a.id, dev, game]);
      if (!cur || cur.device_id !== dev || cur.game_id !== game) await D.q(`INSERT INTO audit_log(who, action, target, detail) VALUES($1,'live-watch',$2,$3)`, [a.id, game, { device: dev, took: !!b.take }]);
      return L.send(res, 200, { source: g.source, beat: BEAT_S - 15 });
    }

    if (act === 'leave') {
      await D.q(`DELETE FROM live_watch WHERE account_id=$1 AND device_id=$2`, [a.id, me.s.device_id]);
      return L.send(res, 200, { ok: true });
    }

    if (act === 'chat_send') {
      const s = await strikes(a.id);
      if (s.muted_at) return L.send(res, 403, { muted: true, error: 'Your chat is paused after 4 warnings. Ask support if you think this is a mistake.' });
      const text = L.clean(b.text, 200);
      if (!text) return L.send(res, 400, { error: 'Type a message.' });
      if (BAD.test(text)) return L.send(res, 400, { nudge: true, error: 'Let\'s keep it positive — that one won\'t post. Cheer the effort! 🙌' });
      if (LINK.test(text) || PHONE.test(text)) return L.send(res, 400, { nudge: true, error: 'No links, handles or phone numbers in the chat — it keeps the kids safe.' });
      const last = await D.one(`SELECT extract(epoch from (now()-max(at))) AS s FROM chat_messages WHERE account_id=$1`, [a.id]);
      if (last && last.s != null && +last.s < 2) return L.send(res, 429, { error: 'Easy — one message every 2 seconds.' });
      const m = await D.one(`INSERT INTO chat_messages(game_id, account_id, name, text) VALUES($1,$2,$3,$4) RETURNING id, extract(epoch from at)*1000 AS at`, [game, a.id, short(a.name), text]);
      return L.send(res, 200, { message: { id: +m.id, name: short(a.name), text, at: Math.round(+m.at), mine: true } });
    }

    if (act === 'chat_report') {
      const m = await D.one(`SELECT * FROM chat_messages WHERE id=$1`, [+b.id || 0]);
      if (!m) return L.send(res, 404, { error: 'That message is gone.' });
      if (m.account_id === a.id) return L.send(res, 400, { error: 'That\'s your own message.' });
      const ins = await D.one(`INSERT INTO chat_reports(message_id, reporter_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id`, [m.id, a.id]);
      if (!ins) return L.send(res, 200, { verdict: 'pending', already: true });
      if (m.hidden_at) return L.send(res, 200, { verdict: 'remove' });
      const v = await M.check(m.text, 'youth football live game ' + m.game_id);
      if (!v) return L.send(res, 200, { verdict: 'pending' }); // a person will look (Staff Desk → Live chat)
      await D.q(`UPDATE chat_reports SET ai_verdict=$2, ai_reason=$3, status=$4 WHERE message_id=$1`, [m.id, v.verdict, v.reason, v.verdict === 'remove' ? 'removed' : 'kept']);
      if (v.verdict === 'remove') {
        await D.q(`UPDATE chat_messages SET hidden_at=now(), hidden_why=$2 WHERE id=$1 AND hidden_at IS NULL`, [m.id, v.reason]);
        const w = await warn(m.account_id);
        await D.q(`INSERT INTO audit_log(who, action, target, detail) VALUES('ai','chat-removed',$1,$2)`, [m.account_id, { message: +m.id, warnings: w, reason: v.reason }]);
      }
      return L.send(res, 200, { verdict: v.verdict });
    }

    return L.send(res, 400, { error: 'Unknown action.' });
  } catch (e) {
    console.error(e);
    return L.send(res, 500, { error: 'Server error — try again.' });
  }
};
