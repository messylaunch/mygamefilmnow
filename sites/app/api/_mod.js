/* Live-chat moderation: a reported message is checked by Claude (env ANTHROPIC_API_KEY).
   No key, or the check fails → the report waits for a person in Staff Desk → Live chat. */
const Anthropic = require('@anthropic-ai/sdk');

const RULES = `You check reported messages in the live chat of a YOUTH football game stream (players are kids, about 6–14).
Viewers are parents, grandparents, family, fans and coaches. Decide if the message must come down.

Remove it ("remove") when it:
- insults, mocks, body-shames or blames any player (either team), or names a child in a negative way
- insults a coach, referee or another viewer, or is bullying, a threat, or hateful
- has swearing or sexual content (also when spelled with symbols or spaces)
- shares contact details or a location of a child (phone, address, school, social handle)
- is spam, an ad or a link to an outside site

Keep it ("ok") when it cheers, asks a question, talks about the game or plays, or is mild good-natured team rivalry
("Go Eagles!", "ref missed that one", "come on defense"). When in doubt about a child, remove.
Answer in JSON. "reason" is one short plain sentence a parent can read (no quotes of the bad words).`;

const SCHEMA = {
  type: 'object',
  properties: { verdict: { type: 'string', enum: ['ok', 'remove'] }, reason: { type: 'string' } },
  required: ['verdict', 'reason'],
  additionalProperties: false
};

let client = null;
function on() { return !!process.env.ANTHROPIC_API_KEY; }

/* → { verdict:'ok'|'remove', reason } or null when no answer (a person decides) */
async function check(text, context) {
  if (!on()) return null;
  client = client || new Anthropic({ timeout: 20000, maxRetries: 1 });
  try {
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: RULES,
      messages: [{ role: 'user', content: `Game: ${context || 'youth football'}\nReported message:\n<message>${text}</message>` }]
    });
    if (r.stop_reason === 'refusal') return null; // a person decides
    const t = r.content.find(b => b.type === 'text');
    const j = t && JSON.parse(t.text);
    return j && (j.verdict === 'ok' || j.verdict === 'remove') ? { verdict: j.verdict, reason: String(j.reason || '').slice(0, 200) } : null;
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) console.error('moderation: rate limited');
    else if (e instanceof Anthropic.APIError) console.error('moderation: API error', e.status, e.message);
    else console.error('moderation:', e && e.message);
    return null;
  }
}

module.exports = { on, check };
