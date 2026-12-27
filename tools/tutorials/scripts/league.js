/* A league or club director's dashboard. Hands you to: coach. */
module.exports = {
  title: 'Your league dashboard', who: 'leagues', next: 'coach',
  h: 'Your whole', y: 'league', sub: 'Every team and every sale, on one page.',
  say: 'Hey, Director. Your whole league is on this one page. Let me show you three things. Your numbers, your teams, and your coaches.',
  start: '/sites/app/league.html?demo=league',
  steps: [
    { step: 'Your numbers', h: 'Sales', y: 'and your share', sub: 'It adds up as the season goes.', say: 'First, your numbers. Right up top you\'ve got your sales, your league\'s share, and how many games are for sale.', hold: .4 },
    { h: 'Every', y: 'purchase', sub: 'Search it, or download it.', say: 'Want the details? Open Purchases. That\'s every sale, and you can download the list.', click: '[data-t="sales"]', tap: .32, hold: .8 },
    { step: 'Your teams', h: 'Every team', y: 'in one place', sub: 'Sales, passes and games, side by side.', say: 'Next, your teams. Here\'s everybody in your league, side by side, with their sales and their games.', click: '[data-t="teams"]', tap: .2, hold: .8 },
    { h: 'What', y: 'changed', sub: 'New logo, new colors, a new roster.', say: 'If a team changes a logo, a color, or the roster, you\'ll see it under Team changes.', click: '[data-t="changes"]', tap: .3, hold: .8 },
    { step: 'Your coaches', h: 'Who\'s', y: 'posting', sub: 'And who might need a call.', say: 'And last, your coaches. This shows you who\'s posting film, and who might need a phone call from you.', click: '[data-t="coaches"]', tap: .2, hold: .8 }
  ],
  bye: 'That\'s your league, all in one place. Need a number you don\'t see? Just ask us. Next up, see how your coaches post a game.', endH: 'That\'s', endY: 'your league.', cue: 'Next up'
};
