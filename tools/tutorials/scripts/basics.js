/* The basics: for anyone who just showed up. Find the team, get the game, watch it, find it again. Hands you to: parent. */
module.exports = {
  title: 'The basics', who: 'everyone', next: 'parent',
  h: 'I\'ll walk', y: 'you through it', sub: 'Three steps, and you\'re watching.',
  say: 'Hey, welcome to GameFilmNow. I\'ll walk you through it. Three steps. Find your team, get the game, and watch it. Let\'s go.',
  start: '/sites/app/index.html?demo=visitor',
  steps: [
    { step: 'Find your team', h: 'Type', y: 'your team', sub: 'The team, the town or a player\'s name.', say: 'Step one, find your team. Go ahead and type it right up here. The team, your town, or a player\'s name.', type: ['#q', 'Lumberjacks'], hold: .4 },
    { h: 'Pick', y: 'your game', sub: 'Every game has its own page.', say: 'There they are. Every game has its own page, so just pick yours.', click: '#results .game-card[href*="id=g2"]' },
    { step: 'Get the game', h: 'Tap', y: 'Buy and watch', sub: 'Pay once. It\'s yours to keep.', say: 'Step two, get the game. See this button right here? Tap that. You pay one time, and it\'s yours to keep.', click: '.product .buy .btn-primary' },
    { h: 'Make', y: 'your free account', sub: 'Your email is how you sign back in.', say: 'First time here? No problem. Put in your name, your email, your phone, and make a password. That email is how you get back in.',
      fill: [['#auName', 'Jamie Carter'], ['#auEmail', 'jamie@example.com'], ['#auPhone', '863 555 0142'], ['#auPass', 'go-jacks-2026'], ['#auAdult']], click: '#authForm button[type=submit]' },
    { h: 'Pay', y: 'with a card', sub: 'The receipt goes to your email.', say: 'Now put your card in and hit pay. We\'ll email you the receipt.', point: '#gfnModal input', click: '#gfnPay', tap: .55, expect: ['#gfnModal', 'You\'re in'], hold: .4 },
    { step: 'Watch it', h: 'Start', y: 'watching', sub: 'It plays right on this page.', say: 'Step three is the good part. Watch it. Tap Start Watching, and it plays right here.', click: '#gfnDone', tap: .55, hold: 1.4 },
    { h: 'Jump', y: 'to any play', sub: 'Tap a play in the list.', say: 'See this list? That\'s every play in the game. Tap one, and it takes you straight there.', click: '.fg-list .fg-row:nth-child(4)', tap: .6, hold: 1.2 },
    { h: 'Come back', y: 'any time', sub: 'Open the menu.', say: 'When you come back later, open the menu.', click: '.nav-toggle', desk: { skip: true } },
    { h: 'My Games', y: 'has everything', sub: 'Phone, computer and TV, on one account.', say: 'Then tap My Games. Everything you bought is right there. Phone, computer, TV, it all works.',
      desk: { say: 'When you come back later, tap My Games. Everything you bought is right there. Phone, computer, TV, it all works.' }, click: '.nav-links a[href="account.html"]', hold: 1 },
    { h: 'Stuck?', y: 'Tap Help', sub: 'Quick answers, more videos, or a real person.', say: 'And if you ever get stuck, tap Help, down here in the corner. Quick answers, more of these videos, or a real person.', point: '.gh-fab' }
  ],
  bye: 'And that\'s it. You\'re all set. Next up, if your kid plays, I\'ll help you add them.', endH: 'You\'re', endY: 'all set.'
};
