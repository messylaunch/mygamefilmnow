/* A coach checks a cut game and posts it, then assigns homework on a play. */
module.exports = {
  title: 'Check and post a game', who: 'coaches', mins: 1,
  h: 'Check it.', y: 'Post it.', sub: 'What a coach does when a game is cut.',
  say: 'Coach, here is what you do when a game has been cut. It takes a couple of minutes per game.',
  start: '/sites/app/film.html?demo=coach',
  steps: [
    { h: 'Your film', y: 'board', sub: 'Games waiting on you are under Your turn.', say: 'This is your film board. Every game is listed here. The ones waiting on you are at the top, under Your turn.', point: '.fd-card.turn' },
    { h: 'Open', y: 'the game', sub: 'Every play is already cut.', say: 'Open the game. Every play is already cut for you.', click: '.fd-card.turn', hold: 1 },
    { h: 'Check', y: 'the flagged plays', sub: 'Keep it or take it out.', say: 'Anything we were not sure about is flagged under Check these. Watch it, then keep it, or take it out.', click: '[data-k="keep"]', hold: 1 },
    { h: 'Watch', y: 'any play', sub: 'Wrong down or number? Fix the details.', say: 'Tap any play to watch it. If a down or a jersey number is wrong, open Fix the details and change it.', click: '.rv-rows [data-i="6"]', hold: 1.5 },
    { h: 'Post', y: 'it', sub: 'Nothing goes out until you say so.', say: 'When it looks right, press Post it. Nothing goes out to families until you do.', click: '[data-k="done"]' },
    { h: 'Say', y: 'yes', sub: 'You can take it down again any time.', say: 'Say yes, and it is posted. Players and families can watch right away. Changed your mind? You can take it down any time.', click: 'dialog[open] #go', hold: 1.8 },
    { h: 'Give', y: 'homework', sub: 'In the player app, under Film Booth.', say: 'One more thing. In the player app, open Film Booth and tap Assign homework. Pick a few plays and ask one question. The parent hears about it if it is not done.',
      go: '/sites/team/coach.html?demo=coach', point: '#hwOpen' }
  ],
  bye: 'That\'s it, Coach. Check it, post it, done.', endH: 'Check it.', endY: 'Post it. Done.', endSub: 'Stuck? Tap ? on any page and ask for a person.'
};
