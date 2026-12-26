/* GameFilmNow staff: the Staff Desk, setting up a new team from a coach's answers, and the audit log. */
module.exports = {
  title: 'Staff: set up a new team', who: 'staff', mins: 2,
  h: 'Set up', y: 'a new team', sub: 'For GameFilmNow staff.',
  say: 'This one is for Game Film Now staff. Here is how to take a new team from sign up to their first film.',
  start: '/sites/app/staff.html?demo=admin',
  steps: [
    { h: 'Start on', y: 'the Overview', sub: 'What needs you is at the top.', say: 'The Staff Desk opens on the Overview. Needs you now lists late requests, new teams, and film that is waiting.', point: '.nd' },
    { h: 'Teams', y: 'getting started', sub: 'Six steps, from their answers to the first film.', say: 'Under Teams getting started, each new team shows how far along it is. Six steps, from the coach\'s answers to their first posted film.', point: 'main button:has-text("Set up this team")' },
    { h: 'Set up', y: 'this team', sub: 'Once the coach has answered the questions.', say: 'When a coach has sent in their answers, tap Set up this team.', click: 'main button:has-text("Set up this team")', hold: 1.2 },
    { h: 'Check', y: 'their answers', sub: 'Already filled in from what the coach sent.', say: 'The form is already filled in from what the coach sent. Check the team name, the city, and the colors.', point: '[data-k="name"]', hold: .5 },
    { h: 'Pick', y: 'the plan', sub: 'It sets who films, who sends it in, and who checks.', say: 'Pick the plan. That sets who films the games, who sends in the film, and who checks it before it posts.', point: 'label:has(input[value="cut"])', hold: .5 },
    { h: 'Create', y: 'the team', sub: 'Nothing is live until you save.', say: 'Look over the people on the team, then press Create team. Nothing is live until you do.', click: '#sv', hold: 1.8 },
    { h: 'Their schedule', y: 'comes along', sub: 'One game per line. Check it, then add.', say: 'If the coach sent a schedule, it comes along with them. Check the games, then press Add.', click: 'dialog[open] .btn-primary', hold: 1.2 },
    { h: 'Next:', y: 'send their links', sub: 'The film board tells you what\'s next.', say: 'The film board now tells you what is next. Tap Send their links.', click: 'a[href^="team-setup.html#t="]', hold: 1.2 },
    { h: 'One link', y: 'per person', sub: 'Copy it, or open an email with it. No password.', say: 'Each person gets their own private link. Copy it, or open an email with it already filled in. The link is how they sign in, so there is no password to forget.', point: '#links', hold: 1 },
    { h: 'The audit', y: 'log', sub: 'Who did what, and when.', say: 'Last thing. Everything staff do is written to the Audit tab. Who did what, and when. You can filter it, and download it.', go: '/sites/app/staff.html?demo=admin#audit', point: '[data-t="audit"]', hold: 1.5 }
  ],
  bye: 'That\'s it. Next, add their games, and the first film can come in.', endH: 'Team', endY: 'is set up.', endSub: 'Next: add their games. Then the first film can come in.'
};
