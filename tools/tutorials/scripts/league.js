/* A league or club director's dashboard. */
module.exports = {
  title: 'Your league dashboard', who: 'leagues', mins: 1,
  h: 'Your league', y: 'dashboard', sub: 'Every team and every sale on one page.',
  say: 'Here is a quick look at the league dashboard.',
  start: '/sites/app/league.html?demo=league',
  steps: [
    { h: 'The numbers', y: 'up top', sub: 'Games on sale, sales so far, and your tier.', say: 'At the top are your numbers. Games on sale, sales so far, and the tier your league is in.', hold: 1 },
    { h: 'Every team', y: 'in one place', sub: 'Who\'s set up and what they\'ve posted.', say: 'Every team in your league is on one page. You can see who is set up, and how much film each team has posted.', point: '[data-t="teams"]', hold: 1 },
    { h: 'Purchases', y: '', sub: 'Every sale, and what the league has earned.', say: 'Open Purchases to see every sale, and what your league has earned.', click: '[data-t="sales"]', hold: 1.5 },
    { h: 'Team', y: 'changes', sub: 'What coaches asked to change.', say: 'Team changes shows what your coaches asked to change, like a new logo or new colors.', click: '[data-t="changes"]', hold: 1.2 },
    { h: 'Coach', y: 'activity', sub: 'Who is posting, and who needs a nudge.', say: 'And Coach activity shows who is posting film, and who might need a nudge.', click: '[data-t="coaches"]', hold: 1.5 }
  ],
  bye: 'That\'s the dashboard. Need a number that is not here? Ask us.', endH: 'That\'s the', endY: 'dashboard.', endSub: 'Need a number that isn\'t here? Tap ? and ask.'
};
