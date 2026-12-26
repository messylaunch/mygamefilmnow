/* The basics: for anyone who just showed up. Find the team, get the game, watch it, find it again. */
module.exports = {
  title: 'The basics', who: 'everyone', mins: 1,
  h: 'The basics', y: 'in one minute', sub: 'Find your team. Get the game. Watch it anywhere.',
  say: 'Welcome to Game Film Now. Here are the basics, in about a minute.',
  start: '/sites/app/index.html?demo=visitor',
  steps: [
    { h: 'Find', y: 'your team', sub: 'Type the team, the town or a player.', say: 'Start by finding your team. Type the team name, your town, or a player\'s name.', type: ['#q', 'Lumberjacks'], hold: .6 },
    { h: 'Every game', y: 'has its own page', sub: 'Pick the one you want.', say: 'Every game has its own page. Pick the one you want.', click: '#results .game-card[href*="id=g2"]' },
    { h: 'Get', y: 'the game', sub: 'Pay once. It\'s yours to keep.', say: 'Tap Buy and Watch Now. You pay one time, and the game is yours to keep.', click: '.product .buy .btn-primary' },
    { h: 'Make', y: 'your free account', sub: 'Your email is how you sign back in.', say: 'The first time, you make a free account. Your name, your email, your mobile number, and a password. Your email is how you sign back in later.',
      fill: [['#auName', 'Jamie Carter'], ['#auEmail', 'jamie@example.com'], ['#auPhone', '863 555 0142'], ['#auPass', 'go-jacks-2026'], ['#auAdult']], click: '#authForm button[type=submit]' },
    { h: 'Pay', y: 'with a card', sub: 'The receipt goes to your email.', say: 'Pay with a card. Your receipt goes to your email.', point: '#gfnModal input', click: '#gfnPay', hold: .5 },
    { h: 'Start', y: 'watching', sub: 'It plays on the page you bought it on.', say: 'Now tap Start Watching. The game plays right there, on the same page.', click: '#gfnDone', hold: 2 },
    { h: 'Jump', y: 'to any play', sub: 'Tap a play in the list.', say: 'Most games come with a list of plays. Tap any play to jump straight to it.', click: '.fg-list .fg-row:nth-child(4)', hold: 1.5 },
    { h: 'Come back', y: 'any time', sub: 'Open the menu.', say: 'Come back any time. Open the menu.', click: '.nav-toggle', desk: { skip: true } },
    { h: 'My Games', y: 'has everything', sub: 'Phone, computer and TV, on one account.', say: 'Tap My Games. Everything you bought is there, and it works on your phone, your computer, and your T V.',
      desk: { say: 'Come back any time. My Games, at the top, has everything you bought. It works on your phone, your computer, and your T V.' }, click: '.nav-links a[href="account.html"]', hold: 1.5 },
    { h: 'Stuck?', y: 'Tap the ?', sub: 'Quick answers, more videos, or a real person.', say: 'And if you get stuck, tap the question mark in the corner. You\'ll find quick answers, more videos like this one, and a real person if you need one.', point: '.gh-fab' }
  ],
  bye: 'That\'s it. Enjoy the game.', endH: 'Enjoy', endY: 'the game.', endSub: 'More how-to videos: tap ? on any page.'
};
