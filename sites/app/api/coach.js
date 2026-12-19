/* ============================================================
   GameFilmNow — "Ask Coach" for the Film Room (team app)

   POST {question, history?:[{q,a}], pos?, sport?}   (signed-in customer)
     → { answer }  ·  { off:true } when no ANTHROPIC_API_KEY (the app uses its built-in answers)

   A short, kind, kid-safe football helper: technique, film study, drills,
   rules, effort and confidence. It never asks for or gives personal details,
   never gives medical advice beyond "tell a parent / coach", and points to a
   real coach or parent for anything about the team's own plays or playing time.
   Every account gets ASK_DAY questions a day (kept in Postgres).
   ============================================================ */
const Anthropic = require('@anthropic-ai/sdk');
const L = require('./_lib');
const D = require('./_db');
const { customer } = require('./account');

const ASK_DAY = 30;
const RULES = `You are "Ask Coach", a friendly youth football coach inside GameFilmNow's Film Room.
You are talking with a youth football player (usually 7–14) or their parent.

How you answer:
- Short: 2–5 sentences, or a short numbered list. Words a 5th grader knows.
- Warm and encouraging, like a good coach. Praise effort. Never shame.
- Be concrete: one cue to remember ("eyes up, hips low"), one drill to try, and why it helps.
- When it helps, use "feel vs. do": what a player feels vs. what the film shows.
- Safety first: proper tackling form (head up, shoulder, no leading with the helmet), hydration, warm-ups.

Boundaries:
- Pain, injury, a hit to the head, dizziness or anything medical: tell them to stop and tell a parent and coach right away. No diagnosis.
- Never ask for or repeat personal details (full name, school, address, phone, social media). If they share some, don't repeat it and remind them to keep it private.
- Playing time, positions, team plays or anything about their own coach's decisions: say their coach is the one to ask, and suggest how to ask politely.
- Stay on sports, practice, film study, effort, nerves and confidence. For anything else, kindly steer back to football.
- No adult, violent or mean content. Never talk badly about any player, coach or ref.
Plain text only — no markdown headings, no links.`;

let client = null;
const seen = new Map(); // per-instance burst limit (the daily cap is in Postgres)

module.exports = async (req, res) => {
  if (L.cors(req, res)) return;
  try {
    if (req.method !== 'POST') return L.send(res, 405, { error: 'Use POST' });
    if (!process.env.ANTHROPIC_API_KEY) return L.send(res, 200, { off: true });
    if (!D.configured()) return L.send(res, 200, { off: true });
    const a = await customer(req);
    if (!a) return L.send(res, 401, { error: 'Sign in to ask Coach.', signedOut: true });
    const b = await L.body(req);
    const q = L.clean(b.question, 400);
    if (!q) return L.send(res, 400, { error: 'Type a question first.' });

    const last = seen.get(a.id) || 0;
    if (Date.now() - last < 3000) return L.send(res, 429, { error: 'One question at a time 🙂' });
    seen.set(a.id, Date.now());
    const n = await D.one(`SELECT count(*)::int AS n FROM audit_log WHERE who=$1 AND action='ask-coach' AND at > now() - interval '1 day'`, [a.id]);
    if (n && n.n >= ASK_DAY) return L.send(res, 429, { error: 'That\'s a lot of great questions today! Coach is back tomorrow.' });

    const hist = (Array.isArray(b.history) ? b.history : []).slice(-4)
      .map(h => ({ q: L.clean(h && h.q, 400), a: L.clean(h && h.a, 900) })).filter(h => h.q && h.a);
    const messages = [];
    hist.forEach(h => { messages.push({ role: 'user', content: h.q }); messages.push({ role: 'assistant', content: h.a }); });
    const pos = L.clean(b.pos, 20);
    messages.push({ role: 'user', content: (pos ? `(I play ${pos}.) ` : '') + q });

    client = client || new Anthropic({ timeout: 30000, maxRetries: 1 });
    let r;
    try {
      r = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 1500,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        system: RULES,
        messages
      });
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) return L.send(res, 503, { error: 'Coach is busy — try again in a minute.' });
      if (e instanceof Anthropic.APIError) { console.error('ask-coach: API error', e.status, e.message); return L.send(res, 200, { off: true }); }
      throw e;
    }
    if (r.stop_reason === 'refusal') return L.send(res, 200, { answer: 'Let\'s keep it to football! Ask me about a play, a drill, or how to get better at your position.' });
    const t = r.content.filter(x => x.type === 'text').map(x => x.text).join('\n').trim();
    await D.q(`INSERT INTO audit_log(who, action, target, detail) VALUES($1,'ask-coach',$1,$2)`, [a.id, { len: q.length }]);
    return L.send(res, 200, { answer: t.slice(0, 1500) || 'Good question! Ask your coach at practice too.' });
  } catch (e) {
    console.error('ask-coach:', e && e.message);
    return L.send(res, 500, { error: 'Something went wrong. Try again.' });
  }
};
