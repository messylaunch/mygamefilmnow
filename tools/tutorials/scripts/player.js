/* A player's first look at the Film Room (the player app). Comes after parent, hands you to: reel. */
module.exports = {
  title: 'Your Film Room', who: 'players', next: 'reel',
  h: 'This is', y: 'your Film Room', sub: 'Homework, questions, and your best plays.',
  say: 'What\'s up? This is your Film Room. Let me show you around. We\'ll do your homework, ask your coach a question, and tag your plays.',
  start: '/sites/team/index.html?demo=player',
  steps: [
    { step: 'Do your homework', cue: 'homework', h: 'Start', y: 'at the top', sub: 'What coach needs is always first.', say: 'Step one, do your homework. Whatever your coach needs from you is always right here at the top.', point: 'main .btn-primary' },
    { h: 'Go to', y: 'the play', sub: 'One tap, and you\'re there.', say: 'Tap it, and it takes you straight to the play he picked.', click: 'main .btn-primary', hold: 1.6 },
    { step: 'Ask your coach', cue: 'ask your coach', h: 'Type', y: 'your question', sub: 'It goes to Coach with the play attached.', say: 'Step two, ask your coach. Not sure what you had on this play? Type it right here. He gets your question and the play together.', type: ['#cInput', 'Coach, do I block down here?'] },
    { h: 'See', y: 'the whole game', sub: 'All plays, one after another.', say: 'Want to see the whole game? Tap All plays, then hit Next play.', click: '#scope [data-scope="all"]', tap: .4, hold: .6,
      after: async (pg, shape, hand) => { await hand.click('.btn-primary:has-text("Next play")'); for (let i = 0; i < 20 && await pg.locator('#tagBtn.tagged').count(); i++) { await hand.wait(250); await pg.locator('.btn-primary:has-text("Next play")').click(); } } },   // on to one that isn't tagged yet, so the next tap tags it
    { step: 'Tag your plays', cue: 'tag your plays', h: 'That\'s you?', y: 'Tag it', sub: 'Tagged plays are saved for your tape.', say: 'Step three, tag your plays. Any time you see yourself out there, tap Tag me. That play gets saved for your highlight tape.', click: '#tagBtn', tap: .5, expect: '#tagBtn.tagged', hold: .8 },
    { h: 'Your', y: 'Top 20', sub: 'Every play you tag is waiting here.', say: 'And that tape lives right here, under Top 20.', click: 'a[href="highlights.html"]', tap: .6, expect: '#meter', hold: 1 }
  ],
  bye: 'That\'s your Film Room. Homework first, then the fun stuff. Next up, let\'s go build your highlight tape.', endH: 'You\'re', endY: 'ready.'
};
