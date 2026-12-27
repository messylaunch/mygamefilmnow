/* GameFilmNow staff: the Staff Desk, setting up a new team from a coach's answers, and the audit log. Hands you to: cutter. */
module.exports = {
  title: 'Set up a new team', who: 'staff', next: 'cutter',
  h: 'Set up', y: 'a new team', sub: 'For GameFilmNow staff.',
  say: 'Hey, team. A coach just signed up, so let\'s get them going. Four steps. Open the new team, check their answers, save it, and send their links.',
  start: '/sites/app/staff.html?demo=admin',
  steps: [
    { step: 'Open the new team', h: 'Needs you now', y: 'is at the top', sub: 'Late requests, new teams, film waiting.', say: 'Step one, open the new team. When you sign in, start right here. Whatever needs you is at the top.', point: '.nd' },
    { h: 'Set up', y: 'this team', sub: 'Each team shows how far along it is.', say: 'Scroll down to Teams getting started, and tap Set up this team.', click: 'main button:has-text("Set up this team")', expect: '[data-k="name"]', hold: .8 },
    { step: 'Check their answers', h: 'Already', y: 'filled in', sub: 'It came from what the coach sent.', say: 'Step two, check their answers. It\'s already filled in from what the coach sent, so just look it over. Name, city, colors.', point: '[data-k="name"]', hold: .3 },
    { h: 'Pick', y: 'the plan', sub: 'Who films, who sends it in, who checks it.', say: 'Then pick the plan. That decides who films, who sends it in, and who checks it before it posts.', point: 'label:has(input[value="cut"])', hold: .3 },
    { step: 'Save it', h: 'Create', y: 'the team', sub: 'Nothing is live until you do.', say: 'Step three, save it. Nothing goes live until you press Create team.', click: '#sv', expect: 'dialog[open]', hold: 1 },
    { h: 'Their schedule', y: 'comes along', sub: 'Check the games, then add them.', say: 'If the coach sent a schedule, it comes right along. Check the games, and add them.', click: 'dialog[open] .btn-primary', hold: 1 },
    { step: 'Send their links', h: 'It tells you', y: 'what\'s next', sub: 'Tap Send their links.', say: 'Step four, send their links. See, it tells you what\'s next. Tap it.', click: 'a[href^="team-setup.html#t="]', expect: '#links', hold: .8 },
    { h: 'One link', y: 'per person', sub: 'Copy it or email it. No password.', say: 'Everybody gets their own private link. Copy it, or email it right from here. That link is how they get in, so there\'s no password to forget.', point: '#links', hold: .6 },
    { h: 'Every move', y: 'is written down', sub: 'Who did what, and when.', say: 'One more thing. Everything we do gets written down in the Audit tab. Who did it, and when.', go: '/sites/app/staff.html?demo=admin#audit', point: '[data-t="audit"]', hold: 1 }
  ],
  bye: 'And that team is ready to roll. Next up, their first game comes in, and I\'ll show you how to cut it.', endH: 'Team', endY: 'is ready.'
};
