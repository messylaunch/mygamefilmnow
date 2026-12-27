/* The team isn't on GameFilmNow: the Highlight Builder, $40 once. Hands you to: reel. */
module.exports = {
  title: 'My team isn\'t on here', who: 'parents', next: 'reel',
  h: 'Team not here?', y: 'No problem', sub: 'Your player can still have a highlight tape.',
  say: 'Team not on GameFilmNow? No problem. If we filmed one of their games, you can still make a tape. Find their team, add your player, get the builder, and make the tape.',
  start: '/sites/app/account.html?demo=fan#players',
  steps: [
    { step: 'Find their team', h: 'Tap', y: 'Add my player', sub: 'In your account, under My Players.', say: 'Step one, find their team. Go to My Players, and tap Add my player.', click: 'main .btn-primary.btn-lg' },
    { h: 'It says', y: '"Not on GameFilmNow yet"', sub: 'That\'s OK. Tap it anyway.', say: 'See where it says not on GameFilmNow yet? That\'s OK. Tap it anyway.', phone: { h: '"Not on here yet"', y: 'is OK' }, click: '#gfnModal .ap-row:has-text("Bartow Yellow Jackets 12U")', hold: .4 },
    { step: 'Add your player', h: 'Type', y: 'their name', sub: 'The jersey number helps, if you know it.', say: 'Step two, add your player. Type their name, and their jersey number if you know it.', fill: [['#apName', 'Tyler Brooks'], ['#apNum', '9']], click: '#apForm button[type=submit]' },
    { step: 'Get the builder', h: '$40.', y: 'One time', sub: 'It\'s theirs for good.', say: 'Step three, get the builder. It\'s $40, one time, and it\'s theirs for good.', click: '#apForm button[type=submit]' },
    { h: 'Pay,', y: 'then give your OK', sub: 'Same short form every parent signs.', say: 'Pay right here. After that you give your OK as the parent, same as everybody else.', click: '#gfnPay', tap: .3, expect: ['#gfnModal', 'one step left'], hold: 1 },
    { step: 'Make the tape', h: 'Use the games', y: 'you bought', sub: 'Need another game? Get it in the store.', say: 'Step four, make the tape. Any game you bought in the store shows up right here. Tap By game to see them.', go: '/sites/team/highlights.html?demo=guest', click: '#srcTabs [data-src=game]', hold: .8 },
    { h: 'Tap', y: 'their best plays', sub: 'Every one you tap goes on the tape.', say: 'Then tap their best plays, and watch the tape fill up.', click: '#pickArea .gp-card:not(.sel) [data-act=pick]', tap: .5, hold: 1 }
  ],
  bye: 'And that\'s how you do it. No team needed. Next up, I\'ll show you how to make that tape look good.', endH: 'No team', endY: 'needed.'
};
