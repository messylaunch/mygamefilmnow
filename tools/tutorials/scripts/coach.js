/* A coach checks a cut game and posts it, then assigns homework on a play. Hands you to: player (what the kids see). */
module.exports = {
  title: 'Check and post a game', who: 'coaches', next: 'player',
  h: 'Hey,', y: 'Coach', sub: 'Check it, post it, give homework.',
  say: 'Hey, Coach. Your game is cut and ready. Three things to do. Check it, post it, and give your homework. It only takes a couple of minutes.',
  start: '/sites/app/film.html?demo=coach',
  steps: [
    { step: 'Check it', h: 'Look under', y: 'Your turn', sub: 'Games waiting on you are at the top.', say: 'Step one, check it. Anything waiting on you is right here at the top, under Your turn. Go ahead and open it.', click: '.fd-card.turn', hold: .8 },
    { h: 'Keep it,', y: 'or take it out', sub: 'Only the ones we weren\'t sure about.', say: 'We already cut every play for you. If we weren\'t sure about one, we flagged it. Watch it, then keep it, or take it out.', click: '[data-k="keep"]', tap: .82, hold: .8 },
    { h: 'Something', y: 'off? Fix it', sub: 'The down, the number, the play name.', say: 'You can tap any play to watch it. Wrong down, or wrong number? Open Fix the details and change it.', click: '.rv-rows [data-i="6"]', hold: 1.3 },
    { step: 'Post it', h: 'Nothing goes out', y: 'until you say so', sub: 'Press Post it when it looks right.', say: 'Step two, post it. Nothing goes out to anybody until you press this.', click: '[data-k="done"]' },
    { h: 'Say', y: 'yes', sub: 'You can take it down any time.', say: 'Say yes, and it\'s up. Your players and their families can watch right now. And you can always take it back down.', click: 'dialog[open] #go', tap: .2, expect: ['body', 'Posted'], hold: 1 },
    { step: 'Give homework', cue: 'homework', h: 'Tap', y: 'Assign homework', sub: 'In the player app, under Film Booth.', say: 'Step three, give homework. In the player app, open the Film Booth, and tap Assign homework.',
      go: '/sites/team/coach.html?demo=coach', click: '#hwOpen', expect: '#hwPlays label' },
    { h: 'Pick', y: 'the plays', sub: 'Two or three is plenty.', say: 'Pick the plays you want them to study. Two or three is plenty.', click: '#hwPlays label:nth-child(1)', tap: .3, after: async (pg, shape, hand) => { await hand.click('#hwPlays label:nth-child(2)'); }, expect: ['#hwPickN', '1 picked'] },
    { h: 'Ask', y: 'one question', sub: 'Not done? The parent gets a reminder.', say: 'Then ask one question about them. And if a kid doesn\'t do it, the parent hears about it.', before: async (pg, shape, hand) => { await hand.click('#hwNext'); await hand.wait(300); }, type: ['#hwQ', 'What hole should we hit here?'], hold: .4 }
  ],
  bye: 'That\'s it, Coach. Check it, post it, give homework. Next up, see what your players see when they open it.', endH: 'That\'s it,', endY: 'Coach.'
};
